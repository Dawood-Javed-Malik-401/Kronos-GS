import json
import logging
import os
import shutil
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

import pika
import psycopg2
import requests
from prometheus_client import CollectorRegistry, Gauge, push_to_gateway

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [ingestor] %(levelname)s %(message)s",
)
logger = logging.getLogger("kronos.ingestor")

DATABASE_URL = os.environ["DATABASE_URL"]
RABBITMQ_URL = os.environ["RABBITMQ_URL"]
PUSHGATEWAY_URL = os.getenv("PUSHGATEWAY_URL", "http://pushgateway:9091")
USGS_FEED_URL = os.getenv(
    "USGS_FEED_URL",
    "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson",
)
USGS_FALLBACK_URL = os.getenv(
    "USGS_FALLBACK_URL",
    "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson",
)
NOAA_KP_URL = os.getenv(
    "NOAA_KP_URL",
    "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json",
)
STAGING_DIR = Path(os.getenv("STAGING_DIR", "/staging"))
INBOX_DIR = Path(os.getenv("INBOX_DIR", "/inbox"))

QUEUE_RAW = "batches.raw"
EXCHANGE_DLX = "batches.dlx"
QUEUE_DLQ = "batches.dlq"


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def make_batch_id(now: datetime) -> tuple[str, str]:
    short_uid = uuid.uuid4().hex[:8]
    return f"b-{now.strftime('%Y%m%d')}-{short_uid}", short_uid


def raw_day_dir(now: datetime) -> Path:
    path = STAGING_DIR / "raw" / now.strftime("%Y-%m-%d")
    path.mkdir(parents=True, exist_ok=True)
    return path


def setup_rabbit_channel() -> tuple[pika.BlockingConnection, pika.adapters.blocking_connection.BlockingChannel]:
    params = pika.URLParameters(RABBITMQ_URL)
    params.heartbeat = 30
    connection = pika.BlockingConnection(params)
    channel = connection.channel()
    channel.exchange_declare(exchange=EXCHANGE_DLX, exchange_type="direct", durable=True)
    channel.queue_declare(queue=QUEUE_DLQ, durable=True)
    channel.queue_bind(exchange=EXCHANGE_DLX, queue=QUEUE_DLQ, routing_key=QUEUE_DLQ)
    channel.queue_declare(queue=QUEUE_RAW, durable=True)
    return connection, channel


