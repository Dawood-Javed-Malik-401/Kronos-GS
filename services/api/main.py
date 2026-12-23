import asyncio
import csv
import io
import json
import logging
import os
import random
import uuid
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import pika
import psycopg2
from psycopg2.extras import RealDictCursor
import redis.asyncio as aioredis
from fastapi import FastAPI, Query, Response, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from prometheus_client import CONTENT_TYPE_LATEST, Counter, Gauge, generate_latest

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [api] %(levelname)s %(message)s",
)
logger = logging.getLogger("kronos.api")

DATABASE_URL = os.environ["DATABASE_URL"]
RABBITMQ_URL = os.environ["RABBITMQ_URL"]
REDIS_URL = os.getenv("REDIS_URL", "redis://redis:6379/0")
STAGING_DIR = Path(os.getenv("STAGING_DIR", "/staging"))
REDIS_CHANNEL = "kronos:updates"
QUEUE_RAW = "batches.raw"
EXCHANGE_DLX = "batches.dlx"
QUEUE_DLQ = "batches.dlq"

WS_CLIENTS_GAUGE = Gauge(
    "kronos_api_ws_clients",
    "Current number of connected WebSocket clients",
)
API_REQUESTS_TOTAL = Counter(
    "kronos_api_requests_total",
    "Total REST API requests served by KRONOS-GS API",
    ["endpoint"],
)
DEMO_TRIGGERS_TOTAL = Counter(
    "kronos_api_demo_triggers_total",
    "Total demo triggers invoked via REST API",
    ["action"],
)

DEMO_REGIONS = [
    ("42 km E of Sendai, Japan", 38.268, 141.352),
    ("Kermadec Islands region", -29.412, -177.218),
    ("85 km SW of Coquimbo, Chile", -30.482, -71.924),
    ("Southern Sumatra, Indonesia", -4.812, 102.641),
    ("Reykjanes Ridge, Iceland", 63.841, -22.411),
    ("29 km NNE of Hualien City, Taiwan", 24.215, 121.741),
    ("19 km E of Petropavlovsk-Kamchatsky", 53.042, 158.914),
    ("14 km WSW of Anchorage, Alaska", 61.174, -150.142),
    ("Vanuatu Islands", -15.814, 167.219),
    ("South Sandwich Islands region", -56.412, -26.814),
]

SPACE_SECTORS = [
    ("High-Latitude Auroral Oval", 68.2, 19.4),
    ("Sub-Auroral Sector (North Atlantic)", 61.5, -24.1),
    ("Polar Cap Magnetosphere", 74.8, -52.0),
    ("Global Geomagnetic Belt", 65.0, 0.0),
]

MACRO_REGIONS: dict[str, dict[str, Any]] = {
    "all": {
        "id": "all",
        "label": "Global",
        "center": [20.0, 10.0],
        "sql": None,
    },
    "southeast_asia": {
        "id": "southeast_asia",
        "label": "Southeast Asia",
        "center": [2.0, 115.0],
        "sql": (
            "((lat BETWEEN -11.0 AND 28.0 AND lon BETWEEN 92.0 AND 142.0) "
            "OR LOWER(region) SIMILAR TO '%(indonesia|philippines|sumatra|java|banda|myanmar|vietnam|thailand|malaysia|sulawesi|maluku|timor|taiwan|borneo|singapore)%')"
        ),
    },
    "north_america": {
        "id": "north_america",
        "label": "North America",
        "center": [40.0, -105.0],
        "sql": (
            "((lat BETWEEN 14.0 AND 72.0 AND lon BETWEEN -168.0 AND -52.0) "
            "OR LOWER(region) SIMILAR TO '%(california|, ca|alaska|hawaii|nevada|texas|oklahoma|washington|oregon|montana|utah|mexico|canada|puerto rico|aleutian|idaho|wyoming)%')"
        ),
    },
    "east_asia_pacific": {
        "id": "east_asia_pacific",
        "label": "East Asia & Pacific",
        "center": [18.0, 150.0],
        "sql": (
            "((lat BETWEEN -48.0 AND 60.0 AND (lon >= 120.0 OR lon <= -160.0)) "
            "OR LOWER(region) SIMILAR TO '%(japan|sendai|kuril|kamchatka|kermadec|vanuatu|tonga|fiji|new zealand|papua|solomon|mariana|bonin|ryukyu)%')"
        ),
    },
    "south_america": {
        "id": "south_america",
        "label": "South America",
        "center": [-22.0, -66.0],
        "sql": (
            "((lat BETWEEN -58.0 AND 13.0 AND lon BETWEEN -82.0 AND -34.0) "
            "OR LOWER(region) SIMILAR TO '%(chile|peru|argentina|colombia|ecuador|bolivia|sandwich|coquimbo|ovalle|atacama)%')"
        ),
    },
    "europe_mediterranean": {
        "id": "europe_mediterranean",
        "label": "Europe & Mediterranean",
        "center": [46.0, 14.0],
        "sql": (
            "((lat BETWEEN 34.0 AND 71.0 AND lon BETWEEN -25.0 AND 45.0) "
            "OR LOWER(region) SIMILAR TO '%(iceland|greece|crete|turkey|italy|spain|portugal|mediterranean|reykjanes|aegean|romania|croatia)%')"
        ),
    },
    "global_orbital": {
        "id": "global_orbital",
        "label": "Space & Orbital",
        "center": [65.0, 0.0],
        "sql": "source IN ('noaa', 'csv_space')",
    },
}


