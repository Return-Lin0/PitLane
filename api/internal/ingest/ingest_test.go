package ingest

import (
	"testing"
	"time"

	"formula1/api/internal/jolpica"
)

func TestSessionsOf(t *testing.T) {
	r := jolpica.Race{
		Season:         "2026",
		Round:          "1",
		RaceName:       "Australian Grand Prix",
		Date:           "2026-03-08",
		Time:           "04:00:00Z",
		FirstPractice:  &jolpica.SessionTime{Date: "2026-03-06", Time: "01:30:00Z"},
		SecondPractice: &jolpica.SessionTime{Date: "2026-03-06", Time: "05:00:00Z"},
		Qualifying:     &jolpica.SessionTime{Date: "2026-03-07", Time: "05:00:00Z"},
	}
	got := SessionsOf(r)
	want := []string{"fp1", "fp2", "qualifying", "race"}
	if len(got) != len(want) {
		t.Fatalf("want %d sessions, got %d: %+v", len(want), len(got), got)
	}
	for i := range want {
		if got[i].Kind != want[i] {
			t.Errorf("第 %d 节 kind=%s，want %s", i, got[i].Kind, want[i])
		}
	}
	if got[0].At.UTC() != time.Date(2026, 3, 6, 1, 30, 0, 0, time.UTC) {
		t.Errorf("fp1 时间错误: %v", got[0].At)
	}
	if !got[3].At.Equal(time.Date(2026, 3, 8, 4, 0, 0, 0, time.UTC)) {
		t.Errorf("race 时间错误: %v", got[3].At)
	}
}

func TestSessionsOfSprintWeekend(t *testing.T) {
	r := jolpica.Race{
		Season:           "2026",
		Round:            "2",
		RaceName:         "Chinese Grand Prix",
		Date:             "2026-03-15",
		Time:             "07:00:00Z",
		FirstPractice:    &jolpica.SessionTime{Date: "2026-03-13", Time: "03:30:00Z"},
		SprintQualifying: &jolpica.SessionTime{Date: "2026-03-13", Time: "07:30:00Z"},
		Sprint:           &jolpica.SessionTime{Date: "2026-03-14", Time: "03:00:00Z"},
		Qualifying:       &jolpica.SessionTime{Date: "2026-03-14", Time: "07:00:00Z"},
	}
	got := SessionsOf(r)
	want := []string{"fp1", "sprint_qualifying", "sprint", "qualifying", "race"}
	if len(got) != len(want) {
		t.Fatalf("want %d sessions, got %d: %+v", len(want), len(got), got)
	}
	for i := range want {
		if got[i].Kind != want[i] {
			t.Errorf("第 %d 节 kind=%s，want %s", i, got[i].Kind, want[i])
		}
	}
}

func TestSessionsOfLegacySprintShootout(t *testing.T) {
	r := jolpica.Race{
		Season:         "2022",
		Round:          "4",
		Date:           "2022-04-24",
		Time:           "13:00:00Z",
		SprintShootout: &jolpica.SessionTime{Date: "2022-04-22", Time: "15:30:00Z"},
		Sprint:         &jolpica.SessionTime{Date: "2022-04-23", Time: "14:30:00Z"},
	}
	got := SessionsOf(r)
	want := []string{"sprint_qualifying", "sprint", "race"}
	if len(got) != len(want) {
		t.Fatalf("want %d sessions, got %d: %+v", len(want), len(got), got)
	}
	for i := range want {
		if got[i].Kind != want[i] {
			t.Errorf("第 %d 节 kind=%s，want %s", i, got[i].Kind, want[i])
		}
	}
}

func TestSessionsOfNoTimeFallsBackToDate(t *testing.T) {
	r := jolpica.Race{Season: "2026", Round: "3", Date: "2026-03-29"}
	got := SessionsOf(r)
	if len(got) != 1 || got[0].Kind != "race" {
		t.Fatalf("仅日期时应只有 race 一节: %+v", got)
	}
	if !got[0].At.Equal(time.Date(2026, 3, 29, 0, 0, 0, 0, time.UTC)) {
		t.Errorf("退化为比赛日 00:00 UTC，得到 %v", got[0].At)
	}
}
