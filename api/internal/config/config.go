// Package config 从环境变量读取服务配置。
package config

import (
	"os"
	"strings"
	"time"
)

type Config struct {
	Port        string
	DatabaseURL string
	CORSOrigins []string
	// AutoSync 在 API 进程内定时同步当前赛季（DATABASE_URL 存在时生效）。
	AutoSync         bool
	AutoSyncInterval time.Duration
	AutoSyncOpenF1   bool
}

func Load() Config {
	interval := 24 * time.Hour
	if raw := os.Getenv("AUTO_SYNC_INTERVAL"); raw != "" {
		if d, err := time.ParseDuration(raw); err == nil && d > 0 {
			interval = d
		}
	}
	return Config{
		Port:             env("PORT", "8080"),
		DatabaseURL:      os.Getenv("DATABASE_URL"),
		CORSOrigins:      splitCSV(env("CORS_ORIGINS", "http://localhost:5173")),
		AutoSync:         env("AUTO_SYNC", "1") != "0",
		AutoSyncInterval: interval,
		AutoSyncOpenF1:   env("AUTO_SYNC_OPENF1", "1") != "0",
	}
}

func env(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func splitCSV(s string) []string {
	var out []string
	for _, p := range strings.Split(s, ",") {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}
