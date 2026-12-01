// Package openf1 访问 OpenF1 公开数据 API（https://api.openf1.org/v1）。
//
// OpenF1 免费、无需 Key，提供 2023 年至今各站的练习赛、排位赛、冲刺排位、
// 冲刺赛、正赛成绩。Jolpica/Ergast 只有正赛与冲刺成绩，练习赛和冲刺排位
// 需要由本包补全。
package openf1

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"time"
)

// DefaultBaseURL 是 OpenF1 的 API 根地址。
const DefaultBaseURL = "https://api.openf1.org/v1"

// Client 是 OpenF1 的最小 HTTP 客户端。
type Client struct {
	BaseURL  string
	HTTP     *http.Client
	Throttle time.Duration // 两次请求之间的间隔，避免触发限流
}

// New 创建客户端。baseURL 为空时使用默认地址。
func New(baseURL string) *Client {
	if baseURL == "" {
		baseURL = DefaultBaseURL
	}
	return &Client{
		BaseURL:  baseURL,
		HTTP:     &http.Client{Timeout: 30 * time.Second},
		Throttle: 2 * time.Second, // OpenF1 免费额度约 30 次/分钟
	}
}

// Session 是 OpenF1 的一场会话（练习赛/排位赛/冲刺排位/冲刺/正赛）。
type Session struct {
	SessionKey       int    `json:"session_key"`
	SessionType      string `json:"session_type"` // Practice | Qualifying | Race
	SessionName      string `json:"session_name"` // Practice 1 / Qualifying / Sprint Qualifying / Sprint / Race
	DateStart        string `json:"date_start"`   // RFC3339 (UTC)
	MeetingKey       int    `json:"meeting_key"`
	CircuitShortName string `json:"circuit_short_name"`
	CountryName      string `json:"country_name"`
	Location         string `json:"location"`
	GMTDelta         string `json:"gmt_offset"` // 如 "11:00:00"
	Year             int    `json:"year"`
	IsCancelled      bool   `json:"is_cancelled"`
}

// LocalDate 返回会话开始时刻在赛道当地时区的日期（YYYY-MM-DD）。
func (s Session) LocalDate() (string, error) {
	t, err := time.Parse(time.RFC3339, s.DateStart)
	if err != nil {
		return "", err
	}
	off, err := parseGMTDelta(s.GMTDelta)
	if err != nil {
		return "", err
	}
	return t.Add(off).Format("2006-01-02"), nil
}

// Result 是某一节会话的成绩条目。
type Result struct {
	Position     flexInt         `json:"position"`
	DriverNumber flexInt         `json:"driver_number"`
	Laps         flexInt         `json:"number_of_laps"`
	DNF          bool            `json:"dnf"`
	DNS          bool            `json:"dns"`
	DSQ          bool            `json:"dsq"`
	Duration     json.RawMessage `json:"duration"`      // 秒；排位赛为 [Q1,Q2,Q3]
	Gap          json.RawMessage `json:"gap_to_leader"` // 同 duration 结构
	MeetingKey   flexInt         `json:"meeting_key"`
	SessionKey   flexInt         `json:"session_key"`
}

// flexInt 兼容 OpenF1 中数字与字符串混用的整数字段（如 position 偶尔为 ""）。
type flexInt int

func (f *flexInt) UnmarshalJSON(b []byte) error {
	if len(b) == 0 || string(b) == "null" {
		*f = 0
		return nil
	}
	var n int
	if err := json.Unmarshal(b, &n); err == nil {
		*f = flexInt(n)
		return nil
	}
	var s string
	if err := json.Unmarshal(b, &s); err == nil {
		v, err := strconv.Atoi(s)
		if err != nil {
			// OpenF1 偶尔用 "RT"（retired）、"DNS" 等文本占位名次/号码，按 0 处理
			*f = 0
			return nil
		}
		*f = flexInt(v)
		return nil
	}
	return fmt.Errorf("无效的整数字段: %s", b)
}

// BestLap 返回本节的最佳圈速（秒）。排位赛取 Q1/Q2/Q3 中最好的一圈。
func (r Result) BestLap() *float64 {
	return bestValue(r.Duration)
}

// Sessions 拉取某个赛季的全部会话。
func (c *Client) Sessions(ctx context.Context, year int) ([]Session, error) {
	q := url.Values{}
	q.Set("year", strconv.Itoa(year))
	var out []Session
	if err := c.get(ctx, "/sessions?"+q.Encode(), &out); err != nil {
		return nil, err
	}
	return out, nil
}

// SessionResult 拉取某一节的成绩。
func (c *Client) SessionResult(ctx context.Context, sessionKey int) ([]Result, error) {
	q := url.Values{}
	q.Set("session_key", strconv.Itoa(sessionKey))
	var out []Result
	if err := c.get(ctx, "/session_result?"+q.Encode(), &out); err != nil {
		return nil, err
	}
	return out, nil
}

// HTTPError 表示 OpenF1 返回了非 200 状态（404 表示该节还没有成绩）。
type HTTPError struct {
	Status int
	URL    string
}

func (e *HTTPError) Error() string { return fmt.Sprintf("请求 %s: 状态 %d", e.URL, e.Status) }

func (c *Client) get(ctx context.Context, path string, out any) error {
	if c.Throttle > 0 {
		time.Sleep(c.Throttle)
	}
	u := c.BaseURL + path
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "formula1-zh/0.1 (personal project)")
	resp, err := c.HTTP.Do(req)
	if err != nil {
		return fmt.Errorf("请求 %s: %w", u, err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return &HTTPError{Status: resp.StatusCode, URL: u}
	}
	if err := json.NewDecoder(resp.Body).Decode(out); err != nil {
		return fmt.Errorf("解析 %s: %w", u, err)
	}
	return nil
}

// parseGMTDelta 把 "11:00:00" / "-04:00:00" 解析为 time.Duration。
func parseGMTDelta(s string) (time.Duration, error) {
	if s == "" {
		return 0, nil
	}
	sign := time.Duration(1)
	if s[0] == '-' {
		sign = -1
		s = s[1:]
	} else if s[0] == '+' {
		s = s[1:]
	}
	t, err := time.Parse("15:04:05", s)
	if err != nil {
		return 0, err
	}
	d := time.Duration(t.Hour())*time.Hour + time.Duration(t.Minute())*time.Minute + time.Duration(t.Second())*time.Second
	return sign * d, nil
}

// bestValue 兼容单值（练习赛）与数组（排位赛）两种 duration 结构。
func bestValue(raw json.RawMessage) *float64 {
	if len(raw) == 0 {
		return nil
	}
	var one *float64
	if err := json.Unmarshal(raw, &one); err == nil {
		return one
	}
	var many []*float64
	if err := json.Unmarshal(raw, &many); err == nil {
		var best *float64
		for _, v := range many {
			if v == nil {
				continue
			}
			if best == nil || *v < *best {
				best = v
			}
		}
		return best
	}
	return nil
}
