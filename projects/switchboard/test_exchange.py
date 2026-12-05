"""Headless tests for the Museum Switchboard.

    python3 -m unittest discover projects/switchboard
"""

import curses
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import exchange as ex  # noqa: E402
import switchboard as sb  # noqa: E402


def script(caller, wants, lines=(("cafe", "Hello."), ("gerald", "HONK."))):
    return ex.Script(caller, wants, f"{caller} wants {wants}", tuple(lines))


def game_with(*scripts, **kw):
    """A game whose deck only holds these scripts, in this order."""
    g = ex.Game(seed=7, scripts=scripts, **kw)
    g._deck = list(scripts)
    g.next_spawn = 10 ** 9   # no surprise calls unless a test asks
    return g


class TestContent(unittest.TestCase):
    def test_every_script_names_real_residents(self):
        for s in ex.SCRIPTS:
            self.assertIn(s.caller, ex.BY_KEY)
            self.assertIn(s.wants, ex.BY_KEY)
            self.assertNotEqual(s.caller, s.wants)
            self.assertTrue(s.lines)
            for speaker, text in s.lines:
                self.assertIn(speaker, ex.BY_KEY)
                self.assertTrue(text)

    def test_every_resident_rings_someone(self):
        callers = {s.caller for s in ex.SCRIPTS}
        self.assertEqual(callers, set(ex.JACK_KEYS))

    def test_special_scandals_are_well_formed(self):
        for (caller, wrong), (headline, lines) in ex.SCANDALS.items():
            self.assertIn(caller, ex.BY_KEY)
            self.assertIn(wrong, ex.BY_KEY)
            self.assertEqual(headline, headline.upper())
            for speaker, _ in lines:
                self.assertIn(speaker, (caller, wrong))

    def test_generic_scandals_fill_in_every_blank(self):
        g = ex.Game(seed=1)
        for seed in range(30):
            g.rng.seed(seed)
            headline, lines = g._scandal("flutter", "chamb", "dusty")
            self.assertNotIn("{", headline)
            for speaker, text in lines:
                self.assertIn(speaker, ("flutter", "chamb"))
                self.assertNotIn("{", text)

    def test_short_labels_fit(self):
        for r in ex.RESIDENTS:
            self.assertLessEqual(len(r.short), 6)

    def test_clock(self):
        self.assertEqual(ex.clock(0), "18:00")
        self.assertEqual(ex.clock(ex.SHIFT_LENGTH / 2), "21:00")
        self.assertEqual(ex.clock(ex.SHIFT_LENGTH), "24:00")
        self.assertEqual(ex.clock(10 ** 6), "24:00")


class TestQueue(unittest.TestCase):
    def test_first_call_rings_shortly(self):
        g = ex.Game(seed=3)
        g.tick(1.0)
        self.assertEqual(g.pending, [])
        g.tick(1.6)
        self.assertEqual(len(g.pending), 1)
        self.assertIn("ring", g.events)
        self.assertEqual(g.stats["offered"], 1)

    def test_spawn_skips_engaged_residents(self):
        a = script("gerald", "cafe")
        b = script("cafe", "mayor")      # Marjorie is wanted by a: must wait
        c = script("bloop", "gerald")    # Gerald is calling: must wait
        d = script("dusty", "flutter")
        g = game_with(a, b, c, d)
        self.assertIs(g.spawn().script, a)
        self.assertIs(g.spawn().script, d)
        self.assertIsNone(g.spawn())
        self.assertEqual(g._deck, [b, c])

    def test_never_more_than_max_pending(self):
        g = ex.Game(seed=11)
        t = 0.0
        while t < 120:
            t += 0.25
            g.tick(t)
            self.assertLessEqual(len(g.pending), ex.MAX_PENDING)

    def test_patience_runs_out(self):
        g = game_with(script("gerald", "cafe"))
        c = g.spawn()
        g.tick(ex.PATIENCE * ex.URGENT_AT + 0.1)
        self.assertTrue(c.urgent)
        g.tick(ex.PATIENCE + 0.1)
        self.assertEqual(c.state, ex.DONE)
        self.assertEqual(c.outcome, "abandoned")
        self.assertEqual(g.score, ex.PTS_ABANDON)
        self.assertEqual(g.stats["abandoned"], 1)

    def test_answering_slows_the_drain(self):
        g = game_with(script("gerald", "cafe"))
        c = g.spawn()
        g.click_jack("gerald")
        g.tick(ex.PATIENCE + 1)
        self.assertEqual(c.state, ex.RINGING)
        self.assertAlmostEqual(c.waited, (ex.PATIENCE + 1) * ex.ANSWERED_DRAIN)


