package openf1

import (
	"encoding/json"
	"math"
	"testing"
	"time"
)

func TestBestLapSingleValue(t *testing.T) {
	r := Result{Duration: json.RawMessage(`80.267`)}
	got := r.BestLap()
	if got == nil || math.Abs(*got-80.267) > 1e-9 {
		t.Fatalf("BestLap() = %v, want 80.267", got)
	}
}

func TestBestLapArray(t *testing.T) {
	r := Result{Duration: json.RawMessage(`[93.03,92.241,91.52]`)}
	got := r.BestLap()
	if got == nil || math.Abs(*got-91.52) > 1e-9 {
		t.Fatalf("BestLap() = %v, want 91.52", got)
	}
}

func TestBestLapArrayWithNulls(t *testing.T) {
	r := Result{Duration: json.RawMessage(`[94.761,null,null]`)}
	got := r.BestLap()
	if got == nil || math.Abs(*got-94.761) > 1e-9 {
		t.Fatalf("BestLap() = %v, want 94.761", got)
	}
}

func TestBestLapEmpty(t *testing.T) {
	if got := (Result{}).BestLap(); got != nil {
		t.Fatalf("BestLap() = %v, want nil", got)
	}
}

func TestLocalDate(t *testing.T) {
	cases := []struct {
		name  string
		s     Session
		want  string
		wantE bool
	}{
		{
			name: "Australia 04:00 UTC + 11h = 15:00 local",
			s:    Session{DateStart: "2026-03-08T04:00:00+00:00", GMTDelta: "11:00:00"},
			want: "2026-03-08",
		},
		{
			name: "Las Vegas 04:00 UTC - 8h = 20:00 previous day",
			s:    Session{DateStart: "2026-11-22T04:00:00+00:00", GMTDelta: "-08:00:00"},
			want: "2026-11-21",
		},
		{
			name: "China 07:00 UTC + 8h = 15:00 local",
			s:    Session{DateStart: "2026-03-15T07:00:00+00:00", GMTDelta: "08:00:00"},
			want: "2026-03-15",
		},
	}
	for _, c := range cases {
		got, err := c.s.LocalDate()
		if err != nil {
			t.Fatalf("%s: %v", c.name, err)
		}
		if got != c.want {
			t.Fatalf("%s: LocalDate() = %s, want %s", c.name, got, c.want)
		}
	}
}

func TestParseGMTDelta(t *testing.T) {
	cases := map[string]time.Duration{
		"11:00:00":  11 * time.Hour,
		"-04:00:00": -4 * time.Hour,
		"00:00:00":  0,
		"":          0,
	}
	for in, want := range cases {
		got, err := parseGMTDelta(in)
		if err != nil {
			t.Fatalf("parseGMTDelta(%q): %v", in, err)
		}
		if got != want {
			t.Fatalf("parseGMTDelta(%q) = %v, want %v", in, got, want)
		}
	}
}
