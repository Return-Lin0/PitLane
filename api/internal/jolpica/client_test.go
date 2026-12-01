package jolpica

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
)

const raceA = `{"season":"2026","round":"1","url":"https://en.wikipedia.org/wiki/2026_Australian_Grand_Prix","raceName":"Australian Grand Prix","Circuit":{"circuitId":"albert_park","url":"https://en.wikipedia.org/wiki/Albert_Park_Circuit","circuitName":"Albert Park Grand Prix Circuit","Location":{"lat":"-37.8497","long":"144.968","locality":"Melbourne","country":"Australia"}},"date":"2026-03-08","time":"04:00:00Z","FirstPractice":{"date":"2026-03-06","time":"01:30:00Z"},"Qualifying":{"date":"2026-03-07","time":"05:00:00Z"}}`

const raceB = `{"season":"2026","round":"2","raceName":"Chinese Grand Prix","Circuit":{"circuitId":"shanghai","circuitName":"Shanghai International Circuit","Location":{"lat":"31.3389","long":"121.22","locality":"Shanghai","country":"China"}},"date":"2026-03-15","time":"07:00:00Z"}`

const raceC = `{"season":"2026","round":"3","raceName":"Japanese Grand Prix","Circuit":{"circuitId":"suzuka","circuitName":"Suzuka Circuit","Location":{"locality":"Suzuka","country":"Japan"}},"date":"2026-03-29","time":"05:00:00Z"}`

func TestRacesPagination(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/2026.json" {
			t.Errorf("unexpected path %s", r.URL.Path)
		}
		switch r.URL.Query().Get("offset") {
		case "0":
			io.WriteString(w, `{"MRData":{"limit":"2","offset":"0","total":"3","RaceTable":{"season":"2026","Races":[`+raceA+`,`+raceB+`]}}}`)
		case "2":
			io.WriteString(w, `{"MRData":{"limit":"2","offset":"2","total":"3","RaceTable":{"season":"2026","Races":[`+raceC+`]}}}`)
		default:
			t.Errorf("unexpected offset %s", r.URL.Query().Get("offset"))
		}
	}))
	defer srv.Close()

	c := New(srv.URL)
	c.Throttle = 0
	races, err := c.Races(context.Background(), 2026)
	if err != nil {
		t.Fatal(err)
	}
	if len(races) != 3 {
		t.Fatalf("want 3 races, got %d", len(races))
	}
	if races[0].Circuit.Location.Long != "144.968" {
		t.Errorf("long 字段解析错误: %q", races[0].Circuit.Location.Long)
	}
	if races[0].FirstPractice == nil || races[0].FirstPractice.Date != "2026-03-06" {
		t.Errorf("first practice 解析错误: %+v", races[0].FirstPractice)
	}
	if races[2].RaceName != "Japanese Grand Prix" {
		t.Errorf("第二页数据错误: %s", races[2].RaceName)
	}
}

func TestResultsParse(t *testing.T) {
	const body = `{"MRData":{"limit":"30","offset":"0","total":"1","RaceTable":{"season":"2026","round":"1","Races":[` + raceA + `,{"Results":[
{"number":"81","position":"1","positionText":"1","points":"25","Driver":{"driverId":"piastri","code":"PIA","givenName":"Oscar","familyName":"Piastri","nationality":"Australian"},"Constructor":{"constructorId":"mclaren","name":"McLaren","nationality":"British"},"grid":"2","laps":"58","status":"Finished","Time":{"millis":"5022134","time":"1:23:42.134"},"FastestLap":{"rank":"1","lap":"52","Time":{"time":"1:22.100"}}},
{"number":"4","position":"2","positionText":"2","points":"18","Driver":{"driverId":"norris","givenName":"Lando","familyName":"Norris","nationality":"British"},"Constructor":{"constructorId":"mclaren","name":"McLaren"},"grid":"1","laps":"58","status":"Finished"}
]}]}}}`

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, body)
	}))
	defer srv.Close()

	c := New(srv.URL)
	c.Throttle = 0
	res, err := c.Results(context.Background(), 2026, 1, "results")
	if err != nil {
		t.Fatal(err)
	}
	if len(res) != 2 {
		t.Fatalf("want 2 results, got %d", len(res))
	}
	if res[0].Position != "1" || res[0].Time == nil || res[0].Time.Millis != "5022134" {
		t.Errorf("成绩解析错误: %+v", res[0])
	}
	if res[0].FastestLap == nil || res[0].FastestLap.Rank != "1" {
		t.Errorf("最快圈解析错误")
	}
}

