// Package autosync 在 API 进程内定时检查数据新鲜度，必要时同步当前赛季。
package autosync

import (
	"context"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"formula1/api/internal/ingest"
	"formula1/api/internal/jolpica"
	"formula1/api/internal/openf1"
	"formula1/api/internal/store"
)

const (
	defaultInterval = 24 * time.Hour
	checkEvery      = 10 * time.Minute
	retryBackoff    = time.Hour
	runTimeout      = 45 * time.Minute
)

type Options struct {
	// Interval 数据过期阈值：最近成功同步超过该时长时再次同步。
	Interval time.Duration
	// OpenF1 同时补全练习赛/排位赛/冲刺排位赛。
	OpenF1 bool
	Logger *slog.Logger
}

// Syncer 根据 sync_log 判断数据是否过期，并在后台执行同步。
type Syncer struct {
	store  store.Store
	dsn    string
	opts   Options
	logger *slog.Logger

	mu          sync.Mutex
	running     bool
	nextAttempt time.Time
}

func New(st store.Store, dsn string, opts Options) *Syncer {
	if opts.Interval <= 0 {
		opts.Interval = defaultInterval
	}
	if opts.Logger == nil {
		opts.Logger = slog.Default()
	}
	return &Syncer{store: st, dsn: dsn, opts: opts, logger: opts.Logger}
}

// Start 启动后台检查：进程启动时立即检查一次，之后定时检查。ctx 取消时停止。
func (s *Syncer) Start(ctx context.Context) {
	go func() {
		s.check(ctx)
		every := checkEvery
		if s.opts.Interval < every {
			every = s.opts.Interval
		}
		t := time.NewTicker(every)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-t.C:
				s.check(ctx)
			}
		}
	}()
}

// check 执行一次判断；不在运行中、未到重试时间时跳过。
func (s *Syncer) check(ctx context.Context) {
	s.mu.Lock()
	if s.running {
		s.mu.Unlock()
		return
	}
	s.running = true
	s.mu.Unlock()
	defer func() {
		s.mu.Lock()
		s.running = false
		s.mu.Unlock()
	}()

	at, ok, err := s.store.LastSyncAt(ctx)
	if err != nil {
		s.logger.Warn("自动同步：读取同步时间失败", "err", err)
		return
	}
	now := time.Now()
	if !s.shouldSync(at, ok, now) {
		return
	}

	runCtx, cancel := context.WithTimeout(ctx, runTimeout)
	defer cancel()
	s.logger.Info("自动同步开始", "season", now.Year(), "openf1", s.opts.OpenF1)
	if err := s.run(runCtx, now.Year()); err != nil {
		s.logger.Error("自动同步失败", "err", err)
		s.mu.Lock()
		s.nextAttempt = time.Now().Add(retryBackoff)
		s.mu.Unlock()
		return
	}
	s.logger.Info("自动同步完成", "season", now.Year())
}

// shouldSync 判断当前是否应触发同步（数据缺失或超过阈值，且不在失败退避期）。
func (s *Syncer) shouldSync(at time.Time, ok bool, now time.Time) bool {
	if ok && now.Sub(at) < s.opts.Interval {
		return false
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	return !now.Before(s.nextAttempt)
}

// run 同步当前赛季并记录 sync_log。
func (s *Syncer) run(ctx context.Context, season int) error {
	ing, err := ingest.New(ctx, s.dsn)
	if err != nil {
		return err
	}
	defer ing.Close()

	api := jolpica.New("")
	var of *openf1.Client
	source := "auto:jolpica"
	if s.opts.OpenF1 {
		of = openf1.New("")
		source = "auto:jolpica+openf1"
	}

	logID, err := ing.InsertSyncLog(ctx, season, source)
	if err != nil {
		return fmt.Errorf("写入 sync_log 失败: %w", err)
	}

	rows, syncErr := syncSeason(ctx, ing, api, of, season, s.logger)
	errMsg := ""
	if syncErr != nil {
		errMsg = syncErr.Error()
	}
	if finishErr := ing.FinishSyncLog(ctx, logID, rows, errMsg); finishErr != nil && syncErr == nil {
		return fmt.Errorf("更新 sync_log 失败: %w", finishErr)
	}
	return syncErr
}

func syncSeason(ctx context.Context, ing *ingest.Ingester, api *jolpica.Client, of *openf1.Client, season int, logger *slog.Logger) (int, error) {
	ds, err := ingest.Fetch(ctx, api, season)
	if err != nil {
		return 0, fmt.Errorf("%d 赛季: %w", season, err)
	}
	st, err := ing.Write(ctx, ds)
	if err != nil {
		return 0, fmt.Errorf("%d 赛季写库: %w", season, err)
	}
	rows := st.Results
	logger.Info("自动同步：Jolpica 写入完成",
		"season", season, "races", st.Races, "results", st.Results)

	if of != nil {
		logf := func(format string, args ...any) {
			logger.Info("OpenF1 同步", "msg", fmt.Sprintf(format, args...))
		}
		ofData, err := ingest.FetchOpenF1(ctx, of, season, ds.Races, logf)
		if err != nil {
			return rows, fmt.Errorf("%d 赛季 OpenF1: %w", season, err)
		}
		n, err := ing.WriteOpenF1(ctx, ofData)
		if err != nil {
			return rows, fmt.Errorf("%d 赛季 OpenF1 写库: %w", season, err)
		}
		rows += n
		logger.Info("自动同步：OpenF1 写入完成", "season", season, "results", n)
	}
	return rows, nil
}
