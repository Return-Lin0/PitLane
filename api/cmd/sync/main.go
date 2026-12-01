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

	for _, y := range years {
		ds, err := ingest.Fetch(ctx, api, y)
		if err != nil {
			return fmt.Errorf("%d 赛季: %w", y, err)
		}

		if *dryRun {
			fmt.Printf("[%d] 分站 %d，车手 %d，车队 %d，成绩 %d 条，积分榜轮次 %d\n",
				y, len(ds.Races), len(ds.Drivers), len(ds.Constructors),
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
				of, err := ingest.FetchOpenF1(ctx, ofClient, y, ds.Races, logf)
				if err != nil {
					return fmt.Errorf("%d 赛季 OpenF1: %w", y, err)
				}
				fmt.Printf("[%d] OpenF1：%d 节成绩（练习赛/排位赛/冲刺排位）\n", y, countOFSessions(of))
			}
			continue
		}

		st, err := ing.Write(ctx, ds)
		if err != nil {
			return fmt.Errorf("%d 赛季: %w", y, err)
		}
		fmt.Printf("[%d] 写入完成：赛道 %d，车队 %d，车手 %d，分站 %d，节次 %d，成绩 %d，车手积分 %d，车队积分 %d\n",
			y, st.Circuits, st.Constructors, st.Drivers, st.Races, st.Sessions,
			st.Results, st.DriverStandings, st.ConstructorStandings)

		if ofClient != nil {
			of, err := ingest.FetchOpenF1(ctx, ofClient, y, ds.Races, logf)
			if err != nil {
				return fmt.Errorf("%d 赛季 OpenF1: %w", y, err)
			}
			n, err := ing.WriteOpenF1(ctx, of)
			if err != nil {
				return fmt.Errorf("%d 赛季 OpenF1 写库: %w", y, err)
			}
			fmt.Printf("[%d] OpenF1 补全：%d 节、%d 条成绩\n", y, countOFSessions(of), n)
		}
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
