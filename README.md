# KRONOS-GS — Geophysical & Space Telemetry Pipeline

AUTHORS: MUHAMMAD ABDULLAH HANIF 2025-AI-421,  
         DAWOOD JAVED MALIK 2025-AI-401

Event-driven, fault-tolerant data engineering pipeline that ingests live global seismic events (USGS), solar/space weather telemetry (NOAA SWPC), and drop-in local CSV hazard bulletins, preserves raw payloads in staging, transforms batches across scaled RabbitMQ workers, commits deduplicated records idempotently to PostgreSQL, broadcasts real-time updates via Redis Pub/Sub and WebSockets, and exposes full observability in Prometheus and auto-provisioned Grafana.

## Quick Start (Single Command)

```bash
docker compose up -d --build --scale worker=4
```

All services, PostgreSQL migrations, RabbitMQ queues/DLX/DLQ, Prometheus DNS discovery, and Grafana dashboards/alerts auto-provision on startup with zero manual setup.

### Access Points

| Console | URL | Credentials |
| :--- | :--- | :--- |
| **KRONOS-GS Telemetry UI** | http://localhost:8080 | None |
| **Grafana (Pipeline Health)** | http://localhost:3000 | Anonymous Viewer (`admin` / `kronos_admin`) |
| **RabbitMQ Management** | http://localhost:15672 | `kronos` / `kronos_secret` |
| **Prometheus** | http://localhost:9090 | None |
| **Pushgateway** | http://localhost:9091 | None |
| **FastAPI Docs** | http://localhost:8000/docs | None |

## Viva Demonstration Runbook

### 1. Scaling (Competing Consumers + Auto-Discovery)
```bash
docker compose up -d --scale worker=4
```
Open Grafana (`http://localhost:3000`) to confirm **Workers Online = 4** via Prometheus DNS discovery (`worker:8001`). Click **Burst 12 batches** in the KRONOS-GS UI (or run `curl -X POST "http://localhost:8000/api/demo/burst?count=12"`) and observe all 4 workers draining `batches.raw` in parallel.

### 2. Fault Tolerance (Kill Worker Mid-Batch)
Trigger a burst and immediately kill a worker container:
```bash
curl -X POST "http://localhost:8000/api/demo/burst?count=12"
docker kill kronos-gs-worker-2
```
Unacknowledged deliveries are automatically requeued by RabbitMQ to healthy workers with zero lost records, raw files remain intact in `/staging`, and Docker's `restart: always` policy recovers the worker container.

### 3. Idempotency (Zero Duplicates on Replay)
Reprocessing an existing batch executes `INSERT INTO hazard_events ... ON CONFLICT (source, event_key, observed_at) DO UPDATE`, keeping total row count invariant. You can also drop `sample_data/valid_seismic_burst.csv` into `./inbox/` twice to verify zero duplicate rows.

### 4. Dead-Letter Queue (3-Retry Policy)
Click **Inject bad batch** in the UI or run:
```bash
curl -X POST "http://localhost:8000/api/demo/bad-batch"
```
(Or copy `sample_data/corrupt_bad_batch.csv` into `./inbox/`.) The worker attempts 3 times with backoff, marks `batches.status = 'failed'`, routes the message to `batches.dlx` -> `batches.dlq`, and triggers the Grafana `DeadLetterGrowing` alert.

### 5. Decoupling
Pause workers (`docker compose stop worker`) while ingestion continues writing raw payloads to `/staging` and queuing messages in RabbitMQ; the UI remains online and responsive. Resume with `docker compose up -d --scale worker=4` to drain the backlog.


