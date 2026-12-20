// Package compare 计算车手 / 车队赛季对比指标，全部为纯函数，便于测试。
//
// 口径说明（与真实库数据核对后固化）：
//   - 积分 / 胜场 / 领奖台：直接取当季积分榜（DriverStandings / ConstructorStandings）。
//   - 杆位：当季可用 qualifying 结果中 position==1 的场次；赛季完全无排位数据时为 null。
//   - 最快圈：当季正赛结果中 fastest_lap=true 的场次；无该车手正赛样本时为 null。
//   - 平均发车顺位：正赛 grid 非空且 > 0 的均值（0 视为缺失）；无样本为 null。
//   - 平均完赛顺位：正赛 position 非空的均值；无样本为 null。
//   - 退赛（DNF）：正赛 status 非空且不属于完赛分类（Finished / Lapped / +N Lap(s)）的场次；
//     库内样例包括 Retired、Engine、Accident、Collision、Disqualified、Did not start、Withdrew 等，
//     这些均计入 DNF；status 为空不计入；无正赛样本时为 null。
//   - 近 5 场：当季 status=="finished" 的最后 5 站（round 升序），该对象在该站有结果行则
//     participated=true 且 points 为该站积分（车队为两位车手之和），无结果行则 false 且 0 分。
//   - sampleRaces：该对象当季正赛结果行数（车队为两位车手结果行总数）。
package compare

import (
	"math"
	"sort"
	"strconv"
	"strings"

	"formula1/api/internal/model"
)

const recentLimit = 5

// RecentRounds 取当季已完赛分站中最后 5 场，按 round 升序返回。
func RecentRounds(races []model.Race) []model.CompareRound {
	finished := make([]model.Race, 0, len(races))
	for _, r := range races {
		if r.Status == "finished" {
			finished = append(finished, r)
		}
	}
	sort.Slice(finished, func(i, j int) bool { return finished[i].Round < finished[j].Round })
	if len(finished) > recentLimit {
		finished = finished[len(finished)-recentLimit:]
	}
	out := make([]model.CompareRound, 0, len(finished))
	for _, r := range finished {
		out = append(out, model.CompareRound{Round: r.Round, Name: r.Name, Date: r.Date})
	}
	return out
}

// isClassifiedStatus 判断成绩状态是否表示被分类完赛：Finished、Lapped、+N Lap(s)。
func isClassifiedStatus(status string) bool {
	s := strings.ToLower(strings.TrimSpace(status))
	if s == "" {
		return false
	}
	if s == "finished" || s == "lapped" {
		return true
	}
	if strings.HasPrefix(s, "+") {
		parts := strings.Fields(s)
		if len(parts) == 2 && (parts[1] == "lap" || parts[1] == "laps") {
			if _, err := strconv.Atoi(parts[0][1:]); err == nil {
				return true
			}
		}
	}
	return false
}

// isDNF 判断正赛状态是否计入退赛：非空且不属于完赛分类。
func isDNF(status string) bool {
	return strings.TrimSpace(status) != "" && !isClassifiedStatus(status)
}

func round1(v float64) float64 { return math.Round(v*10) / 10 }

