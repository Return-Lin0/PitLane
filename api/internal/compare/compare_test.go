package compare

import (
	"testing"

	"formula1/api/internal/model"
)

func ip(v int) *int { return &v }

func race(round int, name, status string) model.Race {
	return model.Race{Season: 2026, Round: round, Name: name, Date: "2026-01-01", Status: status}
}

func TestRecentRounds(t *testing.T) {
	races := []model.Race{
		race(1, "R1", "finished"),
		race(2, "R2", "finished"),
		race(3, "R3", "finished"),
		race(4, "R4", "finished"),
		race(5, "R5", "finished"),
		race(6, "R6", "finished"),
		race(7, "R7", "finished"),
		race(8, "R8", "upcoming"),
	}
	got := RecentRounds(races)
	if len(got) != 5 {
		t.Fatalf("want 5 rounds, got %d", len(got))
	}
	wantRounds := []int{3, 4, 5, 6, 7}
	for i, r := range wantRounds {
		if got[i].Round != r {
			t.Errorf("round[%d] = %d, want %d", i, got[i].Round, r)
		}
		if got[i].Name == "" || got[i].Date == "" {
			t.Errorf("round %d missing name/date", r)
		}
	}
	if got := RecentRounds(nil); len(got) != 0 {
		t.Errorf("nil races should give empty rounds, got %d", len(got))
	}
}

