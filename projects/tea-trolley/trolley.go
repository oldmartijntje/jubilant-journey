package main

// The trolley's soul: teas, residents, rooms, moods, fortunes and the biscuit tin.
// Everything that depends on the clock takes a time.Time so tests can time-travel.

import (
	"hash/fnv"
	"strings"
	"sync"
	"time"
)

// ---------------------------------------------------------------- teas

type Tea struct {
	Slug  string
	Name  string
	Price string
	Notes string
	Brew  string // what happens while it brews
}

var teas = []Tea{
	{"pond-pekoe", "Gerald's Pond Pekoe", "1 breadcrumb", "brisk, reedy, faintly indignant", "Gerald honks at the kettle until it boils out of fear"},
	{"midnight-semicolon", "Midnight Semicolon Assam", "one (1) semicolon", "malty; dark; ends abruptly;", "Bloop eyes the semicolons floating on top; we stir faster"},
	{"not-soup-rooibos", "Mayor's Not-Soup Rooibos", "a chin scratch", "red, warm, emphatically NOT soup", "Mayor Mittens inspects the cup to confirm it is not soup"},
	{"shh-earl-grey", "Mrs Quireworth's Shh Earl Grey", "whispered", "bergamot, served at library volume", "the kettle is asked to whistle more quietly. It complies"},
	{"ghostly-white", "Polite Ghost White Tea", "free (they insist)", "barely there, apologises for itself", "the cup fills itself, very politely, from somewhere"},
	{"lamplight-oolong", "Lamplight Oolong", "2 buttons", "toasty, glowing, moth-approved", "Flutter flies into the lamp above the trolley. Twice"},
	{"platform-zero", "Platform 0 Breakfast", "a used ticket", "strong enough to run a train on", "the steam whistle and the kettle harmonise in B flat"},
	{"wigglesworth-darjeeling", "Wigglesworth Reserve Darjeeling", "an IOU with a crest", "pompous, first flush, insists on a saucer", "Sir Bartholomew supervises with one antenna raised"},
	{"marjories-builders", "Marjorie's Builder's Brew", "cash or kindness", "tannic, honest, could stand a spoon up", "Marjorie stews it for exactly as long as it takes to tell you about her knee"},
	{"kale-and-regret", "Kale & Regret Green Tea", "your dignity", "grassy, healthy, nobody's favourite", "Bloop hisses and hides under the trolley"},
}

func findTea(q string) (Tea, bool) {
	q = strings.ToLower(strings.TrimSpace(q))
	q = strings.NewReplacer(" ", "-", "_", "-", "'", "").Replace(q)
	if q == "" {
		return Tea{}, false
	}
	for _, t := range teas {
		if t.Slug == q {
			return t, true
		}
	}
	// be forgiving: "pekoe", "oolong", "kale"
	for _, t := range teas {
		if strings.Contains(t.Slug, q) {
			return t, true
		}
	}
	return Tea{}, false
}

// ---------------------------------------------------------------- residents

type Resident struct {
	Key     string
	Name    string
	What    string
	Order   string // tea slug of their standing order
	Extras  string
	Loves   string // tea slug they give five stars
	Hates   string // tea slug they give one star
	Says    []string
	Unhappy string
}

var residents = []Resident{
	{"gerald", "Gerald", "goose, Minister of the Pond", "pond-pekoe", "no milk; he honks if you offer milk", "pond-pekoe", "ghostly-white",
		[]string{"HONK.", "honk honk (approving)", "HONK? ...honk."}, "HISSSS. Gerald knocks the saucer off the trolley."},
	{"bloop", "Bloop", "gremlin, eats semicolons", "midnight-semicolon", "extra semicolons on the side;;;", "midnight-semicolon", "kale-and-regret",
		[]string{"*crunch*; *crunch*;", "blorp :)", "mmm. punctuation."}, "NEVER KALE. Bloop pours it into the fern."},
	{"mittens", "Mayor Mittens", "grey cat, Mayor of Snowglobe Town", "not-soup-rooibos", "served in a sunbeam, which he will move to", "not-soup-rooibos", "marjories-builders",
		[]string{"mrrp. (decree: acceptable)", "*slow blink*", "*sniffs, purrs, knocks spoon off*"}, "This is suspiciously soup-adjacent. BANNED by decree."},
	{"marjorie", "Marjorie", "runs the café, knows everything", "marjories-builders", "two sugars, and she'll ask after your mother", "marjories-builders", "ghostly-white",
		[]string{"Lovely, ducks.", "Ooh, that's a proper cuppa.", "Not as good as mine, but go on."}, "Is this tea or did someone wave a leaf at hot water?"},
	{"quireworth", "Mrs Quireworth", "librarian, guardian of the quiet", "shh-earl-grey", "a slice of lemon, placed silently", "shh-earl-grey", "platform-zero",
		[]string{"(nods, silently)", "Shh. ...lovely.", "*writes 'adequate' on an index card*"}, "SHH. The cup clinked. Overdue."},
	{"ghost", "The Polite Ghost", "haunts the cloakroom, apologetically", "ghostly-white", "a saucer they can float through, if it's no trouble", "ghostly-white", "",
		[]string{"Oh, you shouldn't have. Truly. Thank you.", "Sorry, is this mine? It's wonderful. Sorry.", "*the cup goes cold, gratefully*"}, ""},
	{"dusty", "Dusty", "moth, careful navigator", "lamplight-oolong", "kept away from the candle, please", "lamplight-oolong", "kale-and-regret",
		[]string{"Warm. Steady. Correct.", "I have charted this cup and found it good.", "Nice. Mind the lamp, Flutter."}, "It does not glow. I am disappointed."},
	{"wigglesworth", "Sir Bartholomew Wigglesworth III", "moth, pompous, possibly a baronet", "wigglesworth-darjeeling", "bone china, saucer, a small silver spoon he brought himself", "wigglesworth-darjeeling", "marjories-builders",
		[]string{"Hm. Passable, for a trolley.", "One has had worse. At Windsor.", "Splendid! Well, nearly splendid."}, "Builders? BUILDERS? One is a Wigglesworth!"},
	{"flutter", "Flutter", "moth, enthusiastic, bonks into lamps", "lamplight-oolong", "a cup with a lid (bonk-proof)", "lamplight-oolong", "",
		[]string{"OOH it's WARM like a LAMP!", "*bonk* sorry, the lamp. Lovely tea!", "this is the BEST tea (I say that every time)"}, ""},
}

