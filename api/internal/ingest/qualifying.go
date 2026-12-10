package ingest

import (
	"context"
	"fmt"

	"formula1/api/internal/jolpica"
)

// SyncQualifying 拉取某赛季全部分站的 Jolpica 排位赛成绩，写入 results(session_kind=qualifying)。
// 用于补齐 Jolpica 有排位数据的赛季（如 2025）；2026 的排位赛由 OpenF1 补充。
func (in *Ingester) SyncQualifying(ctx context.Context, api *jolpica.Client, season int) (Stats, error) {
	st := Stats{}

	races, err := api.Races(ctx, season)
	if err != nil {
		return st, fmt.Errorf("拉取 %d 赛历: %w", season, err)
	}

	tx, err := in.pool.Begin(ctx)
	if err != nil {
		return st, fmt.Errorf("开启事务: %w", err)
	}
	defer tx.Rollback(ctx)

	for _, race := range races {
		round := jolpica.Atoi(race.Round)
		if round == nil {
			continue
		}
		results, err := api.Results(ctx, season, *round, "qualifying")
		if err != nil {
			return st, fmt.Errorf("拉取 %d 第 %d 站排位: %w", season, *round, err)
		}
		if len(results) == 0 {
			continue
		}
		// 外键兜底：排位成绩里出现、但车手/车队表没有的记录先补上
		for _, r := range results {
			if r.Driver.DriverID != "" {
				if err := upsertDriver(ctx, tx, r.Driver); err != nil {
					return st, err
				}
			}
			if r.Constructor.ConstructorID != "" {
				if err := upsertConstructor(ctx, tx, r.Constructor); err != nil {
					return st, err
				}
			}
		}
		raceID, err := raceIDByRound(ctx, tx, season, *round)
		if err != nil {
			return st, err
		}
		n, err := writeResults(ctx, tx, raceID, "qualifying", results)
		if err != nil {
			return st, err
		}
		st.Results += n
	}

	if err := tx.Commit(ctx); err != nil {
		return st, fmt.Errorf("提交事务: %w", err)
	}
	return st, nil
}
