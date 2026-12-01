package ingest

import (
	"testing"

	"formula1/api/internal/jolpica"
	"formula1/api/internal/openf1"
)

func TestNormCountry(t *testing.T) {
	cases := map[string]string{
		"USA":                  "usa",
		"United States":        "usa",
		"UK":                   "uk",
		"United Kingdom":       "uk",
		"UAE":                  "uae",
		"United Arab Emirates": "uae",
		"Australia":            "australia",
		"Spain":                "spain",
	}
	for in, want := range cases {
		if got := normCountry(in); got != want {
			t.Fatalf("normCountry(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestMatchMeetingByCountryAndDate(t *testing.T) {
	byMeeting := map[int]*ofMeeting{
		1: {key: 1, country: "United States", raceDate: "2026-05-03"},
		2: {key: 2, country: "Spain", raceDate: "2026-06-14"},
		3: {key: 3, country: "Spain", raceDate: "2026-09-13"},
	}
	race := jolpica.Race{
		Round: "6",
		Date:  "2026-05-03",
		Circuit: jolpica.Circuit{
			CircuitID: "miami",
			Location:  jolpica.Location{Country: "USA"},
		},
	}
	if m := matchMeeting(byMeeting, race); m == nil || m.key != 1 {
		t.Fatalf("matchMeeting = %+v, want meeting 1", m)
	}
}

func TestMatchMeetingByDateFallback(t *testing.T) {
	byMeeting := map[int]*ofMeeting{
		1: {key: 1, country: "Narnia", raceDate: "2026-07-05"},
	}
	race := jolpica.Race{
		Round: "9",
		Date:  "2026-07-05",
		Circuit: jolpica.Circuit{
			CircuitID: "silverstone",
			Location:  jolpica.Location{Country: "UK"},
		},
	}
	if m := matchMeeting(byMeeting, race); m == nil || m.key != 1 {
		t.Fatalf("matchMeeting = %+v, want meeting 1", m)
	}
}

func TestMatchMeetingNoMatch(t *testing.T) {
	byMeeting := map[int]*ofMeeting{
		1: {key: 1, country: "Spain", raceDate: "2026-06-14"},
	}
	race := jolpica.Race{
		Round: "9",
		Date:  "2026-07-05",
		Circuit: jolpica.Circuit{
			CircuitID: "silverstone",
			Location:  jolpica.Location{Country: "UK"},
		},
	}
	if m := matchMeeting(byMeeting, race); m != nil {
		t.Fatalf("matchMeeting = %+v, want nil", m)
	}
}

func TestResultStatus(t *testing.T) {
	cases := []struct {
		r    openf1.Result
		want string
	}{
		{openf1.Result{}, "Finished"},
		{openf1.Result{DNF: true}, "DNF"},
		{openf1.Result{DNS: true}, "DNS"},
		{openf1.Result{DSQ: true}, "DSQ"},
		{openf1.Result{DNF: true, DNS: true}, "DNS"}, // DNS 优先
	}
	for _, c := range cases {
		if got := resultStatus(c.r); got != c.want {
			t.Fatalf("resultStatus(%+v) = %q, want %q", c.r, got, c.want)
		}
	}
}
