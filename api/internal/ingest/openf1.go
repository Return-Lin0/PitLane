// OpenF1 补全：练习赛、排位赛、冲刺排位赛成绩。
package ingest

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"formula1/api/internal/jolpica"
	"formula1/api/internal/openf1"
)

// ofKind 把 OpenF1 的 session_name 映射为数据库里的 session_kind。
var ofKind = map[string]string{
	"Practice 1":        "fp1",
	"Practice 2":        "fp2",
	"Practice 3":        "fp3",
	"Qualifying":        "qualifying",
	"Sprint Qualifying": "sprint_qualifying",
	"Sprint":            "sprint",
	"Race":              "race",
}

// pullKinds 是 OpenF1 需要拉取成绩的节次（正赛/冲刺/排位由 Jolpica 提供，分段圈速只有 Jolpica 有）。
var pullKinds = []string{"Practice 1", "Practice 2", "Practice 3", "Sprint Qualifying"}

// OFSession 是某站某一节的 OpenF1 成绩。
type OFSession struct {
	Kind    string
	Results []openf1.Result
}

// OpenF1Dataset 是按轮次整理的 OpenF1 成绩。
type OpenF1Dataset struct {
	Season   int
	Rounds   map[int][]OFSession
	Requests int // 实际请求的 session 数
}

type ofMeeting struct {
	key      int
	country  string
	raceDate string // 当地日期 YYYY-MM-DD
	sessions map[string]openf1.Session
}

// FetchOpenF1 拉取某赛季的练习赛/排位赛/冲刺排位成绩，并匹配到 Jolpica 的轮次。
func FetchOpenF1(ctx context.Context, api *openf1.Client, season int, races []jolpica.Race, logf func(format string, args ...any)) (*OpenF1Dataset, error) {
	ds := &OpenF1Dataset{Season: season, Rounds: map[int][]OFSession{}}

	sessions, err := api.Sessions(ctx, season)
	if err != nil {
		return nil, fmt.Errorf("拉取 OpenF1 会话: %w", err)
	}

	byMeeting := map[int]*ofMeeting{}
	for _, s := range sessions {
		if s.IsCancelled {
			continue
		}
		if _, ok := ofKind[s.SessionName]; !ok {
			continue
		}
		m := byMeeting[s.MeetingKey]
		if m == nil {
			m = &ofMeeting{key: s.MeetingKey, country: s.CountryName, sessions: map[string]openf1.Session{}}
			byMeeting[s.MeetingKey] = m
		}
		m.sessions[s.SessionName] = s
		if s.SessionName == "Race" {
			if d, err := s.LocalDate(); err == nil {
				m.raceDate = d
			}
		}
	}

	matched := 0
	for _, race := range races {
		round := jolpica.Atoi(race.Round)
		if round == nil {
			continue
		}
		m := matchMeeting(byMeeting, race)
		if m == nil {
			if logf != nil {
				logf("  未匹配到 OpenF1 数据：R%d %s（%s）", *round, race.RaceName, race.Date)
			}
			continue
		}
		matched++
		for _, name := range pullKinds {
			s, ok := m.sessions[name]
			if !ok {
				continue
			}
			res, err := api.SessionResult(ctx, s.SessionKey)
			if err != nil {
				var he *openf1.HTTPError
				if errors.As(err, &he) && he.Status == 404 {
					if logf != nil {
						logf("  R%-2d %-18s 暂无成绩（404）", *round, ofKind[name])
					}
					continue
				}
				return nil, fmt.Errorf("拉取 R%d %s 成绩: %w", *round, name, err)
			}
			if logf != nil {
				logf("  R%-2d %-18s %d 条", *round, ofKind[name], len(res))
			}
			ds.Rounds[*round] = append(ds.Rounds[*round], OFSession{Kind: ofKind[name], Results: res})
			ds.Requests++
		}
	}

	if logf != nil {
		logf("OpenF1 匹配 %d/%d 站，共请求 %d 次", matched, len(races), ds.Requests)
	}
	return ds, nil
}

// matchMeeting 用「国家 + 比赛日」匹配 OpenF1 会议（允许时区导致的 ±1 天误差），日期兜底。
func matchMeeting(byMeeting map[int]*ofMeeting, race jolpica.Race) *ofMeeting {
	country := normCountry(race.Circuit.Location.Country)
	for _, m := range byMeeting {
		if dateNear(m.raceDate, race.Date) && normCountry(m.country) == country {
			return m
		}
	}
	for _, m := range byMeeting {
		if dateNear(m.raceDate, race.Date) {
			return m
		}
	}
	return nil
}

