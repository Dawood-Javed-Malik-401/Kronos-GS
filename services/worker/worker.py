import csv
import json
import logging
import os
import signal
import socket
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pika
import psycopg2
from psycopg2.extras import execute_values
import redis
from prometheus_client import Counter, Gauge, Histogram, start_http_server

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [worker] %(levelname)s %(message)s",
)
logger = logging.getLogger("kronos.worker")

DATABASE_URL = os.environ["DATABASE_URL"]
RABBITMQ_URL = os.environ["RABBITMQ_URL"]
REDIS_URL = os.getenv("REDIS_URL", "redis://redis:6379/0")
METRICS_PORT = int(os.getenv("METRICS_PORT", "8001"))
MAX_RETRIES = int(os.getenv("MAX_RETRIES", "3"))
WORKER_ID = os.getenv("WORKER_ID", socket.gethostname())

QUEUE_RAW = "batches.raw"
EXCHANGE_DLX = "batches.dlx"
QUEUE_DLQ = "batches.dlq"
REDIS_CHANNEL = "kronos:updates"

BATCHES_PROCESSED = Counter(
    "kronos_batches_processed_total",
    "Total number of raw telemetry batches successfully processed",
    ["source", "worker_id"],
)
BATCHES_FAILED = Counter(
    "kronos_batches_failed_total",
    "Total number of failed batch processing attempts",
    ["source", "worker_id"],
)
BATCH_PROCESSING_SECONDS = Histogram(
    "kronos_batch_processing_seconds",
    "Duration in seconds spent processing a single telemetry batch",
    ["worker_id"],
    buckets=[0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0],
)
ROWS_WRITTEN = Counter(
    "kronos_rows_written_total",
    "Total number of cleaned hazard_events rows upserted into PostgreSQL",
    ["source", "worker_id"],
)
WORKER_BUSY = Gauge(
    "kronos_worker_busy",
    "1 when worker is actively processing a batch, 0 when idle",
    ["worker_id"],
)


class BatchProcessingError(Exception):
    """Raised when a raw batch cannot be read, parsed, or validated."""


def parse_iso_utc(raw_value: str) -> datetime:
    if not raw_value or not isinstance(raw_value, str):
        raise BatchProcessingError(f"Invalid timestamp value: {raw_value!r}")
    cleaned = raw_value.strip()
    if cleaned.endswith("Z"):
        cleaned = cleaned[:-1] + "+00:00"
    if " " in cleaned and "T" not in cleaned:
        cleaned = cleaned.replace(" ", "T", 1)
    try:
        dt = datetime.fromisoformat(cleaned)
    except ValueError as exc:
        raise BatchProcessingError(f"Unparseable ISO-8601 timestamp: {raw_value!r}") from exc
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)
    return dt


def validate_bounds(
    lat: float | None,
    lon: float | None,
    magnitude_or_index: float,
    depth_km: float,
) -> None:
    if lat is not None and not (-90.0 <= lat <= 90.0):
        raise BatchProcessingError(f"Latitude out of bounds [-90, 90]: {lat}")
    if lon is not None and not (-180.0 <= lon <= 180.0):
        raise BatchProcessingError(f"Longitude out of bounds [-180, 180]: {lon}")
    if magnitude_or_index < 0.0:
        raise BatchProcessingError(f"Negative magnitude_or_index: {magnitude_or_index}")
    if depth_km < 0.0:
        raise BatchProcessingError(f"Negative depth_km: {depth_km}")


def classify_hazard(source: str, value: float) -> tuple[str, bool]:
    is_space = source in ("noaa", "csv_space")
    if is_space:
        if value >= 7.0:
            return "CRITICAL", True
        if value >= 5.0:
            return "HIGH", True
        if value >= 3.0:
            return "MODERATE", False
        return "LOW", False
    else:
        if value >= 6.0:
            return "CRITICAL", True
        if value >= 4.5:
            return "HIGH", True
        if value >= 2.5:
            return "MODERATE", False
        return "LOW", False