def register_and_publish(
    db_conn,
    rmq_channel,
    batch_id: str,
    source: str,
    raw_path: Path,
    created_at: datetime,
) -> None:
    iso_created = created_at.strftime("%Y-%m-%dT%H:%M:%SZ")
    with db_conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO batches (batch_id, source, raw_path, status, retry_count, created_at, updated_at)
            VALUES (%s, %s, %s, 'pending', 0, %s, %s)
            ON CONFLICT (batch_id) DO NOTHING
            """,
            (batch_id, source, str(raw_path), created_at, created_at),
        )
    db_conn.commit()

    payload = {
        "batch_id": batch_id,
        "source": source,
        "raw_path": str(raw_path),
        "created_at": iso_created,
    }
    rmq_channel.basic_publish(
        exchange="",
        routing_key=QUEUE_RAW,
        body=json.dumps(payload).encode("utf-8"),
        properties=pika.BasicProperties(
            delivery_mode=2,
            content_type="application/json",
            headers={"x-retry-count": 0},
        ),
    )
    logger.info("Queued batch %s (source=%s, raw_path=%s)", batch_id, source, raw_path)


def fetch_usgs(session: requests.Session) -> bytes | None:
    try:
        resp = session.get(USGS_FEED_URL, timeout=20)
        resp.raise_for_status()
        raw_bytes = resp.content
        parsed = json.loads(raw_bytes.decode("utf-8"))
        if not parsed.get("features"):
            logger.info("USGS hourly feed returned 0 features; falling back to all_day feed")
            fallback = session.get(USGS_FALLBACK_URL, timeout=20)
            fallback.raise_for_status()
            return fallback.content
        return raw_bytes
    except Exception as exc:
        logger.error("Failed to fetch USGS feed: %s", exc)
        return None


def fetch_noaa(session: requests.Session) -> bytes | None:
    try:
        resp = session.get(NOAA_KP_URL, timeout=20)
        resp.raise_for_status()
        return resp.content
    except Exception as exc:
        logger.error("Failed to fetch NOAA SWPC feed: %s", exc)
        return None


def ingest_inbox_csvs(db_conn, rmq_channel) -> int:
    if not INBOX_DIR.exists():
        return 0
    processed_dir = INBOX_DIR / ".processed"
    processed_dir.mkdir(parents=True, exist_ok=True)
    count = 0
    for csv_file in sorted(INBOX_DIR.glob("*.csv")):
        if not csv_file.is_file():
            continue
        now = utc_now()
        batch_id, uid8 = make_batch_id(now)
        ts_str = now.strftime("%Y%m%dT%H%M%SZ")
        dest_path = raw_day_dir(now) / f"csv_{ts_str}_{uid8}.csv"
        shutil.copy2(csv_file, dest_path)
        register_and_publish(db_conn, rmq_channel, batch_id, "csv", dest_path, now)
        archived_name = f"{ts_str}_{csv_file.name}"
        shutil.move(str(csv_file), str(processed_dir / archived_name))
        count += 1
    return count


def push_metrics(batches_created: int, duration_seconds: float) -> None:
    registry = CollectorRegistry()
    g_batches = Gauge(
        "kronos_ingestor_batches_created_total",
        "Number of raw batches staged and published in the latest ingestor run",
        registry=registry,
    )
    g_last_run = Gauge(
        "kronos_ingestor_last_run_timestamp",
        "Unix timestamp of the most recent completed ingestor cycle",
        registry=registry,
    )
    g_duration = Gauge(
        "kronos_ingestor_run_duration_seconds",
        "Wall-clock duration of the most recent ingestor run in seconds",
        registry=registry,
    )
    g_batches.set(batches_created)
    g_last_run.set(time.time())
    g_duration.set(duration_seconds)

    try:
        push_to_gateway(PUSHGATEWAY_URL, job="kronos_ingestor", registry=registry)
        logger.info(
            "Pushed ingestor metrics to %s (batches=%d, duration=%.2fs)",
            PUSHGATEWAY_URL,
            batches_created,
            duration_seconds,
        )
    except Exception as exc:
        logger.warning("Failed to push metrics to Pushgateway: %s", exc)


def run_once() -> None:
    started = time.perf_counter()
    batches_created = 0
    session = requests.Session()
    session.headers.update({"User-Agent": "KRONOS-GS-Ingestor/1.0"})

    db_conn = psycopg2.connect(DATABASE_URL)
    rmq_conn, rmq_channel = setup_rabbit_channel()

    try:
        usgs_bytes = fetch_usgs(session)
        if usgs_bytes:
            now = utc_now()
            batch_id, uid8 = make_batch_id(now)
            ts_str = now.strftime("%Y%m%dT%H%M%SZ")
            raw_path = raw_day_dir(now) / f"usgs_{ts_str}_{uid8}.json"
            raw_path.write_bytes(usgs_bytes)
            register_and_publish(db_conn, rmq_channel, batch_id, "usgs", raw_path, now)
            batches_created += 1

        noaa_bytes = fetch_noaa(session)
        if noaa_bytes:
            now = utc_now()
            batch_id, uid8 = make_batch_id(now)
            ts_str = now.strftime("%Y%m%dT%H%M%SZ")
            raw_path = raw_day_dir(now) / f"noaa_{ts_str}_{uid8}.json"
            raw_path.write_bytes(noaa_bytes)
            register_and_publish(db_conn, rmq_channel, batch_id, "noaa", raw_path, now)
            batches_created += 1

        batches_created += ingest_inbox_csvs(db_conn, rmq_channel)
    finally:
        rmq_conn.close()
        db_conn.close()

    duration = time.perf_counter() - started
    push_metrics(batches_created, duration)
    logger.info("Ingestion cycle finished: %d batch(es) queued in %.2fs", batches_created, duration)


if __name__ == "__main__":
    run_once()
