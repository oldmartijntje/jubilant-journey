package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// a fake clock you can wind forward
type clock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *clock) Now() time.Time      { c.mu.Lock(); defer c.mu.Unlock(); return c.t }
func (c *clock) Add(d time.Duration) { c.mu.Lock(); c.t = c.t.Add(d); c.mu.Unlock() }
func at(h, m int) time.Time          { return time.Date(2026, 12, 5, h, m, 0, 0, time.UTC) }
func never() bool                    { return false }
func always() bool                   { return true }

func get(t *testing.T, s http.Handler, path, ua string) (int, string) {
	t.Helper()
	req := httptest.NewRequest("GET", path, nil)
	req.Header.Set("User-Agent", ua)
	rec := httptest.NewRecorder()
	s.ServeHTTP(rec, req)
	b, _ := io.ReadAll(rec.Result().Body)
	return rec.Code, string(b)
}

func TestHomeColourOnlyForTerminals(t *testing.T) {
	s := NewServer(func() time.Time { return at(10, 0) }, never)
	_, curl := get(t, s, "/", "curl/8.5.0")
	if !strings.Contains(curl, "\x1b[") {
		t.Error("curl should get colour")
	}
	for _, c := range []struct{ path, ua string }{
		{"/", "Mozilla/5.0"},
		{"/?plain", "curl/8.5.0"},
		{"/", ""},
	} {
		code, body := get(t, s, c.path, c.ua)
		if code != 200 || strings.Contains(body, "\x1b[") {
			t.Errorf("%s %q: code %d, colour leaked", c.path, c.ua, code)
		}
		if !strings.Contains(body, "THE MUSEUM TEA TROLLEY") || !strings.Contains(body, "Gerald's Pond Pekoe") {
			t.Errorf("%s: missing trolley or menu", c.path)
		}
	}
	if _, wget := get(t, s, "/where", "Wget/1.21"); !strings.Contains(wget, "\x1b[") {
		t.Error("wget should get colour too")
	}
}

func TestOrder(t *testing.T) {
	s := NewServer(func() time.Time { return at(9, 5) }, never)
	code, body := get(t, s, "/order/pond-pekoe", "test")
	if code != 200 || !strings.Contains(body, "One Gerald's Pond Pekoe, coming up!") {
		t.Fatalf("order failed: %d\n%s", code, body)
	}
	if !strings.Contains(body, "chipper") || !strings.Contains(body, "happened to be at the trolley") {
		t.Errorf("expected a morning mood and a rating:\n%s", body)
	}
	if code, _ := get(t, s, "/order/oolong", "test"); code != 200 {
		t.Error("fuzzy match for oolong should work")
	}
	if code, body := get(t, s, "/order/coffee", "test"); code != 404 || !strings.Contains(body, "don't have") {
		t.Errorf("coffee should be refused, got %d", code)
	}
}

func TestRatings(t *testing.T) {
	kale, _ := findTea("kale-and-regret")
	if n, msg := residentByKey("bloop").Rate(kale, at(12, 0)); n != 1 || !strings.Contains(msg, "NEVER KALE") {
		t.Errorf("Bloop must never kale: %d %q", n, msg)
	}
	pekoe, _ := findTea("pond-pekoe")
	if n, _ := residentByKey("gerald").Rate(pekoe, at(12, 0)); n != 5 {
		t.Errorf("Gerald loves his pekoe, gave %d", n)
	}
}

func TestMoods(t *testing.T) {
	for h, want := range map[int]string{6: "chipper", 12: "peckish", 16: "dozy", 20: "wistful", 23: "spooky", 2: "spooky"} {
		if got := MoodAt(at(h, 0)).Name; got != want {
			t.Errorf("%02d:00 mood %s, want %s", h, got, want)
		}
	}
}

func TestTrolleyMovesWithTheClock(t *testing.T) {
	a, b := WhereAt(at(10, 0)), WhereAt(at(10, 14))
	if a.Room.Name != b.Room.Name {
		t.Error("should stay put within a 15 minute slot")
	}
	c := WhereAt(at(10, 15))
	if c.Room.Name == a.Room.Name || c.Room.Name != a.Next.Name {
		t.Errorf("should move to %s at 10:15, got %s", a.Next.Name, c.Room.Name)
	}
	if a.NextIn != 15*time.Minute || b.NextIn != time.Minute {
		t.Errorf("NextIn wrong: %v %v", a.NextIn, b.NextIn)
	}
	if !a.Open || len(a.Queue) < 2 {
		t.Errorf("should be open with a queue: %+v", a)
	}
	night := WhereAt(at(23, 30))
	if night.Open || night.Room.Name != "the Cloakroom" || night.NextIn != 7*time.Hour+30*time.Minute {
		t.Errorf("night trolley wrong: open=%v room=%s in=%v", night.Open, night.Room.Name, night.NextIn)
	}
	if early := WhereAt(at(6, 0)); early.Open || early.NextIn != time.Hour {
		t.Errorf("6am: should wake in 1h, got %v", early.NextIn)
	}
	if last := WhereAt(at(21, 50)); last.Next.Name != "bed (the cloakroom)" {
		t.Errorf("last slot should head to bed, got %s", last.Next.Name)
	}
	// the route visits every room in a day
	seen := map[string]bool{}
	for m := 0; m < (closeHour-openHour)*60; m += slotMinutes {
		seen[WhereAt(at(openHour, 0).Add(time.Duration(m)*time.Minute)).Room.Name] = true
	}
	if len(seen) != len(rooms) {
		t.Errorf("visited %d of %d rooms", len(seen), len(rooms))
	}
}

