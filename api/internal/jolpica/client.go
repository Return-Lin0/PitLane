// Package jolpica 是 Jolpica F1（Ergast 兼容）API 的只读客户端。
// 文档：https://github.com/jolpica/jolpica-f1
package jolpica

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

// DefaultBaseURL 是 Jolpica 公共实例。
const DefaultBaseURL = "https://api.jolpi.ca/ergast/f1"

// pageSize 是单页请求条数上限，Jolpica 免费实例建议不超过 100。
const pageSize = 100

// Client 调用 Jolpica API。零值不可用，请用 New。
type Client struct {
	BaseURL string
	HTTP    *http.Client
	// Throttle 是两次请求之间的最小间隔，避免触发限流（Jolpica 建议 ≤ 4 req/s）。
	Throttle time.Duration
}

func New(baseURL string) *Client {
	if baseURL == "" {
		baseURL = DefaultBaseURL
	}
	return &Client{
		BaseURL:  strings.TrimRight(baseURL, "/"),
		HTTP:     &http.Client{Timeout: 30 * time.Second},
		Throttle: 500 * time.Millisecond,
	}
}

// ---------------------------------------------------------------------------
// 数据结构（与 Ergast JSON 对齐）
// ---------------------------------------------------------------------------

type SessionTime struct {
	Date string `json:"date"`
	Time string `json:"time"`
}

type Location struct {
	Lat      string `json:"lat"`
	Long     string `json:"long"`
	Locality string `json:"locality"`
	Country  string `json:"country"`
}

type Circuit struct {
	CircuitID   string   `json:"circuitId"`
	URL         string   `json:"url"`
	CircuitName string   `json:"circuitName"`
	Location    Location `json:"Location"`
}

type Race struct {
	Season         string       `json:"season"`
	Round          string       `json:"round"`
	URL            string       `json:"url"`
	RaceName       string       `json:"raceName"`
	Circuit        Circuit      `json:"Circuit"`
	Date           string       `json:"date"`
	Time           string       `json:"time"`
	FirstPractice  *SessionTime `json:"FirstPractice"`
	SecondPractice *SessionTime `json:"SecondPractice"`
	ThirdPractice  *SessionTime `json:"ThirdPractice"`
	Sprint         *SessionTime `json:"Sprint"`
	Qualifying     *SessionTime `json:"Qualifying"`
	// SprintShootout 是旧字段名（2021–2022 冲刺排位），SprintQualifying 是 2023 起的字段名。
	SprintShootout   *SessionTime `json:"SprintShootout"`
	SprintQualifying *SessionTime `json:"SprintQualifying"`
}

type Driver struct {
	DriverID        string `json:"driverId"`
	PermanentNumber string `json:"permanentNumber"`
	Code            string `json:"code"`
	GivenName       string `json:"givenName"`
	FamilyName      string `json:"familyName"`
	DateOfBirth     string `json:"dateOfBirth"`
	Nationality     string `json:"nationality"`
	URL             string `json:"url"`
}

type Constructor struct {
	ConstructorID string `json:"constructorId"`
	URL           string `json:"url"`
	Name          string `json:"name"`
	Nationality   string `json:"nationality"`
}

type LapTime struct {
	Millis string `json:"millis"`
	Time   string `json:"time"`
}

type FastestLap struct {
	Rank string  `json:"rank"`
	Lap  string  `json:"lap"`
	Time LapTime `json:"Time"`
}

type Result struct {
	Number       string      `json:"number"`
	Position     string      `json:"position"`
	PositionText string      `json:"positionText"`
	Points       string      `json:"points"`
	Driver       Driver      `json:"Driver"`
	Constructor  Constructor `json:"Constructor"`
	Grid         string      `json:"grid"`
	Laps         string      `json:"laps"`
	Status       string      `json:"status"`
	Time         *LapTime    `json:"Time"`
	FastestLap   *FastestLap `json:"FastestLap"`
	Q1           string      `json:"Q1,omitempty"`
	Q2           string      `json:"Q2,omitempty"`
	Q3           string      `json:"Q3,omitempty"`
}

