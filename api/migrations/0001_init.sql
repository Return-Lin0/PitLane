-- F1 数据站初始化表结构（PostgreSQL 16+）
-- 时间统一 timestamptz 存 UTC

CREATE TABLE IF NOT EXISTS seasons (
    year INTEGER PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS circuits (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    locality   TEXT,
    country    TEXT,
    lat        DOUBLE PRECISION,
    lng        DOUBLE PRECISION,
    timezone   TEXT,
    length_km  DOUBLE PRECISION,
    corners    INTEGER,
    url        TEXT
);

CREATE TABLE IF NOT EXISTS constructors (
    id          TEXT PRIMARY KEY,
    name        TEXT NOT NULL,
    nationality TEXT,
    url         TEXT
);

CREATE TABLE IF NOT EXISTS drivers (
    id          TEXT PRIMARY KEY,
    code        TEXT,
    first_name  TEXT NOT NULL,
    last_name   TEXT NOT NULL,
    number      INTEGER,
    nationality TEXT,
    dob         DATE,
    url         TEXT
);

CREATE TABLE IF NOT EXISTS races (
    id         SERIAL PRIMARY KEY,
    season     INTEGER NOT NULL REFERENCES seasons(year) ON DELETE CASCADE,
    round      INTEGER NOT NULL,
    name       TEXT NOT NULL,
    circuit_id TEXT REFERENCES circuits(id),
    date       DATE NOT NULL,
    time       TIMESTAMPTZ,
    url        TEXT,
    UNIQUE (season, round)
);

CREATE TABLE IF NOT EXISTS sessions (
    id        BIGSERIAL PRIMARY KEY,
    race_id   INTEGER NOT NULL REFERENCES races(id) ON DELETE CASCADE,
    kind      TEXT NOT NULL, -- fp1 | fp2 | fp3 | sprint_qualifying | sprint | qualifying | race
    starts_at TIMESTAMPTZ NOT NULL,
    status    TEXT NOT NULL DEFAULT 'scheduled', -- scheduled | live | finished
    UNIQUE (race_id, kind)
);

CREATE TABLE IF NOT EXISTS results (
    id             BIGSERIAL PRIMARY KEY,
    race_id        INTEGER NOT NULL REFERENCES races(id) ON DELETE CASCADE,
    session_kind   TEXT NOT NULL DEFAULT 'race',
    driver_id      TEXT REFERENCES drivers(id),
    constructor_id TEXT REFERENCES constructors(id),
    position       INTEGER,
    grid           INTEGER,
    laps           INTEGER,
    status         TEXT,
    points         NUMERIC(5,1) NOT NULL DEFAULT 0,
    fastest_lap    BOOLEAN NOT NULL DEFAULT FALSE,
    time_ms        BIGINT,
    UNIQUE (race_id, session_kind, driver_id)
);

CREATE TABLE IF NOT EXISTS driver_standings (
    season         INTEGER NOT NULL,
    round          INTEGER NOT NULL,
    driver_id      TEXT NOT NULL REFERENCES drivers(id),
    constructor_id TEXT REFERENCES constructors(id),
    position       INTEGER,
    points         NUMERIC(6,1) NOT NULL DEFAULT 0,
    wins           INTEGER NOT NULL DEFAULT 0,
    podiums        INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (season, round, driver_id)
);

CREATE TABLE IF NOT EXISTS constructor_standings (
    season         INTEGER NOT NULL,
    round          INTEGER NOT NULL,
    constructor_id TEXT NOT NULL REFERENCES constructors(id),
    position       INTEGER,
    points         NUMERIC(6,1) NOT NULL DEFAULT 0,
    wins           INTEGER NOT NULL DEFAULT 0,
    podiums        INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (season, round, constructor_id)
);

CREATE INDEX IF NOT EXISTS idx_races_season ON races(season, round);
CREATE INDEX IF NOT EXISTS idx_sessions_race ON sessions(race_id, starts_at);
CREATE INDEX IF NOT EXISTS idx_results_race ON results(race_id, session_kind, position);
CREATE INDEX IF NOT EXISTS idx_driver_standings_season ON driver_standings(season, round);
CREATE INDEX IF NOT EXISTS idx_constructor_standings_season ON constructor_standings(season, round);

-- 可选：近三年赛季占位
INSERT INTO seasons (year) VALUES (2024), (2025), (2026) ON CONFLICT DO NOTHING;
