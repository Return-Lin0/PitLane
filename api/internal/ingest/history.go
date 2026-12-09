package ingest

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"time"

	"formula1/api/internal/jolpica"
	"formula1/api/internal/model"
)

// SyncHistory 拉取 [fromYear, 今年] 的历届分站冠军，写入 race_history。
// 单站失败会记录日志并跳过，不中断整批；整体幂等，可重复执行。
func (in *Ingester) SyncHistory(ctx context.Context, api *jolpica.Client, fromYear int, logf func(string, ...any)) (int, error) {
	now := time.Now().Year()
	if fromYear < 1950 {
		fromYear = 1950
	}
	if fromYear > now {
		fromYear = now
	}

	total := 0
	for year := fromYear; year <= now; year++ {
		races, err := api.Races(ctx, year)
		if err != nil {
			logf("[%d] 赛历拉取失败，跳过: %v", year, err)
			continue
		}
		n := 0
		for _, race := range races {
			round := jolpica.Atoi(race.Round)
			if round == nil {
				continue
			}
			entry, ok := buildHistoryEntry(ctx, api, year, *round, race, logf)
			if !ok {
				continue
			}
			if err := in.upsertHistory(ctx, entry, race.Circuit); err != nil {
				return total, fmt.Errorf("%d 第 %d 站写入 race_history: %w", year, *round, err)
			}
			n++
		}
		total += n
		logf("[%d] 历届冠军 %d 条", year, n)
	}
	return total, nil
}

// buildHistoryEntry 从 Jolpica 拉取单站冠军/杆位/最快圈。缺任何一项就留空。
func buildHistoryEntry(ctx context.Context, api *jolpica.Client, year, round int, race jolpica.Race, logf func(string, ...any)) (model.CircuitHistoryEntry, bool) {
	results, err := api.Results(ctx, year, round, "results")
	if err != nil || len(results) == 0 {
		if err != nil {
			logf("[%d] R%d %s 正赛成绩拉取失败，跳过: %v", year, round, race.RaceName, err)
		}
		return model.CircuitHistoryEntry{}, false
	}

	winner := results[0]
	for _, r := range results {
		if r.Position == "1" {
			winner = r
			break
		}
	}

	entry := model.CircuitHistoryEntry{
		Season:         year,
		Round:          round,
		Name:           race.RaceName,
		Date:           race.Date,
		WinnerDriverID: winner.Driver.DriverID,
		WinnerName:     driverName(winner.Driver),
		WinnerTeamID:   winner.Constructor.ConstructorID,
		WinnerTeam:     winner.Constructor.Name,
	}

	// 杆位：qualifying 的第一名；旧年份没有资格赛数据时留空。
	if q, err := api.Results(ctx, year, round, "qualifying"); err == nil {
		for _, r := range q {
			if r.Position == "1" {
				entry.PoleName = driverName(r.Driver)
				break
			}
		}
	}

	// 最快圈：正赛结果里 FastestLap.Rank == 1 的车手。
	for _, r := range results {
		if r.FastestLap != nil && r.FastestLap.Rank == "1" {
			entry.FastestLapName = driverName(r.Driver)
			break
		}
	}

	return entry, true
}

func driverName(d jolpica.Driver) string {
	return strings.TrimSpace(d.GivenName + " " + d.FamilyName)
}

// upsertHistory 先保证 circuits 有该行（历史赛道可能不在 2026 赛历里），再写历史。
func (in *Ingester) upsertHistory(ctx context.Context, e model.CircuitHistoryEntry, c jolpica.Circuit) error {
	if _, err := in.pool.Exec(ctx, `
INSERT INTO circuits (id, name, locality, country, url, lat, lng)
VALUES ($1, $2, $3, $4, $5, $6, $7)
ON CONFLICT (id) DO NOTHING`,
		c.CircuitID, c.CircuitName, c.Location.Locality, c.Location.Country, c.URL,
		parseFloatOrNil(c.Location.Lat), parseFloatOrNil(c.Location.Long),
	); err != nil {
		return fmt.Errorf("写入 circuits %s: %w", c.CircuitID, err)
	}

	_, err := in.pool.Exec(ctx, `
INSERT INTO race_history (
    circuit_id, season, round, race_name, race_date,
    winner_driver_id, winner_name, winner_constructor_id, winner_team, pole_name, fastest_lap_name
) VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8, $9, $10, $11)
ON CONFLICT (circuit_id, season, round) DO UPDATE SET
    race_name = EXCLUDED.race_name,
    race_date = EXCLUDED.race_date,
    winner_driver_id = EXCLUDED.winner_driver_id,
    winner_name = EXCLUDED.winner_name,
    winner_constructor_id = EXCLUDED.winner_constructor_id,
    winner_team = EXCLUDED.winner_team,
    pole_name = EXCLUDED.pole_name,
    fastest_lap_name = EXCLUDED.fastest_lap_name`,
		c.CircuitID, e.Season, e.Round, e.Name, e.Date,
		e.WinnerDriverID, e.WinnerName, e.WinnerTeamID, e.WinnerTeam, e.PoleName, e.FastestLapName,
	)
	return err
}

func parseFloatOrNil(s string) *float64 {
	if s == "" {
		return nil
	}
	v, err := strconv.ParseFloat(s, 64)
	if err != nil {
		return nil
	}
	return &v
}
