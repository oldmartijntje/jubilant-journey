"""python3 capsule.py tells the story of one afternoon."""
import os
import subprocess
import sys
import unittest

from .helpers import FOLDER


class Story(unittest.TestCase):
    def test_the_story_runs_and_says_something(self):
        r = subprocess.run([sys.executable, 'capsule.py'], cwd=FOLDER, capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertTrue(r.stdout.strip())


if __name__ == '__main__':
    unittest.main()
