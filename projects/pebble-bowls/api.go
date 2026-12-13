package main

// The API part: GitHub's REST API, read through the `gh` command that is already signed in.
// Only ever GET, only ever one endpoint (a repository's recent commits), and only when asked
// with --live. Everything else plays from the recorded fixture, so the tests run offline.

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"os/exec"
	"regexp"
	"strings"
)

//go:embed fixture/commits.json
var fixtureJSON []byte

// Commit is all the tournament keeps of a commit: no names, no emails, no bodies.
type Commit struct {
	SHA   string `json:"sha"`
	Date  string `json:"date"`
	Slug  string `json:"slug"`  // "hedgehog-claim", from "hedgehog-claim (Flutter): ..."
	Maker string `json:"maker"` // "Flutter", or "" when the title doesn't say
}

// Fixture is a recorded, trimmed response.
type Fixture struct {
	Source   string   `json:"source"`
	Repo     string   `json:"repo"`
	Recorded string   `json:"recorded"`
	Commits  []Commit `json:"commits"`
}

var repoName = regexp.MustCompile(`^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$`)

// Endpoint is the one path this exhibit ever asks for.
func Endpoint(repo string) string { return "repos/" + repo + "/commits?per_page=48" }

// LiveArgs is the whole command line handed to gh: a GET, spelt out, and nothing else.
func LiveArgs(repo string) ([]string, error) {
	if !repoName.MatchString(repo) || strings.HasPrefix(repo, ".") || strings.Contains(repo, "/.") {
		return nil, fmt.Errorf("%q is not owner/name", repo)
	}
	return []string{"gh", "api", "--method", "GET", "-H", "Accept: application/vnd.github+json", Endpoint(repo)}, nil
}

// Runner runs a command and returns its standard output. Tests swap in a pretend one.
type Runner func(argv []string) ([]byte, error)

func realRunner(argv []string) ([]byte, error) {
	return exec.Command(argv[0], argv[1:]...).Output()
}

// rawCommit is the part of GitHub's answer we read.
type rawCommit struct {
	SHA    string `json:"sha"`
	Commit struct {
		Message   string `json:"message"`
		Committer struct {
			Date string `json:"date"`
		} `json:"committer"`
	} `json:"commit"`
}

var makerRe = regexp.MustCompile(`^[^:(]*\(([A-Za-z .]+)\)`)

// Trim keeps the sha, the date, the slug before the colon and the maker in brackets.
func Trim(raw []byte) ([]Commit, error) {
	var rs []rawCommit
	if err := json.Unmarshal(raw, &rs); err != nil {
		return nil, fmt.Errorf("GitHub's answer did not read as a list of commits: %v", err)
	}
	var out []Commit
	for _, r := range rs {
		if len(r.SHA) != 40 {
			continue
		}
		first := strings.SplitN(r.Commit.Message, "\n", 2)[0]
		slug := first
		if i := strings.IndexAny(slug, ":("); i >= 0 {
			slug = slug[:i]
		}
		slug = strings.TrimSpace(slug)
		if len(slug) > 32 {
			slug = slug[:32]
		}
		maker := ""
		if m := makerRe.FindStringSubmatch(first); m != nil {
			maker = strings.TrimSpace(m[1])
		}
		out = append(out, Commit{SHA: r.SHA, Date: r.Commit.Committer.Date, Slug: slug, Maker: maker})
	}
	if len(out) < 8 {
		return nil, fmt.Errorf("only %d commits came back; a draw needs 8", len(out))
	}
	return out, nil
}

// Live asks GitHub, politely, once.
func Live(repo string, run Runner) (Fixture, error) {
	argv, err := LiveArgs(repo)
	if err != nil {
		return Fixture{}, err
	}
	raw, err := run(argv)
	if err != nil {
		return Fixture{}, fmt.Errorf("gh api did not answer (is gh signed in?): %v", err)
	}
	cs, err := Trim(raw)
	if err != nil {
		return Fixture{}, err
	}
	return Fixture{Source: "GET " + Endpoint(repo) + " (GitHub REST API, via gh api)", Repo: repo, Commits: cs}, nil
}

// Recorded is the fixture baked into the program.
func Recorded() (Fixture, error) {
	var f Fixture
	if err := json.Unmarshal(fixtureJSON, &f); err != nil {
		return f, err
	}
	if len(f.Commits) < 8 {
		return f, fmt.Errorf("the recorded fixture has only %d commits", len(f.Commits))
	}
	return f, nil
}