// dateNear 允许一天误差（如拉斯维加斯当地周六夜赛，UTC 已到周日）。
func dateNear(a, b string) bool {
	ta, err1 := time.Parse("2006-01-02", a)
	tb, err2 := time.Parse("2006-01-02", b)
	if err1 != nil || err2 != nil {
		return a == b
	}
	d := ta.Sub(tb)
	if d < 0 {
		d = -d
	}
	return d <= 24*time.Hour
}

// normCountry 统一 Jolpica 与 OpenF1 的国家名写法。
func normCountry(s string) string {
	s = strings.ToLower(strings.TrimSpace(s))
	switch s {
	case "usa", "united states", "united states of america":
		return "usa"
	case "uk", "united kingdom", "great britain":
		return "uk"
	case "uae", "united arab emirates":
		return "uae"
	case "south korea", "korea":
		return "korea"
	}
	return s
}

// WriteOpenF1 幂等写入 OpenF1 成绩（先删该站该节旧数据，再插入）。
func (in *Ingester) WriteOpenF1(ctx context.Context, ds *OpenF1Dataset) (int, error) {
	tx, err := in.pool.Begin(ctx)
	if err != nil {
		return 0, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	numbers, err := driverNumberIndex(ctx, tx, ds.Season)
	if err != nil {
		return 0, err
	}

	written := 0
	for round, sessions := range ds.Rounds {
		raceID, err := raceIDByRound(ctx, tx, ds.Season, round)
		if err != nil {
			return written, err
		}
		for _, s := range sessions {
			if _, err := tx.Exec(ctx, `DELETE FROM results WHERE race_id=$1 AND session_kind=$2`, raceID, s.Kind); err != nil {
				return written, fmt.Errorf("清理 R%d %s: %w", round, s.Kind, err)
			}
			for _, r := range s.Results {
				driver, ok := numbers[int(r.DriverNumber)]
				if !ok {
					continue // 库中没有该号码的车手（如临时替补），跳过
				}
				var timeMS *int64
				if best := r.BestLap(); best != nil {
					ms := int64(*best * 1000)
					timeMS = &ms
				}
				var position any
				if int(r.Position) > 0 {
					position = int(r.Position)
				}
				if _, err := tx.Exec(ctx, `
INSERT INTO results (race_id, session_kind, driver_id, constructor_id, position, laps, status, points, fastest_lap, time_ms, best_lap_ms)
VALUES ($1,$2,$3,NULLIF($4,''),$5,$6,$7,0,FALSE,$8,$9)
ON CONFLICT (race_id, session_kind, driver_id) DO UPDATE SET
  constructor_id=EXCLUDED.constructor_id, position=EXCLUDED.position, laps=EXCLUDED.laps,
  status=EXCLUDED.status, time_ms=EXCLUDED.time_ms, best_lap_ms=EXCLUDED.best_lap_ms`,
					raceID, s.Kind, driver.ID, driver.ConstructorID, position, int(r.Laps), resultStatus(r), timeMS, timeMS); err != nil {
					return written, fmt.Errorf("写入 R%d %s %s: %w", round, s.Kind, driver.ID, err)
				}
				written++
			}
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return written, err
	}
	return written, nil
}

// driverRef 是写成绩时需要的车手信息。
type driverRef struct {
	ID            string
	ConstructorID string
}

// driverNumberIndex 返回 车号 → 车手信息（车队取该赛季最近一轮积分榜）。
// 只索引该赛季实际出过赛的车手，避免老车手号码（如 5、6 号）覆盖现役车手。
func driverNumberIndex(ctx context.Context, tx pgx.Tx, season int) (map[int]driverRef, error) {
	rows, err := tx.Query(ctx, `
SELECT d.number, d.id,
       COALESCE((SELECT constructor_id FROM driver_standings ds
                 WHERE ds.driver_id = d.id AND ds.season = $1
                 ORDER BY ds.round DESC LIMIT 1), '')
FROM drivers d
WHERE d.number IS NOT NULL
  AND EXISTS (SELECT 1 FROM results re JOIN races ra ON ra.id = re.race_id
              WHERE re.driver_id = d.id AND ra.season = $1)`, season)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[int]driverRef{}
	for rows.Next() {
		var (
			num int
			ref driverRef
		)
		if err := rows.Scan(&num, &ref.ID, &ref.ConstructorID); err != nil {
			return nil, err
		}
		out[num] = ref
	}
	return out, rows.Err()
}

// resultStatus 把 OpenF1 的布尔标记转成与 Jolpica 一致的文本。
func resultStatus(r openf1.Result) string {
	switch {
	case r.DNS:
		return "DNS"
	case r.DNF:
		return "DNF"
	case r.DSQ:
		return "DSQ"
	}
	return "Finished"
}