class TestOperator(unittest.TestCase):
    def setUp(self):
        self.g = game_with(script("gerald", "cafe"), script("bloop", "library"))
        self.call = self.g.spawn()

    def test_click_idle_jack(self):
        self.assertEqual(self.g.click_jack("tram"), "idle")
        self.assertIsNone(self.g.selected)

    def test_answer_shows_request(self):
        self.assertEqual(self.g.click_jack("gerald"), "answered")
        self.assertEqual(self.g.selected, "gerald")
        self.assertEqual(self.g.transcript[-1][1], self.call.script.request)
        self.assertIn("the Cafe", self.g.message)

    def test_clicking_selected_caller_again_lets_go(self):
        self.g.click_jack("gerald")
        self.assertEqual(self.g.click_jack("gerald"), "released")
        self.assertIsNone(self.g.selected)

    def test_correct_connection_conversation_and_clearing(self):
        g, c = self.g, self.call
        g.tick(4.0)                         # waited 4s: speed bonus 8
        g.click_jack("gerald")
        self.assertEqual(g.click_jack("cafe"), "connected")
        self.assertEqual(g.score, ex.PTS_CONNECT + ex.PTS_SPEED_MAX - 2)
        self.assertEqual(c.state, ex.CONNECTED)
        self.assertTrue(g.busy("cafe"))
        self.assertEqual(g.lamp("cafe"), (ex.CONNECTED, False))
        g.tick(4.0 + 0.01)
        self.assertEqual(g.transcript[-1], ("Marjorie", "Hello.", "red"))
        g.tick(4.0 + ex.LINE_GAP)
        self.assertEqual(g.transcript[-1][0], "Gerald")
        g.tick(4.0 + 2 * ex.LINE_GAP + 0.01)
        self.assertEqual(c.state, ex.CLEARED)
        before = g.score
        g.click_jack("cafe")                # select the cord
        self.assertEqual(g.disconnect(), "cleared")
        self.assertEqual(g.score, before + ex.PTS_PROMPT_CLEAR)
        self.assertEqual(c.outcome, "completed")
        self.assertFalse(g.busy("cafe"))

    def test_clicking_a_cord_jack_twice_pulls_it(self):
        g = self.g
        g.click_jack("gerald")
        g.click_jack("cafe")
        self.assertEqual(g.click_jack("gerald"), "cord")
        self.assertEqual(g.click_jack("cafe"), "cut")
        self.assertEqual(g.stats["cut"], 1)

    def test_lazy_cord_falls_out(self):
        g, c = self.g, self.call
        g.click_jack("gerald")
        g.click_jack("cafe")
        g.tick(2 * ex.LINE_GAP)
        self.assertEqual(c.state, ex.CLEARED)
        before = g.score
        g.tick(2 * ex.LINE_GAP + ex.CLEAR_GRACE)
        self.assertEqual(c.state, ex.DONE)
        self.assertEqual(g.score, before + ex.PTS_LAZY_CLEAR)
        self.assertEqual(g.stats["lazy"], 1)

    def test_wrong_number_causes_a_scandal_then_rings_again(self):
        g, c = self.g, self.call
        g.click_jack("gerald")
        self.assertEqual(g.click_jack("library"), "scandal")
        self.assertEqual(g.score, ex.PTS_WRONG)
        self.assertEqual(c.state, ex.SCANDAL)
        self.assertEqual(g.headlines, [ex.SCANDALS[("gerald", "library")][0]])
        g.tick(10.0)
        self.assertEqual(c.state, ex.RINGING)
        self.assertIsNone(c.target)
        self.assertTrue(c.answered)
        g.click_jack("gerald")
        self.assertEqual(g.click_jack("cafe"), "connected")

    def test_yanking_a_scandal(self):
        g, c = self.g, self.call
        g.click_jack("gerald")
        g.click_jack("ghost")
        g.click_jack("ghost")               # select the cord
        self.assertEqual(g.disconnect(), "yanked")
        self.assertEqual(c.state, ex.RINGING)
        self.assertEqual(g.stats["cut"], 0)

    def test_engaged_line(self):
        g = self.g
        g.click_jack("gerald")
        g.click_jack("cafe")
        other = g.spawn()                   # bloop wants library
        self.assertEqual(other.caller, "bloop")
        g.click_jack("bloop")
        self.assertEqual(g.click_jack("cafe"), "engaged")
        self.assertEqual(other.state, ex.RINGING)
        self.assertEqual(g.selected, "bloop")

    def test_switching_between_ringing_callers(self):
        g = self.g
        g.spawn()
        g.click_jack("gerald")
        self.assertEqual(g.click_jack("bloop"), "answered")
        self.assertEqual(g.selected, "bloop")

    def test_hold_pauses_patience_once(self):
        g, c = self.g, self.call
        g.click_jack("gerald")
        self.assertEqual(g.hold(), "held")
        self.assertIsNone(g.selected)
        g.tick(ex.HOLD_TIME - 1)
        self.assertEqual(c.state, ex.HOLD)
        self.assertEqual(c.waited, 0.0)
        self.assertEqual(g.lamp("gerald"), (ex.HOLD, False))
        g.tick(ex.HOLD_TIME + 0.1)
        self.assertEqual(c.state, ex.RINGING)
        g.click_jack("gerald")
        self.assertEqual(g.hold(), "refused")

    def test_hold_with_nothing_selected(self):
        self.assertIsNone(self.g.hold())
        self.assertIsNone(self.g.disconnect())

    def test_night_service_needs_two_presses(self):
        g = self.g
        self.assertEqual(g.night_service(), "armed")
        g.tick(ex.NIGHT_CONFIRM + 1)
        self.assertEqual(g.night_service(), "armed")
        self.assertEqual(g.night_service(), "ended")
        self.assertTrue(g.over)
        self.assertEqual(g.stats["unanswered"], 1)
        self.assertIsNone(g.click_jack("gerald"))

    def test_midnight_ends_the_shift(self):
        g = self.g
        g.tick(g.shift_length + 0.1)
        self.assertTrue(g.over)
        self.assertEqual(g.end_reason, "closing")


