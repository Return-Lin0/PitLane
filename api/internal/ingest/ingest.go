// Package ingest 把 Jolpica 数据写入 PostgreSQL。
// 流程分两步：Fetch 从 API 拉取并整理为 Dataset（纯网络、无副作用），
// Write 在单个事务里幂等 upsert，便于 dry-run 和重跑。
package ingest

import (
	"context"
	"fmt"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"formula1/api/internal/jolpica"
)

// Stats 记录一次同步的写入数量。
type Stats struct {
	Season               int
	Circuits             int
	Constructors         int
	Drivers              int
	Races                int
	Sessions             int
	Results              int
	DriverStandings      int
	ConstructorStandings int
}

// Dataset 是解析后的完整赛季数据。
type Dataset struct {
	Season            int
	Races             []jolpica.Race
	Results           map[int][]jolpica.Result // round → 正赛成绩
	SprintResults     map[int][]jolpica.Result // round → 冲刺赛成绩
	Drivers           []jolpica.Driver
	Constructors      []jolpica.Constructor
	DriverStandings   []jolpica.StandingsList
	ConstructorStands []jolpica.StandingsList
}

// Fetch 拉取一个赛季的全部数据，不访问数据库。
func Fetch(ctx context.Context, api *jolpica.Client, season int) (*Dataset, error) {
	ds := &Dataset{
		Season:        season,
		Results:       map[int][]jolpica.Result{},
		SprintResults: map[int][]jolpica.Result{},
	}

	races, err := api.Races(ctx, season)
	if err != nil {
		return nil, fmt.Errorf("拉取 %d 赛历: %w", season, err)
	}
	ds.Races = races

	for _, race := range races {
		round := jolpica.Atoi(race.Round)
		if round == nil {
			continue
		}
		res, err := api.Results(ctx, season, *round, "results")
		if err != nil {
			return nil, fmt.Errorf("拉取 %d 第 %d 站成绩: %w", season, *round, err)
		}
		ds.Results[*round] = res

		if race.Sprint != nil {
			sprint, err := api.Results(ctx, season, *round, "sprint")
			if err != nil {
				return nil, fmt.Errorf("拉取 %d 第 %d 站冲刺成绩: %w", season, *round, err)
			}
			ds.SprintResults[*round] = sprint
		}
	}

	if ds.Drivers, err = api.Drivers(ctx, season); err != nil {
		return nil, fmt.Errorf("拉取车手: %w", err)
	}
	if ds.Constructors, err = api.Constructors(ctx, season); err != nil {
		return nil, fmt.Errorf("拉取车队: %w", err)
	}
	if ds.DriverStandings, err = api.DriverStandings(ctx, season); err != nil {
		return nil, fmt.Errorf("拉取车手积分榜: %w", err)
	}
	if ds.ConstructorStands, err = api.ConstructorStandings(ctx, season); err != nil {
		return nil, fmt.Errorf("拉取车队积分榜: %w", err)
	}
	return ds, nil
}

// Ingester 持有数据库连接池。
type Ingester struct {
	pool *pgxpool.Pool
}

func New(ctx context.Context, dsn string) (*Ingester, error) {
	pool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		return nil, fmt.Errorf("连接数据库失败: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("数据库 ping 失败: %w", err)
	}
	return &Ingester{pool: pool}, nil
}

func (in *Ingester) Close() { in.pool.Close() }

// Run 等价于 Fetch + Write。
func (in *Ingester) Run(ctx context.Context, api *jolpica.Client, season int) (Stats, error) {
	ds, err := Fetch(ctx, api, season)
	if err != nil {
		return Stats{}, err
	}
	return in.Write(ctx, ds)
}

