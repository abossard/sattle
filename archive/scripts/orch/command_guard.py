"""Check literal shell command forms without running the command or opening a target."""
from pathlib import Path
import re
import shlex


def auth_path(word):
    parts = Path(word).parts
    return (bool(set(parts) & {'.ssh', '.aws', '.gnupg'}) or
            parts[-2:] in (('.docker', 'config.json'), ('.kube', 'config')) or
            bool(parts and parts[-1] in {'.env', '.pypirc', 'application_default_credentials.json', 'auth.json',
                                         'credentials.json', 'credentials', '.git-credentials', '.netrc', '.npmrc',
                                         'hosts.yml', 'id_rsa', 'id_ed25519'}))


def git_args(args):
    while args and args[0].startswith('-'):
        args = args[2:] if args[0] in ('-C', '-c', '--git-dir', '--work-tree') else args[1:]
    return args


def refusal(command, cwd):
    # Keep line breaks as command boundaries. No expansion, evaluation or file contents.
    lexer = shlex.shlex(command.replace('\n', ' ; '), posix=True, punctuation_chars=';&|()<>')
    lexer.whitespace_split = True
    lexer.commenters = ''
    try:
        tokens = list(lexer)
    except ValueError:
        return 'cannot check shell quoting'
    if any(auth_path(token) or ('=' in token and auth_path(token.partition('=')[2])) for token in tokens):
        return 'authentication path'
    segments = [[]]
    for token in tokens:
        if re.fullmatch(r'[;&|()]+', token):
            segments.append([])
        else:
            segments[-1].append(token)
    for words in segments:
        if not words:
            continue
        name, args = Path(words[0]).name, words[1:]
        if name == 'git':
            args = git_args(args)
            if args[:1] == ['push']:
                # Permit only an explicit worker destination; never consult Git's push defaults.
                dest = [a for a in args[1:] if a not in ('-u', '--set-upstream', '--')]
                if not (len(dest) == 2 and dest[0] == 'origin' and re.fullmatch(
                        r'(?:(?:HEAD|wip/[0-9]+):(?:refs/heads/)?)?wip/[0-9]+', dest[1])):
                    return 'push only an explicit wip branch without force'
            if args[:1] == ['add'] and any(a in ('--all', '.', ':/') or a.startswith('--all=') or
                    re.fullmatch(r'-[^-]*A.*', a) for a in args[1:]):
                return 'add named paths only'
        if name == 'rm':
            end = args.index('--') if '--' in args else len(args)
            options = [a for a in args[:end] if a.startswith('-')]
            flags = ''.join(a[1:] for a in options if not a.startswith('--'))
            if ('r' in flags or 'R' in flags or '--recursive' in options) and ('f' in flags or '--force' in options):
                targets = [a for a in args[:end] if not a.startswith('-')] + args[end+1:]
                cwd = cwd.resolve()
                root = cwd / 'tmp'
                if (len(segments) != 1 or not targets or root.is_symlink() or
                    not all(re.fullmatch(r'[A-Za-z0-9_./ -]+', a) and '..' not in Path(a).parts
                            and root in (cwd / a).parents and root in (cwd / a).resolve().parents for a in targets)):
                    return 'recursive force deletion requires literal children of tmp/'
    return None