class TestReport(unittest.TestCase):
    def test_perfect_shift_gets_an_a(self):
        g = game_with(script("gerald", "cafe"))
        g.spawn()
        g.click_jack("gerald")
        g.click_jack("cafe")
        g.end_shift("closing")
        r = g.report()
        self.assertEqual(r["grade"], "A")
        self.assertEqual(r["conduct"], 100)
        self.assertEqual(r["avg_wait"], 0.0)

    def test_scandalous_shift_gets_an_e(self):
        g = game_with(script("gerald", "cafe"))
        g.spawn()
        for _ in range(3):
            g.click_jack("gerald")
            g.click_jack("mayor")
            g.click_jack("mayor")
            g.disconnect()
        g.end_shift("night")
        r = g.report()
        self.assertEqual(r["grade"], "E")
        self.assertEqual(len(r["headlines"]), 3)
        self.assertEqual(r["stats"]["scandals"], 3)

    def test_whole_shift_with_a_competent_robot_operator(self):
        """Play a full shift: answer and connect everything, clear cords."""
        g = ex.Game(seed=2026)
        t = 0.0
        while not g.over:
            t += 0.2
            g.tick(t)
            for c in list(g.cords):
                if c.state == ex.CLEARED:
                    g.click_jack(c.caller)
                    g.disconnect()
            for c in list(g.pending):
                if c.state == ex.RINGING and not g.busy(c.wants) and g.held_at(c.wants) is None:
                    g.click_jack(c.caller)
                    g.click_jack(c.wants)
        r = g.report()
        self.assertGreater(r["stats"]["offered"], 10)
        self.assertEqual(r["stats"]["scandals"], 0)
        self.assertEqual(r["stats"]["abandoned"], 0)
        self.assertIn(r["grade"], ("A", "B"))
        self.assertGreater(r["score"], 0)

    def test_a_hopeless_operator_still_finishes(self):
        g = ex.Game(seed=5)
        t = 0.0
        while not g.over:
            t += 0.5
            g.tick(t)
        r = g.report()
        self.assertGreater(r["stats"]["abandoned"], 0)
        self.assertEqual(r["grade"], "E")
        self.assertLess(r["score"], 0)


