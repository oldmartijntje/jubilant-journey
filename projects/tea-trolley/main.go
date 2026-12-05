// The Museum Tea Trolley: a tiny HTTP service you talk to with curl.
// Standard library only. Pushed around the museum by Flutter (mind the lamps).
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log"
	"math/rand/v2"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"
	_ "time/tzdata" // so TZ works even in a scratch container
)

type Server struct {
	now func() time.Time
	tin *Tin
	mux *http.ServeMux
}

func NewServer(now func() time.Time, sneak func() bool) *Server {
	s := &Server{now: now, tin: NewTin(sneak), mux: http.NewServeMux()}
	s.mux.HandleFunc("GET /{$}", s.home)
	s.mux.HandleFunc("GET /menu", s.home)
	s.mux.HandleFunc("GET /order/{tea}", s.order)
	s.mux.HandleFunc("GET /order/{$}", s.orderNothing)
	s.mux.HandleFunc("GET /where", s.where)
	s.mux.HandleFunc("GET /biscuits", s.biscuits)
	s.mux.HandleFunc("GET /residents", s.residents)
	s.mux.HandleFunc("GET /healthz", s.healthz)
	s.mux.HandleFunc("/", s.wobble)
	return s
}

func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) { s.mux.ServeHTTP(w, r) }

// wantsColor: terminals (curl, wget) get colour, unless they ask for ?plain.
// ?color forces colour for anyone brave enough.
func wantsColor(r *http.Request) bool {
	q := r.URL.Query()
	if q.Has("plain") {
		return false
	}
	if q.Has("color") || q.Has("colour") {
		return true
	}
	ua := strings.ToLower(r.UserAgent())
	return strings.HasPrefix(ua, "curl/") || strings.HasPrefix(ua, "wget/")
}

func (s *Server) paint(r *http.Request) *Paint { return &Paint{color: wantsColor(r)} }

func send(w http.ResponseWriter, status int, p *Paint) {
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Header().Set("X-Pushed-By", "Flutter (a moth)")
	w.WriteHeader(status)
	fmt.Fprint(w, p.String())
}

func (s *Server) footer(p *Paint) {
	p.line()
	p.line(p.c(grey, "  try: /order/<tea>  /where  /biscuits  /residents   (add ?plain for no colour)"))
}

// ---------------------------------------------------------------- GET /

func (s *Server) home(w http.ResponseWriter, r *http.Request) {
	now := s.now()
	p := s.paint(r)
	wh := WhereAt(now)
	p.line()
	p.trolley(now, wh.Open)
	p.line()
	if wh.Open {
		p.line("  Currently in ", p.c(bold+cyan, wh.Room.Name), p.c(grey, " ("+wh.Room.Blurb+")"))
	} else {
		p.line("  ", p.c(bold+blue, "Closed for the night."), " Parked in ", p.c(cyan, wh.Room.Name), ". Orders are still taken, quietly.")
	}
	p.line()
	p.line(p.c(bold+magenta, "  ~ TODAY'S TEAS ~"))
	p.line()
	host := r.Host
	if host == "" {
		host = "localhost:7434"
	}
	for _, t := range teas {
		p.line("  ", p.c(bold+yellow, fmt.Sprintf("%-32s", t.Name)), p.c(grey, fmt.Sprintf("%-19s", t.Price)), p.c(italic, t.Notes))
		p.line("  ", p.c(dim+green, "    curl "+host+"/order/"+t.Slug))
	}
	s.footer(p)
	send(w, http.StatusOK, p)
}

// ---------------------------------------------------------------- GET /order/<tea>

