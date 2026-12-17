"""Tests for the hat's score and its milliner, without LilyPond.

Standard library only:  python3 -m unittest discover -s projects/hat-opinions -v
"""
import subprocess
import sys
import unittest
from fractions import Fraction
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
import milliner  # noqa: E402

LY = milliner.read()
CODE = milliner.strip_comments(LY)

PDFFONTS_GOOD = """name                                 type              encoding         emb sub uni object ID
------------------------------------ ----------------- ---------------- --- --- --- ---------
ABCDEF+Emmentaler-20                 Type 1C           Custom           yes yes no       8  0
GHIJKL+Symbola                       TrueType          WinAnsi          yes yes yes     10  0
"""


def broken(old, new, count=1):
    """The score with one thing changed, to show the milliner notices."""
    assert old in LY, old
    return LY.replace(old, new, count)


class TheScoreIsWhole(unittest.TestCase):
    def test_the_milliner_is_satisfied(self):
        self.assertEqual(milliner.problems(LY), [])

    def test_every_bar_fills_its_time_signature(self):
        lengths = milliner.bar_lengths(CODE)
        self.assertEqual(len(lengths), 16)
        self.assertEqual(set(lengths), {Fraction(1), Fraction(5, 4), Fraction(6, 8), Fraction(2, 4), Fraction(3, 4)})
        for name in milliner.VOICES:
            got = [sum(d for _, d, _ in bar) for bar in milliner.bars(CODE, name)]
            self.assertEqual(got, lengths, name)

    def test_one_symbol_per_note(self):
        self.assertEqual(len(milliner.syllables(CODE)), len(milliner.sung_notes(CODE)))

    def test_a_short_bar_is_noticed(self):
        self.assertTrue(any("bar 4" in p for p in milliner.problems(broken("f'4\\p |", "f'8\\p |"))))

    def test_a_spare_symbol_is_noticed(self):
        self.assertTrue(any("symbols to sing" in p for p in milliner.problems(broken('"🎩" "💭"', '"🎩" "💭" "💭"'))))


class TheHatsOpinions(unittest.TestCase):
    def test_seven_marks_six_heads(self):
        heads = [head for head, _ in milliner.verdicts(CODE)]
        self.assertEqual(heads, ["💭", "🍠", "🍉", "🐸", "🍄", "🎃", "😊"])

    def test_every_head_but_the_last_is_a_thumbs_down(self):
        verdicts = milliner.verdicts(CODE)
        for head, sung in verdicts[1:-1]:
            self.assertEqual(sung[-1], "👎", head)
            self.assertNotIn("👍", sung, head)
        head, sung = verdicts[-1]
        self.assertEqual(sung[-1], "❤")
        self.assertIn("👍", sung)
        self.assertNotIn("👎", sung)

    def test_the_person_is_in_c_major(self):
        # Just right: not one sharp or flat while the person's head is on.
        start = milliner.sections(CODE)[-1][1]
        for name in ("hat", "heads"):
            for bar in milliner.bars(CODE, name)[start:]:
                for pitch, _, _ in bar:
                    self.assertNotRegex(pitch, r"^[a-g](is|es)", name)

    def test_the_watermelon_is_the_lowest_thing_in_the_score(self):
        heads = milliner.block(CODE, "heads")
        bars = heads.split("|")
        melon = bars[4] + bars[5]
        self.assertIn("<c, g,>1\\ff", melon)
        self.assertRegex(melon, r"~\s*<c, g,>1\s*$")  # tied, all the way across
        others = "|".join(bars[:4] + bars[6:])
        self.assertNotRegex(others, r"[a-g](?:es|is)?,,|<c,|\bc,")

    def test_the_mushroom_already_has_a_hat(self):
        # So the hat is jealous of it.
        self.assertEqual(dict(milliner.verdicts(CODE))["🍄"], ["😠", "😠", "👎"])