class TestLayout(unittest.TestCase):
    def test_too_small(self):
        for w, h in ((79, 30), (100, 23), (20, 5)):
            L = ex.Layout(w, h)
            self.assertTrue(L.too_small)
            self.assertIsNone(L.hit(1, 1))

    def test_every_jack_and_button_is_hittable_on_many_sizes(self):
        for w, h in ((80, 24), (100, 30), (132, 43), (240, 70)):
            L = ex.Layout(w, h)
            self.assertFalse(L.too_small)
            for k, r in L.jacks.items():
                self.assertEqual(L.hit(L.jack_x[k], L.sockets_y), ("jack", k))
                self.assertEqual(L.hit(r.x, L.labels_y), ("jack", k))
                self.assertEqual(L.hit(r.x + r.w - 1, L.lamps_y), ("jack", k))
            for name, r in L.buttons.items():
                self.assertEqual(L.hit(r.x, r.y), ("button", name))
                self.assertEqual(L.hit(r.x + r.w - 1, r.y), ("button", name))
                self.assertLessEqual(r.x + r.w, w)
            self.assertEqual(L.hit(L.logbook.x + 1, L.logbook.y + 1), ("logbook",))
            self.assertEqual(L.hit(1, 2), ("earpiece",))
            self.assertIsNone(L.hit(0, L.cable_top))

    def test_regions_do_not_overlap_and_fit(self):
        L = ex.Layout(80, 24)
        rects = list(L.jacks.values())
        for i, a in enumerate(rects):
            self.assertGreaterEqual(a.x, 1)
            self.assertLessEqual(a.x + a.w, 79)
            for b in rects[i + 1:]:
                self.assertLessEqual(a.x + a.w, b.x)
        self.assertGreaterEqual(L.earpiece.h, 6)
        self.assertGreaterEqual(L.cable_rows, 6)
        self.assertLess(L.earpiece.y + L.earpiece.h, L.frame_top)

    def test_labels_fit_their_slots(self):
        for w in (80, 90, 120):
            L = ex.Layout(w, 24)
            for r in ex.RESIDENTS:
                self.assertLess(len(L.label_for(r)), L.slot + (0 if w > 80 else 1))

    def test_cable_cells(self):
        L = ex.Layout(80, 24)
        cells = ex.cable_cells(L, "gerald", "cafe", 0)
        xa, xb = L.jack_x["gerald"], L.jack_x["cafe"]
        top = L.frame_top - 1
        d = {(x, y): ch for x, y, ch in cells}
        self.assertEqual(d[(xa, top)], "╭")
        self.assertEqual(d[(xb, top)], "╮")
        self.assertEqual(d[(xa + 1, top)], "─")
        self.assertEqual(d[(xa, L.frame_top)], "│")
        for x, y, _ in cells:
            self.assertTrue(L.cable_top <= y <= L.frame_top)
            self.assertTrue(0 <= x < 80)
        # reversed order draws the same cord
        self.assertEqual(sorted(cells), sorted(ex.cable_cells(L, "cafe", "gerald", 0)))
        high = ex.cable_cells(L, "gerald", "cafe", L.cable_rows - 1)
        self.assertEqual(min(y for _, y, _ in high), L.cable_top)

    def test_assign_levels_nests_wider_spans_higher(self):
        levels = ex.assign_levels([(10, 60), (20, 30), (5, 40)], rows=6)
        self.assertEqual(levels, [2, 0, 1])
        self.assertEqual(ex.assign_levels([(0, i) for i in range(8)], rows=3),
                         [0, 1, 2, 0, 1, 2, 0, 1])