def normalize_region(region: Any) -> str:
    if region is None:
        return "Global / Orbital"
    text = str(region).strip()
    return text if text else "Global / Orbital"


def parse_usgs_geojson(raw_bytes: bytes, batch_id: str) -> list[dict[str, Any]]:
    try:
        data = json.loads(raw_bytes.decode("utf-8"))
    except Exception as exc:
        raise BatchProcessingError(f"Invalid USGS JSON: {exc}") from exc

    features = data.get("features")
    if not isinstance(features, list) or not features:
        raise BatchProcessingError("USGS GeoJSON contains no features")

    records: list[dict[str, Any]] = []
    for feat in features:
        props = feat.get("properties") or {}
        geom = feat.get("geometry") or {}
        coords = geom.get("coordinates") or []

        mag = props.get("mag")
        epoch_ms = props.get("time")
        event_id = feat.get("id")
        if mag is None or epoch_ms is None or not event_id:
            continue

        try:
            mag_val = float(mag)
            if mag_val < 0.0:
                # USGS occasionally emits micro-quake negative local magnitudes; clamp to 0.0
                mag_val = 0.0
            observed_at = datetime.fromtimestamp(float(epoch_ms) / 1000.0, tz=timezone.utc)
            lon = float(coords[0]) if len(coords) > 0 and coords[0] is not None else None
            lat = float(coords[1]) if len(coords) > 1 and coords[1] is not None else None
            depth_km = float(coords[2]) if len(coords) > 2 and coords[2] is not None else 0.0
            if depth_km < 0.0:
                depth_km = 0.0
        except (TypeError, ValueError) as exc:
            raise BatchProcessingError(f"Malformed USGS feature {event_id}: {exc}") from exc

        validate_bounds(lat, lon, mag_val, depth_km)
        hazard_level, alert_triggered = classify_hazard("usgs", mag_val)
        records.append(
            {
                "event_key": str(event_id),
                "source": "usgs",
                "observed_at": observed_at,
                "region": normalize_region(props.get("place")),
                "lat": lat,
                "lon": lon,
                "magnitude_or_index": round(mag_val, 2),
                "depth_km": round(depth_km, 2),
                "hazard_level": hazard_level,
                "alert_triggered": alert_triggered,
                "batch_id": batch_id,
            }
        )

    if not records:
        raise BatchProcessingError("USGS GeoJSON produced 0 valid records")
    return records


