package autosync

import (
	"testing"
	"time"
)

func TestShouldSync(t *testing.T) {
	now := time.Date(2026, 12, 16, 12, 0, 0, 0, time.UTC)
	s := &Syncer{opts: Options{Interval: 24 * time.Hour}}

	cases := []struct {
		name string
		at   time.Time
		ok   bool
		next time.Time
		want bool
	}{
		{name: "fresh", at: now.Add(-23 * time.Hour), ok: true, want: false},
		{name: "stale", at: now.Add(-24 * time.Hour), ok: true, want: true},
		{name: "no record", ok: false, want: true},
		{name: "backoff", at: now.Add(-48 * time.Hour), ok: true, next: now.Add(time.Hour), want: false},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			s.mu.Lock()
			s.nextAttempt = tc.next
			s.mu.Unlock()
			if got := s.shouldSync(tc.at, tc.ok, now); got != tc.want {
				t.Fatalf("shouldSync() = %v, want %v", got, tc.want)
			}
		})
	}
}
