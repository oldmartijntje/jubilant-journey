"""The Bouncer's staff training. python3 projects/commit-bouncer/test.py"""
import os, shutil, subprocess, sys, tempfile, unittest
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from bouncer import judge, clean


def verdict(msg):
    return judge(msg)[0]


class TurnedAway(unittest.TestCase):
    def test_not_on_the_list(self):
        v, remark = judge('fix stuff')
        self.assertEqual(v, 'out')
        self.assertIn("'fix stuff' is not on the list", remark)
        for m in ('wip', 'Update.', 'asdf', 'misc', 'final final'):
            self.assertEqual(verdict(m), 'out', m)

    def test_too_short(self):
        v, remark = judge('Add tea')
        self.assertEqual(v, 'out')
        self.assertIn('under 10 characters, sir', remark)

    def test_empty_and_comments_only(self):
        self.assertEqual(verdict(''), 'out')
        self.assertEqual(verdict('# Please enter the commit message\n#\n'), 'out')

    def test_trainers(self):
        v, remark = judge('Make the tests pass lol')
        self.assertEqual(v, 'out')
        self.assertIn('No trainers', remark)
        self.assertEqual(verdict('Lollipop flavour for the canapes'), 'in')  # whole words only

    def test_shouting_beats_manners(self):
        self.assertEqual(verdict('SHIP IT NOW PLEASE'), 'out')

    def test_long_coat(self):
        v, remark = judge('A' + 'b' * 80)
        self.assertEqual(v, 'out')
        self.assertIn('cloakroom', remark)

    def test_three_exclamation_marks(self):
        self.assertEqual(verdict('Polish the chandelier!!!'), 'out')

    def test_body_needs_a_blank_line(self):
        self.assertEqual(verdict('Add a cloakroom\nwith hangers'), 'out')
        self.assertIn(verdict('Add a cloakroom\n\nWith hangers.'), ('in', 'grudging'))


class LetIn(unittest.TestCase):
    def test_a_decent_message(self):
        self.assertIn(verdict('Add the cloakroom'), ('in', 'grudging'))
        self.assertEqual(verdict('Add the cloakroom'), 'in')

    def test_manners(self):
        v, remark = judge('Fix the coat hooks, please')
        self.assertEqual(v, 'in')
        self.assertIn('Manners', remark)

    def test_regulars(self):
        self.assertEqual(verdict("Merge branch 'feature' into main"), 'in')
        self.assertEqual(verdict('Revert "Add the cloakroom"'), 'in')

    def test_grudging(self):
        self.assertEqual(verdict('add a dance floor downstairs'), 'grudging')
        self.assertEqual(verdict('Tidy the velvet rope.'), 'grudging')
        self.assertEqual(verdict('fixup! Add the cloakroom'), 'grudging')
        self.assertEqual(verdict('Rearrange every single chair in the ballroom by height'), 'grudging')

    def test_mood_is_deterministic(self):
        self.assertEqual(judge('Hang the portrait of the founder'), judge('Hang the portrait of the founder'))
        self.assertEqual(verdict('Hang the portrait of the founder'), 'grudging')  # he just doesn't like it

    def test_scissors_cuts_the_diff(self):
        msg = 'Add the cloakroom\n# ------------------------ >8 ------------------------\ndiff --git a b\n'
        self.assertEqual(clean(msg), 'Add the cloakroom')


class AtTheDoor(unittest.TestCase):
    """Real git, real hook, throwaway repo in the system temp dir."""
    def setUp(self):
        self.club = tempfile.mkdtemp(prefix='bouncer-test-')
        self.git('init', '-q', '-b', 'main')
        self.git('config', 'user.name', 'Test Guest')
        self.git('config', 'user.email', 'guest@example.invalid')
        self.git('config', 'commit.gpgsign', 'false')

    def tearDown(self):
        shutil.rmtree(self.club, ignore_errors=True)

    def git(self, *args):
        return subprocess.run(['git', '-C', self.club, *args], capture_output=True, text=True)

    def install(self, *extra):
        return subprocess.run([os.path.join(HERE, 'install.sh'), self.club, *extra],
                              capture_output=True, text=True)

    def test_install_and_judge(self):
        self.assertEqual(self.install().returncode, 0)
        r = self.git('commit', '--allow-empty', '-m', 'fix stuff')
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('not on the list', r.stderr)
        self.assertIn('round-the-back door', r.stderr)
        r = self.git('commit', '--allow-empty', '-m', 'Add the cloakroom')
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(self.git('log', '--format=%s').stdout.strip(), 'Add the cloakroom')
        with open(os.path.join(self.club, '.git', 'commit-bouncer.tally')) as f:
            self.assertEqual(f.read(), 'in 1\ngrudging 0\nout 1\n')

    def test_will_not_replace_another_doorman_without_force(self):
        hook = os.path.join(self.club, '.git', 'hooks', 'commit-msg')
        os.makedirs(os.path.dirname(hook), exist_ok=True)
        with open(hook, 'w') as f:
            f.write('#!/bin/sh\nexit 0\n')
        self.assertEqual(self.install().returncode, 4)
        self.assertEqual(self.install('--force').returncode, 0)
        self.assertTrue(os.path.exists(hook + '.before-bouncer'))

    def test_refuses_the_museum_itself(self):
        museum = subprocess.run(['git', '-C', HERE, 'rev-parse', '--show-toplevel'],
                                capture_output=True, text=True).stdout.strip()
        if not museum:
            self.skipTest('not inside a git checkout')
        r = subprocess.run([os.path.join(HERE, 'install.sh'), museum], capture_output=True, text=True)
        self.assertEqual(r.returncode, 3)
        self.assertIn("that's the museum itself", r.stderr)

    def test_refuses_a_non_repo(self):
        empty = tempfile.mkdtemp(prefix='bouncer-norepo-')
        try:
            r = subprocess.run([os.path.join(HERE, 'install.sh'), empty], capture_output=True, text=True)
            self.assertEqual(r.returncode, 1)
        finally:
            shutil.rmtree(empty)


if __name__ == '__main__':
    unittest.main(verbosity=1)
