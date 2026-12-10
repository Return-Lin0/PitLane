// Command sync 把 Jolpica 与 OpenF1 的赛季数据同步进 PostgreSQL。
//
// 用法：
//
//	# 同步当前赛季（Jolpica：赛历/正赛/冲刺/积分榜）
//	go run ./cmd/sync
//
//	# 同步 2026 并补全练习赛、排位赛、冲刺排位赛（OpenF1）
//	go run ./cmd/sync -season 2026 -openf1
//
//	# 只看统计不写库
//	go run ./cmd/sync -season 2026 -openf1 -dry-run
//
//	# 离线解析一份 Ergast JSON（不联网、不连库）
//	go run ./cmd/sync -file testdata/races2026.json
package main

import (
	"context"
	"flag"
	"fmt"
	"os"
	"time"

	"formula1/api/internal/ingest"
	"formula1/api/internal/jolpica"
	"formula1/api/internal/openf1"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "同步失败:", err)
		os.Exit(1)
	}
}

func run() error {
	var (
		season  = flag.Int("season", 0, "目标赛季，0 表示当前年份")
		all     = flag.Bool("all", false, "同步 2024 至今的所有赛季（忽略 -season）")
		dryRun  = flag.Bool("dry-run", false, "只拉取并打印统计，不写数据库")
		file    = flag.String("file", "", "从本地 Ergast races JSON 文件解析（离线验证，不联网）")
		baseURL = flag.String("base-url", "", "Jolpica API 基地址，默认 https://api.jolpi.ca/ergast/f1")
		dsn     = flag.String("database-url", os.Getenv("DATABASE_URL"), "PostgreSQL 连接串，默认读 DATABASE_URL")
		of1     = flag.Bool("openf1", false, "同时用 OpenF1 补全练习赛、排位赛、冲刺排位赛成绩")
		of1URL  = flag.String("openf1-url", "", "OpenF1 API 基地址，默认 https://api.openf1.org/v1")
		history = flag.Bool("history", false, "拉取历届分站冠军（配合 -from，默认 2000 年）")
		qualifying = flag.Bool("qualifying", false, "只拉取 Jolpica 排位赛成绩并写入（补 2025 等赛季）")
	from    = flag.Int("from", 2000, "历届冠军起始年份（配合 -history）")
	)
	flag.Parse()

	ctx := context.Background()

	if *file != "" {
		races, err := jolpica.LoadRacesFile(*file)
		if err != nil {
			return err
		}
		fmt.Printf("离线解析 %s：共 %d 站\n", *file, len(races))
		for _, r := range races {
			fmt.Printf("  R%-2s %-40s %s  %s\n", r.Round, r.RaceName, r.Date, r.Circuit.Location.Locality)
			for _, s := range ingest.SessionsOf(r) {
				fmt.Printf("      %-18s %s\n", s.Kind, s.At.Format("2006-01-02 15:04 UTC"))
			}
		}
		return nil
	}

	api := jolpica.New(*baseURL)
	if *qualifying {
		if *season == 0 {
			return fmt.Errorf("-qualifying 需要指定 -season")
		}
		ing, err := ingest.New(ctx, *dsn)
		if err != nil {
			return err
		}
		defer ing.Close()
		n, err := ing.SeasonRaceCount(ctx, *season)
		if err != nil {
			return err
		}
		if n == 0 {
			fmt.Printf("[%d] 赛季尚未导入赛历，先执行主体同步\n", *season)
			if err := runSeason(ctx, ing, api, nil, *season); err != nil {
				return err
			}
		}
		st, err := ing.SyncQualifying(ctx, api, *season)
		if err != nil {
			return err
		}
		fmt.Printf("[%d] 排位写入：%d 条\n", *season, st.Results)
		return nil
	}

	var ofClient *openf1.Client
	if *of1 {
		ofClient = openf1.New(*of1URL)
	}

	years := []int{*season}
	if *season == 0 {
		years = []int{time.Now().Year()}
	}
	if *all {
		years = nil
		for y := 2024; y <= time.Now().Year(); y++ {
			years = append(years, y)
		}
	}

	var ing *ingest.Ingester
	if !*dryRun {
		if *dsn == "" {
			return fmt.Errorf("缺少数据库连接串：请设置 DATABASE_URL 或传 -database-url")
		}
		in, err := ingest.New(ctx, *dsn)
		if err != nil {
			return err
		}
		ing = in
		defer ing.Close()
	}

	// 历届分站冠军（race_history），与赛季同步互不干扰。
	if *history {
		if *dryRun || ing == nil {
			return fmt.Errorf("-history 需要数据库连接，不能与 -dry-run 同时使用")
		}
		// 历史数据请求量大，放慢节流，避免触发 Jolpica 的分钟级限流。
		api.Throttle = 1200 * time.Millisecond
		logID, err := ing.InsertSyncLog(ctx, time.Now().Year(), "jolpica-history")
		if err != nil {
			return fmt.Errorf("写入 sync_log 失败: %w", err)
		}
		rows, syncErr := ing.SyncHistory(ctx, api, *from, logf)
		errMsg := ""
		if syncErr != nil {
			errMsg = syncErr.Error()
		}
		if finishErr := ing.FinishSyncLog(ctx, logID, rows, errMsg); finishErr != nil && syncErr == nil {
			return fmt.Errorf("更新 sync_log 失败: %w", finishErr)
		}
		if syncErr != nil {
			return syncErr
		}
		fmt.Printf("[history] 写入 %d 条历届冠军（%d 年起）\n", rows, *from)
		return nil
	}

	for _, y := range years {
		if *dryRun {
			if err := printDryRun(ctx, api, ofClient, y); err != nil {
				return err
			}
			continue
		}
		if err := runSeason(ctx, ing, api, ofClient, y); err != nil {
			return fmt.Errorf("%d 赛季: %w", y, err)
		}
	}
	return nil
}