func (s *Server) order(w http.ResponseWriter, r *http.Request) {
	now := s.now()
	p := s.paint(r)
	t, ok := findTea(r.PathValue("tea"))
	if !ok {
		p.line()
		p.line(p.c(bold+red, "  ✗ We don't have "), p.c(bold, fmt.Sprintf("%q", r.PathValue("tea"))), p.c(bold+red, " on the trolley."))
		p.line(p.c(grey, "    Flutter checks under the urn. Then under the biscuits. Then bonks into a lamp."))
		p.line("    Try one of: ", p.c(yellow, slugList()))
		send(w, http.StatusNotFound, p)
		return
	}
	wh := WhereAt(now)
	mood, fortune := Fortune(t, now)
	drinker := wh.Queue[int(hashOf(t.Slug, now.Format("15:04")))%len(wh.Queue)]
	n, remark := drinker.Rate(t, now)

	p.line()
	p.line(p.c(grey, "     ) ) )"))
	p.line(p.c(grey, "    ( ( ("), "     ", p.c(bold+pink, "One "+t.Name+", coming up!"))
	p.line(p.c(white, "  .-------.  "), p.c(grey, "  brewing at "+wh.Room.Name+"..."))
	p.line(p.c(white, "  |       |]"), "   ", p.c(italic, t.Brew+"."))
	p.line(p.c(white, "  \\       /"), "    ", p.c(grey, "steeping"), p.c(yellow, " ▓▓▓▓▓▓▓▓▓▓ "), p.c(green, "done!"))
	p.line(p.c(white, "   `-----'"))
	p.line()
	p.line("  ", p.c(bold+magenta, "Tasting notes: "), t.Notes)
	p.line("  ", p.c(bold+magenta, "Price:         "), t.Price)
	p.line()
	p.line("  ", p.c(bold+cyan, "The leaves say"), p.c(grey, " (the trolley is feeling "+mood.Name+")"), ":")
	p.line("    ", p.c(italic+yellow, "\""+fortune+"\""))
	p.line()
	p.line("  ", p.c(bold+cyan, drinker.Name), p.c(grey, " happened to be at the trolley and has a sip:"))
	p.line("    ", stars(p, n), "  ", remark)
	s.footer(p)
	send(w, http.StatusOK, p)
}

func slugList() string {
	ss := make([]string, len(teas))
	for i, t := range teas {
		ss[i] = t.Slug
	}
	return strings.Join(ss, ", ")
}

func (s *Server) orderNothing(w http.ResponseWriter, r *http.Request) {
	p := s.paint(r)
	p.line()
	p.line("  You ordered... nothing. Flutter pours you a cup of air with great ceremony.")
	p.line("  Try ", p.c(yellow, "/order/pond-pekoe"), " (menu at ", p.c(yellow, "/"), ")")
	send(w, http.StatusBadRequest, p)
}

// ---------------------------------------------------------------- GET /where

func (s *Server) where(w http.ResponseWriter, r *http.Request) {
	now := s.now()
	p := s.paint(r)
	wh := WhereAt(now)
	p.line()
	p.line("  ", p.c(bold+gold, "◉ WHERE IS THE TROLLEY?"), p.c(grey, "  ("+now.Format("15:04 MST")+")"))
	p.line()
	if wh.Open {
		p.line("  It's in ", p.c(bold+cyan, wh.Room.Name), ", ", wh.Room.Blurb, ".")
		p.line("  Queueing: ", p.c(yellow, names(wh.Queue)), ".")
		for _, q := range wh.Queue {
			t, _ := findTea(q.Order)
			p.line(p.c(grey, "    · "+q.Name+" is waiting for a "+t.Name))
		}
		p.line()
		p.line("  Next stop: ", p.c(cyan, wh.Next.Name), " in ", p.c(bold, fmtDur(wh.NextIn)), ".")
	} else {
		p.line("  Asleep in ", p.c(bold+cyan, wh.Room.Name), ", under a dust sheet.")
		p.line("  Keeping it company: ", p.c(yellow, names(wh.Queue)), p.c(grey, " (the Ghost is apologising; Bloop is eyeing the tin)"))
		p.line()
		p.line("  Back on its wheels at ", p.c(bold, fmt.Sprintf("%02d:00", openHour)), " (in ", fmtDur(wh.NextIn), "), starting at ", p.c(cyan, wh.Next.Name), ".")
	}
	p.line()
	p.line(p.c(grey, "  The route:"))
	for _, rm := range rooms {
		mark := p.c(grey, "    ○ ")
		if rm.Name == wh.Room.Name && wh.Open {
			mark = p.c(gold, "    ● ")
		}
		p.line(mark, rm.Name)
	}
	s.footer(p)
	send(w, http.StatusOK, p)
}

// ---------------------------------------------------------------- GET /biscuits

