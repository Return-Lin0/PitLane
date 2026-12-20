package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"formula1/api/internal/model"
	"formula1/api/internal/store"
)

func newCompareTestRouter() http.Handler {
	return NewRouter(store.NewMemory(), Options{})
}

type compareEnvelope struct {
	Data model.CompareResponse `json:"data"`
	Meta map[string]string     `json:"meta"`
}

func doGet(t *testing.T, h http.Handler, target string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(http.MethodGet, target, nil)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func decodeErr(t *testing.T, body []byte) errBody {
	t.Helper()
	var e errBody
	if err := json.Unmarshal(body, &e); err != nil {
		t.Fatalf("decode error body: %v (%s)", err, body)
	}
	return e
}

func TestCompareDriversOK(t *testing.T) {
	h := newCompareTestRouter()
	rec := doGet(t, h, "/api/v1/compare/drivers?season=2026&a=russell&b=norris")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %s", rec.Code, rec.Body.String())
	}
	if got := rec.Header().Get("Cache-Control"); got != "public, max-age=60" {
		t.Errorf("Cache-Control = %q, want public, max-age=60", got)
	}
	var env compareEnvelope
	if err := json.Unmarshal(rec.Body.Bytes(), &env); err != nil {
		t.Fatalf("decode: %v", err)
	}
	d := env.Data
	if d.Season != 2026 || d.Type != "drivers" {
		t.Errorf("header mismatch: %+v", d)
	}
	if d.A.ID != "russell" || d.B.ID != "norris" {
		t.Errorf("ids mismatch: a=%s b=%s", d.A.ID, d.B.ID)
	}
	if d.A.Points != 25 || d.A.Wins != 1 || d.A.Podiums != 1 {
		t.Errorf("russell standings fields mismatch: %+v", d.A)
	}
	// memory demo: 两场已完赛（R1/R2），仅 R1 有正赛结果行。
	if len(d.Rounds) != 2 || d.Rounds[0].Round != 1 || d.Rounds[1].Round != 2 {
		t.Fatalf("rounds mismatch: %+v", d.Rounds)
	}
	if len(d.A.Recent) != 2 || !d.A.Recent[0].Participated || d.A.Recent[0].Points != 25 || d.A.Recent[1].Participated {
		t.Errorf("russell recent mismatch: %+v", d.A.Recent)
	}
	if d.A.SampleRaces != 1 || d.A.AvgFinish == nil || *d.A.AvgFinish != 1.0 || d.A.AvgGrid == nil || *d.A.AvgGrid != 2.0 {
		t.Errorf("russell sample metrics mismatch: %+v", d.A)
	}
	if d.A.Poles != nil {
		t.Errorf("russell poles should be nil (no qualifying data in demo), got %v", *d.A.Poles)
	}
	if d.A.FastestLaps == nil || *d.A.FastestLaps != 0 || d.A.DNFs == nil || *d.A.DNFs != 0 {
		t.Errorf("russell fastest/dnf mismatch: %+v", d.A)
	}
	if env.Meta["updatedAt"] == "" {
		t.Errorf("meta.updatedAt missing")
	}
}

func TestCompareTeamsOK(t *testing.T) {
	h := newCompareTestRouter()
	rec := doGet(t, h, "/api/v1/compare/teams?season=2026&a=mercedes&b=mclaren")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, body = %s", rec.Code, rec.Body.String())
	}
	var env compareEnvelope
	if err := json.Unmarshal(rec.Body.Bytes(), &env); err != nil {
		t.Fatalf("decode: %v", err)
	}
	d := env.Data
	if d.Type != "teams" || d.A.ID != "mercedes" || d.B.ID != "mclaren" {
		t.Errorf("header mismatch: %+v", d)
	}
	if d.A.Points != 25 || d.A.Wins != 1 || d.A.Podiums != 1 {
		t.Errorf("mercedes standings mismatch: %+v", d.A)
	}
	if d.A.Poles != nil || d.A.FastestLaps != nil || d.A.AvgGrid != nil {
		t.Errorf("team unsupported metrics should be nil: %+v", d.A)
	}
	if d.A.SampleRaces != 1 || d.A.AvgFinish == nil || *d.A.AvgFinish != 1.0 {
		t.Errorf("mercedes sample metrics mismatch: %+v", d.A)
	}
	if d.A.Nationality != "German" {
		t.Errorf("mercedes nationality = %q, want German", d.A.Nationality)
	}
	if len(d.A.Recent) != 2 || d.A.Recent[0].Points != 25 || d.A.Recent[1].Participated {
		t.Errorf("mercedes recent mismatch: %+v", d.A.Recent)
	}
}

func TestCompareValidation(t *testing.T) {
	h := newCompareTestRouter()
	cases := []struct {
		name   string
		target string
		status int
		code   string
		msg    string
	}{
		{"missing season", "/api/v1/compare/drivers?a=russell&b=norris", 400, "bad_request", "season 必须是有效年份"},
		{"non numeric season", "/api/v1/compare/drivers?season=abc&a=russell&b=norris", 400, "bad_request", "season 必须是有效年份"},
		{"zero season", "/api/v1/compare/drivers?season=0&a=russell&b=norris", 400, "bad_request", "season 必须是有效年份"},
		{"negative season", "/api/v1/compare/teams?season=-1&a=mercedes&b=mclaren", 400, "bad_request", "season 必须是有效年份"},
		{"missing a", "/api/v1/compare/drivers?season=2026&b=norris", 400, "bad_request", "缺少对比对象"},
		{"blank b", "/api/v1/compare/drivers?season=2026&a=russell&b=%20", 400, "bad_request", "缺少对比对象"},
		{"same driver", "/api/v1/compare/drivers?season=2026&a=russell&b=russell", 400, "bad_request", "请选择不同的车手"},
		{"same team", "/api/v1/compare/teams?season=2026&a=mercedes&b=mercedes", 400, "bad_request", "请选择不同的车队"},
		{"unknown driver", "/api/v1/compare/drivers?season=2026&a=russell&b=nobody", 404, "not_found", "对比对象不存在"},
		{"unknown team", "/api/v1/compare/teams?season=2026&a=mercedes&b=nobody", 404, "not_found", "对比对象不存在"},
		{"season without races", "/api/v1/compare/drivers?season=2025&a=russell&b=norris", 404, "not_found", "该赛季暂无对比数据"},
		{"unknown season", "/api/v1/compare/teams?season=1999&a=mercedes&b=mclaren", 404, "not_found", "该赛季暂无对比数据"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			rec := doGet(t, h, c.target)
			if rec.Code != c.status {
				t.Fatalf("status = %d, want %d, body = %s", rec.Code, c.status, rec.Body.String())
			}
			e := decodeErr(t, rec.Body.Bytes())
			if e.Error.Code != c.code || e.Error.Message != c.msg {
				t.Errorf("error = %+v, want code=%q msg=%q", e.Error, c.code, c.msg)
			}
		})
	}
}
