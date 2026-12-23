CREATE TABLE IF NOT EXISTS batches (
    batch_id VARCHAR(64) PRIMARY KEY,
    source VARCHAR(32) NOT NULL,
    raw_path TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | processing | done | failed
    worker_id VARCHAR(64),
    retry_count INT NOT NULL DEFAULT 0,
    rows_written INT NOT NULL DEFAULT 0,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_batches_status ON batches(status);
CREATE INDEX IF NOT EXISTS idx_batches_created_at ON batches(created_at DESC);

CREATE TABLE IF NOT EXISTS hazard_events (
    id BIGSERIAL PRIMARY KEY,
    event_key VARCHAR(128) NOT NULL,
    source VARCHAR(32) NOT NULL,
    observed_at TIMESTAMPTZ NOT NULL,
    region VARCHAR(255) NOT NULL,
    lat DOUBLE PRECISION,
    lon DOUBLE PRECISION,
    magnitude_or_index DOUBLE PRECISION NOT NULL,
    depth_km DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    hazard_level VARCHAR(20) NOT NULL, -- LOW | MODERATE | HIGH | CRITICAL
    alert_triggered BOOLEAN NOT NULL DEFAULT FALSE,
    batch_id VARCHAR(64) REFERENCES batches(batch_id),
    ingested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_hazard_event UNIQUE (source, event_key, observed_at)
);

CREATE INDEX IF NOT EXISTS idx_hazard_events_observed ON hazard_events(observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_hazard_events_alert ON hazard_events(alert_triggered, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_hazard_events_source ON hazard_events(source, observed_at DESC);