func (s *Server) biscuits(w http.ResponseWriter, r *http.Request) {
	now := s.now()
	p := s.paint(r)
	var res TinResult
	peek := r.URL.Query().Has("peek")
	if peek {
		res = s.tin.Peek(now)
	} else {
		res = s.tin.Take(now)
	}
	p.line()
	if res.Refilled {
		p.line("  ", p.c(green, "✓ Marjorie refilled the tin on the hour. It smells of shortbread."))
	}
	switch {
	case peek:
		p.line("  You peek under the lid without taking one. Very restrained.")
	case res.BloopSnuck && res.Got:
		p.line("  You open the tin. A small grey hand darts in first: ", p.c(magenta, "Bloop snuck one!"))
		p.line("  But you still get a biscuit. ", p.c(gold, "(::)"), " Lovely.")
	case res.BloopSnuck:
		p.line("  You open the tin. ", p.c(magenta, "Bloop snatches the LAST ONE"), " and vanishes behind the urn.")
		p.line(p.c(grey, "  *crunch*;"))
	case res.Got:
		p.line("  You take a biscuit. ", p.c(gold, "(::)"), " Crumbs everywhere. Flutter is delighted.")
	default:
		p.line("  ", p.c(bold+red, "The tin is empty."), " Just crumbs and a note in tiny handwriting: ", p.c(italic, "\"not me ; -B\""))
	}
	p.line()
	tin := p.c(gold, strings.Repeat("(::)", res.Left)) + p.c(grey, strings.Repeat(" .. ", tinSize-res.Left))
	p.line("  ┌", strings.Repeat("─", tinSize*4+2), "┐")
	p.line("  │ ", tin, " │")
	p.line("  └", strings.Repeat("─", tinSize*4+2), "┘")
	p.f("  %d of %d left. Bloop has eaten %d this hour (that we know of). Visitors: %d.", res.Left, tinSize, res.BloopAte, res.Given)
	p.line("  Refills on the hour, in ", p.c(bold, fmtDur(res.NextFill)), ".")
	s.footer(p)
	status := http.StatusOK
	if !res.Got && !peek {
		status = http.StatusTeapot // close enough: the tin is a teapot-adjacent vessel
	}
	send(w, status, p)
}

// ---------------------------------------------------------------- GET /residents

func (s *Server) residents(w http.ResponseWriter, r *http.Request) {
	p := s.paint(r)
	p.line()
	p.line("  ", p.c(bold+magenta, "STANDING ORDERS"), p.c(grey, "  (pinned to the side of the trolley with a bulldog clip)"))
	p.line()
	for _, rs := range residents {
		t, _ := findTea(rs.Order)
		p.line("  ", p.c(bold+cyan, rs.Name), p.c(grey, ", "+rs.What))
		p.line("      ", p.c(yellow, t.Name), " — ", rs.Extras)
		if rs.Hates != "" {
			h, _ := findTea(rs.Hates)
			p.line("      ", p.c(red, "never: "+h.Name))
		}
	}
	s.footer(p)
	send(w, http.StatusOK, p)
}

// ---------------------------------------------------------------- GET /healthz & 404

func (s *Server) healthz(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	fmt.Fprintln(w, "ok (the kettle is warm)")
}

func (s *Server) wobble(w http.ResponseWriter, r *http.Request) {
	p := s.paint(r)
	p.line()
	p.line(p.c(grey, "        ~ c l i n k ~"))
	p.line(p.c(brown, "     ╔══════════════╗"), p.c(grey, "  /"))
	p.line(p.c(brown, "     ║  "), p.c(cyan, "┌─┐ "), p.c(red, "\\_/"), p.c(brown, "     ║"), p.c(grey, " /"))
	p.line(p.c(brown, "     ╚══╤════════╤══╝"))
	p.line(p.c(grey, "       (O)      (O)  "), p.c(yellow, "*wobble*"))
	p.line()
	p.line("  ", p.c(bold+red, "404: The trolley wobbled."), " There's nothing at ", p.c(bold, r.URL.Path), ".")
	p.line(p.c(grey, "  A cup slides off and Gerald catches it with his beak. He looks at you. Pointedly."))
	s.footer(p)
	send(w, http.StatusNotFound, p)
}

// ---------------------------------------------------------------- main

func main() {
	health := flag.Bool("healthcheck", false, "ping /healthz on PORT and exit 0/1 (for Docker HEALTHCHECK)")
	flag.Parse()
	port := os.Getenv("PORT")
	if port == "" {
		port = "7434"
	}
	if *health {
		os.Exit(healthcheck(port))
	}

	srv := &http.Server{
		Addr:              ":" + port,
		Handler:           logRequests(NewServer(time.Now, func() bool { return rand.IntN(4) == 0 })),
		ReadHeaderTimeout: 5 * time.Second,
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go func() {
		log.Printf("tea trolley rolling on :%s  (curl localhost:%s/)", port, port)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatal(err)
		}
	}()
	<-ctx.Done()
	log.Print("parking the trolley for the night...")
	shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = srv.Shutdown(shutdown)
}

func healthcheck(port string) int {
	c := http.Client{Timeout: 2 * time.Second}
	resp, err := c.Get("http://127.0.0.1:" + port + "/healthz")
	if err != nil {
		fmt.Fprintln(os.Stderr, "unhealthy:", err)
		return 1
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return 1
	}
	return 0
}

func logRequests(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/healthz" {
			log.Printf("%s %s (%s)", r.Method, r.URL.RequestURI(), r.UserAgent())
		}
		h.ServeHTTP(w, r)
	})
}
