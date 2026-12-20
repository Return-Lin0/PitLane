package httpapi

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"formula1/api/internal/compare"
	"formula1/api/internal/model"
	"formula1/api/internal/store"
)

// parseCompareQuery 按顺序校验 compare 接口的 season / a / b 参数。
func parseCompareQuery(w http.ResponseWriter, r *http.Request, kindLabel string) (season int, a, b string, ok bool) {
	q := r.URL.Query()
	seasonStr := strings.TrimSpace(q.Get("season"))
	season, err := strconv.Atoi(seasonStr)
	if seasonStr == "" || err != nil || season <= 0 {
		writeError(w, http.StatusBadRequest, "bad_request", "season 必须是有效年份")
		return 0, "", "", false
	}
	a = strings.TrimSpace(q.Get("a"))
	b = strings.TrimSpace(q.Get("b"))
	if a == "" || b == "" {
		writeError(w, http.StatusBadRequest, "bad_request", "缺少对比对象")
		return 0, "", "", false
	}
	if a == b {
		writeError(w, http.StatusBadRequest, "bad_request", "请选择不同的"+kindLabel)
		return 0, "", "", false
	}
	return season, a, b, true
}

func (h *Handler) seasonResults(ctx context.Context, season int, session string) ([]model.SeasonResult, error) {
	v, err := h.store.SeasonResults(ctx, season, session)
	if errors.Is(err, store.ErrNotFound) {
		return []model.SeasonResult{}, nil
	}
	return v, err
}

// CompareDrivers 返回当季两位车手的对比数据。
func (h *Handler) CompareDrivers(w http.ResponseWriter, r *http.Request) {
	season, a, b, ok := parseCompareQuery(w, r, "车手")
	if !ok {
		return
	}
	standings, err := h.store.DriverStandings(r.Context(), season)
	if err != nil {
		h.fail(w, err)
		return
	}
	if len(standings) == 0 {
		writeError(w, http.StatusNotFound, "not_found", "该赛季暂无对比数据")
		return
	}
	sa, okA := findDriverStanding(standings, a)
	sb, okB := findDriverStanding(standings, b)
	if !okA || !okB {
		writeError(w, http.StatusNotFound, "not_found", "对比对象不存在")
		return
	}
	races, err := h.store.Races(r.Context(), season)
	if errors.Is(err, store.ErrNotFound) || (err == nil && len(races) == 0) {
		writeError(w, http.StatusNotFound, "not_found", "该赛季暂无对比数据")
		return
	}
	if err != nil {
		h.fail(w, err)
		return
	}
	drivers, err := h.store.Drivers(r.Context(), season)
	if err != nil && !errors.Is(err, store.ErrNotFound) {
		h.fail(w, err)
		return
	}
	info := make(map[string]model.Driver, len(drivers))
	for _, d := range drivers {
		info[d.ID] = d
	}
	raceResults, err := h.seasonResults(r.Context(), season, "race")
	if err != nil {
		h.fail(w, err)
		return
	}
	qualiResults, err := h.seasonResults(r.Context(), season, "qualifying")
	if err != nil {
		h.fail(w, err)
		return
	}
	resp := compare.BuildDrivers(season, sa, sb, info, races, raceResults, qualiResults)
	setCache(w, 60)
	writeData(w, resp)
}

// CompareTeams 返回当季两支车队的对比数据。
func (h *Handler) CompareTeams(w http.ResponseWriter, r *http.Request) {
	season, a, b, ok := parseCompareQuery(w, r, "车队")
	if !ok {
		return
	}
	standings, err := h.store.ConstructorStandings(r.Context(), season)
	if err != nil {
		h.fail(w, err)
		return
	}
	if len(standings) == 0 {
		writeError(w, http.StatusNotFound, "not_found", "该赛季暂无对比数据")
		return
	}
	sa, okA := findConstructorStanding(standings, a)
	sb, okB := findConstructorStanding(standings, b)
	if !okA || !okB {
		writeError(w, http.StatusNotFound, "not_found", "对比对象不存在")
		return
	}
	races, err := h.store.Races(r.Context(), season)
	if errors.Is(err, store.ErrNotFound) || (err == nil && len(races) == 0) {
		writeError(w, http.StatusNotFound, "not_found", "该赛季暂无对比数据")
		return
	}
	if err != nil {
		h.fail(w, err)
		return
	}
	constructors, err := h.store.Constructors(r.Context(), season)
	if err != nil && !errors.Is(err, store.ErrNotFound) {
		h.fail(w, err)
		return
	}
	info := make(map[string]model.Constructor, len(constructors))
	for _, c := range constructors {
		info[c.ID] = c
	}
	raceResults, err := h.seasonResults(r.Context(), season, "race")
	if err != nil {
		h.fail(w, err)
		return
	}
	resp := compare.BuildTeams(season, sa, sb, info, races, raceResults)
	setCache(w, 60)
	writeData(w, resp)
}

func findDriverStanding(list []model.DriverStanding, id string) (model.DriverStanding, bool) {
	for _, s := range list {
		if s.DriverID == id {
			return s, true
		}
	}
	return model.DriverStanding{}, false
}

func findConstructorStanding(list []model.ConstructorStanding, id string) (model.ConstructorStanding, bool) {
	for _, s := range list {
		if s.TeamID == id {
			return s, true
		}
	}
	return model.ConstructorStanding{}, false
}
