// Package httpapi 暴露只读 REST 接口。
package httpapi

import (
	"log/slog"
	"net/http"
	"strconv"
	"time"

	"formula1/api/internal/store"
)

type Options struct {
	Logger      *slog.Logger
	CORSOrigins []string
}

func NewRouter(st store.Store, opts Options) http.Handler {
	h := &Handler{store: st, logger: opts.Logger}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", h.Health)
	mux.HandleFunc("GET /api/v1/meta", h.Meta)
	mux.HandleFunc("GET /api/v1/seasons", h.Seasons)
	mux.HandleFunc("GET /api/v1/seasons/{year}/races", h.Races)
	mux.HandleFunc("GET /api/v1/races/{year}/{round}", h.Race)
	mux.HandleFunc("GET /api/v1/races/{year}/{round}/results", h.Results)
	mux.HandleFunc("GET /api/v1/standings/drivers", h.DriverStandings)
	mux.HandleFunc("GET /api/v1/standings/constructors", h.ConstructorStandings)
	mux.HandleFunc("GET /api/v1/drivers", h.Drivers)
	mux.HandleFunc("GET /api/v1/drivers/{id}", h.Driver)
	mux.HandleFunc("GET /api/v1/constructors", h.Constructors)
	mux.HandleFunc("GET /api/v1/constructors/{id}", h.Constructor)
	mux.HandleFunc("GET /api/v1/circuits/{id}/history", h.CircuitHistory)
	mux.HandleFunc("GET /api/v1/compare/drivers", h.CompareDrivers)
	mux.HandleFunc("GET /api/v1/compare/teams", h.CompareTeams)

	return withRecover(opts.Logger,
		withLogging(opts.Logger,
			withCORS(opts.CORSOrigins, mux)))
}

func withCORS(origins []string, next http.Handler) http.Handler {
	allowed := map[string]bool{}
	for _, o := range origins {
		allowed[o] = true
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" && allowed[origin] {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (s *statusRecorder) WriteHeader(code int) {
	s.status = code
	s.ResponseWriter.WriteHeader(code)
}

func withLogging(logger *slog.Logger, next http.Handler) http.Handler {
	if logger == nil {
		return next
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rec, r)
		logger.Info("http",
			"method", r.Method,
			"path", r.URL.Path,
			"status", rec.status,
			"dur_ms", time.Since(start).Milliseconds(),
		)
	})
}

func withRecover(logger *slog.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if v := recover(); v != nil {
				if logger != nil {
					logger.Error("panic", "err", v, "path", r.URL.Path)
				}
				writeError(w, http.StatusInternalServerError, "internal", "服务内部错误")
			}
		}()
		next.ServeHTTP(w, r)
	})
}

// 静态资源缓存策略：赛历/成绩变化快，短缓存；档案类长缓存。
func setCache(w http.ResponseWriter, seconds int) {
	w.Header().Set("Cache-Control", "public, max-age="+strconv.Itoa(seconds))
}