class TestPointer(unittest.TestCase):
    def setUp(self):
        self.L = ex.Layout(80, 24)
        self.p = ex.Pointer()

    def at(self, key):
        return self.L.jack_x[key], self.L.sockets_y

    def test_press_on_jack_clicks_it(self):
        self.assertEqual(self.p.event("press", *self.at("bloop"), self.L),
                         [("click", ("jack", "bloop"))])
        self.assertTrue(self.p.dragging)

    def test_drag_from_jack_to_jack_clicks_the_destination(self):
        self.p.event("press", *self.at("gerald"), self.L)
        self.p.event("motion", *self.at("mayor"), self.L)
        self.assertEqual(self.p.hover, ("jack", "mayor"))
        self.assertEqual(self.p.event("release", *self.at("cafe"), self.L),
                         [("click", ("jack", "cafe"))])
        self.assertFalse(self.p.dragging)

    def test_release_on_same_jack_or_nowhere_does_nothing(self):
        self.p.event("press", *self.at("gerald"), self.L)
        self.assertEqual(self.p.event("release", *self.at("gerald"), self.L), [])
        self.p.event("press", *self.at("gerald"), self.L)
        self.assertEqual(self.p.event("release", 0, 0, self.L), [])

    def test_buttons_click_on_press_not_release(self):
        r = self.L.buttons["hold"]
        self.assertEqual(self.p.event("press", r.x + 1, r.y, self.L),
                         [("click", ("button", "hold"))])
        self.assertEqual(self.p.event("release", r.x + 1, r.y, self.L), [])

    def test_merged_click_and_wheel(self):
        self.assertEqual(self.p.event("click", *self.at("tram"), self.L),
                         [("click", ("jack", "tram"))])
        self.assertEqual(self.p.event("wheel_up", 70, 3, self.L), [("scroll", 1)])
        self.assertEqual(self.p.event("wheel_down", 70, 3, self.L), [("scroll", -1)])
        self.assertEqual(self.p.event("press", 0, 0, self.L), [])

    def test_drag_plugs_a_real_call(self):
        g = game_with(script("gerald", "cafe"))
        g.spawn()
        for kind, key in (("press", "gerald"), ("motion", "cafe"), ("release", "cafe")):
            for action, target in self.p.event(kind, *self.at(key), self.L):
                g.click_jack(target[1])
        self.assertEqual(g.stats["connected"], 1)


class TestMouseKind(unittest.TestCase):
    def test_translation(self):
        self.assertEqual(sb.mouse_kind(curses.BUTTON1_PRESSED), "press")
        self.assertEqual(sb.mouse_kind(curses.BUTTON1_RELEASED), "release")
        self.assertEqual(sb.mouse_kind(curses.BUTTON1_CLICKED), "click")
        self.assertEqual(sb.mouse_kind(curses.REPORT_MOUSE_POSITION), "motion")
        self.assertEqual(sb.mouse_kind(curses.REPORT_MOUSE_POSITION | curses.BUTTON1_PRESSED),
                         "motion")
        self.assertEqual(sb.mouse_kind(curses.BUTTON4_PRESSED), "wheel_up")
        if hasattr(curses, "BUTTON5_PRESSED"):
            self.assertEqual(sb.mouse_kind(curses.BUTTON5_PRESSED), "wheel_down")
        self.assertIsNone(sb.mouse_kind(0))


if __name__ == "__main__":
    unittest.main()
