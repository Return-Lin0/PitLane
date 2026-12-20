package store

import (
	"context"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"time"

	"formula1/api/internal/model"
)

// Memory 是 demo 模式的数据源，无数据库时可直接启动前端联调。
type Memory struct {
	seasons   []int
	races     map[int][]model.Race
	results   map[string][]model.Result
	drivers   []model.Driver
	teams     []model.Constructor
	dStanding []model.DriverStanding
	cStanding []model.ConstructorStanding
}

func NewMemory() *Memory {
	utc := func(month time.Month, day, hour, min int) time.Time {
		return time.Date(2026, month, day, hour, min, 0, 0, time.UTC)
	}
	races := []model.Race{
		{
			Season: 2026, Round: 1, Name: "Australian Grand Prix", Date: "2026-03-08", Status: "finished",
			Circuit: model.Circuit{ID: "albert_park", Name: "Albert Park Grand Prix Circuit", Locality: "Melbourne", Country: "Australia"},
			Sessions: []model.Session{
				{Kind: "fp1", StartsAt: utc(time.March, 6, 1, 30), Status: "finished"},
				{Kind: "fp2", StartsAt: utc(time.March, 6, 5, 0), Status: "finished"},
				{Kind: "fp3", StartsAt: utc(time.March, 7, 1, 30), Status: "finished"},
				{Kind: "qualifying", StartsAt: utc(time.March, 7, 5, 0), Status: "finished"},
				{Kind: "race", StartsAt: utc(time.March, 8, 4, 0), Status: "finished"},
			},
			Podium: []model.PodiumEntry{
				{Position: 1, DriverID: "russell", Name: "George Russell", Team: "Mercedes"},
				{Position: 2, DriverID: "norris", Name: "Lando Norris", Team: "McLaren"},
				{Position: 3, DriverID: "leclerc", Name: "Charles Leclerc", Team: "Ferrari"},
			},
		},
		{
			Season: 2026, Round: 2, Name: "Chinese Grand Prix", Date: "2026-03-15", Status: "finished",
			Circuit: model.Circuit{ID: "shanghai", Name: "Shanghai International Circuit", Locality: "Shanghai", Country: "China"},
			Sessions: []model.Session{
				{Kind: "sprint_qualifying", StartsAt: utc(time.March, 13, 7, 30), Status: "finished"},
				{Kind: "sprint", StartsAt: utc(time.March, 14, 3, 0), Status: "finished"},
				{Kind: "qualifying", StartsAt: utc(time.March, 14, 7, 0), Status: "finished"},
				{Kind: "race", StartsAt: utc(time.March, 15, 7, 0), Status: "finished"},
			},
			Podium: []model.PodiumEntry{
				{Position: 1, DriverID: "verstappen", Name: "Max Verstappen", Team: "Red Bull Racing"},
				{Position: 2, DriverID: "piastri", Name: "Oscar Piastri", Team: "McLaren"},
				{Position: 3, DriverID: "hamilton", Name: "Lewis Hamilton", Team: "Ferrari"},
			},
		},
		{
			Season: 2026, Round: 3, Name: "Japanese Grand Prix", Date: "2026-03-29", Status: "upcoming",
			Circuit: model.Circuit{ID: "suzuka", Name: "Suzuka Circuit", Locality: "Suzuka", Country: "Japan"},
			Sessions: []model.Session{
				{Kind: "fp1", StartsAt: utc(time.March, 27, 2, 30), Status: "upcoming"},
				{Kind: "fp2", StartsAt: utc(time.March, 27, 6, 0), Status: "upcoming"},
				{Kind: "fp3", StartsAt: utc(time.March, 28, 2, 30), Status: "upcoming"},
				{Kind: "qualifying", StartsAt: utc(time.March, 28, 6, 0), Status: "upcoming"},
				{Kind: "race", StartsAt: utc(time.March, 29, 5, 0), Status: "upcoming"},
			},
		},
	}

	results := []model.Result{
		{Position: ptr(1), DriverID: "russell", DriverName: "George Russell", ConstructorID: "mercedes", Team: "Mercedes", Grid: ptr(2), Laps: ptr(58), Status: "Finished", Points: 25},
		{Position: ptr(2), DriverID: "norris", DriverName: "Lando Norris", ConstructorID: "mclaren", Team: "McLaren", Grid: ptr(1), Laps: ptr(58), Status: "Finished", Points: 18},
		{Position: ptr(3), DriverID: "leclerc", DriverName: "Charles Leclerc", ConstructorID: "ferrari", Team: "Ferrari", Grid: ptr(3), Laps: ptr(58), Status: "Finished", Points: 15},
		{Position: nil, DriverID: "alonso", DriverName: "Fernando Alonso", ConstructorID: "aston_martin", Team: "Aston Martin", Grid: ptr(12), Laps: ptr(41), Status: "Engine", Points: 0},
	}

	return &Memory{
		seasons: []int{2026, 2025, 2024},
		races:   map[int][]model.Race{2026: races},
		results: map[string][]model.Result{"2026-1": results},
		drivers: []model.Driver{
			{ID: "russell", Code: "RUS", FirstName: "George", LastName: "Russell", Number: ptr(63), Nationality: "British", TeamID: "mercedes", Team: "Mercedes", Points: 25, Position: 1},
			{ID: "norris", Code: "NOR", FirstName: "Lando", LastName: "Norris", Number: ptr(4), Nationality: "British", TeamID: "mclaren", Team: "McLaren", Points: 18, Position: 2},
			{ID: "leclerc", Code: "LEC", FirstName: "Charles", LastName: "Leclerc", Number: ptr(16), Nationality: "Monégasque", TeamID: "ferrari", Team: "Ferrari", Points: 15, Position: 3},
			{ID: "verstappen", Code: "VER", FirstName: "Max", LastName: "Verstappen", Number: ptr(1), Nationality: "Dutch", TeamID: "red_bull", Team: "Red Bull Racing", Points: 12, Position: 4},
		},
		teams: []model.Constructor{
			{ID: "mercedes", Name: "Mercedes", Nationality: "German", Points: 25, Position: 1},
			{ID: "mclaren", Name: "McLaren", Nationality: "British", Points: 18, Position: 2},
			{ID: "ferrari", Name: "Ferrari", Nationality: "Italian", Points: 15, Position: 3},
		},
	}
}