func TestWhereEndpoint(t *testing.T) {
	s := NewServer(func() time.Time { return at(10, 0) }, never)
	_, body := get(t, s, "/where", "test")
	if !strings.Contains(body, "Queueing:") || !strings.Contains(body, "Next stop:") {
		t.Errorf("where missing bits:\n%s", body)
	}
	s = NewServer(func() time.Time { return at(3, 0) }, never)
	if _, body = get(t, s, "/where", "test"); !strings.Contains(body, "Asleep") {
		t.Errorf("3am should be asleep:\n%s", body)
	}
}

func TestBiscuitsRunOutAndRefillOnTheHour(t *testing.T) {
	c := &clock{t: at(14, 10)}
	s := NewServer(c.Now, never)
	for i := 0; i < tinSize; i++ {
		if code, _ := get(t, s, "/biscuits", "test"); code != 200 {
			t.Fatalf("biscuit %d: got %d", i, code)
		}
	}
	code, body := get(t, s, "/biscuits", "test")
	if code != http.StatusTeapot || !strings.Contains(body, "empty") {
		t.Fatalf("tin should be empty: %d\n%s", code, body)
	}
	c.Add(49 * time.Minute) // 14:59, still empty
	if code, _ := get(t, s, "/biscuits?peek", "test"); code != 200 {
		t.Error("peeking is always allowed")
	}
	if code, _ := get(t, s, "/biscuits", "test"); code != http.StatusTeapot {
		t.Error("should still be empty at 14:59")
	}
	c.Add(time.Minute) // 15:00
	code, body = get(t, s, "/biscuits", "test")
	if code != 200 || !strings.Contains(body, "refilled") || !strings.Contains(body, "11 of 12 left") {
		t.Errorf("should refill at 15:00: %d\n%s", code, body)
	}
}

func TestBloopSneaks(t *testing.T) {
	tin := NewTin(always)
	r := tin.Take(at(11, 0))
	if !r.BloopSnuck || !r.Got || r.Left != tinSize-2 {
		t.Errorf("Bloop should take one, you one: %+v", r)
	}
	for tin.Take(at(11, 1)).Left > 0 {
	}
	if r := tin.Take(at(11, 2)); r.Got || r.BloopSnuck {
		t.Errorf("nothing for anyone in an empty tin: %+v", r)
	}
	if tin.Peek(at(11, 3)).BloopAte+tin.Peek(at(11, 3)).Given != tinSize {
		t.Error("every biscuit should be accounted for")
	}
}

func TestTinIsConcurrencySafe(t *testing.T) {
	var n atomic.Int32
	tin := NewTin(func() bool { return n.Add(1)%3 == 0 })
	var got atomic.Int32
	var wg sync.WaitGroup
	for i := 0; i < 200; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if tin.Take(at(13, 0)).Got {
				got.Add(1)
			}
		}()
	}
	wg.Wait()
	p := tin.Peek(at(13, 0))
	if p.Left != 0 || int(got.Load()) != p.Given || p.Given+p.BloopAte != tinSize {
		t.Errorf("biscuit accounting broken: got=%d %+v", got.Load(), p)
	}
}

func TestResidentsHealthAndWobble(t *testing.T) {
	s := NewServer(func() time.Time { return at(10, 0) }, never)
	_, body := get(t, s, "/residents", "test")
	for _, r := range residents {
		if !strings.Contains(body, r.Name) {
			t.Errorf("residents missing %s", r.Name)
		}
	}
	if code, body := get(t, s, "/healthz", "test"); code != 200 || !strings.HasPrefix(body, "ok") {
		t.Errorf("healthz: %d %q", code, body)
	}
	if code, body := get(t, s, "/teapot/stairs", "test"); code != 404 || !strings.Contains(body, "trolley wobbled") {
		t.Errorf("unknown path should wobble: %d", code)
	}
	if code, _ := get(t, s, "/order/", "test"); code != 400 {
		t.Errorf("ordering nothing: %d", code)
	}
}

func TestFmtDur(t *testing.T) {
	for d, want := range map[time.Duration]string{
		10 * time.Second: "under a minute", time.Minute: "1 minute", 26 * time.Minute: "26 minutes",
		time.Hour: "1h", 7*time.Hour + 5*time.Minute: "7h 05m",
	} {
		if got := fmtDur(d); got != want {
			t.Errorf("fmtDur(%v) = %q, want %q", d, got, want)
		}
	}
}
