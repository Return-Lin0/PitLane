-- 0005：赛道历届分站冠军（宽表，不依赖 races/results）
-- 用于赛道详情页「历届冠军」，2000 年至今。
CREATE TABLE IF NOT EXISTS race_history (
    circuit_id            TEXT NOT NULL,
    season                INTEGER NOT NULL,
    round                 INTEGER NOT NULL,
    race_name             TEXT NOT NULL,
    race_date             DATE NOT NULL,
    winner_driver_id      TEXT,
    winner_name           TEXT,
    winner_constructor_id TEXT,
    winner_team           TEXT,
    pole_name             TEXT,
    fastest_lap_name      TEXT,
    PRIMARY KEY (circuit_id, season, round)
);

CREATE INDEX IF NOT EXISTS idx_race_history_circuit ON race_history(circuit_id, season DESC);