// Write 在一个事务中幂等写入，失败整体回滚。
func (in *Ingester) Write(ctx context.Context, ds *Dataset) (Stats, error) {
	tx, err := in.pool.Begin(ctx)
	if err != nil {
		return Stats{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	st := Stats{Season: ds.Season}

	if _, err := tx.Exec(ctx, `INSERT INTO seasons (year) VALUES ($1) ON CONFLICT DO NOTHING`, ds.Season); err != nil {
		return st, fmt.Errorf("写入赛季: %w", err)
	}

	// 赛道
	circuits := map[string]bool{}
	for _, r := range ds.Races {
		if circuits[r.Circuit.CircuitID] {
			continue
		}
		circuits[r.Circuit.CircuitID] = true
		c := r.Circuit
		if _, err := tx.Exec(ctx, `
INSERT INTO circuits (id, name, locality, country, lat, lng, url, timezone)
VALUES ($1,$2,$3,$4,$5,$6,$7,'')
ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, locality=EXCLUDED.locality,
  country=EXCLUDED.country, lat=EXCLUDED.lat, lng=EXCLUDED.lng, url=EXCLUDED.url`,
			c.CircuitID, c.CircuitName, c.Location.Locality, c.Location.Country,
			nullableFloat(c.Location.Lat), nullableFloat(c.Location.Long), nullableString(c.URL)); err != nil {
			return st, fmt.Errorf("写入赛道 %s: %w", c.CircuitID, err)
		}
		st.Circuits++
	}

	// 车队
	constructors := map[string]bool{}
	for _, c := range ds.Constructors {
		if constructors[c.ConstructorID] {
			continue
		}
		constructors[c.ConstructorID] = true
		if err := upsertConstructor(ctx, tx, c); err != nil {
			return st, err
		}
		st.Constructors++
	}

	// 车手
	drivers := map[string]bool{}
	for _, d := range ds.Drivers {
		if drivers[d.DriverID] {
			continue
		}
		drivers[d.DriverID] = true
		if err := upsertDriver(ctx, tx, d); err != nil {
			return st, err
		}
		st.Drivers++
	}

	// 分站 + 节次
	for _, race := range ds.Races {
		round := jolpica.Atoi(race.Round)
		if round == nil {
			continue
		}
		raceID, err := upsertRace(ctx, tx, ds.Season, *round, race)
		if err != nil {
			return st, err
		}
		st.Races++

		for _, s := range sessionsOf(race) {
			if _, err := tx.Exec(ctx, `
INSERT INTO sessions (race_id, kind, starts_at, status)
VALUES ($1,$2,$3, CASE WHEN $3 <= now() THEN 'finished' ELSE 'scheduled' END)
ON CONFLICT (race_id, kind) DO UPDATE SET starts_at=EXCLUDED.starts_at, status=EXCLUDED.status`,
				raceID, s.kind, s.at); err != nil {
				return st, fmt.Errorf("写入节次 %d/%s: %w", *round, s.kind, err)
			}
			st.Sessions++
		}
	}

	// 成绩：先补全结果里出现但榜单里未出现的车手/车队（外键兜底）
	for _, results := range [][]jolpica.Result{flatten(ds.Results), flatten(ds.SprintResults)} {
		for _, r := range results {
			if !drivers[r.Driver.DriverID] && r.Driver.DriverID != "" {
				drivers[r.Driver.DriverID] = true
				if err := upsertDriver(ctx, tx, r.Driver); err != nil {
					return st, err
				}
				st.Drivers++
			}
			if !constructors[r.Constructor.ConstructorID] && r.Constructor.ConstructorID != "" {
				constructors[r.Constructor.ConstructorID] = true
				if err := upsertConstructor(ctx, tx, r.Constructor); err != nil {
					return st, err
				}
				st.Constructors++
			}
		}
	}

	for round, results := range ds.Results {
		id, err := raceIDByRound(ctx, tx, ds.Season, round)
		if err != nil {
			return st, err
		}
		n, err := writeResults(ctx, tx, id, "race", results)
		if err != nil {
			return st, err
		}
		st.Results += n
	}
	for round, results := range ds.SprintResults {
		id, err := raceIDByRound(ctx, tx, ds.Season, round)
		if err != nil {
			return st, err
		}
		n, err := writeResults(ctx, tx, id, "sprint", results)
		if err != nil {
			return st, err
		}
		st.Results += n
	}

	// 积分榜
	for _, list := range ds.DriverStandings {
		round := jolpica.Atoi(list.Round)
		if round == nil {
			continue
		}
		for _, s := range list.DriverStandings {
			var constructorID *string
			if len(s.Constructors) > 0 {
				constructorID = nullableString(s.Constructors[0].ConstructorID)
			}
			if _, err := tx.Exec(ctx, `
INSERT INTO driver_standings (season, round, driver_id, constructor_id, position, points, wins, podiums)
VALUES ($1,$2,$3,$4,$5,$6,$7,0)
ON CONFLICT (season, round, driver_id) DO UPDATE SET
  constructor_id=EXCLUDED.constructor_id, position=EXCLUDED.position,
  points=EXCLUDED.points, wins=EXCLUDED.wins`,
				ds.Season, *round, s.Driver.DriverID, constructorID,
				jolpica.Atoi(s.Position), jolpica.Atof(s.Points), orZero(jolpica.Atoi(s.Wins))); err != nil {
				return st, fmt.Errorf("写入车手积分 %s: %w", s.Driver.DriverID, err)
			}
			st.DriverStandings++
		}
	}
	for _, list := range ds.ConstructorStands {
		round := jolpica.Atoi(list.Round)
		if round == nil {
			continue
		}
		for _, s := range list.ConstructorStandings {
			if _, err := tx.Exec(ctx, `
INSERT INTO constructor_standings (season, round, constructor_id, position, points, wins, podiums)
VALUES ($1,$2,$3,$4,$5,$6,0)
ON CONFLICT (season, round, constructor_id) DO UPDATE SET
  position=EXCLUDED.position, points=EXCLUDED.points, wins=EXCLUDED.wins`,
				ds.Season, *round, s.Constructor.ConstructorID,
				jolpica.Atoi(s.Position), jolpica.Atof(s.Points), orZero(jolpica.Atoi(s.Wins))); err != nil {
				return st, fmt.Errorf("写入车队积分 %s: %w", s.Constructor.ConstructorID, err)
			}
			st.ConstructorStandings++
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return st, err
	}
	return st, nil
}

// SessionInfo 是分站的一节时间，供 CLI 展示。
type SessionInfo struct {
	Kind string
	At   time.Time
}

// SessionsOf 返回分站全部分节时间（与写库逻辑一致）。
func SessionsOf(r jolpica.Race) []SessionInfo {
	out := []SessionInfo{}
	for _, s := range sessionsOf(r) {
		out = append(out, SessionInfo{Kind: s.kind, At: s.at})
	}
	return out
}

// ---------------------------------------------------------------------------
// 内部实现
// ---------------------------------------------------------------------------

type sessionEntry struct {
	kind string
	at   time.Time
}

// sessionsOf 把分站上的各节时间展开为 sessions 表记录。
func sessionsOf(r jolpica.Race) []sessionEntry {
	base := func(t *jolpica.SessionTime) *time.Time {
		if t == nil {
			return nil
		}
		return jolpica.ParseUTC(t.Date, t.Time)
	}
	at := func(t *time.Time) time.Time {
		if t == nil {
			// 无精确时间时退化为比赛日 00:00 UTC，至少保证倒计时可用
			d, _ := time.Parse("2006-01-02", r.Date)
			return d
		}
		return *t
	}

	var out []sessionEntry
	if t := base(r.FirstPractice); t != nil {
		out = append(out, sessionEntry{"fp1", *t})
	}
	if t := base(r.SecondPractice); t != nil {
		out = append(out, sessionEntry{"fp2", *t})
	}
	if t := base(r.ThirdPractice); t != nil {
		out = append(out, sessionEntry{"fp3", *t})
	}
	if t := base(r.SprintShootout); t != nil {
		out = append(out, sessionEntry{"sprint_qualifying", *t})
	}
	if t := base(r.SprintQualifying); t != nil {
		out = append(out, sessionEntry{"sprint_qualifying", *t})
	}
	if t := base(r.Sprint); t != nil {
		out = append(out, sessionEntry{"sprint", *t})
	}
	if t := base(r.Qualifying); t != nil {
		out = append(out, sessionEntry{"qualifying", *t})
	}
	raceAt := jolpica.ParseUTC(r.Date, r.Time)
	if raceAt != nil || r.Date != "" {
		out = append(out, sessionEntry{"race", at(raceAt)})
	}
	return out
}

func upsertConstructor(ctx context.Context, tx pgx.Tx, c jolpica.Constructor) error {
	if c.ConstructorID == "" {
		return nil
	}
	_, err := tx.Exec(ctx, `
INSERT INTO constructors (id, name, nationality, url) VALUES ($1,$2,$3,$4)
ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, nationality=EXCLUDED.nationality, url=EXCLUDED.url`,
		c.ConstructorID, c.Name, nullableString(c.Nationality), nullableString(c.URL))
	if err != nil {
		return fmt.Errorf("写入车队 %s: %w", c.ConstructorID, err)
	}
	return nil
}

func upsertDriver(ctx context.Context, tx pgx.Tx, d jolpica.Driver) error {
	if d.DriverID == "" {
		return nil
	}
	var dob *time.Time
	if t, err := time.Parse("2006-01-02", d.DateOfBirth); err == nil {
		dob = &t
	}
	_, err := tx.Exec(ctx, `
INSERT INTO drivers (id, code, first_name, last_name, number, nationality, dob, url)
VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
ON CONFLICT (id) DO UPDATE SET code=EXCLUDED.code, first_name=EXCLUDED.first_name,
  last_name=EXCLUDED.last_name, number=EXCLUDED.number, nationality=EXCLUDED.nationality,
  dob=EXCLUDED.dob, url=EXCLUDED.url`,
		d.DriverID, nullableString(d.Code), d.GivenName, d.FamilyName,
		jolpica.Atoi(d.PermanentNumber), nullableString(d.Nationality), dob, nullableString(d.URL))
	if err != nil {
		return fmt.Errorf("写入车手 %s: %w", d.DriverID, err)
	}
	return nil
}

func upsertRace(ctx context.Context, tx pgx.Tx, season, round int, r jolpica.Race) (int, error) {
	var date time.Time
	if d, err := time.Parse("2006-01-02", r.Date); err == nil {
		date = d
	}
	var id int
	err := tx.QueryRow(ctx, `
INSERT INTO races (season, round, name, circuit_id, date, time, url)
VALUES ($1,$2,$3,$4,$5,$6,$7)
ON CONFLICT (season, round) DO UPDATE SET name=EXCLUDED.name, circuit_id=EXCLUDED.circuit_id,
  date=EXCLUDED.date, time=EXCLUDED.time, url=EXCLUDED.url
RETURNING id`,
		season, round, r.RaceName, r.Circuit.CircuitID, date,
		jolpica.ParseUTC(r.Date, r.Time), nullableString(r.URL)).Scan(&id)
	if err != nil {
		return 0, fmt.Errorf("写入分站 %d/%d: %w", season, round, err)
	}
	return id, nil
}

func raceIDByRound(ctx context.Context, tx pgx.Tx, season, round int) (int, error) {
	var id int
	err := tx.QueryRow(ctx, `SELECT id FROM races WHERE season=$1 AND round=$2`, season, round).Scan(&id)
	if err != nil {
		return 0, fmt.Errorf("查询分站 %d/%d: %w", season, round, err)
	}
	return id, nil
}

func writeResults(ctx context.Context, tx pgx.Tx, raceID int, sessionKind string, results []jolpica.Result) (int, error) {
	n := 0
	for _, r := range results {
		if r.Driver.DriverID == "" {
			continue
		}
		var fastest bool
		if r.FastestLap != nil && r.FastestLap.Rank == "1" {
			fastest = true
		}
		var timeMS *int64
		if r.Time != nil && r.Time.Millis != "" {
			if ms, err := strconv.ParseInt(r.Time.Millis, 10, 64); err == nil {
				timeMS = &ms
			}
		}
		var bestLapMS *int64
		if r.FastestLap != nil {
			if r.FastestLap.Time.Millis != "" {
				if ms, err := strconv.ParseInt(r.FastestLap.Time.Millis, 10, 64); err == nil {
					bestLapMS = &ms
				}
			} else if r.FastestLap.Time.Time != "" {
				if ms, err := jolpica.ParseLapTime(r.FastestLap.Time.Time); err == nil {
					bestLapMS = &ms
				}
			}
		}
		if bestLapMS == nil && sessionKind == "qualifying" {
			for _, q := range []string{r.Q3, r.Q2, r.Q1} {
				if q == "" {
					continue
				}
				if ms, err := jolpica.ParseLapTime(q); err == nil {
					bestLapMS = &ms
					break
				}
			}
		}
		var q1MS, q2MS, q3MS *int64
		if sessionKind == "qualifying" {
			for _, pair := range []struct {
				raw string
				dst **int64
			}{{r.Q1, &q1MS}, {r.Q2, &q2MS}, {r.Q3, &q3MS}} {
				if pair.raw == "" {
					continue
				}
				if ms, err := jolpica.ParseLapTime(pair.raw); err == nil {
					*pair.dst = &ms
				}
			}
		}
		if _, err := tx.Exec(ctx, `
INSERT INTO results (race_id, session_kind, driver_id, constructor_id, position, grid, laps, status, points, fastest_lap, time_ms, best_lap_ms, q1_ms, q2_ms, q3_ms)
VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
ON CONFLICT (race_id, session_kind, driver_id) DO UPDATE SET
  constructor_id=EXCLUDED.constructor_id, position=EXCLUDED.position, grid=EXCLUDED.grid,
  laps=EXCLUDED.laps, status=EXCLUDED.status, points=EXCLUDED.points,
  fastest_lap=EXCLUDED.fastest_lap, time_ms=EXCLUDED.time_ms, best_lap_ms=EXCLUDED.best_lap_ms,
  q1_ms=EXCLUDED.q1_ms, q2_ms=EXCLUDED.q2_ms, q3_ms=EXCLUDED.q3_ms`,
			raceID, sessionKind, r.Driver.DriverID, nullableString(r.Constructor.ConstructorID),
			jolpica.Atoi(r.Position), jolpica.Atoi(r.Grid), jolpica.Atoi(r.Laps),
			r.Status, jolpica.Atof(r.Points), fastest, timeMS, bestLapMS, q1MS, q2MS, q3MS); err != nil {
			return n, fmt.Errorf("写入成绩 %s: %w", r.Driver.DriverID, err)
		}
		n++
	}
	return n, nil
}

func flatten(m map[int][]jolpica.Result) []jolpica.Result {
	var out []jolpica.Result
	for _, v := range m {
		out = append(out, v...)
	}
	return out
}

func nullableString(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func nullableFloat(s string) *float64 {
	if s == "" {
		return nil
	}
	f, err := strconv.ParseFloat(s, 64)
	if err != nil {
		return nil
	}
	return &f
}

func orZero(p *int) int {
	if p == nil {
		return 0
	}
	return *p
}

// SeasonRaceCount 返回某赛季已入库的分站数，用于 -qualifying 前判断赛历是否已导入。
func (i *Ingester) SeasonRaceCount(ctx context.Context, season int) (int, error) {
	var n int
	err := i.pool.QueryRow(ctx, `SELECT count(*) FROM races WHERE season = $1`, season).Scan(&n)
	return n, err
}