// BuildDrivers 计算车手对比结果。
// info 为当季车手档案（来自 Drivers），用于补全 code/number/nationality 与车队兜底。
func BuildDrivers(
	season int,
	a, b model.DriverStanding,
	info map[string]model.Driver,
	races []model.Race,
	raceResults, qualiResults []model.SeasonResult,
) model.CompareResponse {
	rounds := RecentRounds(races)
	hasQuali := len(qualiResults) > 0

	build := func(st model.DriverStanding) model.CompareItem {
		item := model.CompareItem{
			ID:       st.DriverID,
			Name:     st.Name,
			TeamID:   st.ConstructorID,
			TeamName: st.Team,
			Position: st.Position,
			Points:   st.Points,
			Wins:     st.Wins,
			Podiums:  st.Podiums,
			Recent:   make([]model.CompareRecent, len(rounds)),
		}
		for i, r := range rounds {
			item.Recent[i] = model.CompareRecent{Round: r.Round}
		}
		if d, ok := info[st.DriverID]; ok {
			item.Code = d.Code
			item.Number = d.Number
			item.Nationality = d.Nationality
			if item.TeamID == "" {
				item.TeamID = d.TeamID
			}
			if item.TeamName == "" {
				item.TeamName = d.Team
			}
		}

		gridSum, finishSum := 0.0, 0.0
		gridN, finishN, sample, dnfs, fastest := 0, 0, 0, 0, 0
		for _, sr := range raceResults {
			if sr.Result.DriverID != st.DriverID {
				continue
			}
			sample++
			if sr.Result.FastestLap {
				fastest++
			}
			if sr.Result.Grid != nil && *sr.Result.Grid > 0 {
				gridSum += float64(*sr.Result.Grid)
				gridN++
			}
			if sr.Result.Position != nil {
				finishSum += float64(*sr.Result.Position)
				finishN++
			}
			if isDNF(sr.Result.Status) {
				dnfs++
			}
			for i := range item.Recent {
				if item.Recent[i].Round == sr.Round {
					item.Recent[i].Participated = true
					item.Recent[i].Points += sr.Result.Points
					break
				}
			}
		}
		// 当前库内 standings.podiums 恒为 0（同步时写死 0），当积分榜没有值时
		// 按正赛 results 的 top-3 名次现算；积分榜有值则以积分榜为准。
		if item.Podiums == 0 {
			podiums := 0
			for _, sr := range raceResults {
				if sr.Result.DriverID != st.DriverID {
					continue
				}
				if p := sr.Result.Position; p != nil && *p >= 1 && *p <= 3 {
					podiums++
				}
			}
			item.Podiums = podiums
		}
		item.SampleRaces = sample
		if gridN > 0 {
			v := round1(gridSum / float64(gridN))
			item.AvgGrid = &v
		}
		if finishN > 0 {
			v := round1(finishSum / float64(finishN))
			item.AvgFinish = &v
		}
		if sample > 0 {
			v := dnfs
			item.DNFs = &v
			f := fastest
			item.FastestLaps = &f
		}
		if hasQuali {
			poles := 0
			for _, sr := range qualiResults {
				if sr.Result.DriverID == st.DriverID && sr.Result.Position != nil && *sr.Result.Position == 1 {
					poles++
				}
			}
			item.Poles = &poles
		}
		return item
	}

	return model.CompareResponse{
		Season: season,
		Type:   "drivers",
		Rounds: rounds,
		A:      build(a),
		B:      build(b),
	}
}

// BuildTeams 计算车队对比结果。info 为当季车队档案，用于兜底国籍。
func BuildTeams(
	season int,
	a, b model.ConstructorStanding,
	info map[string]model.Constructor,
	races []model.Race,
	raceResults []model.SeasonResult,
) model.CompareResponse {
	rounds := RecentRounds(races)

	build := func(st model.ConstructorStanding) model.CompareItem {
		item := model.CompareItem{
			ID:          st.TeamID,
			Name:        st.Name,
			Nationality: st.Nationality,
			Position:    st.Position,
			Points:      st.Points,
			Wins:        st.Wins,
			Podiums:     st.Podiums,
			Recent:      make([]model.CompareRecent, len(rounds)),
		}
		for i, r := range rounds {
			item.Recent[i] = model.CompareRecent{Round: r.Round}
		}
		if c, ok := info[st.TeamID]; ok && item.Nationality == "" {
			item.Nationality = c.Nationality
		}

		finishSum := 0.0
		finishN, sample, dnfs := 0, 0, 0
		for _, sr := range raceResults {
			if sr.Result.ConstructorID != st.TeamID {
				continue
			}
			sample++
			if sr.Result.Position != nil {
				finishSum += float64(*sr.Result.Position)
				finishN++
			}
			if isDNF(sr.Result.Status) {
				dnfs++
			}
			for i := range item.Recent {
				if item.Recent[i].Round == sr.Round {
					item.Recent[i].Participated = true
					item.Recent[i].Points += sr.Result.Points
					break
				}
			}
		}
		if item.Podiums == 0 {
			podiums := 0
			for _, sr := range raceResults {
				if sr.Result.ConstructorID != st.TeamID {
					continue
				}
				if p := sr.Result.Position; p != nil && *p >= 1 && *p <= 3 {
					podiums++
				}
			}
			item.Podiums = podiums
		}
		item.SampleRaces = sample
		if finishN > 0 {
			v := round1(finishSum / float64(finishN))
			item.AvgFinish = &v
		}
		if sample > 0 {
			v := dnfs
			item.DNFs = &v
		}
		return item
	}

	return model.CompareResponse{
		Season: season,
		Type:   "teams",
		Rounds: rounds,
		A:      build(a),
		B:      build(b),
	}
}
