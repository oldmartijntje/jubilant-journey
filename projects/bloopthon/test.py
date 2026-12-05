"""Bloop's code review. python3 projects/bloopthon/test.py"""
import io, os, subprocess, sys, unittest
from contextlib import redirect_stdout
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from bloopthon import transpile, BloopthonError


def run(src):
    py, eaten = transpile(src)
    buf = io.StringIO()
    with redirect_stdout(buf):
        exec(compile(py, '<t>', 'exec'), {'__name__': '__main__'})
    return buf.getvalue(), eaten, py


class Blocks(unittest.TestCase):
    def test_if_else_chain(self):
        out, _, _ = run('x = 5;\nif x > 9 {\nprint("big");\n} elif x > 3 {\nprint("medium");\n} else {\nprint("small");\n}')
        self.assertEqual(out, 'medium\n')

    def test_one_liners_and_nesting(self):
        out, eaten, _ = run('def hi(n) { for i in range(n) { print("hi", i); } }\nhi(2);')
        self.assertEqual(out, 'hi 0\nhi 1\n')
        self.assertEqual(eaten, 2)

    def test_empty_block_becomes_pass(self):
        _, _, py = run('class Nothing {}\nif True {\n}\n')
        self.assertIn('pass', py)

    def test_indentation_is_ignored(self):
        out, _, _ = run('            for i in range(2) {\nprint(i)\n        }')
        self.assertEqual(out, '0\n1\n')

    def test_while_try_finally(self):
        out, _, _ = run('n = 0\nwhile n < 3 { n += 1 }\ntry { 1/0 } except ZeroDivisionError { print("oops") } finally { print(n) }')
        self.assertEqual(out, 'oops\n3\n')


class Braces(unittest.TestCase):
    def test_dicts_and_sets_survive(self):
        out, _, _ = run('d = {"a": {"b": 2}}; s = {1, 2}\nprint(d["a"]["b"], sorted(s), {})')
        self.assertEqual(out, '2 [1, 2] {}\n')

    def test_brace_value_in_a_block_header(self):
        out, _, _ = run('for k in {3, 1} {\nprint(k > 0)\n}\nif {} == {} {\nprint("same")\n}')
        self.assertEqual(out, 'True\nTrue\nsame\n')

    def test_multiline_dict(self):
        out, _, _ = run('menu = {\n  "rye": 30,\n  "brioche": 60,\n}\nprint(sum(menu.values()))')
        self.assertEqual(out, '90\n')

    def test_strings_and_comments_are_left_alone(self):
        out, eaten, _ = run('x = 3  # if this { were code; it would break }\nprint(f"{x}; {{x}}", "}", \'{\', """a;\n{b}""")')
        self.assertEqual(out, '3; {x} } { a;\n{b}\n')
        self.assertEqual(eaten, 0)

    def test_lambda_returning_dict(self):
        out, _, _ = run('f = lambda: {"k": 1}\nprint(f()["k"])')
        self.assertEqual(out, '1\n')


class Errors(unittest.TestCase):
    def test_unclosed_block(self):
        with self.assertRaises(BloopthonError):
            transpile('if True {\nprint(1)')

    def test_stray_brace(self):
        with self.assertRaises(BloopthonError):
            transpile('print(1)\n}')

    def test_unterminated_string(self):
        with self.assertRaises(BloopthonError):
            transpile('print("never ends)')


class Examples(unittest.TestCase):
    def cli(self, *args):
        return subprocess.run([sys.executable, os.path.join(HERE, 'bloopthon.py'), *args], capture_output=True, text=True)

    def test_fizzbuzz(self):
        r = self.cli(os.path.join(HERE, 'examples', 'honk-fizzbuzz.bl'))
        lines = r.stdout.split()
        self.assertEqual(len(lines), 15)
        self.assertEqual((lines[2], lines[4], lines[14]), ('HONK', 'BONK', 'HONKBONK'))
        self.assertIn('Bloop ate 5 semicolons', r.stderr)

    def test_gift_shop(self):
        r = self.cli(os.path.join(HERE, 'examples', 'gift-shop.bl'))
        self.assertIn("no: sold out of 'semicolon' {sorry}", r.stdout)
        self.assertIn('no: we do not sell kale', r.stdout)
        self.assertIn('Bloop was seen near the till', r.stdout)

    def test_show_prints_python(self):
        r = self.cli('--show', os.path.join(HERE, 'examples', 'honk-fizzbuzz.bl'))
        self.assertIn('def honk(n):\n    if n % 15 == 0:', r.stdout)
        self.assertNotIn(';', r.stdout)

    def test_kale_file_refused(self):
        r = self.cli('kale.bl')
        self.assertEqual(r.returncode, 59)


if __name__ == '__main__':
    unittest.main(verbosity=1)
