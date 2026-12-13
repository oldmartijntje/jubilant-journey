package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"regexp"
	"strconv"
	"strings"
	"testing"
)

func fixture(t *testing.T) Fixture {
	t.Helper()
	f, err := Recorded()
	if err != nil {
		t.Fatal(err)
	}
	return f
}

func TestTheRecordedFixtureIsTrimmedAndOffline(t *testing.T) {
	f := fixture(t)
	if !strings.HasPrefix(f.Source, "GET repos/") || f.Repo == "" || f.Recorded == "" {
		t.Fatalf("the fixture does not say where it came from: %+v", f)
	}
	hexsha := regexp.MustCompile(`^[0-9a-f]{40}$`)
	for _, c := range f.Commits {
		if !hexsha.MatchString(c.SHA) {
			t.Errorf("not a sha: %q", c.SHA)
		}
	}
	raw, _ := os.ReadFile("fixture/commits.json")
	if strings.Contains(string(raw), "@") || strings.Contains(string(raw), "email") {
		t.Error("the fixture should keep no names or emails")
	}
	var loose struct{ Commits []map[string]any }
	json.Unmarshal(raw, &loose)
	for _, c := range loose.Commits {
		if len(c) != 4 {
			t.Errorf("a commit keeps exactly sha, date, slug and maker: %v", c)
		}
	}
}

func TestTheLiveCallIsAGetAndNothingElse(t *testing.T) {
	argv, err := LiveArgs("owner/name")
	if err != nil {
		t.Fatal(err)
	}
	want := "gh api --method GET -H Accept: application/vnd.github+json repos/owner/name/commits?per_page=48"
	if strings.Join(argv, " ") != want {
		t.Fatalf("got %q", strings.Join(argv, " "))
	}
	for _, bad := range []string{"owner", "a/b/c", "a/b; rm -rf x", "../etc", "a/b?x=1", ""} {
		if _, err := LiveArgs(bad); err == nil {
			t.Errorf("%q should be refused", bad)
		}
	}
}

func fakeGitHub(n int) []byte {
	var rs []map[string]any
	for i := 0; i < n; i++ {
		rs = append(rs, map[string]any{
			"sha": fmt.Sprintf("%040x", i*7919+1),
			"commit": map[string]any{
				"message":   fmt.Sprintf("pebble-%d (Dusty): a long title: with colons\n\nand a body", i),
				"committer": map[string]any{"date": "2026-12-13T08:00:00Z", "email": "someone@example.com"},
				"author":    map[string]any{"name": "Someone", "email": "someone@example.com"},
			},
		})
	}
	b, _ := json.Marshal(rs)
	return b
}

func TestLiveWithAPretendGitHub(t *testing.T) {
	var asked []string
	f, err := Live("owner/name", func(argv []string) ([]byte, error) { asked = argv; return fakeGitHub(10), nil })
	if err != nil {
		t.Fatal(err)
	}
	if asked[3] != "GET" || len(f.Commits) != 10 {
		t.Fatalf("asked %v, got %d commits", asked, len(f.Commits))
	}
	if c := f.Commits[3]; c.Slug != "pebble-3" || c.Maker != "Dusty" || c.Date != "2026-12-13T08:00:00Z" {
		t.Errorf("trimmed wrong: %+v", c)
	}
	out, _ := json.Marshal(f)
	if strings.Contains(string(out), "@") {
		t.Error("an email got through the trimming")
	}
	if _, err := Live("owner/name", func([]string) ([]byte, error) { return nil, errors.New("offline") }); err == nil {
		t.Error("a failed gh should be an error")
	}
	if _, err := Live("owner/name", func([]string) ([]byte, error) { return fakeGitHub(5), nil }); err == nil {
		t.Error("five commits are not enough for a draw of eight")
	}
	if _, err := Live("owner/name", func([]string) ([]byte, error) { return []byte(`{"message":"Not Found"}`), nil }); err == nil {
		t.Error("an error object is not a list of commits")
	}
}

func TestTheSameCommitsGiveTheSameCup(t *testing.T) {
	f := fixture(t)
	if Card(Play(f.Commits), f) != Card(Play(f.Commits), f) {
		t.Fatal("two cups from one fixture differ")
	}
	g := f
	g.Commits = append([]Commit{f.Commits[1], f.Commits[0]}, f.Commits[2:]...)
	if Card(Play(g.Commits), g) == Card(Play(f.Commits), f) {
		t.Error("different commits should give a different cup")
	}
}