class NotOneWord(unittest.TestCase):
    """The twist: nothing that LilyPond engraves may be a word."""

    def test_every_printed_string_is_symbols(self):
        printed = list(milliner.printed_strings(CODE))
        self.assertGreater(len(printed), 40)
        for s in printed:
            self.assertEqual(milliner.wordy(s), [], s)

    def test_the_unprinted_strings_are_only_names(self):
        unprinted = [s for _, s in milliner.strings(CODE)]
        for s in milliner.printed_strings(CODE):
            unprinted.remove(s)
        self.assertEqual(sorted(set(unprinted)), sorted({"2.24.0", "Symbola", "hatStaff", "hat", "headStaff", "head", "|."}))

    def test_the_tagline_is_off(self):
        self.assertTrue(any("tagline" in p for p in milliner.problems(broken("  tagline = ##f\n", ""))))

    def test_a_word_in_the_lyrics_is_noticed(self):
        self.assertTrue(any("'nope'" in p for p in milliner.problems(broken('"✗" "✗"', '"nope" "✗"'))))

    def test_an_unquoted_word_in_the_lyrics_is_noticed(self):
        self.assertTrue(milliner.problems(broken('"✗" "✗"', 'nope "✗"')))

    def test_a_word_in_a_mark_or_title_is_noticed(self):
        self.assertTrue(milliner.problems(broken('"🎩 → 🍉"', '"🎩 → melon"')))
        self.assertTrue(milliner.problems(broken('title = \\markup \\emoji "🎩 💭 👤"', 'title = "Hat"')))
        self.assertTrue(milliner.problems(broken('"✍ 🐛"', '"✍ Dusty"')))

    def test_digits_are_noticed_too(self):
        self.assertTrue(milliner.problems(broken('"🎩 ❤ 😊"', '"🎩 ❤ 1"')))

    def test_letters_from_any_script_are_noticed(self):
        self.assertTrue(milliner.problems(broken('"👻" "👻"', '"шляпа" "👻"')))

    def test_bare_markup_words_are_noticed(self):
        self.assertTrue(milliner.problems(broken('^\\markup \\emoji "🎩 ❤ 😊"', '^\\markup { just right }')))

    def test_wordy_commands_are_noticed(self):
        for old, new in (("c''4 g'4 |", "c''4\\cresc g'4 |"), ("c1\\fermata |", "c1\\fermata\\sustainOn |"),
                         ('\\mark \\markup \\emoji "🎩 💭"', "\\mark \\default"),
                         ('\\mark \\markup \\emoji "🎩 💭"', '\\tempo "Allegro" \\mark \\markup \\emoji "🎩 💭"')):
            with self.subTest(new=new):
                self.assertTrue(milliner.problems(broken(old, new)))

    def test_a_printed_tempo_is_noticed(self):
        self.assertTrue(milliner.problems(broken('\\mark \\markup \\emoji "🎩 💭"', '\\tempo 4 = 96 \\mark \\markup \\emoji "🎩 💭"')))

    def test_instrument_names_in_words_are_noticed(self):
        self.assertTrue(milliner.problems(broken('instrumentName = \\markup \\emoji "🎩"', 'instrumentName = "Hat"')))

    def test_page_and_bar_numbers_are_off(self):
        self.assertTrue(milliner.problems(broken("  print-page-number = ##f\n", "")))
        self.assertTrue(milliner.problems(broken("\\omit BarNumber", "")))

    def test_emoji_only_changes_the_font(self):
        self.assertTrue(milliner.problems(broken("(make-override-markup '(font-name . \"Symbola\") arg)",
                                                 "(make-line-markup (list \"hat\" arg))")))
        self.assertTrue(milliner.problems(broken('#(set-global-staff-size 18)', '#(set-global-staff-size 18)\n#(display "hello")')))

    def test_dynamics_are_allowed(self):
        self.assertIn("\\ff", CODE)
        self.assertEqual(milliner.problems(broken("a''4\\f r4", "a''4\\sfz r4")), [])


class TheCloudsChecks(unittest.TestCase):
    """What CI does with pdffonts and pdftotext, tried on made-up output."""

    def test_codepoints_are_what_the_page_needs(self):
        cps = milliner.codepoints(LY)
        self.assertIn("1f3a9", cps)          # the top hat
        self.assertIn("2764", cps)           # the heart
        self.assertTrue(all(int(c, 16) > 127 for c in cps))
        # Old emoji only (Unicode 6.1 or before), so even an older Symbola has every one.
        self.assertTrue(all(int(c, 16) < 0x1F680 for c in cps), cps)

    def test_good_fonts(self):
        self.assertEqual(milliner.judge_fonts(PDFFONTS_GOOD), [])

    def test_a_text_font_on_the_page_fails(self):
        bad = PDFFONTS_GOOD + "MNOPQR+TeXGyreSchola-Regular         Type 1C           WinAnsi          yes yes no      12  0\n"
        self.assertTrue(any("TeXGyreSchola" in p for p in milliner.judge_fonts(bad)))

    def test_no_symbola_fails(self):
        self.assertTrue(milliner.judge_fonts("\n".join(PDFFONTS_GOOD.splitlines()[:3])))

    def test_reading_the_text_back(self):
        everything = "".join(chr(int(c, 16)) for c in milliner.codepoints(LY))
        letters, missing = milliner.read_text("mf p ff\nclefs\n" + everything)
        self.assertEqual(letters, ["clefs"])
        self.assertEqual(missing, [])

    def test_the_command_line(self):
        run = subprocess.run([sys.executable, str(HERE / "milliner.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stdout)
        run = subprocess.run([sys.executable, str(HERE / "milliner.py")], capture_output=True, text=True)
        self.assertEqual(run.returncode, 0)
        self.assertIn("😊  😊 😊 ✓ ✓ 😍 ❤ ❤ 👍 👍 ✓ ❤", run.stdout)


if __name__ == "__main__":
    unittest.main()
