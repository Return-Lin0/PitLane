// Package model 定义 API 对外输出的数据结构。
package model

import "time"

type Circuit struct {
	ID       string   `json:"id"`
	Name     string   `json:"name"`
	Locality string   `json:"locality"`
	Country  string   `json:"country"`
	Timezone string   `json:"timezone,omitempty"` // IANA 名称，如 Europe/London
	Lat      *float64 `json:"lat,omitempty"`
	Lng      *float64 `json:"lng,omitempty"`
	URL      string   `json:"url,omitempty"`
	LengthKm *float64 `json:"lengthKm,omitempty"`
	Corners  *int     `json:"corners,omitempty"`
}

type Session struct {
	Kind     string    `json:"kind"`
	StartsAt time.Time `json:"startsAt"`
	Status   string    `json:"status"`
}

type PodiumEntry struct {
	Position int    `json:"position"`
	DriverID string `json:"driverId"`
	Name     string `json:"name"`
	Team     string `json:"team"`
}

type Race struct {
	Season   int           `json:"season"`
	Round    int           `json:"round"`
	Name     string        `json:"name"`
	Circuit  Circuit       `json:"circuit"`
	Date     string        `json:"date"` // YYYY-MM-DD
	Time     *string       `json:"time,omitempty"`
	Status   string        `json:"status"` // upcoming | live | finished
	Sessions []Session     `json:"sessions,omitempty"`
	Podium   []PodiumEntry `json:"podium,omitempty"`
}

type Result struct {
	Position      *int    `json:"position"`
	DriverID      string  `json:"driverId"`
	DriverName    string  `json:"driverName"`
	ConstructorID string  `json:"constructorId"`
	Team          string  `json:"team"`
	Grid          *int    `json:"grid,omitempty"`
	Laps          *int    `json:"laps,omitempty"`
	Status        string  `json:"status"`
	Points        float64 `json:"points"`
	FastestLap    bool    `json:"fastestLap"`
	TimeMS        *int64  `json:"timeMs,omitempty"`
	BestLapMS     *int64  `json:"bestLapMs,omitempty"`
	Q1MS          *int64  `json:"q1Ms,omitempty"`
	Q2MS          *int64  `json:"q2Ms,omitempty"`
	Q3MS          *int64  `json:"q3Ms,omitempty"`
}

type DriverStanding struct {
	Position      int     `json:"position"`
	DriverID      string  `json:"driverId"`
	Name          string  `json:"name"`
	ConstructorID string  `json:"constructorId,omitempty"`
	Team          string  `json:"team,omitempty"`
	Points        float64 `json:"points"`
	Wins          int     `json:"wins"`
	Podiums       int     `json:"podiums"`
}

type ConstructorStanding struct {
	Position    int     `json:"position"`
	TeamID      string  `json:"teamId"`
	Name        string  `json:"name"`
	Points      float64 `json:"points"`
	Wins        int     `json:"wins"`
	Podiums     int     `json:"podiums"`
	Nationality string  `json:"nationality,omitempty"`
}

type Driver struct {
	ID          string  `json:"id"`
	Code        string  `json:"code,omitempty"`
	FirstName   string  `json:"firstName"`
	LastName    string  `json:"lastName"`
	Number      *int    `json:"number,omitempty"`
	Nationality string  `json:"nationality"`
	DOB         string  `json:"dob,omitempty"`
	URL         string  `json:"url,omitempty"`
	TeamID      string  `json:"teamId,omitempty"`
	Team        string  `json:"team,omitempty"`
	Points      float64 `json:"points"`
	Position    int     `json:"position"`
}

type Constructor struct {
	ID          string  `json:"id"`
	Name        string  `json:"name"`
	Nationality string  `json:"nationality"`
	URL         string  `json:"url,omitempty"`
	Points      float64 `json:"points"`
	Position    int     `json:"position"`
}

// CircuitHistoryEntry 是赛道历届分站冠军记录（宽表 race_history 的一行）。
type CircuitHistoryEntry struct {
	Season         int    `json:"season"`
	Round          int    `json:"round"`
	Name           string `json:"name"`
	Date           string `json:"date"`
	WinnerDriverID string `json:"winnerDriverId,omitempty"`
	WinnerName     string `json:"winnerName"`
	WinnerTeam     string `json:"winnerTeam,omitempty"`
	WinnerTeamID   string `json:"winnerTeamId,omitempty"`
	PoleName       string `json:"poleName,omitempty"`
	FastestLapName string `json:"fastestLapName,omitempty"`
}

// SeasonResult 是带分站轮次的成绩行，供赛季级聚合使用（不直接作为 JSON 返回）。
type SeasonResult struct {
	Round  int
	Result Result
}

// CompareRound 是对比涉及的已完赛分站（近 5 场，round 升序）。
type CompareRound struct {
	Round int    `json:"round"`
	Name  string `json:"name"`
	Date  string `json:"date"`
}

// CompareRecent 是某对比对象在单个分站的积分。
type CompareRecent struct {
	Round        int     `json:"round"`
	Points       float64 `json:"points"`
	Participated bool    `json:"participated"`
}

// CompareItem 是车手或车队在对比中的一侧。车队不适用的指标为 null 或省略。
type CompareItem struct {
	ID          string          `json:"id"`
	Name        string          `json:"name"`
	TeamID      string          `json:"teamId,omitempty"`
	TeamName    string          `json:"teamName,omitempty"`
	Code        string          `json:"code,omitempty"`
	Number      *int            `json:"number,omitempty"`
	Nationality string          `json:"nationality,omitempty"`
	Position    int             `json:"position"`
	Points      float64         `json:"points"`
	Wins        int             `json:"wins"`
	Podiums     int             `json:"podiums"`
	Poles       *int            `json:"poles"`
	FastestLaps *int            `json:"fastestLaps"`
	AvgGrid     *float64        `json:"avgGrid"`
	AvgFinish   *float64        `json:"avgFinish"`
	DNFs        *int            `json:"dnfs"`
	SampleRaces int             `json:"sampleRaces"`
	Recent      []CompareRecent `json:"recent"`
}

// CompareResponse 是车手/车队对比接口的 data。
type CompareResponse struct {
	Season int            `json:"season"`
	Type   string         `json:"type"` // drivers | teams
	Rounds []CompareRound `json:"rounds"`
	A      CompareItem    `json:"a"`
	B      CompareItem    `json:"b"`
}
