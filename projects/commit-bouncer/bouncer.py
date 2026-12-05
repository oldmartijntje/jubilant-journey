#!/usr/bin/env python3
"""The Commit Bouncer: a git commit-msg hook with a velvet rope.

git runs this as  .git/hooks/commit-msg <path-to-message-file>.
Exit 0 lets the commit in; exit 1 turns it away at the door.
Stdlib only. By Dusty (moth, she/her) for the Sandbox Museum.
"""
import os, re, sys, zlib

# Not on the list. Compared against the whole subject, lowercased, minus trailing punctuation.
NOT_ON_THE_LIST = {
    'fix', 'fixes', 'fixed', 'fix stuff', 'fixed stuff', 'fix things', 'fix bug', 'fix bugs',
    'stuff', 'things', 'misc', 'minor', 'changes', 'some changes', 'more changes', 'update',
    'updates', 'updated', 'wip', 'work in progress', 'asdf', 'asdfasdf', 'test', 'testing',
    'commit', 'save', 'saving', 'done', 'final', 'final final', 'oops', 'whatever', 'idk',
    'it works', 'it works now', 'please work', 'hmm', 'ok', 'okay', '.', '...',
}
# Trainers: informal wear. One of these words anywhere and you're not coming in.
TRAINERS = ['yolo', 'lol', 'lmao', 'rofl', 'bruh', 'yeet', 'idk', 'ffs', 'wtf']

GRUDGES = [
    "I don't like the look of you, but it's a quiet night. In you go.",
    "Hm. You remind me of someone I threw out in 2019. Fine.",
    "Name's not on the list, but the list has a coffee stain where it would be. Go on.",
    "Your collar's crooked. I'm letting it slide. Once.",
]
WELCOMES = [
    "Evening. Coats to the left.",
    "Good evening. Enjoy the club.",
    "Right this way.",
    "Lovely. In you come.",
]


def clean(raw):
    """Strip comment lines and trailing blank lines, the way git does (cleanup=strip)."""
    lines = raw.splitlines()
    # git's verbose mode appends a diff after a scissors line; ignore everything below it
    for i, l in enumerate(lines):
        if l.startswith('# ------------------------ >8'):
            lines = lines[:i]
            break
    lines = [l.rstrip() for l in lines if not l.startswith('#')]
    while lines and not lines[-1]:
        lines.pop()
    while lines and not lines[0]:
        lines.pop(0)
    return '\n'.join(lines)


def pick(options, text):
    """Deterministic 'mood': the same message always gets the same line."""
    return options[zlib.crc32(text.encode()) % len(options)]


def judge(raw):
    """Return (verdict, remark). verdict is 'in', 'grudging' or 'out'."""
    msg = clean(raw)
    subject = msg.split('\n', 1)[0].strip()
    lowered = subject.lower()
    bare = lowered.rstrip('.!? ')

    # Regulars, who have their own table.
    if re.match(r'^Merge (branch|pull request|remote-tracking branch|tag) ', subject):
        return 'in', "Ah, Mr Merge. Your usual table."
    if subject.startswith('Revert "'):
        return 'in', "Back again, Mr Revert? Undoing someone else's evening, I see."
    if re.match(r'^(fixup|squash|amend)! ', subject):
        return 'grudging', "You're with the party that's already inside? ...Fine. Don't stay long."

    if not subject:
        return 'out', "I can't let in someone I can't see, sir. Empty messages wait outside."
    letters = [c for c in subject if c.isalpha()]
    if len(letters) >= 6 and all(c.isupper() for c in letters):
        return 'out', "Inside voice, please. Nobody shouts in the queue."
    if 'please' in lowered:
        return 'in', "Manners! Rare these days. Straight in, no queue."
    if bare in NOT_ON_THE_LIST:
        return 'out', f"'{subject}' is not on the list."
    if len(subject) < 10:
        return 'out', f"Message under 10 characters, sir ({len(subject)}). Come back when you've grown."
    words = set(re.findall(r'[a-z]+', lowered))
    for t in TRAINERS:
        if t in words:
            return 'out', f"No trainers. '{t}' is not a collared-shirt word."
    if len(subject) > 72:
        return 'out', (f"That coat is {len(subject)} characters long. The cloakroom "
                       f"only takes coats up to 72. Put the rest in the body.")
    if subject.count('!') >= 3:
        return 'out', "Sir. Three exclamation marks. You've clearly had enough already."
    lines = msg.split('\n')
    if len(lines) > 1 and lines[1].strip():
        return 'out', "No blank line between the subject and the body? Mind the gap, sir."

    # Past the rope. Now the sniff test.
    if subject[0].islower():
        return 'grudging', "Shoes a bit scuffed (lowercase first letter), but go on."
    if subject.endswith('.'):
        return 'grudging', "We don't wear full stops at the end of subject lines here. I'll allow it."
    if len(subject) > 50:
        return 'grudging', f"{len(subject)} characters. Bit long in the tooth. Mind the doorframe."
    if zlib.crc32(msg.encode()) % 7 == 0:
        return 'grudging', pick(GRUDGES, msg)
    return 'in', pick(WELCOMES, msg)


def tally(message_path, verdict):
    """Keep a little guest book next to the message file (that's .git/), and return tonight's numbers."""
    book = os.path.join(os.path.dirname(os.path.abspath(message_path)), 'commit-bouncer.tally')
    counts = {'in': 0, 'grudging': 0, 'out': 0}
    try:
        with open(book) as f:
            for line in f:
                k, _, v = line.partition(' ')
                if k in counts:
                    counts[k] = int(v)
    except (OSError, ValueError):
        pass
    counts[verdict] += 1
    try:
        with open(book, 'w') as f:
            f.writelines(f'{k} {v}\n' for k, v in counts.items())
    except OSError:
        pass
    return counts


def main(argv):
    if len(argv) < 2:
        print("usage: bouncer.py <commit-message-file>   (or: bouncer.py --judge 'a message')", file=sys.stderr)
        return 2
    if argv[1] == '--judge':
        raw, path = ' '.join(argv[2:]), None
    else:
        path = argv[1]
        with open(path, encoding='utf-8', errors='replace') as f:
            raw = f.read()
    verdict, remark = judge(raw)
    badge = {'in': '[IN]   ', 'grudging': '[IN...]', 'out': '[OUT]  '}[verdict]
    print(f"  The Commit Bouncer {badge} {remark}", file=sys.stderr)
    if path and os.environ.get('BOUNCER_NO_TALLY') != '1':
        c = tally(path, verdict)
        if verdict == 'out':
            hint = (" there is a round-the-back door (--no-verify), but he will remember your face."
                    if c['out'] == 1 else "")
            print(f"     (turned away so far: {c['out']}. let in: {c['in'] + c['grudging']}.{hint})",
                  file=sys.stderr)
    return 1 if verdict == 'out' else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
