"""The Inspectorate's internal audit. python3 projects/lamp-inspectorate/test.py
Runs the real jq programs (via inspect.sh and jq -f directly) and checks what comes out."""
import json, os, subprocess, tempfile, unittest
HERE = os.path.dirname(os.path.abspath(__file__))
LOG = os.path.join(HERE, 'inspections.json')


def inspect(*args, log=None):
    env = dict(os.environ, LOG=log or LOG)
    return subprocess.run([os.path.join(HERE, 'inspect.sh'), *args],
                          capture_output=True, text=True, env=env)


def load():
    with open(LOG) as f:
        return json.load(f)


def jq(expr, *args):
    """Evaluate one expression with lib.jq included, against the real log."""
    out = subprocess.run(['jq', '-c', '-L', os.path.join(HERE, 'jq'), *args,
                          f'include "lib"; {expr}', LOG],
                         capture_output=True, text=True, check=True)
    return [json.loads(line) for line in out.stdout.splitlines()]


class TheLibrary(unittest.TestCase):
    def test_fmt1(self):
        self.assertEqual(jq('7.666 | fmt1'), ['7.7'])
        self.assertEqual(jq('-2 | fmt1'), ['-2.0'])
        self.assertEqual(jq('0.05 | fmt1'), ['0.1'])

    def test_padding_and_bulbs(self):
        self.assertEqual(jq('"ab" | rpad(4), lpad(4)'), ['ab  ', '  ab'])
        self.assertEqual(jq('[10, 7, 1, 0][] | bulbs'), ['*****', '****.', '*....', '.....'])

    def test_wrap(self):
        self.assertEqual(jq('"one two three four" | [wrap(9; 2)]'), [['one two', '  three', '  four']])

    def test_months_via_strptime(self):
        self.assertEqual(jq('{date: "2026-09-28"} | month_of, weekday_of'), [8, 'Monday'])

    def test_honks_are_case_insensitive_whole_complaints(self):
        self.assertEqual(jq('{complaints: ["HONK", "honk", "honky", "too orange"]} | honks'), [2])


class TheNumbers(unittest.TestCase):
    def test_totals_add_up(self):
        data = load()
        stats = jq('lamp_stats')[0]
        self.assertEqual(sum(s['visits'] for s in stats), len(data['inspections']))
        self.assertEqual(sum(s['bonks'] for s in stats), sum(i['bonks'] for i in data['inspections']))

    def test_league_is_sorted_by_cosiness(self):
        cos = [s['cosiness'] for s in jq('lamp_stats')[0]]
        self.assertEqual(cos, sorted(cos, reverse=True))

    def test_every_inspection_names_a_real_lamp_and_inspector(self):
        self.assertEqual(jq('lamp_index as $L | inspector_index as $I | [.inspections[] '
                            '| select($L[.lamp] == null or $I[.inspector] == null)] | length'), [0])


class TheReport(unittest.TestCase):
    def test_checked_in_report_is_up_to_date(self):
        r = inspect()
        self.assertEqual(r.returncode, 0, r.stderr)
        with open(os.path.join(HERE, 'annual-report-2026.txt')) as f:
            self.assertEqual(r.stdout, f.read(), 'run ./inspect.sh > annual-report-2026.txt')

    def test_sections_present(self):
        out = inspect().stdout
        for h in ('THE LEAGUE TABLE', 'MONTHLY BONK CHART', 'THE ANNUAL AWARDS',
                  "THE INSPECTORS' REMARKS", 'Respectfully submitted, Dusty'):
            self.assertIn(h, out)

    def test_fits_on_the_page(self):
        for line in inspect().stdout.splitlines():
            self.assertLessEqual(len(line), 64, line)

    def test_league_order(self):
        rows = [l for l in inspect('league').stdout.splitlines() if l[:1].isdigit()]
        self.assertTrue(rows[0].startswith("1.  Green Banker's Lamp"))
        self.assertTrue(rows[-1].startswith('8.  Lighthouse Beacon'))

    def test_awards(self):
        out = inspect('awards').stdout
        self.assertIn("Cosiest Lamp\n      Green Banker's Lamp, Reading Room", out)
        self.assertIn('Most Bonked\n      Old Sodium Streetlamp, Car Park\n      (43 bonks', out)
        self.assertIn('Bonker of the Year\n      Flutter', out)
        self.assertIn('Golden Honk\n      Gerald', out)

    def test_bonk_chart(self):
        out = inspect('bonks', '5', '@').stdout
        self.assertIn('Busiest month: Sep (25 bonks)', out)
        col_rows = [l for l in out.splitlines() if l.lstrip().startswith(('|', '25 |', '15 |'))]
        self.assertEqual(len(col_rows), 5)
        self.assertNotIn('#', out.split('Bonks by inspector')[0])
        self.assertIn('Gerald                              0 (declines to bonk)', out)

    def test_remarks_filter(self):
        out = inspect('remarks', 'Gerald').stdout
        self.assertIn('Gerald, Inspector (Pond Division) (goose)', out)
        self.assertNotIn('blorp', out)
        self.assertIn('Perhaps they were bonking', inspect('remarks', 'Wick').stdout)

    def test_lamp_card(self):
        out = inspect('lamp', 'sodium').stdout
        self.assertIn('LAMP RECORD: OLD SODIUM STREETLAMP', out)
        self.assertIn('5x  too orange', out)
        self.assertIn('Flickering:   7 of 7 visits', out)
        bad = inspect('lamp', 'nope')
        self.assertEqual(bad.returncode, 1)
        self.assertIn('No such lamp: "nope"', bad.stderr)

    def test_unknown_department(self):
        r = inspect('teapot')
        self.assertEqual(r.returncode, 2)
        self.assertIn("no department called 'teapot'", r.stderr)

    def test_another_year(self):
        data = load()
        data['year'] = 2027
        data['inspections'] = [dict(data['inspections'][0], bonks=99)]
        with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False) as f:
            json.dump(data, f)
        try:
            out = inspect(log=f.name).stdout
            self.assertIn('Annual Report for the Year 2027', out)
            self.assertIn('Single Most Bonked Visit\n      99 bonks, Dusty', out)
        finally:
            os.unlink(f.name)


if __name__ == '__main__':
    unittest.main()
