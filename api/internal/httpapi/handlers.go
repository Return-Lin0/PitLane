package httpapi

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"time"

	"formula1/api/internal/store"
)

type Handler struct {
	store  store.Store
	logger *slog.Logger
}

type meta struct {
	UpdatedAt string `json:"updatedAt"`
}

type envelope struct {
	Data any  `json:"data"`
	Meta meta `json:"meta"`
}

type errBody struct {
	Error struct {
		Code    string `json:"code"`
		Message string `json:"message"`
	} `json:"error"`
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, code, msg string) {
	var b errBody
	b.Error.Code = code
	b.Error.Message = msg
	writeJSON(w, status, b)
}

func writeData(w http.ResponseWriter, data any) {
	writeJSON(w, http.StatusOK, envelope{Data: data, Meta: meta{UpdatedAt: time.Now().UTC().Format(time.RFC3339)}})
}

func (h *Handler) fail(w http.ResponseWriter, err error) {
	if errors.Is(err, store.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "数据不存在")
		return
	}
	if h.logger != nil {
		h.logger.Error("query failed", "err", err)
	}
	writeError(w, http.StatusInternalServerError, "internal", "查询失败")
}

func (h *Handler) Health(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// Meta 返回数据新鲜度：最近一次成功同步的完成时间。
// 尚无成功同步记录时 updatedAt 返回空字符串，前端按“暂无更新时间”处理；
// 查询本身失败时返回 500，避免把错误伪装成最新数据。
func (h *Handler) Meta(w http.ResponseWriter, r *http.Request) {
	at, ok, err := h.store.LastSyncAt(r.Context())
	if err != nil {
		h.fail(w, err)
		return
	}
	updatedAt := ""
	if ok {
		updatedAt = at.UTC().Format(time.RFC3339)
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, envelope{
		Data: map[string]string{"updatedAt": updatedAt},
		Meta: meta{UpdatedAt: updatedAt},
	})
}

func (h *Handler) Seasons(w http.ResponseWriter, r *http.Request) {
	v, err := h.store.Seasons(r.Context())
	if err != nil {
		h.fail(w, err)
		return
	}
	setCache(w, 3600)
	writeData(w, v)
}

func (h *Handler) Races(w http.ResponseWriter, r *http.Request) {
	year, err := strconv.Atoi(r.PathValue("year"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "bad_request", "year 必须是数字")
		return
	}
	v, err := h.store.Races(r.Context(), year)
	if err != nil {
		h.fail(w, err)
		return
	}
	setCache(w, 60)
	writeData(w, v)
}

func (h *Handler) Race(w http.ResponseWriter, r *http.Request) {
	year, round, ok := h.pathYearRound(w, r)
	if !ok {
		return
	}
	v, err := h.store.Race(r.Context(), year, round)
	if err != nil {
		h.fail(w, err)
		return
	}
	setCache(w, 60)
	writeData(w, v)
}

func (h *Handler) Results(w http.ResponseWriter, r *http.Request) {
	year, round, ok := h.pathYearRound(w, r)
	if !ok {
		return
	}
	session := r.URL.Query().Get("session")
	if session == "" {
		session = "race"
	}
	switch session {
	case "race", "qualifying", "sprint", "sprint_qualifying", "fp1", "fp2", "fp3":
	default:
		writeError(w, http.StatusBadRequest, "bad_request", "不支持的 session 类型")
		return
	}
	v, err := h.store.Results(r.Context(), year, round, session)
	if err != nil {
		h.fail(w, err)
		return
	}
	setCache(w, 60)
	writeData(w, v)
}

func (h *Handler) DriverStandings(w http.ResponseWriter, r *http.Request) {
	year, ok := h.queryYear(w, r)
	if !ok {
		return
	}
	v, err := h.store.DriverStandings(r.Context(), year)
	if err != nil {
		h.fail(w, err)
		return
	}
	setCache(w, 60)
	writeData(w, v)
}

func (h *Handler) ConstructorStandings(w http.ResponseWriter, r *http.Request) {
	year, ok := h.queryYear(w, r)
	if !ok {
		return
	}
	v, err := h.store.ConstructorStandings(r.Context(), year)
	if err != nil {
		h.fail(w, err)
		return
	}
	setCache(w, 60)
	writeData(w, v)
}

func (h *Handler) Drivers(w http.ResponseWriter, r *http.Request) {
	year, ok := h.queryYear(w, r)
	if !ok {
		return
	}
	v, err := h.store.Drivers(r.Context(), year)
	if err != nil {
		h.fail(w, err)
		return
	}
	setCache(w, 600)
	writeData(w, v)
}

func (h *Handler) Driver(w http.ResponseWriter, r *http.Request) {
	v, err := h.store.Driver(r.Context(), r.PathValue("id"))
	if err != nil {
		h.fail(w, err)
		return
	}
	setCache(w, 3600)
	writeData(w, v)
}

func (h *Handler) Constructors(w http.ResponseWriter, r *http.Request) {
	year, ok := h.queryYear(w, r)
	if !ok {
		return
	}
	v, err := h.store.Constructors(r.Context(), year)
	if err != nil {
		h.fail(w, err)
		return
	}
	setCache(w, 600)
	writeData(w, v)
}

func (h *Handler) Constructor(w http.ResponseWriter, r *http.Request) {
	v, err := h.store.Constructor(r.Context(), r.PathValue("id"))
	if err != nil {
		h.fail(w, err)
		return
	}
	setCache(w, 3600)
	writeData(w, v)
}

// CircuitHistory 返回赛道历届分站冠军；未知 id 也返回空数组（200），前端统一处理。
func (h *Handler) CircuitHistory(w http.ResponseWriter, r *http.Request) {
	v, err := h.store.CircuitHistory(r.Context(), r.PathValue("id"))
	if err != nil {
		h.fail(w, err)
		return
	}
	setCache(w, 3600)
	writeData(w, v)
}

func (h *Handler) pathYearRound(w http.ResponseWriter, r *http.Request) (int, int, bool) {
	year, err := strconv.Atoi(r.PathValue("year"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "bad_request", "year 必须是数字")
		return 0, 0, false
	}
	round, err := strconv.Atoi(r.PathValue("round"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "bad_request", "round 必须是数字")
		return 0, 0, false
	}
	return year, round, true
}

func (h *Handler) queryYear(w http.ResponseWriter, r *http.Request) (int, bool) {
	s := r.URL.Query().Get("season")
	if s == "" {
		s = strconv.Itoa(time.Now().Year())
	}
	year, err := strconv.Atoi(s)
	if err != nil {
		writeError(w, http.StatusBadRequest, "bad_request", "season 必须是数字")
		return 0, false
	}
	return year, true
}
