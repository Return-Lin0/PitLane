package store

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"formula1/api/internal/model"
)

// Postgres 是生产实现。所有查询只读，时间统一返回 UTC。
type Postgres struct {
	pool *pgxpool.Pool
}

func NewPostgres(ctx context.Context, dsn string) (*Postgres, error) {
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		return nil, fmt.Errorf("连接数据库失败: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("数据库 ping 失败: %w", err)
	}
	return &Postgres{pool: pool}, nil
}

func (p *Postgres) Close() { p.pool.Close() }

func (p *Postgres) Seasons(ctx context.Context) ([]int, error) {
	rows, err := p.pool.Query(ctx, `SELECT year FROM seasons ORDER BY year DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []int{}
	for rows.Next() {
		var y int
		if err := rows.Scan(&y); err != nil {
			return nil, err
		}
		out = append(out, y)
	}
	return out, rows.Err()
}

func (p *Postgres) Races(ctx context.Context, year int) ([]model.Race, error) {
	const q = `
SELECT r.season, r.round, r.name, r.date::text,
       COALESCE(r.time::text, ''),
       c.id, c.name, c.locality, c.country, coalesce(c.timezone, '') as timezone, c.lat, c.lng, c.url, c.length_km, c.corners,
       (SELECT MIN(s.starts_at) FROM sessions s WHERE s.race_id = r.id),
       (SELECT MAX(s.starts_at) FROM sessions s WHERE s.race_id = r.id)
FROM races r
JOIN circuits c ON c.id = r.circuit_id
WHERE r.season = $1
ORDER BY r.round`
	rows, err := p.pool.Query(ctx, q, year)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []model.Race{}
	now := time.Now().UTC()
	for rows.Next() {
		var (
			r           model.Race
			c           model.Circuit
			timeStr     string
			first, last *time.Time
		)
		if err := rows.Scan(&r.Season, &r.Round, &r.Name, &r.Date, &timeStr,
			&c.ID, &c.Name, &c.Locality, &c.Country, &c.Timezone, &c.Lat, &c.Lng, &c.URL, &c.LengthKm, &c.Corners,
			&first, &last); err != nil {
			return nil, err
		}
		r.Circuit = c
		if timeStr != "" {
			r.Time = &timeStr
		}
		r.Status = raceStatus(now, first, last)
		out = append(out, r)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	// 填充各站节次（首页 Hero 需要下一节次时间；详情页另有完整查询）
	sessRows, err := p.pool.Query(ctx, `
SELECT r.round, s.kind, s.starts_at, s.status
FROM sessions s
JOIN races r ON r.id = s.race_id
WHERE r.season = $1
ORDER BY r.round, s.starts_at`, year)
	if err != nil {
		return nil, err
	}
	defer sessRows.Close()
	idx := make(map[int]int, len(out))
	for i := range out {
		idx[out[i].Round] = i
	}
	for sessRows.Next() {
		var (
			round int
			s     model.Session
		)
		if err := sessRows.Scan(&round, &s.Kind, &s.StartsAt, &s.Status); err != nil {
			return nil, err
		}
		if i, ok := idx[round]; ok {
			out[i].Sessions = append(out[i].Sessions, s)
		}
	}
	return out, sessRows.Err()
}

func raceStatus(now time.Time, first, last *time.Time) string {
	switch {
	case last != nil && now.After(*last):
		return "finished"
	case first != nil && !now.Before(*first):
		return "live"
	default:
		return "upcoming"
	}
}

func (p *Postgres) Race(ctx context.Context, year, round int) (model.Race, error) {
	const q = `
SELECT r.season, r.round, r.name, r.date::text, COALESCE(r.time::text, ''),
       c.id, c.name, c.locality, c.country, coalesce(c.timezone, '') as timezone, c.lat, c.lng, c.url, c.length_km, c.corners
FROM races r
JOIN circuits c ON c.id = r.circuit_id
WHERE r.season = $1 AND r.round = $2`
	var (
		r       model.Race
		c       model.Circuit
		timeStr string
	)
	err := p.pool.QueryRow(ctx, q, year, round).Scan(
		&r.Season, &r.Round, &r.Name, &r.Date, &timeStr,
		&c.ID, &c.Name, &c.Locality, &c.Country, &c.Timezone, &c.Lat, &c.Lng, &c.URL, &c.LengthKm, &c.Corners,
	)
	if err != nil {
		if err == pgx.ErrNoRows {
			return model.Race{}, ErrNotFound
		}
		return model.Race{}, err
	}
	r.Circuit = c
	if timeStr != "" {
		r.Time = &timeStr
	}

	rows, err := p.pool.Query(ctx, `SELECT kind, starts_at, status FROM sessions s JOIN races r2 ON r2.id = s.race_id WHERE r2.season=$1 AND r2.round=$2 ORDER BY starts_at`, year, round)
	if err != nil {
		return model.Race{}, err
	}
	defer rows.Close()
	for rows.Next() {
		var s model.Session
		if err := rows.Scan(&s.Kind, &s.StartsAt, &s.Status); err != nil {
			return model.Race{}, err
		}
		r.Sessions = append(r.Sessions, s)
	}
	if err := rows.Err(); err != nil {
		return model.Race{}, err
	}
	if len(r.Sessions) > 0 {
		r.Status = raceStatus(time.Now().UTC(), &r.Sessions[0].StartsAt, &r.Sessions[len(r.Sessions)-1].StartsAt)
	}

	podium, err := p.podium(ctx, year, round)
	if err != nil {
		return model.Race{}, err
	}
	r.Podium = podium
	return r, nil
}

func (p *Postgres) podium(ctx context.Context, year, round int) ([]model.PodiumEntry, error) {
	const q = `
SELECT res.position, d.id, d.first_name || ' ' || d.last_name, c.name
FROM results res
JOIN races r ON r.id = res.race_id
JOIN drivers d ON d.id = res.driver_id
JOIN constructors c ON c.id = res.constructor_id
WHERE r.season=$1 AND r.round=$2 AND res.session_kind='race' AND res.position <= 3
ORDER BY res.position`
	rows, err := p.pool.Query(ctx, q, year, round)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.PodiumEntry{}
	for rows.Next() {
		var e model.PodiumEntry
		if err := rows.Scan(&e.Position, &e.DriverID, &e.Name, &e.Team); err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	return out, rows.Err()
}

func (p *Postgres) Results(ctx context.Context, year, round int, session string) ([]model.Result, error) {
	const q = `
SELECT res.position, d.id, d.first_name || ' ' || d.last_name, c.id, c.name,
       res.grid, res.laps, coalesce(res.status, '') as status, res.points, res.fastest_lap, res.time_ms, res.best_lap_ms,
       res.q1_ms, res.q2_ms, res.q3_ms
FROM results res
JOIN races r ON r.id = res.race_id
JOIN drivers d ON d.id = res.driver_id
JOIN constructors c ON c.id = res.constructor_id
WHERE r.season=$1 AND r.round=$2 AND res.session_kind=$3
ORDER BY res.position NULLS LAST`
	rows, err := p.pool.Query(ctx, q, year, round, session)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Result{}
	for rows.Next() {
		var r model.Result
		if err := rows.Scan(&r.Position, &r.DriverID, &r.DriverName, &r.ConstructorID, &r.Team,
			&r.Grid, &r.Laps, &r.Status, &r.Points, &r.FastestLap, &r.TimeMS, &r.BestLapMS,
			&r.Q1MS, &r.Q2MS, &r.Q3MS); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

func (p *Postgres) DriverStandings(ctx context.Context, year int) ([]model.DriverStanding, error) {
	const q = `
SELECT ds.position, d.id, d.first_name || ' ' || d.last_name, c.id, c.name, ds.points::float8, ds.wins, ds.podiums
FROM driver_standings ds
JOIN drivers d ON d.id = ds.driver_id
LEFT JOIN constructors c ON c.id = ds.constructor_id
WHERE ds.season=$1
  AND ds.round = (SELECT MAX(round) FROM driver_standings WHERE season=$1)
ORDER BY ds.position`
	rows, err := p.pool.Query(ctx, q, year)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.DriverStanding{}
	for rows.Next() {
		var s model.DriverStanding
		if err := rows.Scan(&s.Position, &s.DriverID, &s.Name, &s.ConstructorID, &s.Team, &s.Points, &s.Wins, &s.Podiums); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

func (p *Postgres) ConstructorStandings(ctx context.Context, year int) ([]model.ConstructorStanding, error) {
	const q = `
SELECT cs.position, c.id, c.name, cs.points::float8, cs.wins, cs.podiums, COALESCE(c.nationality, '')
FROM constructor_standings cs
JOIN constructors c ON c.id = cs.constructor_id
WHERE cs.season=$1
  AND cs.round = (SELECT MAX(round) FROM constructor_standings WHERE season=$1)
ORDER BY cs.position`
	rows, err := p.pool.Query(ctx, q, year)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.ConstructorStanding{}
	for rows.Next() {
		var s model.ConstructorStanding
		if err := rows.Scan(&s.Position, &s.TeamID, &s.Name, &s.Points, &s.Wins, &s.Podiums, &s.Nationality); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

// SeasonResults 返回某赛季某类节次的全部成绩（带分站轮次）。
func (p *Postgres) SeasonResults(ctx context.Context, year int, session string) ([]model.SeasonResult, error) {
	const q = `
SELECT r.round, res.position, d.id, d.first_name || ' ' || d.last_name, c.id, c.name,
       res.grid, res.laps, coalesce(res.status, '') as status, res.points, res.fastest_lap, res.time_ms, res.best_lap_ms,
       res.q1_ms, res.q2_ms, res.q3_ms
FROM results res
JOIN races r ON r.id = res.race_id
JOIN drivers d ON d.id = res.driver_id
JOIN constructors c ON c.id = res.constructor_id
WHERE r.season=$1 AND res.session_kind=$2
ORDER BY r.round, res.position NULLS LAST`
	rows, err := p.pool.Query(ctx, q, year, session)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.SeasonResult{}
	for rows.Next() {
		var e model.SeasonResult
		r := &e.Result
		if err := rows.Scan(&e.Round, &r.Position, &r.DriverID, &r.DriverName, &r.ConstructorID, &r.Team,
			&r.Grid, &r.Laps, &r.Status, &r.Points, &r.FastestLap, &r.TimeMS, &r.BestLapMS,
			&r.Q1MS, &r.Q2MS, &r.Q3MS); err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	return out, rows.Err()
}

func (p *Postgres) Drivers(ctx context.Context, year int) ([]model.Driver, error) {
	const q = `
SELECT d.id, COALESCE(d.code,''), d.first_name, d.last_name, d.number,
       COALESCE(d.nationality,''), COALESCE(d.dob::text,''), COALESCE(d.url,''),
       COALESCE(c.id,''), COALESCE(c.name,''),
       COALESCE(ds.points::float8, 0), COALESCE(ds.position, 0)
FROM drivers d
LEFT JOIN driver_standings ds
  ON ds.driver_id = d.id AND ds.season = $1
  AND ds.round = (SELECT MAX(round) FROM driver_standings WHERE season=$1)
LEFT JOIN constructors c ON c.id = ds.constructor_id
ORDER BY COALESCE(ds.position, 999)`
	rows, err := p.pool.Query(ctx, q, year)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Driver{}
	for rows.Next() {
		var d model.Driver
		if err := rows.Scan(&d.ID, &d.Code, &d.FirstName, &d.LastName, &d.Number,
			&d.Nationality, &d.DOB, &d.URL, &d.TeamID, &d.Team, &d.Points, &d.Position); err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}

func (p *Postgres) Driver(ctx context.Context, id string) (model.Driver, error) {
	const q = `
SELECT d.id, COALESCE(d.code,''), d.first_name, d.last_name, d.number,
       COALESCE(d.nationality,''), COALESCE(d.dob::text,''), COALESCE(d.url,'')
FROM drivers d WHERE d.id = $1`
	var d model.Driver
	err := p.pool.QueryRow(ctx, q, id).Scan(&d.ID, &d.Code, &d.FirstName, &d.LastName, &d.Number,
		&d.Nationality, &d.DOB, &d.URL)
	if err != nil {
		if err == pgx.ErrNoRows {
			return model.Driver{}, ErrNotFound
		}
		return model.Driver{}, err
	}
	return d, nil
}

func (p *Postgres) Constructors(ctx context.Context, year int) ([]model.Constructor, error) {
	const q = `
SELECT c.id, c.name, COALESCE(c.nationality,''), COALESCE(c.url,''),
       COALESCE(cs.points::float8,0), COALESCE(cs.position,0)
FROM constructors c
JOIN constructor_standings cs
  ON cs.constructor_id = c.id AND cs.season = $1
  AND cs.round = (SELECT MAX(round) FROM constructor_standings WHERE season=$1)
ORDER BY COALESCE(cs.position, 999)`
	rows, err := p.pool.Query(ctx, q, year)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Constructor{}
	for rows.Next() {
		var c model.Constructor
		if err := rows.Scan(&c.ID, &c.Name, &c.Nationality, &c.URL, &c.Points, &c.Position); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

func (p *Postgres) Constructor(ctx context.Context, id string) (model.Constructor, error) {
	const q = `SELECT id, name, COALESCE(nationality,''), COALESCE(url,'') FROM constructors WHERE id=$1`
	var c model.Constructor
	err := p.pool.QueryRow(ctx, q, id).Scan(&c.ID, &c.Name, &c.Nationality, &c.URL)
	if err != nil {
		if err == pgx.ErrNoRows {
			return model.Constructor{}, ErrNotFound
		}
		return model.Constructor{}, err
	}
	return c, nil
}

// CircuitHistory 返回赛道历届分站记录，按赛季倒序。
func (p *Postgres) CircuitHistory(ctx context.Context, circuitID string) ([]model.CircuitHistoryEntry, error) {
	const q = `
SELECT season, round, race_name, race_date::text,
       COALESCE(winner_driver_id,''), COALESCE(winner_name,''),
       COALESCE(winner_constructor_id,''), COALESCE(winner_team,''),
       COALESCE(pole_name,''), COALESCE(fastest_lap_name,'')
FROM race_history
WHERE circuit_id = $1
ORDER BY season DESC, round DESC`
	rows, err := p.pool.Query(ctx, q, circuitID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.CircuitHistoryEntry{}
	for rows.Next() {
		var e model.CircuitHistoryEntry
		if err := rows.Scan(&e.Season, &e.Round, &e.Name, &e.Date,
			&e.WinnerDriverID, &e.WinnerName, &e.WinnerTeamID, &e.WinnerTeam,
			&e.PoleName, &e.FastestLapName); err != nil {
			return nil, err
		}
		out = append(out, e)
	}
	return out, rows.Err()
}

// LastSyncAt 返回 sync_log 中最近一次成功同步的完成时间。
// SeasonRaceCount 返回某赛季已入库的分站数。
func (p *Postgres) SeasonRaceCount(ctx context.Context, season int) (int, error) {
	var n int
	err := p.pool.QueryRow(ctx, "SELECT count(*) FROM races WHERE season = $1", season).Scan(&n)
	return n, err
}
func (p *Postgres) LastSyncAt(ctx context.Context) (time.Time, bool, error) {
	const q = `SELECT MAX(finished_at) FROM sync_log
	           WHERE finished_at IS NOT NULL AND (error IS NULL OR error = '')`
	var t *time.Time
	if err := p.pool.QueryRow(ctx, q).Scan(&t); err != nil {
		return time.Time{}, false, err
	}
	if t == nil {
		return time.Time{}, false, nil
	}
	return *t, true, nil
}