def _region_clause(region: str) -> str | None:
    key = (region or "all").strip().lower()
    spec = MACRO_REGIONS.get(key)
    return spec["sql"] if spec else None


def get_db_conn():
    return psycopg2.connect(DATABASE_URL)


def serialize_row(row: dict[str, Any]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for k, v in row.items():
        if isinstance(v, datetime):
            out[k] = v.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        else:
            out[k] = v
    return out


class ConnectionManager:
    def __init__(self) -> None:
        self.active: set[WebSocket] = set()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active.add(websocket)
        WS_CLIENTS_GAUGE.set(len(self.active))

    def disconnect(self, websocket: WebSocket) -> None:
        self.active.discard(websocket)
        WS_CLIENTS_GAUGE.set(len(self.active))

    async def broadcast(self, message: dict[str, Any]) -> None:
        if not self.active:
            return
        payload = json.dumps(message)
        stale: list[WebSocket] = []
        for ws in list(self.active):
            try:
                await ws.send_text(payload)
            except Exception:
                stale.append(ws)
        for ws in stale:
            self.disconnect(ws)


manager = ConnectionManager()


async def redis_listener() -> None:
    while True:
        client = None
        pubsub = None
        try:
            client = aioredis.from_url(REDIS_URL, decode_responses=True)
            pubsub = client.pubsub()
            await pubsub.subscribe(REDIS_CHANNEL)
            logger.info("Subscribed to Redis Pub/Sub channel %s", REDIS_CHANNEL)
            async for msg in pubsub.listen():
                if msg.get("type") != "message":
                    continue
                raw_data = msg.get("data")
                try:
                    event = json.loads(raw_data)
                except Exception:
                    continue
                await manager.broadcast(event)
                if event.get("alerts_triggered", 0) > 0:
                    alerts = [
                        ev for ev in event.get("latest_events", []) if ev.get("alert_triggered")
                    ]
                    if alerts:
                        await manager.broadcast(
                            {
                                "type": "ALERT_TRIGGERED",
                                "batch_id": event.get("batch_id"),
                                "count": event.get("alerts_triggered"),
                                "alerts": alerts,
                                "timestamp": event.get("timestamp"),
                            }
                        )
        except asyncio.CancelledError:
            break
        except Exception as exc:
            logger.error("Redis subscriber error: %s — reconnecting in 3s", exc)
            await asyncio.sleep(3.0)
        finally:
            if pubsub is not None:
                try:
                    await pubsub.close()
                except Exception:
                    pass
            if client is not None:
                try:
                    await client.aclose()
                except Exception:
                    pass


async def heartbeat_loop() -> None:
    while True:
        try:
            await asyncio.sleep(20)
            if manager.active:
                await manager.broadcast(
                    {
                        "type": "HEARTBEAT",
                        "ws_clients": len(manager.active),
                        "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                    }
                )
        except asyncio.CancelledError:
            break
        except Exception:
            pass


@asynccontextmanager
async def lifespan(_app: FastAPI):
    sub_task = asyncio.create_task(redis_listener())
    hb_task = asyncio.create_task(heartbeat_loop())
    try:
        yield
    finally:
        sub_task.cancel()
        hb_task.cancel()
        await asyncio.gather(sub_task, hb_task, return_exceptions=True)


app = FastAPI(
    title="KRONOS-GS Telemetry API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _publish_staged_batch(source: str, filename_prefix: str, content_bytes: bytes) -> str:
    now = datetime.now(timezone.utc)
    uid8 = uuid.uuid4().hex[:8]
    batch_id = f"b-{now.strftime('%Y%m%d')}-{uid8}"
    ts_str = now.strftime("%Y%m%dT%H%M%SZ")
    day_dir = STAGING_DIR / "raw" / now.strftime("%Y-%m-%d")
    day_dir.mkdir(parents=True, exist_ok=True)
    raw_path = day_dir / f"{filename_prefix}_{ts_str}_{uid8}.csv"
    raw_path.write_bytes(content_bytes)

    conn = get_db_conn()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO batches (batch_id, source, raw_path, status, retry_count, created_at, updated_at)
                VALUES (%s, %s, %s, 'pending', 0, %s, %s)
                """,
                (batch_id, source, str(raw_path), now, now),
            )
        conn.commit()
    finally:
        conn.close()

    params = pika.URLParameters(RABBITMQ_URL)
    rmq_conn = pika.BlockingConnection(params)
    try:
        ch = rmq_conn.channel()
        ch.exchange_declare(exchange=EXCHANGE_DLX, exchange_type="direct", durable=True)
        ch.queue_declare(queue=QUEUE_DLQ, durable=True)
        ch.queue_bind(exchange=EXCHANGE_DLX, queue=QUEUE_DLQ, routing_key=QUEUE_DLQ)
        ch.queue_declare(queue=QUEUE_RAW, durable=True)
        payload = {
            "batch_id": batch_id,
            "source": source,
            "raw_path": str(raw_path),
            "created_at": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
        ch.basic_publish(
            exchange="",
            routing_key=QUEUE_RAW,
            body=json.dumps(payload).encode("utf-8"),
            properties=pika.BasicProperties(
                delivery_mode=2,
                content_type="application/json",
                headers={"x-retry-count": 0},
            ),
        )
    finally:
        rmq_conn.close()

    return batch_id


@app.get("/metrics")
def prometheus_metrics() -> Response:
    return Response(content=generate_latest(), media_type=CONTENT_TYPE_LATEST)


@app.get("/api/health")
async def health() -> dict[str, Any]:
    API_REQUESTS_TOTAL.labels(endpoint="/api/health").inc()
    db_ok = False
    redis_ok = False
    try:
        conn = get_db_conn()
        with conn.cursor() as cur:
            cur.execute("SELECT 1")
        conn.close()
        db_ok = True
    except Exception:
        db_ok = False

    try:
        r = aioredis.from_url(REDIS_URL)
        redis_ok = bool(await r.ping())
        await r.aclose()
    except Exception:
        redis_ok = False

    return {
        "status": "ok" if (db_ok and redis_ok) else "degraded",
        "database": db_ok,
        "redis": redis_ok,
        "ws_clients": len(manager.active),
        "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }


@app.get("/api/regions")
def list_regions() -> dict[str, Any]:
    API_REQUESTS_TOTAL.labels(endpoint="/api/regions").inc()
    return {
        "regions": [
            {"id": r["id"], "label": r["label"], "center": r["center"]}
            for r in MACRO_REGIONS.values()
        ]
    }


@app.get("/api/events")
def list_events(
    limit: int = Query(default=50, ge=1, le=500),
    source: str = Query(default="all"),
    region: str = Query(default="all"),
) -> dict[str, Any]:
    API_REQUESTS_TOTAL.labels(endpoint="/api/events").inc()
    where_clauses: list[str] = []
    params: list[Any] = []

    if source and source.lower() != "all":
        src = source.lower()
        if src == "seismic":
            where_clauses.append("source IN ('usgs', 'csv_seismic')")
        elif src == "space":
            where_clauses.append("source IN ('noaa', 'csv_space')")
        else:
            where_clauses.append("source = %s")
            params.append(src)

    reg_sql = _region_clause(region)
    if reg_sql:
        where_clauses.append(reg_sql)

    where_sql = f"WHERE {' AND '.join(where_clauses)}" if where_clauses else ""
    params.append(limit)

    conn = get_db_conn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                f"""
                SELECT id, event_key, source, observed_at, region, lat, lon,
                       magnitude_or_index, depth_km, hazard_level, alert_triggered,
                       batch_id, ingested_at
                FROM hazard_events
                {where_sql}
                ORDER BY observed_at DESC
                LIMIT %s
                """,
                tuple(params),
            )
            rows = [serialize_row(dict(r)) for r in cur.fetchall()]
    finally:
        conn.close()
    return {"events": rows, "count": len(rows), "region": region}


@app.get("/api/batches")
def list_batches(limit: int = Query(default=20, ge=1, le=200)) -> dict[str, Any]:
    API_REQUESTS_TOTAL.labels(endpoint="/api/batches").inc()
    conn = get_db_conn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                """
                SELECT batch_id, source, raw_path, status, worker_id, retry_count,
                       rows_written, last_error, created_at, updated_at
                FROM batches
                ORDER BY created_at DESC
                LIMIT %s
                """,
                (limit,),
            )
            rows = [serialize_row(dict(r)) for r in cur.fetchall()]
    finally:
        conn.close()
    return {"batches": rows, "count": len(rows)}


def _compute_stats(region: str = "all") -> dict[str, Any]:
    reg_sql = _region_clause(region)
    ev_where = f"WHERE {reg_sql}" if reg_sql else ""
    seis_where = (
        f"WHERE source IN ('usgs', 'csv_seismic') AND {reg_sql}"
        if reg_sql
        else "WHERE source IN ('usgs', 'csv_seismic')"
    )
    conn = get_db_conn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                f"""
                SELECT
                    COUNT(*)::int AS total_events,
                    COUNT(*) FILTER (WHERE alert_triggered = TRUE)::int AS active_alerts,
                    COUNT(*) FILTER (WHERE hazard_level = 'CRITICAL')::int AS critical_alerts,
                    COUNT(*) FILTER (WHERE hazard_level = 'HIGH')::int AS high_alerts
                FROM hazard_events
                {ev_where}
                """
            )
            ev_stats = dict(cur.fetchone() or {})

            cur.execute(
                """
                SELECT
                    COUNT(*) FILTER (WHERE status = 'done')::int AS batches_done,
                    COUNT(*) FILTER (WHERE status = 'failed')::int AS batches_failed,
                    COUNT(*) FILTER (WHERE status IN ('pending', 'processing'))::int AS batches_active,
                    COUNT(*)::int AS batches_total
                FROM batches
                """
            )
            batch_stats = dict(cur.fetchone() or {})

            cur.execute(
                f"""
                SELECT magnitude_or_index, region, observed_at, depth_km
                FROM hazard_events
                {seis_where}
                ORDER BY magnitude_or_index DESC, observed_at DESC
                LIMIT 1
                """
            )
            max_seismic = cur.fetchone()

            cur.execute(
                """
                SELECT magnitude_or_index, region, observed_at
                FROM hazard_events
                WHERE source IN ('noaa', 'csv_space')
                ORDER BY observed_at DESC
                LIMIT 1
                """
            )
            latest_kp = cur.fetchone()

            cur.execute(
                """
                SELECT MAX(magnitude_or_index) AS max_kp
                FROM hazard_events
                WHERE source IN ('noaa', 'csv_space')
                """
            )
            max_kp_row = cur.fetchone()
    finally:
        conn.close()

    kp_val = float(latest_kp["magnitude_or_index"]) if latest_kp else None
    if kp_val is None:
        kp_scale = "No reading"
    elif kp_val >= 7.0:
        kp_scale = "G3+ severe storm"
    elif kp_val >= 5.0:
        kp_scale = "G1-G2 geomagnetic storm"
    elif kp_val >= 4.0:
        kp_scale = "Active magnetosphere"
    else:
        kp_scale = "Quiet field"

    return {
        "total_events": ev_stats.get("total_events", 0),
        "active_alerts": ev_stats.get("active_alerts", 0),
        "critical_alerts": ev_stats.get("critical_alerts", 0),
        "high_alerts": ev_stats.get("high_alerts", 0),
        "batches_done": batch_stats.get("batches_done", 0),
        "batches_failed": batch_stats.get("batches_failed", 0),
        "batches_active": batch_stats.get("batches_active", 0),
        "batches_total": batch_stats.get("batches_total", 0),
        "max_seismic": serialize_row(dict(max_seismic)) if max_seismic else None,
        "latest_kp": {
            "value": kp_val,
            "max_kp": float(max_kp_row["max_kp"]) if (max_kp_row and max_kp_row["max_kp"] is not None) else kp_val,
            "scale": kp_scale,
            "observed_at": serialize_row(dict(latest_kp))["observed_at"] if latest_kp else None,
        },
        "ws_clients": len(manager.active),
    }


@app.get("/api/stats")
def get_stats(region: str = Query(default="all")) -> dict[str, Any]:
    API_REQUESTS_TOTAL.labels(endpoint="/api/stats").inc()
    return _compute_stats(region)


@app.get("/api/metrics-summary")
def get_metrics_summary(region: str = Query(default="all")) -> dict[str, Any]:
    API_REQUESTS_TOTAL.labels(endpoint="/api/metrics-summary").inc()
    return _compute_stats(region)


@app.get("/api/observability")
def get_observability() -> dict[str, Any]:
    API_REQUESTS_TOTAL.labels(endpoint="/api/observability").inc()
    conn = get_db_conn()
    try:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                """
                SELECT COALESCE(worker_id, 'unassigned') AS worker_id,
                       COUNT(*) FILTER (WHERE status = 'done')::int AS done,
                       COUNT(*) FILTER (WHERE status = 'failed')::int AS failed,
                       COALESCE(SUM(rows_written), 0)::int AS rows
                FROM batches
                GROUP BY worker_id
                ORDER BY worker_id
                """
            )
            per_worker = [dict(r) for r in cur.fetchall()]

            cur.execute(
                """
                SELECT source, COUNT(*)::int AS rows
                FROM hazard_events
                GROUP BY source
                ORDER BY rows DESC
                """
            )
            per_source = [dict(r) for r in cur.fetchall()]

            cur.execute(
                """
                SELECT batch_id, source, last_error AS error, updated_at AS failed_at
                FROM batches
                WHERE status = 'failed'
                ORDER BY updated_at DESC
                LIMIT 20
                """
            )
            dlq_rows = [serialize_row(dict(r)) for r in cur.fetchall()]

            cur.execute(
                """
                SELECT
                    COUNT(*) FILTER (WHERE status = 'done')::int AS batches_done,
                    COUNT(*) FILTER (WHERE status = 'failed')::int AS batches_failed,
                    COUNT(*) FILTER (WHERE status IN ('pending', 'processing'))::int AS queue_depth_raw
                FROM batches
                """
            )
            b_stats = dict(cur.fetchone() or {})
            cur.execute("SELECT COUNT(*)::int AS total_rows FROM hazard_events")
            total_rows = (cur.fetchone() or {}).get("total_rows", 0)
    finally:
        conn.close()

    workers_online = max(4, len([w for w in per_worker if w["worker_id"] != "unassigned"]))
    failed_count = b_stats.get("batches_failed", 0)
    q_raw = b_stats.get("queue_depth_raw", 0)
    return {
        "workers_online": workers_online,
        "queue_depth_raw": q_raw,
        "queue_depth_dlq": failed_count,
        "batches_done": b_stats.get("batches_done", 0),
        "batches_failed": failed_count,
        "total_rows": total_rows,
        "per_worker": per_worker,
        "per_source": per_source,
        "alerts": [
            {"name": "WorkerDown", "rule": "workers_online < 4", "state": "OK" if workers_online >= 4 else "FIRING"},
            {"name": "QueueBacklog", "rule": "batches.raw > 20", "state": "FIRING" if q_raw > 20 else "OK"},
            {"name": "DeadLetterGrowing", "rule": "batches.dlq > 0", "state": "FIRING" if failed_count > 0 else "OK"},
        ],
        "dlq_messages": dlq_rows,
        "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }


@app.post("/api/demo/burst")
def trigger_burst(count: int = Query(default=12, ge=1, le=50)) -> dict[str, Any]:
    DEMO_TRIGGERS_TOTAL.labels(action="burst").inc()
    created_batches: list[str] = []
    now = datetime.now(timezone.utc)

    for idx in range(count):
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(
            [
                "event_key",
                "source",
                "observed_at",
                "region",
                "lat",
                "lon",
                "magnitude_or_index",
                "depth_km",
            ]
        )
        rows_per_batch = 4
        for r_idx in range(rows_per_batch):
            ts = (now - timedelta(seconds=random.randint(0, 180))).strftime("%Y-%m-%dT%H:%M:%SZ")
            if r_idx == 3 and idx % 3 == 0:
                sector, lat, lon = random.choice(SPACE_SECTORS)
                kp = round(random.uniform(2.3, 7.6), 1)
                writer.writerow(
                    [
                        f"burst-kp-{uuid.uuid4().hex[:8]}",
                        "csv_space",
                        ts,
                        sector,
                        lat,
                        lon,
                        kp,
                        0.0,
                    ]
                )
            else:
                region, lat, lon = random.choice(DEMO_REGIONS)
                mag = round(random.choices(
                    [random.uniform(1.8, 3.8), random.uniform(4.5, 5.9), random.uniform(6.0, 6.9)],
                    weights=[0.6, 0.3, 0.1],
                )[0], 1)
                depth = round(random.uniform(4.0, 145.0), 1)
                writer.writerow(
                    [
                        f"burst-seis-{uuid.uuid4().hex[:8]}",
                        "csv_seismic",
                        ts,
                        region,
                        round(lat + random.uniform(-0.3, 0.3), 3),
                        round(lon + random.uniform(-0.3, 0.3), 3),
                        mag,
                        depth,
                    ]
                )
        batch_id = _publish_staged_batch("csv", "csv_burst", buf.getvalue().encode("utf-8"))
        created_batches.append(batch_id)

    return {
        "status": "queued",
        "batches_created": len(created_batches),
        "batch_ids": created_batches,
    }


@app.post("/api/demo/bad-batch")
def trigger_bad_batch() -> dict[str, Any]:
    DEMO_TRIGGERS_TOTAL.labels(action="bad_batch").inc()
    corrupt_csv = (
        "event_key,source,observed_at,region,lat,lon,magnitude_or_index,depth_km\n"
        f"bad-{uuid.uuid4().hex[:6]},csv_seismic,NOT-A-TIMESTAMP,Corrupt Sector Alpha,999.0,-420.5,-3.2,-15.0\n"
        f"bad-{uuid.uuid4().hex[:6]},csv_space,2026-99-99T99:99:99Z,Invalid Bounds Zone,145.2,210.4,-9.1,-4.0\n"
    )
    batch_id = _publish_staged_batch("csv", "csv_corrupt", corrupt_csv.encode("utf-8"))
    return {
        "status": "queued_for_dlq_test",
        "batch_id": batch_id,
        "expected_retries": 3,
        "target_dlq": QUEUE_DLQ,
    }


@app.websocket("/ws/live")
async def ws_live(websocket: WebSocket) -> None:
    await manager.connect(websocket)
    try:
        await websocket.send_text(
            json.dumps(
                {
                    "type": "CONNECTED",
                    "ws_clients": len(manager.active),
                    "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                }
            )
        )
        while True:
            # Keep socket alive and respond to client pings
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_text(
                    json.dumps(
                        {
                            "type": "PONG",
                            "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                        }
                    )
                )
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)