func TestBuildDriversMetrics(t *testing.T) {
	races := []model.Race{
		race(1, "R1", "finished"),
		race(2, "R2", "finished"),
		race(3, "R3", "finished"),
		race(4, "R4", "finished"),
		race(5, "R5", "finished"),
		race(6, "R6", "upcoming"),
	}
	a := model.DriverStanding{Position: 1, DriverID: "ver", Name: "Max Verstappen", ConstructorID: "rb", Team: "Red Bull", Points: 200, Wins: 3, Podiums: 8}
	b := model.DriverStanding{Position: 2, DriverID: "nor", Name: "Lando Norris", ConstructorID: "mcl", Team: "McLaren", Points: 180, Wins: 2, Podiums: 7}
	info := map[string]model.Driver{
		"ver": {ID: "ver", Code: "VER", Number: ip(1), Nationality: "Dutch", TeamID: "rb", Team: "Red Bull"},
		"nor": {ID: "nor", Code: "NOR", Number: ip(4), Nationality: "British", TeamID: "mcl", Team: "McLaren"},
	}

	raceResults := []model.SeasonResult{
		{Round: 1, Result: model.Result{Position: ip(1), DriverID: "ver", Grid: ip(2), Status: "Finished", Points: 25, FastestLap: true}},
		{Round: 1, Result: model.Result{Position: ip(2), DriverID: "nor", Grid: ip(1), Status: "Finished", Points: 18}},
		{Round: 2, Result: model.Result{Position: ip(3), DriverID: "ver", Grid: ip(1), Status: "Finished", Points: 15}},
		{Round: 2, Result: model.Result{Position: ip(1), DriverID: "nor", Grid: ip(2), Status: "Finished", Points: 25, FastestLap: true}},
		{Round: 3, Result: model.Result{Position: nil, DriverID: "ver", Grid: ip(5), Status: "Engine", Points: 0}},
		{Round: 3, Result: model.Result{Position: ip(4), DriverID: "nor", Grid: ip(4), Status: "Accident", Points: 0}},
		{Round: 4, Result: model.Result{Position: ip(5), DriverID: "nor", Grid: ip(6), Status: "Finished", Points: 10}},
		{Round: 5, Result: model.Result{Position: ip(2), DriverID: "ver", Grid: ip(4), Status: "+1 Lap", Points: 18}},
		{Round: 5, Result: model.Result{Position: ip(1), DriverID: "nor", Grid: ip(1), Status: "Finished", Points: 25}},
	}
	qualiResults := []model.SeasonResult{
		{Round: 1, Result: model.Result{Position: ip(1), DriverID: "ver"}},
		{Round: 2, Result: model.Result{Position: ip(2), DriverID: "ver"}},
		{Round: 2, Result: model.Result{Position: ip(1), DriverID: "nor"}},
		{Round: 3, Result: model.Result{Position: ip(1), DriverID: "ver"}},
		{Round: 5, Result: model.Result{Position: ip(3), DriverID: "ver"}},
		{Round: 5, Result: model.Result{Position: ip(2), DriverID: "nor"}},
	}

	resp := BuildDrivers(2026, a, b, info, races, raceResults, qualiResults)
	if resp.Season != 2026 || resp.Type != "drivers" {
		t.Fatalf("unexpected header: %+v", resp)
	}
	if len(resp.Rounds) != 5 || resp.Rounds[0].Round != 1 || resp.Rounds[4].Round != 5 {
		t.Fatalf("unexpected rounds: %+v", resp.Rounds)
	}

	va := resp.A
	if va.ID != "ver" || va.Code != "VER" || va.Number == nil || *va.Number != 1 || va.Nationality != "Dutch" {
		t.Errorf("driver info mismatch: %+v", va)
	}
	if va.TeamID != "rb" || va.TeamName != "Red Bull" {
		t.Errorf("team info mismatch: %+v", va)
	}
	if va.Points != 200 || va.Wins != 3 || va.Podiums != 8 || va.Position != 1 {
		t.Errorf("standings fields mismatch: %+v", va)
	}
	if va.Poles == nil || *va.Poles != 2 {
		t.Errorf("poles want 2, got %v", va.Poles)
	}
	if va.FastestLaps == nil || *va.FastestLaps != 1 {
		t.Errorf("fastestLaps want 1, got %v", va.FastestLaps)
	}
	if va.AvgGrid == nil || *va.AvgGrid != 3.0 {
		t.Errorf("avgGrid want 3.0, got %v", va.AvgGrid)
	}
	if va.AvgFinish == nil || *va.AvgFinish != 2.0 {
		t.Errorf("avgFinish want 2.0, got %v", va.AvgFinish)
	}
	if va.DNFs == nil || *va.DNFs != 1 {
		t.Errorf("dnfs want 1, got %v", va.DNFs)
	}
	if va.SampleRaces != 4 {
		t.Errorf("sampleRaces want 4, got %d", va.SampleRaces)
	}
	wantRecentA := []model.CompareRecent{
		{Round: 1, Points: 25, Participated: true},
		{Round: 2, Points: 15, Participated: true},
		{Round: 3, Points: 0, Participated: true},
		{Round: 4, Points: 0, Participated: false},
		{Round: 5, Points: 18, Participated: true},
	}
	for i, w := range wantRecentA {
		if va.Recent[i] != w {
			t.Errorf("recent A[%d] = %+v, want %+v", i, va.Recent[i], w)
		}
	}

	vb := resp.B
	if vb.Poles == nil || *vb.Poles != 1 {
		t.Errorf("poles B want 1, got %v", vb.Poles)
	}
	if vb.FastestLaps == nil || *vb.FastestLaps != 1 {
		t.Errorf("fastestLaps B want 1, got %v", vb.FastestLaps)
	}
	if vb.AvgGrid == nil || *vb.AvgGrid != 2.8 {
		t.Errorf("avgGrid B want 2.8, got %v", vb.AvgGrid)
	}
	if vb.AvgFinish == nil || *vb.AvgFinish != 2.6 {
		t.Errorf("avgFinish B want 2.6, got %v", vb.AvgFinish)
	}
	if vb.DNFs == nil || *vb.DNFs != 1 {
		t.Errorf("dnfs B want 1, got %v", vb.DNFs)
	}
	if vb.SampleRaces != 5 {
		t.Errorf("sampleRaces B want 5, got %d", vb.SampleRaces)
	}
	wantRecentB := []model.CompareRecent{
		{Round: 1, Points: 18, Participated: true},
		{Round: 2, Points: 25, Participated: true},
		{Round: 3, Points: 0, Participated: true},
		{Round: 4, Points: 10, Participated: true},
		{Round: 5, Points: 25, Participated: true},
	}
	for i, w := range wantRecentB {
		if vb.Recent[i] != w {
			t.Errorf("recent B[%d] = %+v, want %+v", i, vb.Recent[i], w)
		}
	}
}

