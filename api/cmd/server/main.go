package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"formula1/api/internal/autosync"
	"formula1/api/internal/config"
	"formula1/api/internal/httpapi"
	"formula1/api/internal/store"
)

func main() {
	cfg := config.Load()
	logger := slog.New(slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))
	slog.SetDefault(logger)

	var st store.Store
	if cfg.DatabaseURL == "" {
		logger.Warn("DATABASE_URL 为空，使用内存示例数据（demo 模式）")
		st = store.NewMemory()
	} else {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		p, err := store.NewPostgres(ctx, cfg.DatabaseURL)
		cancel()
		if err != nil {
			logger.Error("数据库初始化失败", "err", err)
			os.Exit(1)
		}
		defer p.Close()
		st = p
	}

	syncCtx, stopAutoSync := context.WithCancel(context.Background())
	defer stopAutoSync()
	if cfg.AutoSync && cfg.DatabaseURL != "" {
		syncer := autosync.New(st, cfg.DatabaseURL, autosync.Options{
			Interval: cfg.AutoSyncInterval,
			OpenF1:   cfg.AutoSyncOpenF1,
			Logger:   logger,
		})
		syncer.Start(syncCtx)
		logger.Info("自动同步已启用", "interval", cfg.AutoSyncInterval.String(), "openf1", cfg.AutoSyncOpenF1)
	}

	handler := httpapi.NewRouter(st, httpapi.Options{
		Logger:      logger,
		CORSOrigins: cfg.CORSOrigins,
	})

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		logger.Info("API 启动", "addr", "http://localhost:"+cfg.Port)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("HTTP 服务异常", "err", err)
			os.Exit(1)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, os.Interrupt, syscall.SIGTERM)
	<-quit

	logger.Info("正在关闭")
	stopAutoSync()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(ctx); err != nil {
		logger.Error("关闭超时", "err", err)
	}
}
