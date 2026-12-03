-- 0003：同步日志。每次 cmd/sync 写库时插入一行，结束时回填 finished_at / rows_written / error。
CREATE TABLE IF NOT EXISTS sync_log (
    id           BIGSERIAL PRIMARY KEY,
    started_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at  TIMESTAMPTZ,
    season       INT NOT NULL,
    source       TEXT NOT NULL,
    rows_written INT,
    error        TEXT
);

CREATE INDEX IF NOT EXISTS sync_log_started_idx ON sync_log (started_at DESC);