func TestBuildDriversMissingData(t *testing.T) {
	races := []model.Race{race(1, "R1", "finished")}
	a := model.DriverStanding{Position: 1, DriverID: "a", Name: "A"}
	b := model.DriverStanding{Position: 2, DriverID: "b", Name: "B"}

	// 赛季完全没有正赛/排位数据。
	resp := BuildDrivers(2026, a, b, nil, races, nil, nil)
	for name, side := range map[string]model.CompareItem{"a": resp.A, "b": resp.B} {
		if side.Poles != nil || side.FastestLaps != nil || side.AvgGrid != nil || side.AvgFinish != nil || side.DNFs != nil {
			t.Errorf("%s: all metric pointers should be nil without data: %+v", name, side)
		}
		if side.SampleRaces != 0 {
			t.Errorf("%s: sampleRaces want 0, got %d", name, side.SampleRaces)
		}
		if len(side.Recent) != 1 || side.Recent[0].Participated || side.Recent[0].Points != 0 {
			t.Errorf("%s: recent should be 0/not participated: %+v", name, side.Recent)
		}
	}

	// 赛季有排位数据但该车手没有杆位 → 0；赛季有正赛数据但该车手无样本 → 其余为 nil。
	raceResults := []model.SeasonResult{{Round: 1, Result: model.Result{Position: ip(1), DriverID: "b", Status: "Finished", Points: 25}}}
	qualiResults := []model.SeasonResult{{Round: 1, Result: model.Result{Position: ip(1), DriverID: "b"}}}
	resp = BuildDrivers(2026, a, b, nil, races, raceResults, qualiResults)
	if resp.A.Poles == nil || *resp.A.Poles != 0 {
		t.Errorf("A poles want 0 (season has quali data), got %v", resp.A.Poles)
	}
	if resp.A.FastestLaps != nil || resp.A.AvgFinish != nil || resp.A.DNFs != nil || resp.A.AvgGrid != nil {
		t.Errorf("A no race rows should leave metrics nil: %+v", resp.A)
	}
	if resp.A.SampleRaces != 0 {
		t.Errorf("A sampleRaces want 0, got %d", resp.A.SampleRaces)
	}
	// grid 为 0 的样本被忽略。
	resp = BuildDrivers(2026, a, b, nil, races, []model.SeasonResult{
		{Round: 1, Result: model.Result{Position: ip(2), DriverID: "a", Grid: ip(0), Status: "Finished", Points: 18}},
	}, qualiResults)
	if resp.A.AvgGrid != nil {
		t.Errorf("grid=0 should be ignored, avgGrid=%v", *resp.A.AvgGrid)
	}
	if resp.A.AvgFinish == nil || *resp.A.AvgFinish != 2.0 {
		t.Errorf("avgFinish want 2.0, got %v", resp.A.AvgFinish)
	}
	if resp.A.FastestLaps == nil || *resp.A.FastestLaps != 0 {
		t.Errorf("fastestLaps want 0 pointer, got %v", resp.A.FastestLaps)
	}
}

func TestDNFStatus(t *testing.T) {
	cases := []struct {
		status string
		want   bool
	}{
		{"Finished", false},
		{"Lapped", false},
		{"+1 Lap", false},
		{"+2 Laps", false},
		{"+12 Laps", false},
		{"finished", false},
		{"Retired", true},
		{"Engine", true},
		{"Power Unit", true},
		{"Accident", true},
		{"Collision", true},
		{"Collision damage", true},
		{"Disqualified", true},
		{"Did not start", true},
		{"Withdrew", true},
		{"Suspension", true},
		{"", false},
		{"   ", false},
		{" Retired ", true},
	}
	for _, c := range cases {
		if got := isDNF(c.status); got != c.want {
			t.Errorf("isDNF(%q) = %v, want %v", c.status, got, c.want)
		}
	}
}