type RaceWithResults struct {
	Race
	Results []Result `json:"Results"`
	// SprintResults 是冲刺赛成绩的字段名（正赛成绩为 Results）。
	SprintResults []Result `json:"SprintResults"`
	// QualifyingResults 是排位赛成绩字段（/qualifying 端点返回）。
	QualifyingResults []Result `json:"QualifyingResults"`
}

type DriverStanding struct {
	Position     string        `json:"position"`
	PositionText string        `json:"positionText"`
	Points       string        `json:"points"`
	Wins         string        `json:"wins"`
	Driver       Driver        `json:"Driver"`
	Constructors []Constructor `json:"Constructors"`
}

type ConstructorStanding struct {
	Position     string      `json:"position"`
	PositionText string      `json:"positionText"`
	Points       string      `json:"points"`
	Wins         string      `json:"wins"`
	Constructor  Constructor `json:"Constructor"`
}

type StandingsList struct {
	Season               string                `json:"season"`
	Round                string                `json:"round"`
	DriverStandings      []DriverStanding      `json:"DriverStandings"`
	ConstructorStandings []ConstructorStanding `json:"ConstructorStandings"`
}

// ---------------------------------------------------------------------------
// 响应包装
// ---------------------------------------------------------------------------

// count 兼容字符串/数字两种形态的 limit、offset、total。
type count int

func (c *count) UnmarshalJSON(b []byte) error {
	s := strings.TrimSpace(string(b))
	s = strings.Trim(s, `"`)
	if s == "" {
		*c = 0
		return nil
	}
	n, err := strconv.Atoi(s)
	if err != nil {
		return fmt.Errorf("解析分页数字 %q: %w", s, err)
	}
	*c = count(n)
	return nil
}

type envelope struct {
	Limit  count `json:"limit"`
	Offset count `json:"offset"`
	Total  count `json:"total"`
}

type racesResp struct {
	MRData struct {
		envelope
		RaceTable struct {
			Season string `json:"season"`
			Races  []Race `json:"Races"`
		} `json:"RaceTable"`
	} `json:"MRData"`
}

type resultsResp struct {
	MRData struct {
		envelope
		RaceTable struct {
			Season string            `json:"season"`
			Round  string            `json:"round"`
			Races  []RaceWithResults `json:"Races"`
		} `json:"RaceTable"`
	} `json:"MRData"`
}

type driversResp struct {
	MRData struct {
		envelope
		DriverTable struct {
			Season  string   `json:"season"`
			Drivers []Driver `json:"Drivers"`
		} `json:"DriverTable"`
	} `json:"MRData"`
}

type constructorsResp struct {
	MRData struct {
		envelope
		ConstructorTable struct {
			Season       string        `json:"season"`
			Constructors []Constructor `json:"Constructors"`
		} `json:"ConstructorTable"`
	} `json:"MRData"`
}

