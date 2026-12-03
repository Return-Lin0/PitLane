-- 赛道时区（IANA 名称），用于节次时间的当地时区展示
ALTER TABLE circuits ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT '';

UPDATE circuits SET timezone = 'Australia/Melbourne' WHERE id = 'albert_park';
UPDATE circuits SET timezone = 'America/Chicago'     WHERE id = 'americas';
UPDATE circuits SET timezone = 'Asia/Baku'           WHERE id = 'baku';
UPDATE circuits SET timezone = 'Europe/Madrid'       WHERE id = 'catalunya';
UPDATE circuits SET timezone = 'Europe/Budapest'     WHERE id = 'hungaroring';
UPDATE circuits SET timezone = 'America/Sao_Paulo'   WHERE id = 'interlagos';
UPDATE circuits SET timezone = 'Asia/Qatar'          WHERE id = 'losail';
UPDATE circuits SET timezone = 'Europe/Madrid'       WHERE id = 'madring';
UPDATE circuits SET timezone = 'Asia/Singapore'      WHERE id = 'marina_bay';
UPDATE circuits SET timezone = 'America/New_York'    WHERE id = 'miami';
UPDATE circuits SET timezone = 'Europe/Monaco'       WHERE id = 'monaco';
UPDATE circuits SET timezone = 'Europe/Rome'         WHERE id = 'monza';
UPDATE circuits SET timezone = 'Europe/Vienna'       WHERE id = 'red_bull_ring';
UPDATE circuits SET timezone = 'America/Mexico_City' WHERE id = 'rodriguez';
UPDATE circuits SET timezone = 'Asia/Kuala_Lumpur'   WHERE id = 'sepang';
UPDATE circuits SET timezone = 'Asia/Shanghai'       WHERE id = 'shanghai';
UPDATE circuits SET timezone = 'Europe/London'       WHERE id = 'silverstone';
UPDATE circuits SET timezone = 'Europe/Brussels'     WHERE id = 'spa';
UPDATE circuits SET timezone = 'Asia/Tokyo'          WHERE id = 'suzuka';
UPDATE circuits SET timezone = 'America/Los_Angeles' WHERE id = 'vegas';
UPDATE circuits SET timezone = 'America/Toronto'     WHERE id = 'villeneuve';
UPDATE circuits SET timezone = 'Asia/Dubai'          WHERE id = 'yas_marina';
UPDATE circuits SET timezone = 'Europe/Amsterdam'    WHERE id = 'zandvoort';