func residentByKey(k string) Resident {
	for _, r := range residents {
		if r.Key == k {
			return r
		}
	}
	return residents[0]
}

// Rate returns 1..5 stars and a remark for this resident drinking this tea.
func (r Resident) Rate(t Tea, now time.Time) (int, string) {
	switch t.Slug {
	case r.Hates:
		return 1, r.Unhappy
	case r.Loves:
		return 5, r.Says[0]
	}
	h := hashOf(r.Key, t.Slug, now.Format("2006-01-02T15"))
	return 2 + int(h%3), r.Says[h%uint32(len(r.Says))]
}

// ---------------------------------------------------------------- rooms

type Room struct {
	Name     string
	Blurb    string
	Regulars []string
}

var rooms = []Room{
	{"the Museum Café", "next to Marjorie's counter, under the good radiator", []string{"marjorie", "mittens", "gerald", "flutter"}},
	{"the Reading Room", "parked by the dictionaries, wheels squeak-proofed", []string{"quireworth", "ghost", "wigglesworth", "dusty"}},
	{"the Cloakroom", "between a lost umbrella and a coat nobody owns", []string{"ghost", "bloop", "dusty", "marjorie"}},
	{"Platform 0", "beside the timetable for trains that never come", []string{"gerald", "bloop", "flutter", "wigglesworth"}},
	{"the Gift Shop", "next to the snowglobes and a suspicious plush goose", []string{"wigglesworth", "mittens", "bloop", "quireworth"}},
	{"the Lamp Gallery", "dangerously close to a great many lamps", []string{"flutter", "dusty", "wigglesworth", "ghost"}},
	{"the Pond Terrace", "on the decking; Gerald has right of way", []string{"gerald", "marjorie", "mittens", "flutter"}},
}

const (
	slotMinutes = 15
	openHour    = 7  // trolley wakes up
	closeHour   = 22 // trolley parks for the night
)

type Where struct {
	Room      Room
	Open      bool
	Queue     []Resident
	Next      Room
	NextIn    time.Duration
	SlotStart time.Time
}

// WhereAt works out where the trolley is at a given moment.
// Open hours: it hops rooms every 15 minutes. Overnight: asleep in the cloakroom,
// with only the Polite Ghost and Bloop for company.
func WhereAt(now time.Time) Where {
	h := now.Hour()
	if h < openHour || h >= closeHour {
		wake := time.Date(now.Year(), now.Month(), now.Day(), openHour, 0, 0, 0, now.Location())
		if h >= closeHour {
			wake = wake.AddDate(0, 0, 1)
		}
		return Where{
			Room:   rooms[2],
			Open:   false,
			Queue:  []Resident{residentByKey("ghost"), residentByKey("bloop")},
			Next:   rooms[0],
			NextIn: wake.Sub(now),
		}
	}
	mins := (h-openHour)*60 + now.Minute()
	slot := mins / slotMinutes
	// day-of-year shuffles the starting room so every day has a different route
	idx := (slot + now.YearDay()) % len(rooms)
	room := rooms[idx]
	start := time.Date(now.Year(), now.Month(), now.Day(), h, now.Minute()-now.Minute()%slotMinutes, 0, 0, now.Location())
	end := start.Add(slotMinutes * time.Minute)
	next := rooms[(idx+1)%len(rooms)]
	if end.Hour() >= closeHour || end.Day() != now.Day() {
		next = Room{Name: "bed (the cloakroom)", Blurb: "lights out"}
	}
	// two or three regulars, rotated by slot so the queue changes
	n := 2 + slot%2
	q := make([]Resident, 0, n)
	for i := 0; i < n; i++ {
		q = append(q, residentByKey(room.Regulars[(slot+i)%len(room.Regulars)]))
	}
	return Where{Room: room, Open: true, Queue: q, Next: next, NextIn: end.Sub(now), SlotStart: start}
}

