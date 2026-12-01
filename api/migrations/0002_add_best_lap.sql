-- 0002：成绩表补充最快圈时间（毫秒），正赛/冲刺的总时间沿用已有的 time_ms。
ALTER TABLE results ADD COLUMN IF NOT EXISTS best_lap_ms BIGINT;