func TestBuildPodiumFallback(t *testing.T) {
	races := []model.Race{race(1, "R1", "finished"), race(2, "R2", "finished")}
	raceResults := []model.SeasonResult{
		{Round: 1, Result: model.Result{Position: ip(1), DriverID: "a", ConstructorID: "ta", Status: "Finished", Points: 25}},
		{Round: 1, Result: model.Result{Position: ip(3), DriverID: "b", ConstructorID: "ta", Status: "Finished", Points: 15}},
		{Round: 2, Result: model.Result{Position: ip(2), DriverID: "a", ConstructorID: "ta", Status: "Finished", Points: 18}},
		{Round: 2, Result: model.Result{Position: ip(4), DriverID: "b", ConstructorID: "ta", Status: "Finished", Points: 12}},
		{Round: 2, Result: model.Result{Position: ip(1), DriverID: "c", ConstructorID: "tb", Status: "Finished", Points: 25}},
	}
	sa := model.DriverStanding{Position: 1, DriverID: "a", Name: "A"}
	sb := model.DriverStanding{Position: 2, DriverID: "b", Name: "B"}

	drivers := BuildDrivers(2026, sa, sb, nil, races, raceResults, nil)
	if drivers.A.Podiums != 2 {
		t.Errorf("driver A podium fallback = %d, want 2", drivers.A.Podiums)
	}
	if drivers.B.Podiums != 1 {
		t.Errorf("driver B podium fallback = %d, want 1", drivers.B.Podiums)
	}

	ta := model.ConstructorStanding{Position: 1, TeamID: "ta", Name: "TA"}
	tb := model.ConstructorStanding{Position: 2, TeamID: "tb", Name: "TB"}
	teams := BuildTeams(2026, ta, tb, nil, races, raceResults)
	if teams.A.Podiums != 3 {
		t.Errorf("team A podium fallback = %d, want 3", teams.A.Podiums)
	}
	if teams.B.Podiums != 1 {
		t.Errorf("team B podium fallback = %d, want 1", teams.B.Podiums)
	}
}