type driverStandingsResp struct {
	MRData struct {
		envelope
		StandingsTable struct {
			Season         string          `json:"season"`
			StandingsLists []StandingsList `json:"StandingsLists"`
		} `json:"StandingsTable"`
	} `json:"MRData"`
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

func (c *Client) get(ctx context.Context, path string, q url.Values, out any) error {
	u := c.BaseURL + path
	if len(q) > 0 {
		u += "?" + q.Encode()
	}

	// Jolpica 免费实例会限流（429），按 Retry-After 或指数退避重试。
	const maxAttempts = 5
	var lastErr error
	for attempt := 1; attempt <= maxAttempts; attempt++ {
		if attempt > 1 && c.Throttle > 0 {
			time.Sleep(c.Throttle)
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
		if err != nil {
			return err
		}
		req.Header.Set("User-Agent", "formula1-site/0.2 (data sync)")

		resp, err := c.HTTP.Do(req)
		if err != nil {
			return fmt.Errorf("请求 %s 失败: %w", u, err)
		}

		if resp.StatusCode == http.StatusTooManyRequests || resp.StatusCode == http.StatusServiceUnavailable {
			wait := retryAfter(resp, attempt)
			body, _ := io.ReadAll(io.LimitReader(resp.Body, 256))
			resp.Body.Close()
			lastErr = fmt.Errorf("请求 %s 返回 %d: %s", u, resp.StatusCode, strings.TrimSpace(string(body)))
			if attempt == maxAttempts {
				return lastErr
			}
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(wait):
			}
			continue
		}

		if resp.StatusCode != http.StatusOK {
			body, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
			resp.Body.Close()
			return fmt.Errorf("请求 %s 返回 %d: %s", u, resp.StatusCode, strings.TrimSpace(string(body)))
		}

		err = json.NewDecoder(resp.Body).Decode(out)
		resp.Body.Close()
		if err != nil {
			return fmt.Errorf("解析 %s 响应失败: %w", u, err)
		}
		if c.Throttle > 0 {
			time.Sleep(c.Throttle)
		}
		return nil
	}
	return lastErr
}

// retryAfter 读取 Retry-After 头（秒），没有则按尝试次数递增退避。
func retryAfter(resp *http.Response, attempt int) time.Duration {
	if v := resp.Header.Get("Retry-After"); v != "" {
		if sec, err := strconv.Atoi(strings.TrimSpace(v)); err == nil && sec > 0 && sec <= 120 {
			return time.Duration(sec) * time.Second
		}
	}
	return time.Duration(attempt) * 3 * time.Second
}

func page(offset int) url.Values {
	return url.Values{
		"limit":  {strconv.Itoa(pageSize)},
		"offset": {strconv.Itoa(offset)},
	}
}

// Races 拉取某赛季全部分站（自动分页）。
func (c *Client) Races(ctx context.Context, season int) ([]Race, error) {
	var all []Race
	for offset := 0; ; {
		var r racesResp
		if err := c.get(ctx, fmt.Sprintf("/%d.json", season), page(offset), &r); err != nil {
			return nil, err
		}
		all = append(all, r.MRData.RaceTable.Races...)
		offset += len(r.MRData.RaceTable.Races)
		if len(r.MRData.RaceTable.Races) == 0 || offset >= int(r.MRData.Total) {
			break
		}
	}
	return all, nil
}

// Results 拉取某站某一 session 的完整成绩。kind 取 "results" 或 "sprint"。
func (c *Client) Results(ctx context.Context, season, round int, kind string) ([]Result, error) {
	var all []Result
	for offset := 0; ; {
		var r resultsResp
		path := fmt.Sprintf("/%d/%d/%s.json", season, round, kind)
		if err := c.get(ctx, path, page(offset), &r); err != nil {
			return nil, err
		}
		var got int
		for _, race := range r.MRData.RaceTable.Races {
			var items []Result
			switch kind {
			case "qualifying":
				items = race.QualifyingResults
			case "sprint":
				items = race.SprintResults
			default:
				items = race.Results
				if len(items) == 0 {
					items = race.SprintResults
				} else if len(race.SprintResults) > 0 {
					items = append(items, race.SprintResults...)
				}
			}
			all = append(all, items...)
			got += len(items)
		}
		offset += got
		if got == 0 || offset >= int(r.MRData.Total) {
			break
		}
	}
	return all, nil
}

// Drivers 拉取某赛季参赛车手。
func (c *Client) Drivers(ctx context.Context, season int) ([]Driver, error) {
	var all []Driver
	for offset := 0; ; {
		var r driversResp
		if err := c.get(ctx, fmt.Sprintf("/%d/drivers.json", season), page(offset), &r); err != nil {
			return nil, err
		}
		all = append(all, r.MRData.DriverTable.Drivers...)
		offset += len(r.MRData.DriverTable.Drivers)
		if len(r.MRData.DriverTable.Drivers) == 0 || offset >= int(r.MRData.Total) {
			break
		}
	}
	return all, nil
}

// Constructors 拉取某赛季参赛车队。
func (c *Client) Constructors(ctx context.Context, season int) ([]Constructor, error) {
	var all []Constructor
	for offset := 0; ; {
		var r constructorsResp
		if err := c.get(ctx, fmt.Sprintf("/%d/constructors.json", season), page(offset), &r); err != nil {
			return nil, err
		}
		all = append(all, r.MRData.ConstructorTable.Constructors...)
		offset += len(r.MRData.ConstructorTable.Constructors)
		if len(r.MRData.ConstructorTable.Constructors) == 0 || offset >= int(r.MRData.Total) {
			break
		}
	}
	return all, nil
}

// DriverStandings 拉取某赛季车手积分榜（按轮次返回全部列表）。
func (c *Client) DriverStandings(ctx context.Context, season int) ([]StandingsList, error) {
	var all []StandingsList
	for offset := 0; ; {
		var r driverStandingsResp
		if err := c.get(ctx, fmt.Sprintf("/%d/driverStandings.json", season), page(offset), &r); err != nil {
			return nil, err
		}
		all = append(all, r.MRData.StandingsTable.StandingsLists...)
		offset += len(r.MRData.StandingsTable.StandingsLists)
		if len(r.MRData.StandingsTable.StandingsLists) == 0 || offset >= int(r.MRData.Total) {
			break
		}
	}
	return all, nil
}

// ConstructorStandings 拉取某赛季车队积分榜（按轮次返回全部列表）。
func (c *Client) ConstructorStandings(ctx context.Context, season int) ([]StandingsList, error) {
	var all []StandingsList
	for offset := 0; ; {
		var r driverStandingsResp
		if err := c.get(ctx, fmt.Sprintf("/%d/constructorStandings.json", season), page(offset), &r); err != nil {
			return nil, err
		}
		all = append(all, r.MRData.StandingsTable.StandingsLists...)
		offset += len(r.MRData.StandingsTable.StandingsLists)
		if len(r.MRData.StandingsTable.StandingsLists) == 0 || offset >= int(r.MRData.Total) {
			break
		}
	}
	return all, nil
}

// LoadRacesFile 读取本地保存的 Ergast races JSON（例如人工 dump），用于离线验证解析。
func LoadRacesFile(path string) ([]Race, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var r racesResp
	if err := json.Unmarshal(b, &r); err != nil {
		return nil, fmt.Errorf("解析 %s 失败: %w", path, err)
	}
	return r.MRData.RaceTable.Races, nil
}

// ---------------------------------------------------------------------------
// 字段转换 helper（供 ingest 使用）
// ---------------------------------------------------------------------------

// Atoi 把 Ergast 的字符串数字转 int，空值或非法值返回 nil。
func Atoi(s string) *int {
	if s == "" {
		return nil
	}
	n, err := strconv.Atoi(s)
	if err != nil {
		return nil
	}
	return &n
}

// Atof 把 Ergast 的字符串数字转 float64，空值返回 0。
func Atof(s string) float64 {
	f, err := strconv.ParseFloat(s, 64)
	if err != nil {
		return 0
	}
	return f
}

// ParseUTC 拼接 date + time 并解析为 UTC 时间，time 为空时返回 nil。
func ParseUTC(date, clock string) *time.Time {
	if date == "" || clock == "" {
		return nil
	}
	ts := strings.TrimSuffix(date+"T"+clock, "Z") + "Z"
	t, err := time.Parse(time.RFC3339, ts)
	if err != nil {
		return nil
	}
	return &t
}

// ParseLapTime 解析 "1:22.670" 或 "22.670" 形式的圈速为毫秒。
// Jolpica 的 FastestLap.Time 只有 time 字符串，没有 millis 字段。
func ParseLapTime(s string) (int64, error) {
	s = strings.TrimSpace(s)
	if s == "" {
		return 0, fmt.Errorf("空圈速")
	}
	parts := strings.Split(s, ":")
	var minutes, seconds float64
	var err error
	switch len(parts) {
	case 1:
		seconds, err = strconv.ParseFloat(parts[0], 64)
	case 2:
		minutes, err = strconv.ParseFloat(parts[0], 64)
		if err == nil {
			seconds, err = strconv.ParseFloat(parts[1], 64)
		}
	default:
		return 0, fmt.Errorf("无法解析圈速 %q", s)
	}
	if err != nil {
		return 0, fmt.Errorf("无法解析圈速 %q: %w", s, err)
	}
	return int64((minutes*60+seconds)*1000 + 0.5), nil
}