func TestTheTinyTableOfContentsIsTrue(t *testing.T) {
	f := fixture(t)
	card := strings.Split(Card(Play(f.Commits), f), "\n")
	entry := regexp.MustCompile(`^  (\d) (.+?) \.+ (\d+)$`)
	found := 0
	for _, line := range card[:12] {
		m := entry.FindStringSubmatch(line)
		if m == nil {
			continue
		}
		found++
		if len(line) > 40 {
			t.Errorf("not tiny: %q", line)
		}
		n, _ := strconv.Atoi(m[3])
		if want := m[1] + ". " + strings.ToUpper(m[2]); card[n-1] != want {
			t.Errorf("contents say %q is on line %d, but line %d is %q", m[2], n, n, card[n-1])
		}
	}
	if found != 5 {
		t.Errorf("want 5 entries in the contents, found %d", found)
	}
}

func TestTheCupIsPlayedByTheRules(t *testing.T) {
	tour := Play(fixture(t).Commits)
	if len(tour.Rounds) != 3 || len(tour.Rounds[0]) != 4 || len(tour.Rounds[1]) != 2 || len(tour.Rounds[2]) != 1 {
		t.Fatal("eight pebbles make four quarter-finals, two semi-finals and a final")
	}
	if tour.Champion != tour.Rounds[2][0].Winner {
		t.Error("the champion won the final")
	}
	bowls := 0
	for _, round := range tour.Rounds {
		for _, m := range round {
			hi, lo := max(m.Score[0], m.Score[1]), min(m.Score[0], m.Score[1])
			if hi < ShotsToWin && len(m.Ends) < MaxEnds {
				t.Errorf("%s stopped early", m.Line())
			}
			if hi == lo && len(m.Ends) < 30 {
				t.Errorf("%s ended level", m.Line())
			}
			for _, e := range m.Ends {
				if len(e.Bowls) != 2*BowlsEach {
					t.Errorf("an end of %d bowls", len(e.Bowls))
				}
				bowls += len(e.Bowls)
			}
		}
	}
	if bowls != tour.Bowls {
		t.Errorf("counted %d bowls, the card says %d", bowls, tour.Bowls)
	}
}

func pebble(l float64) *Pebble { return &Pebble{Name: "Test", Lumpy: l} }

func TestAKissAPlopAndAClack(t *testing.T) {
	// jack at 180 cm; a bowl dead on the jack (a kiss); a bowl long into the ditch (a plop)
	s := &Stream{b: []byte{0, 128, 128, 255, 128, 128, 128, 255, 128}}
	ps := [2]*Pebble{pebble(1.4), pebble(1.0)}
	e := playEnd(s, 1, ps, 0)
	// the third bowl lands where the first one kissed: clack, the first goes on a little and
	// loses its kiss, and the third takes the kiss for itself
	if e.Clacks == 0 || e.Bowls[0].Y <= 185 || e.Bowls[0].Kissed {
		t.Errorf("want a clack that nudges the first bowl off the jack: %+v", e)
	}
	if !e.Bowls[2].Kissed {
		t.Errorf("the third bowl should kiss the jack: %+v", e.Bowls[2])
	}
	first, _ := deliver(&Stream{b: []byte{128, 128}}, pebble(1.0), 0, 180, nil)
	if !first.Kissed {
		t.Errorf("a bowl dead on the jack kisses it: %+v", first)
	}
	s2 := &Stream{b: []byte{255, 255, 128}}
	b, _ := deliver(s2, pebble(1.4), 0, 260, nil)
	if !b.Ditch || b.Kissed {
		t.Errorf("a long bowl from a potato goes in the ditch: %+v", b)
	}
}

func TestShotsAreCountedAgainstTheOtherNearest(t *testing.T) {
	// pebble 0 bowls close twice, pebble 1 bowls wide twice: two shots to pebble 0
	s := &Stream{b: []byte{0, 130, 140, 40, 0, 125, 110, 220, 255}}
	e := playEnd(s, 1, [2]*Pebble{pebble(0.6), pebble(1.0)}, 0)
	if e.Winner != 0 || e.Shots != 2 {
		t.Fatalf("want two shots to pebble 0, got winner %d with %d: %+v", e.Winner, e.Shots, e.Bowls)
	}
}