func TestSprintResultsField(t *testing.T) {
	const body = `{"MRData":{"limit":"3","offset":"0","total":"2","RaceTable":{"season":"2026","round":"2","Races":[` + raceB + `,{"SprintResults":[
{"number":"63","position":"1","positionText":"1","points":"8","Driver":{"driverId":"russell","code":"RUS","givenName":"George","familyName":"Russell"},"Constructor":{"constructorId":"mercedes","name":"Mercedes"},"grid":"1","laps":"19","status":"Finished","Time":{"millis":"2018998","time":"33:38.998"},"FastestLap":{"rank":"1","lap":"18","Time":{"time":"1:34.753"}}},
{"number":"16","position":"2","positionText":"2","points":"7","Driver":{"driverId":"leclerc","code":"LEC","givenName":"Charles","familyName":"Leclerc"},"Constructor":{"constructorId":"ferrari","name":"Ferrari"},"grid":"6","laps":"19","status":"Finished"}
]}]}}}`

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/2026/2/sprint.json" {
			t.Errorf("unexpected path %s", r.URL.Path)
		}
		io.WriteString(w, body)
	}))
	defer srv.Close()

	c := New(srv.URL)
	c.Throttle = 0
	res, err := c.Results(context.Background(), 2026, 2, "sprint")
	if err != nil {
		t.Fatal(err)
	}
	if len(res) != 2 {
		t.Fatalf("冲刺成绩字段 SprintResults 未解析，got %d", len(res))
	}
	if res[0].Driver.DriverID != "russell" || res[0].FastestLap == nil || res[0].FastestLap.Rank != "1" {
		t.Errorf("冲刺成绩解析错误: %+v", res[0])
	}
}

func TestParseUintHelpers(t *testing.T) {
	if got := Atoi("12"); got == nil || *got != 12 {
		t.Errorf("Atoi(12) = %v", got)
	}
	if got := Atoi("R"); got != nil {
		t.Errorf("Atoi(R) 应为 nil，得到 %v", got)
	}
	if got := Atof("25.5"); got != 25.5 {
		t.Errorf("Atof 错误: %v", got)
	}
	ts := ParseUTC("2026-03-08", "04:00:00Z")
	if ts == nil || ts.UTC().Hour() != 4 {
		t.Errorf("ParseUTC 错误: %v", ts)
	}
	if ts := ParseUTC("2026-03-08", ""); ts != nil {
		t.Errorf("空时间应返回 nil")
	}
	if races, err := LoadRacesFile("testdata/none.json"); err == nil || races != nil {
		t.Errorf("不存在的文件应报错")
	}
}

func TestParseLapTime(t *testing.T) {
	cases := map[string]int64{
		"1:22.670": 82670,
		"0:59.123": 59123,
		"22.670":   22670,
	}
	for in, want := range cases {
		got, err := ParseLapTime(in)
		if err != nil || got != want {
			t.Errorf("ParseLapTime(%q) = %d, %v，期望 %d", in, got, err, want)
		}
	}
	if _, err := ParseLapTime("RT"); err == nil {
		t.Errorf("非法圈速应报错")
	}
	if _, err := ParseLapTime(""); err == nil {
		t.Errorf("空圈速应报错")
	}
}

func TestLoadRacesFileRealFixture(t *testing.T) {
	races, err := LoadRacesFile("../../testdata/races2026.json")
	if err != nil {
		t.Fatal(err)
	}
	if len(races) != 3 {
		t.Fatalf("want 3 races, got %d", len(races))
	}
	if races[0].RaceName != "Australian Grand Prix" || races[0].Qualifying == nil {
		t.Errorf("第 1 站解析错误: %+v", races[0])
	}
	if races[1].Sprint == nil || races[1].SprintQualifying == nil {
		t.Errorf("冲刺周末字段解析错误: %+v", races[1])
	}
	if races[2].Circuit.Location.Long != "136.541" {
		t.Errorf("经度解析错误: %q", races[2].Circuit.Location.Long)
	}
}