// runSeason 同步一个赛季，并在 sync_log 里记录开始与结束（成功或失败都回填）。
func runSeason(ctx context.Context, ing *ingest.Ingester, api *jolpica.Client, ofClient *openf1.Client, season int) error {
	source := "jolpica"
	if ofClient != nil {
		source = "jolpica+openf1"
	}

	logID, err := ing.InsertSyncLog(ctx, season, source)
	if err != nil {
		return fmt.Errorf("写入 sync_log 失败: %w", err)
	}

	rows, syncErr := syncSeason(ctx, ing, api, ofClient, season)

	errMsg := ""
	if syncErr != nil {
		errMsg = syncErr.Error()
	}
	if finishErr := ing.FinishSyncLog(ctx, logID, rows, errMsg); finishErr != nil && syncErr == nil {
		return fmt.Errorf("更新 sync_log 失败: %w", finishErr)
	}
	return syncErr
}

// syncSeason 拉取并写入单个赛季，返回本次写入的成绩条数（正赛/冲刺 + OpenF1 补全）。
func syncSeason(ctx context.Context, ing *ingest.Ingester, api *jolpica.Client, ofClient *openf1.Client, season int) (int, error) {
	ds, err := ingest.Fetch(ctx, api, season)
	if err != nil {
		return 0, fmt.Errorf("%d 赛季: %w", season, err)
	}

	st, err := ing.Write(ctx, ds)
	if err != nil {
		return 0, fmt.Errorf("%d 赛季: %w", season, err)
	}
	fmt.Printf("[%d] 写入完成：赛道 %d，车队 %d，车手 %d，分站 %d，节次 %d，成绩 %d，车手积分 %d，车队积分 %d\n",
		season, st.Circuits, st.Constructors, st.Drivers, st.Races, st.Sessions,
		st.Results, st.DriverStandings, st.ConstructorStandings)

	rows := st.Results
	if ofClient != nil {
		of, err := ingest.FetchOpenF1(ctx, ofClient, season, ds.Races, logf)
		if err != nil {
			return rows, fmt.Errorf("%d 赛季 OpenF1: %w", season, err)
		}
		n, err := ing.WriteOpenF1(ctx, of)
		if err != nil {
			return rows, fmt.Errorf("%d 赛季 OpenF1 写库: %w", season, err)
		}
		rows += n
		fmt.Printf("[%d] OpenF1 补全：%d 节、%d 条成绩\n", season, countOFSessions(of), n)
	}
	return rows, nil
}

// printDryRun 只打印统计，不写库、不写 sync_log。
func printDryRun(ctx context.Context, api *jolpica.Client, ofClient *openf1.Client, season int) error {
	ds, err := ingest.Fetch(ctx, api, season)
	if err != nil {
		return fmt.Errorf("%d 赛季: %w", season, err)
	}

	fmt.Printf("[%d] 分站 %d，车手 %d，车队 %d，成绩 %d 条，积分榜轮次 %d\n",
		season, len(ds.Races), len(ds.Drivers), len(ds.Constructors),
		countResults(ds), len(ds.DriverStandings))
	for _, r := range ds.Races {
		round := jolpica.Atoi(r.Round)
		if round == nil {
			continue
		}
		fmt.Printf("  R%-2s %-40s 正赛 %2d 条", r.Round, r.RaceName, len(ds.Results[*round]))
		if sprint, ok := ds.SprintResults[*round]; ok {
			fmt.Printf("，冲刺 %2d 条", len(sprint))
		}
		fmt.Println()
	}
	if ofClient != nil {
		of, err := ingest.FetchOpenF1(ctx, ofClient, season, ds.Races, logf)
		if err != nil {
			return fmt.Errorf("%d 赛季 OpenF1: %w", season, err)
		}
		fmt.Printf("[%d] OpenF1：%d 节成绩（练习赛/排位赛/冲刺排位）\n", season, countOFSessions(of))
	}
	return nil
}

func logf(format string, args ...any) {
	fmt.Printf(format+"\n", args...)
}

func countResults(ds *ingest.Dataset) int {
	n := 0
	for _, v := range ds.Results {
		n += len(v)
	}
	for _, v := range ds.SprintResults {
		n += len(v)
	}
	return n
}

func countOFSessions(ds *ingest.OpenF1Dataset) int {
	n := 0
	for _, v := range ds.Rounds {
		n += len(v)
	}
	return n
}