def parse_noaa_kp(raw_bytes: bytes, batch_id: str) -> list[dict[str, Any]]:
    try:
        data = json.loads(raw_bytes.decode("utf-8"))
    except Exception as exc:
        raise BatchProcessingError(f"Invalid NOAA JSON: {exc}") from exc

    if not isinstance(data, list) or len(data) < 2:
        raise BatchProcessingError("NOAA planetary K-index payload is empty or malformed")

    records: list[dict[str, Any]] = []
    # NOAA SWPC returns either [["time_tag", "Kp", ...], [...]] or list of dicts
    if isinstance(data[0], list):
        headers = [str(h).strip().lower() for h in data[0]]
        try:
            time_idx = headers.index("time_tag")
            kp_idx = headers.index("kp")
        except ValueError as exc:
            raise BatchProcessingError(f"Missing NOAA columns in header {headers}") from exc

        rows = data[1:]
        for row in rows:
            if not isinstance(row, list) or len(row) <= max(time_idx, kp_idx):
                continue
            time_raw = row[time_idx]
            kp_raw = row[kp_idx]
            if not time_raw or kp_raw in (None, ""):
                continue
            observed_at = parse_iso_utc(str(time_raw))
            try:
                kp_val = float(kp_raw)
            except ValueError as exc:
                raise BatchProcessingError(f"Invalid Kp value: {kp_raw!r}") from exc
            if kp_val > 9.0:
                kp_val = 9.0
            validate_bounds(None, None, kp_val, 0.0)
            hazard_level, alert_triggered = classify_hazard("noaa", kp_val)
            records.append(
                {
                    "event_key": f"noaa-kp-{observed_at.strftime('%Y%m%dT%H%M%SZ')}",
                    "source": "noaa",
                    "observed_at": observed_at,
                    "region": "Global Magnetosphere (NOAA SWPC)",
                    "lat": None,
                    "lon": None,
                    "magnitude_or_index": round(kp_val, 2),
                    "depth_km": 0.0,
                    "hazard_level": hazard_level,
                    "alert_triggered": alert_triggered,
                    "batch_id": batch_id,
                }
            )
    elif isinstance(data[0], dict):
        for item in data:
            time_raw = item.get("time_tag")
            kp_raw = item.get("Kp") if "Kp" in item else item.get("kp")
            if not time_raw or kp_raw in (None, ""):
                continue
            observed_at = parse_iso_utc(str(time_raw))
            kp_val = float(kp_raw)
            validate_bounds(None, None, kp_val, 0.0)
            hazard_level, alert_triggered = classify_hazard("noaa", kp_val)
            records.append(
                {
                    "event_key": f"noaa-kp-{observed_at.strftime('%Y%m%dT%H%M%SZ')}",
                    "source": "noaa",
                    "observed_at": observed_at,
                    "region": "Global Magnetosphere (NOAA SWPC)",
                    "lat": None,
                    "lon": None,
                    "magnitude_or_index": round(kp_val, 2),
                    "depth_km": 0.0,
                    "hazard_level": hazard_level,
                    "alert_triggered": alert_triggered,
                    "batch_id": batch_id,
                }
            )
    else:
        raise BatchProcessingError("Unsupported NOAA JSON structure")

    if not records:
        raise BatchProcessingError("NOAA payload produced 0 valid records")
    return records


def parse_csv_batch(raw_bytes: bytes, batch_id: str) -> list[dict[str, Any]]:
    try:
        text = raw_bytes.decode("utf-8-sig")
    except Exception as exc:
        raise BatchProcessingError(f"CSV file is not valid UTF-8: {exc}") from exc

    reader = csv.DictReader(text.splitlines())
    required = {
        "event_key",
        "source",
        "observed_at",
        "region",
        "lat",
        "lon",
        "magnitude_or_index",
        "depth_km",
    }
    if not reader.fieldnames or not required.issubset(set(reader.fieldnames)):
        raise BatchProcessingError(
            f"CSV missing required columns. Found: {reader.fieldnames}"
        )

    records: list[dict[str, Any]] = []
    for line_no, row in enumerate(reader, start=2):
        event_key = (row.get("event_key") or "").strip()
        row_source = (row.get("source") or "csv_seismic").strip().lower()
        if not event_key:
            raise BatchProcessingError(f"CSV line {line_no}: missing event_key")

        observed_at = parse_iso_utc(row.get("observed_at") or "")
        try:
            lat = float(row["lat"]) if row.get("lat") not in (None, "") else None
            lon = float(row["lon"]) if row.get("lon") not in (None, "") else None
            mag_or_idx = float(row["magnitude_or_index"])
            depth_km = float(row["depth_km"]) if row.get("depth_km") not in (None, "") else 0.0
        except (TypeError, ValueError) as exc:
            raise BatchProcessingError(f"CSV line {line_no}: numeric parse error: {exc}") from exc

        validate_bounds(lat, lon, mag_or_idx, depth_km)
        hazard_level, alert_triggered = classify_hazard(row_source, mag_or_idx)
        records.append(
            {
                "event_key": event_key,
                "source": row_source,
                "observed_at": observed_at,
                "region": normalize_region(row.get("region")),
                "lat": lat,
                "lon": lon,
                "magnitude_or_index": round(mag_or_idx, 2),
                "depth_km": round(depth_km, 2),
                "hazard_level": hazard_level,
                "alert_triggered": alert_triggered,
                "batch_id": batch_id,
            }
        )

    if not records:
        raise BatchProcessingError("CSV batch contains 0 rows")
    return records