// ---------------------------------------------------------------- moods & fortunes

type Mood struct {
	Name     string
	Fortunes []string
}

func MoodAt(now time.Time) Mood {
	switch h := now.Hour(); {
	case h >= 5 && h < 11:
		return Mood{"chipper", []string{
			"The leaves form a sunrise. Today, a bug will fix itself.",
			"A kettle shape: something you started will come to the boil by lunch.",
			"A small goose. You will be honked at, but kindly.",
			"The leaves spell 'git commit'. Do it now, while you're brave.",
		}}
	case h >= 11 && h < 15:
		return Mood{"peckish", []string{
			"A biscuit shape. Check the tin before Bloop does.",
			"A spoon: you will stir something up, probably on purpose.",
			"A soup bowl. The Mayor has seen it too. He is not pleased.",
			"Crumbs in a line: follow them, they lead to the café.",
		}}
	case h >= 15 && h < 19:
		return Mood{"dozy", []string{
			"A sunbeam. Find it. Nap in it. The cat had the right idea.",
			"A cushion shape. Your next meeting could have been a nap.",
			"A curled-up cat. Do one thing slowly this afternoon.",
			"A lamp. A moth will bonk into it within the hour.",
		}}
	case h >= 19 && h < 22:
		return Mood{"wistful", []string{
			"A porch light. Someone will be home soon.",
			"A train on Platform 0. It is not coming, and that's alright.",
			"An open book. Mrs Quireworth says it's overdue. So is your rest.",
			"Two cups, side by side. Share the last biscuit.",
		}}
	default:
		return Mood{"spooky", []string{
			"A tiny ghost, waving. It apologises for startling you.",
			"A semicolon at midnight; something is not quite finished;",
			"An empty tin. Bloop was here. Bloop is always here.",
			"The leaves say 'go to bed'. The leaves are very wise.",
		}}
	}
}

// Fortune picks a fortune for a tea at a moment, stable within the minute.
func Fortune(t Tea, now time.Time) (Mood, string) {
	m := MoodAt(now)
	h := hashOf(t.Slug, now.Format("2006-01-02T15:04"))
	return m, m.Fortunes[h%uint32(len(m.Fortunes))]
}

func hashOf(parts ...string) uint32 {
	f := fnv.New32a()
	for _, p := range parts {
		f.Write([]byte(p))
		f.Write([]byte{0})
	}
	return f.Sum32()
}

// ---------------------------------------------------------------- the biscuit tin

const tinSize = 12

// Tin is a biscuit tin shared by every request. It refills on the hour.
// Bloop occasionally sneaks one when you open the lid.
type Tin struct {
	mu         sync.Mutex
	left       int
	refilledAt string // hour key of the last refill, e.g. "2026-12-05T14"
	bloopAte   int    // this hour
	given      int    // this hour
	sneak      func() bool
}

func NewTin(sneak func() bool) *Tin {
	return &Tin{left: tinSize, sneak: sneak}
}

type TinResult struct {
	Got        bool
	BloopSnuck bool
	Left       int
	BloopAte   int
	Given      int
	Refilled   bool
	NextFill   time.Duration
}

func hourKey(now time.Time) string { return now.Format("2006-01-02T15") }

func (t *Tin) refillIfDue(now time.Time) bool {
	k := hourKey(now)
	if t.refilledAt == "" {
		t.refilledAt = k
		return false
	}
	if k != t.refilledAt {
		t.refilledAt = k
		t.left, t.bloopAte, t.given = tinSize, 0, 0
		return true
	}
	return false
}

func untilNextHour(now time.Time) time.Duration {
	next := time.Date(now.Year(), now.Month(), now.Day(), now.Hour(), 0, 0, 0, now.Location()).Add(time.Hour)
	return next.Sub(now)
}

// Take opens the lid: Bloop may sneak one first, then you get one if any are left.
func (t *Tin) Take(now time.Time) TinResult {
	t.mu.Lock()
	defer t.mu.Unlock()
	r := TinResult{Refilled: t.refillIfDue(now)}
	if t.left > 0 && t.sneak != nil && t.sneak() {
		t.left--
		t.bloopAte++
		r.BloopSnuck = true
	}
	if t.left > 0 {
		t.left--
		t.given++
		r.Got = true
	}
	r.Left, r.BloopAte, r.Given = t.left, t.bloopAte, t.given
	r.NextFill = untilNextHour(now)
	return r
}

// Peek looks without taking (or tempting Bloop).
func (t *Tin) Peek(now time.Time) TinResult {
	t.mu.Lock()
	defer t.mu.Unlock()
	r := TinResult{Refilled: t.refillIfDue(now)}
	r.Left, r.BloopAte, r.Given = t.left, t.bloopAte, t.given
	r.NextFill = untilNextHour(now)
	return r
}
