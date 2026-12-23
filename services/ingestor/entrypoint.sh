#!/bin/bash
set -euo pipefail

# Persist container environment safely for cron jobs
export -p > /app/cron.env

echo "[kronos-ingestor] Running initial ingestion cycle on boot..."
/usr/local/bin/python /app/ingestor.py || echo "[kronos-ingestor] Initial run encountered an error; cron will retry."

echo "[kronos-ingestor] Starting cron daemon (schedule: */5 * * * *)..."
exec cron -f