func TestBuildTeams(t *testing.T) {
	races := []model.Race{
		race(1, "R1", "finished"),
		race(2, "R2", "finished"),
		race(3, "R3", "finished"),
		race(4, "R4", "finished"),
		race(5, "R5", "finished"),
		race(6, "R6", "finished"),
		race(7, "R7", "upcoming"),
	}
	a := model.ConstructorStanding{Position: 1, TeamID: "rb", Name: "Red Bull", Points: 500, Wins: 10, Podiums: 20, Nationality: "Austrian"}
	b := model.ConstructorStanding{Position: 2, TeamID: "mcl", Name: "McLaren", Points: 450, Wins: 8, Podiums: 18}
	info := map[string]model.Constructor{
		"rb":  {ID: "rb", Name: "Red Bull", Nationality: "Austrian"},
		"mcl": {ID: "mcl", Name: "McLaren", Nationality: "British"},
	}
	raceResults := []model.SeasonResult{
		// 第 1 站不在近 5 站窗口（2–6），但计入均值/样本。
		{Round: 1, Result: model.Result{Position: ip(1), DriverID: "v", ConstructorID: "rb", Status: "Finished", Points: 25}},
		{Round: 2, Result: model.Result{Position: ip(1), DriverID: "v", ConstructorID: "rb", Status: "Finished", Points: 25}},
		{Round: 2, Result: model.Result{Position: ip(3), DriverID: "p", ConstructorID: "rb", Status: "Finished", Points: 15}},
		{Round: 2, Result: model.Result{Position: ip(2), DriverID: "n", ConstructorID: "mcl", Status: "Finished", Points: 18}},
		{Round: 3, Result: model.Result{Position: nil, DriverID: "v", ConstructorID: "rb", Status: "Retired", Points: 0}},
		{Round: 3, Result: model.Result{Position: ip(2), DriverID: "p", ConstructorID: "rb", Status: "Finished", Points: 18}},
		{Round: 3, Result: model.Result{Position: ip(3), DriverID: "n", ConstructorID: "mcl", Status: "Finished", Points: 12}},
		{Round: 5, Result: model.Result{Position: ip(5), DriverID: "p", ConstructorID: "rb", Status: "Finished", Points: 10}},
		{Round: 6, Result: model.Result{Position: nil, DriverID: "v", ConstructorID: "rb", Status: "Collision", Points: 0}},
		{Round: 6, Result: model.Result{Position: nil, DriverID: "p", ConstructorID: "rb", Status: "Disqualified", Points: 0}},
		{Round: 6, Result: model.Result{Position: ip(1), DriverID: "n", ConstructorID: "mcl", Status: "Finished", Points: 25}},
	}

	resp := BuildTeams(2026, a, b, info, races, raceResults)
	if resp.Type != "teams" || len(resp.Rounds) != 5 || resp.Rounds[0].Round != 2 || resp.Rounds[4].Round != 6 {
		t.Fatalf("unexpected header: %+v", resp)
	}
	ta := resp.A
	if ta.ID != "rb" || ta.Name != "Red Bull" || ta.Nationality != "Austrian" {
		t.Errorf("team A info mismatch: %+v", ta)
	}
	if ta.Points != 500 || ta.Wins != 10 || ta.Podiums != 20 || ta.Position != 1 {
		t.Errorf("team A standings mismatch: %+v", ta)
	}
	if ta.Poles != nil || ta.FastestLaps != nil || ta.AvgGrid != nil {
		t.Errorf("team A unsupported metrics should be nil: %+v", ta)
	}
	// 8 行：R1 1 + R2 2 + R3 2 + R5 1 + R6 2
	if ta.SampleRaces != 8 {
		t.Errorf("team A sampleRaces want 8, got %d", ta.SampleRaces)
	}
	// 位置：1,1,3,2,5 → 12/5 = 2.4
	if ta.AvgFinish == nil || *ta.AvgFinish != 2.4 {
		t.Errorf("team A avgFinish want 2.4, got %v", ta.AvgFinish)
	}
	// DNF：R3 Retired、R6 Collision、R6 Disqualified → 3
	if ta.DNFs == nil || *ta.DNFs != 3 {
		t.Errorf("team A dnfs want 3, got %v", ta.DNFs)
	}
	wantRecentA := []model.CompareRecent{
		{Round: 2, Points: 40, Participated: true},
		{Round: 3, Points: 18, Participated: true},
		{Round: 4, Points: 0, Participated: false},
		{Round: 5, Points: 10, Participated: true},
		{Round: 6, Points: 0, Participated: true},
	}
	for i, w := range wantRecentA {
		if ta.Recent[i] != w {
			t.Errorf("team A recent[%d] = %+v, want %+v", i, ta.Recent[i], w)
		}
	}

	tb := resp.B
	if tb.Nationality != "British" {
		t.Errorf("team B nationality fallback want British, got %q", tb.Nationality)
	}
	if tb.SampleRaces != 3 {
		t.Errorf("team B sampleRaces want 3, got %d", tb.SampleRaces)
	}
	// 位置：2,3,1 → 2.0
	if tb.AvgFinish == nil || *tb.AvgFinish != 2.0 {
		t.Errorf("team B avgFinish want 2.0, got %v", tb.AvgFinish)
	}
	if tb.DNFs == nil || *tb.DNFs != 0 {
		t.Errorf("team B dnfs want 0 pointer, got %v", tb.DNFs)
	}
	wantRecentB := []model.CompareRecent{
		{Round: 2, Points: 18, Participated: true},
		{Round: 3, Points: 12, Participated: true},
		{Round: 4, Points: 0, Participated: false},
		{Round: 5, Points: 0, Participated: false},
		{Round: 6, Points: 25, Participated: true},
	}
	for i, w := range wantRecentB {
		if tb.Recent[i] != w {
			t.Errorf("team B recent[%d] = %+v, want %+v", i, tb.Recent[i], w)
		}
	}
}