def deduplicate_records(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    deduped: dict[tuple[str, str, datetime], dict[str, Any]] = {}
    for rec in records:
        key = (rec["source"], rec["event_key"], rec["observed_at"])
        deduped[key] = rec
    return list(deduped.values())


def load_and_transform(source: str, raw_path_str: str, batch_id: str) -> list[dict[str, Any]]:
    raw_path = Path(raw_path_str)
    if not raw_path.exists() or not raw_path.is_file():
        raise BatchProcessingError(f"Raw file missing in staging: {raw_path_str}")
    raw_bytes = raw_path.read_bytes()
    if not raw_bytes:
        raise BatchProcessingError(f"Raw file is empty: {raw_path_str}")

    if source == "usgs":
        records = parse_usgs_geojson(raw_bytes, batch_id)
    elif source == "noaa":
        records = parse_noaa_kp(raw_bytes, batch_id)
    elif source in ("csv", "csv_seismic", "csv_space") or raw_path.suffix.lower() == ".csv":
        records = parse_csv_batch(raw_bytes, batch_id)
    else:
        raise BatchProcessingError(f"Unknown telemetry source: {source}")

    return deduplicate_records(records)


def serialize_event_for_ws(rec: dict[str, Any]) -> dict[str, Any]:
    return {
        "event_key": rec["event_key"],
        "source": rec["source"],
        "observed_at": rec["observed_at"].strftime("%Y-%m-%dT%H:%M:%SZ"),
        "region": rec["region"],
        "lat": rec["lat"],
        "lon": rec["lon"],
        "magnitude_or_index": rec["magnitude_or_index"],
        "depth_km": rec["depth_km"],
        "hazard_level": rec["hazard_level"],
        "alert_triggered": rec["alert_triggered"],
        "batch_id": rec["batch_id"],
    }


class KronosWorker:
    def __init__(self) -> None:
        self.db_conn = self._connect_db()
        self.redis_client = redis.Redis.from_url(REDIS_URL, decode_responses=True)
        self.running = True
        WORKER_BUSY.labels(worker_id=WORKER_ID).set(0)

    def _connect_db(self):
        conn = psycopg2.connect(DATABASE_URL)
        conn.autocommit = False
        return conn

    def _ensure_db(self):
        if self.db_conn.closed:
            self.db_conn = self._connect_db()
            return
        try:
            with self.db_conn.cursor() as cur:
                cur.execute("SELECT 1")
            self.db_conn.commit()
        except Exception:
            try:
                self.db_conn.close()
            except Exception:
                pass
            self.db_conn = self._connect_db()

    def _mark_processing(self, batch_id: str) -> None:
        self._ensure_db()
        with self.db_conn.cursor() as cur:
            cur.execute(
                """
                UPDATE batches
                SET status = 'processing', worker_id = %s, updated_at = NOW()
                WHERE batch_id = %s
                """,
                (WORKER_ID, batch_id),
            )
        self.db_conn.commit()

    def _commit_batch(self, batch_id: str, records: list[dict[str, Any]]) -> None:
        self._ensure_db()
        values = [
            (
                r["event_key"],
                r["source"],
                r["observed_at"],
                r["region"],
                r["lat"],
                r["lon"],
                r["magnitude_or_index"],
                r["depth_km"],
                r["hazard_level"],
                r["alert_triggered"],
                r["batch_id"],
            )
            for r in records
        ]
        try:
            with self.db_conn.cursor() as cur:
                execute_values(
                    cur,
                    """
                    INSERT INTO hazard_events (
                        event_key, source, observed_at, region, lat, lon,
                        magnitude_or_index, depth_km, hazard_level, alert_triggered, batch_id
                    ) VALUES %s
                    ON CONFLICT (source, event_key, observed_at)
                    DO UPDATE SET
                        region = EXCLUDED.region,
                        lat = EXCLUDED.lat,
                        lon = EXCLUDED.lon,
                        magnitude_or_index = EXCLUDED.magnitude_or_index,
                        depth_km = EXCLUDED.depth_km,
                        hazard_level = EXCLUDED.hazard_level,
                        alert_triggered = EXCLUDED.alert_triggered,
                        batch_id = EXCLUDED.batch_id,
                        ingested_at = NOW()
                    """,
                    values,
                )
                cur.execute(
                    """
                    UPDATE batches
                    SET status = 'done',
                        worker_id = %s,
                        rows_written = %s,
                        last_error = NULL,
                        updated_at = NOW()
                    WHERE batch_id = %s
                    """,
                    (WORKER_ID, len(records), batch_id),
                )
            self.db_conn.commit()
        except Exception:
            self.db_conn.rollback()
            raise

    def _update_failure(self, batch_id: str, retry_count: int, error_msg: str, final: bool) -> None:
        self._ensure_db()
        status = "failed" if final else "pending"
        with self.db_conn.cursor() as cur:
            cur.execute(
                """
                UPDATE batches
                SET status = %s,
                    worker_id = %s,
                    retry_count = %s,
                    last_error = %s,
                    updated_at = NOW()
                WHERE batch_id = %s
                """,
                (status, WORKER_ID, retry_count, error_msg[:1000], batch_id),
            )
        self.db_conn.commit()

    def _publish_redis(self, payload: dict[str, Any]) -> None:
        try:
            self.redis_client.publish(REDIS_CHANNEL, json.dumps(payload))
        except Exception as exc:
            logger.warning("Failed to publish Redis update: %s", exc)

    def handle_message(self, channel, method, properties, body: bytes) -> None:
        started = time.perf_counter()
        WORKER_BUSY.labels(worker_id=WORKER_ID).set(1)
        headers = (properties.headers or {}) if properties else {}
        retry_count = int(headers.get("x-retry-count", 0))

        batch_id = "unknown"
        source = "unknown"
        raw_path = ""
        try:
            msg = json.loads(body.decode("utf-8"))
            batch_id = str(msg["batch_id"])
            source = str(msg["source"])
            raw_path = str(msg["raw_path"])

            self._mark_processing(batch_id)
            records = load_and_transform(source, raw_path, batch_id)
            self._commit_batch(batch_id, records)

            elapsed = time.perf_counter() - started
            BATCH_PROCESSING_SECONDS.labels(worker_id=WORKER_ID).observe(elapsed)
            BATCHES_PROCESSED.labels(source=source, worker_id=WORKER_ID).inc()
            ROWS_WRITTEN.labels(source=source, worker_id=WORKER_ID).inc(len(records))

            sorted_records = sorted(records, key=lambda r: r["observed_at"], reverse=True)
            alerts_count = sum(1 for r in records if r["alert_triggered"])
            self._publish_redis(
                {
                    "type": "BATCH_PROCESSED",
                    "batch_id": batch_id,
                    "source": source,
                    "worker_id": WORKER_ID,
                    "rows_written": len(records),
                    "alerts_triggered": alerts_count,
                    "latest_events": [serialize_event_for_ws(r) for r in sorted_records[:5]],
                    "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                }
            )

            # Manual ack strictly after DB commit
            channel.basic_ack(delivery_tag=method.delivery_tag)
            logger.info(
                "Processed batch %s (source=%s, rows=%d, alerts=%d, %.3fs)",
                batch_id,
                source,
                len(records),
                alerts_count,
                elapsed,
            )
        except Exception as exc:
            elapsed = time.perf_counter() - started
            BATCH_PROCESSING_SECONDS.labels(worker_id=WORKER_ID).observe(elapsed)
            BATCHES_FAILED.labels(source=source, worker_id=WORKER_ID).inc()
            next_attempt = retry_count + 1
            error_text = str(exc)

            if next_attempt < MAX_RETRIES:
                logger.warning(
                    "Batch %s failed (attempt %d/%d): %s — requeuing",
                    batch_id,
                    next_attempt,
                    MAX_RETRIES,
                    error_text,
                )
                try:
                    self._update_failure(batch_id, next_attempt, error_text, final=False)
                except Exception as db_exc:
                    logger.error("Failed updating retry_count in DB: %s", db_exc)
                time.sleep(1.0)
                channel.basic_publish(
                    exchange="",
                    routing_key=QUEUE_RAW,
                    body=body,
                    properties=pika.BasicProperties(
                        delivery_mode=2,
                        content_type="application/json",
                        headers={"x-retry-count": next_attempt},
                    ),
                )
                channel.basic_ack(delivery_tag=method.delivery_tag)
            else:
                logger.error(
                    "Batch %s exhausted %d retries: %s — routing to %s",
                    batch_id,
                    MAX_RETRIES,
                    error_text,
                    QUEUE_DLQ,
                )
                try:
                    self._update_failure(batch_id, MAX_RETRIES, error_text, final=True)
                except Exception as db_exc:
                    logger.error("Failed marking batch failed in DB: %s", db_exc)

                dlq_payload = {
                    "batch_id": batch_id,
                    "source": source,
                    "raw_path": raw_path,
                    "worker_id": WORKER_ID,
                    "retries": MAX_RETRIES,
                    "error": error_text,
                    "failed_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                }
                channel.basic_publish(
                    exchange=EXCHANGE_DLX,
                    routing_key=QUEUE_DLQ,
                    body=json.dumps(dlq_payload).encode("utf-8"),
                    properties=pika.BasicProperties(
                        delivery_mode=2,
                        content_type="application/json",
                        headers={"x-retry-count": MAX_RETRIES, "x-error": error_text[:250]},
                    ),
                )
                self._publish_redis(
                    {
                        "type": "BATCH_FAILED",
                        "batch_id": batch_id,
                        "source": source,
                        "worker_id": WORKER_ID,
                        "error": error_text,
                        "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                    }
                )
                channel.basic_ack(delivery_tag=method.delivery_tag)
        finally:
            WORKER_BUSY.labels(worker_id=WORKER_ID).set(0)

    def run(self) -> None:
        start_http_server(METRICS_PORT)
        logger.info("Worker %s metrics server listening on :%d", WORKER_ID, METRICS_PORT)

        while self.running:
            connection = None
            try:
                params = pika.URLParameters(RABBITMQ_URL)
                params.heartbeat = 30
                params.blocked_connection_timeout = 30
                connection = pika.BlockingConnection(params)
                channel = connection.channel()
                channel.exchange_declare(exchange=EXCHANGE_DLX, exchange_type="direct", durable=True)
                channel.queue_declare(queue=QUEUE_DLQ, durable=True)
                channel.queue_bind(exchange=EXCHANGE_DLX, queue=QUEUE_DLQ, routing_key=QUEUE_DLQ)
                channel.queue_declare(queue=QUEUE_RAW, durable=True)
                channel.basic_qos(prefetch_count=1)
                channel.basic_consume(
                    queue=QUEUE_RAW,
                    on_message_callback=self.handle_message,
                    auto_ack=False,
                )
                logger.info("Worker %s consuming from %s (prefetch=1)", WORKER_ID, QUEUE_RAW)
                channel.start_consuming()
            except KeyboardInterrupt:
                self.running = False
                break
            except Exception as exc:
                logger.error("RabbitMQ connection error: %s — reconnecting in 3s", exc)
                time.sleep(3.0)
            finally:
                if connection and connection.is_open:
                    try:
                        connection.close()
                    except Exception:
                        pass


def main() -> None:
    worker = KronosWorker()

    def _shutdown(signum, _frame):
        logger.info("Worker %s received signal %s; shutting down", WORKER_ID, signum)
        worker.running = False
        sys.exit(0)

    signal.signal(signal.SIGTERM, _shutdown)
    signal.signal(signal.SIGINT, _shutdown)
    worker.run()


if __name__ == "__main__":
    main()
