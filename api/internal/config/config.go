// Package config 从环境变量读取服务配置。
package config

import (
	"os"
	"strings"
)

type Config struct {
	Port        string
	DatabaseURL string
	CORSOrigins []string
}

func Load() Config {
	return Config{
		Port:        env("PORT", "8080"),
		DatabaseURL: os.Getenv("DATABASE_URL"),
		CORSOrigins: splitCSV(env("CORS_ORIGINS", "http://localhost:5173")),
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