func ptr[T any](v T) *T { return &v }

func (m *Memory) Seasons(context.Context) ([]int, error) { return m.seasons, nil }

func (m *Memory) Races(_ context.Context, year int) ([]model.Race, error) {
	rs, ok := m.races[year]
	if !ok {
		return nil, ErrNotFound
	}
	return rs, nil
}

func (m *Memory) Race(_ context.Context, year, round int) (model.Race, error) {
	for _, r := range m.races[year] {
		if r.Round == round {
			return r, nil
		}
	}
	return model.Race{}, ErrNotFound
}

func (m *Memory) Results(_ context.Context, year, round int, _ string) ([]model.Result, error) {
	rs, ok := m.results[fmt.Sprintf("%d-%d", year, round)]
	if !ok {
		return nil, ErrNotFound
	}
	return rs, nil
}

// SeasonResults 汇总 demo 数据里该赛季的成绩；demo 只有正赛结果。
func (m *Memory) SeasonResults(_ context.Context, year int, session string) ([]model.SeasonResult, error) {
	out := []model.SeasonResult{}
	if session != "" && session != "race" {
		return out, nil
	}
	for key, rs := range m.results {
		parts := strings.SplitN(key, "-", 2)
		if len(parts) != 2 {
			continue
		}
		y, err1 := strconv.Atoi(parts[0])
		round, err2 := strconv.Atoi(parts[1])
		if err1 != nil || err2 != nil || y != year {
			continue
		}
		for _, r := range rs {
			out = append(out, model.SeasonResult{Round: round, Result: r})
		}
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].Round != out[j].Round {
			return out[i].Round < out[j].Round
		}
		pi, pj := out[i].Result.Position, out[j].Result.Position
		if pi == nil {
			return false
		}
		if pj == nil {
			return true
		}
		return *pi < *pj
	})
	return out, nil
}

func (m *Memory) DriverStandings(context.Context, int) ([]model.DriverStanding, error) {
	var out []model.DriverStanding
	for _, d := range m.drivers {
		wins, podiums := 0, 0
		if d.Position == 1 {
			wins, podiums = 1, 1
		} else if d.Position <= 3 {
			podiums = 1
		}
		out = append(out, model.DriverStanding{Position: d.Position, DriverID: d.ID, Name: d.FirstName + " " + d.LastName, ConstructorID: d.TeamID, Team: d.Team, Points: d.Points, Wins: wins, Podiums: podiums})
	}
	return out, nil
}

func (m *Memory) ConstructorStandings(context.Context, int) ([]model.ConstructorStanding, error) {
	var out []model.ConstructorStanding
	for _, t := range m.teams {
		wins, podiums := 0, 0
		if t.Position == 1 {
			wins, podiums = 1, 1
		} else if t.Position <= 3 {
			podiums = 1
		}
		out = append(out, model.ConstructorStanding{Position: t.Position, TeamID: t.ID, Name: t.Name, Points: t.Points, Wins: wins, Podiums: podiums, Nationality: t.Nationality})
	}
	return out, nil
}

func (m *Memory) Drivers(context.Context, int) ([]model.Driver, error) { return m.drivers, nil }

func (m *Memory) Driver(_ context.Context, id string) (model.Driver, error) {
	for _, d := range m.drivers {
		if d.ID == id {
			return d, nil
		}
	}
	return model.Driver{}, ErrNotFound
}

func (m *Memory) Constructors(context.Context, int) ([]model.Constructor, error) { return m.teams, nil }

func (m *Memory) Constructor(_ context.Context, id string) (model.Constructor, error) {
	for _, t := range m.teams {
		if t.ID == id {
			return t, nil
		}
	}
	return model.Constructor{}, ErrNotFound
}

// SeasonRaceCount 返回 demo 数据里该赛季的分站数。
func (m *Memory) SeasonRaceCount(_ context.Context, season int) (int, error) {
	return len(m.races[season]), nil
}

// LastSyncAt：demo 模式没有真实同步记录，返回当前时间。
// CircuitHistory：demo 模式没有历史数据，返回空切片。
func (m *Memory) CircuitHistory(context.Context, string) ([]model.CircuitHistoryEntry, error) {
	return []model.CircuitHistoryEntry{}, nil
}

func (m *Memory) LastSyncAt(context.Context) (time.Time, bool, error) {
	return time.Now().UTC(), true, nil
}
