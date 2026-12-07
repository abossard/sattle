#!/usr/bin/env -S python3 -B
"""Only calculate decisions. No shell command under test is executed."""
from pathlib import Path
import tempfile
import unittest

from command_guard import refusal


class GuardTest(unittest.TestCase):
    def test_equals_in_literal_and_assignment(self):
        cwd = Path('synthetic')
        self.assertEqual(refusal('cat example/.ssh/sample=one', cwd), 'authentication path')
        self.assertEqual(refusal('SETTING=.ssh/sample tool', cwd), 'authentication path')
        self.assertIsNone(refusal('cat example/public/sample=one', cwd))

    def test_literals(self):
        with tempfile.TemporaryDirectory() as directory:
            cwd = Path(directory)
            (cwd/'tmp').mkdir()
            (cwd/'tmp/out').symlink_to(cwd, target_is_directory=True)
            (cwd/'outside-link').symlink_to(cwd/'tmp/log')
            for allowed, commands in [
                (True, ['git status', 'git add -- script.py', 'git push -u origin wip/123',
                        'git push origin HEAD:refs/heads/wip/123', 'rm -rf -- tmp/log', 'rm -fr "tmp/two words"',
                        'cat paper/glossary.md']),
                (False, ['git push -f origin wip/123', 'git push --force-with-lease origin wip/123',
                         'git push origin +wip/123', 'git push origin wip/123:refs/heads/main', 'git push origin main',
                         'git push', 'git status && git -C . add -A', 'git add --all', 'git add .',
                         'rm -rf ../outside', 'rm --force --recursive tmp/../outside', 'rm -r -f tmp/a outside',
                         'rm -Rf tmp/out/file', 'rm -rf outside-link', 'rm -rf -- tmp/log -other', 'cd elsewhere; rm -rf tmp/a', 'cat ~/.codex/auth.json',
                         'head "$HOME/.ssh/id_rsa"', 'sort < ~/.netrc', 'cat ~/.config/gh/hosts.yml'])]:
                for cmd in commands:
                    with self.subTest(cmd=cmd):
                        self.assertEqual(refusal(cmd, cwd) is None, allowed)


if __name__ == '__main__':
    unittest.main()
