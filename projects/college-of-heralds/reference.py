#!/usr/bin/env python3
"""The College's Python clerk.

There is no Prolog on Wick's machine, so the clerk reads the facts straight
out of heralds.pl (they are written one to a line), applies the same rules
by hand, and prints the Roll of Arms exactly as `main` should. That page is
expected-roll.txt; CI then checks the real SWI-Prolog output against it.

    python3 reference.py            print the Roll
    python3 reference.py --check    compare with expected-roll.txt and index.html
    python3 reference.py --hang     copy the Roll into index.html
"""
import html
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
FACTS = ('resident', 'moth', 'lamp', 'exempt', 'granted', 'month_name', 'never_beside',
         'cousin_of', 'arms', 'tincture_class', 'noun', 'quantity', 'claim', 'roman')


# ---------------------------------------------------------------- reading
class Term(tuple):
    """A compound term: Term((name, arg1, arg2, ...))."""
    @property
    def name(self):
        return self[0]

    @property
    def args(self):
        return self[1:]


TOKEN = re.compile(r"\s*(?:('(?:[^']|'')*')|(\d+)|([a-z][A-Za-z0-9_]*)|([(),]))")


def parse_term(text):
    pos = 0

    def tok():
        nonlocal pos
        m = TOKEN.match(text, pos)
        if not m:
            raise ValueError(f'cannot read {text[pos:]!r}')
        pos = m.end()
        q, n, a, p = m.groups()
        if q is not None:
            return ('atom', q[1:-1].replace("''", "'"))
        if n is not None:
            return ('int', int(n))
        if a is not None:
            return ('atom', a)
        return ('punct', p)

    def peek():
        nonlocal pos
        save = pos
        t = tok()
        pos = save
        return t

    def term():
        kind, val = tok()
        if kind == 'int':
            return val
        if kind != 'atom':
            raise ValueError(f'unexpected {val!r}')
        if peek() == ('punct', '('):
            tok()
            args = [term()]
            while True:
                k, v = tok()
                if v == ')':
                    break
                if v != ',':
                    raise ValueError(f'unexpected {v!r}')
                args.append(term())
            return Term((val, *args))
        return val

    t = term()
    if text[pos:].strip() != '':
        raise ValueError(f'trailing text {text[pos:]!r}')
    return t


def read_facts():
    facts = {f: [] for f in FACTS}
    for line in (HERE / 'heralds.pl').read_text().splitlines():
        m = re.match(r'^([a-z_]+)\(.*\)\.\s*$', line)
        if m and m.group(1) in facts:
            t = parse_term(line.rstrip()[:-1])
            facts[t.name].append(t.args)
    return facts


F = read_facts()

# ---------------------------------------------------------------- the rules
RESIDENTS = [r[0] for r in F['resident']]
NAME = {r[0]: r[1] for r in F['resident']}
DESC = {r[0]: r[2] for r in F['resident']}
LAMPS = {r[0] for r in F['lamp']}
EXEMPT = {r[0] for r in F['exempt']}
GRANTED = F['granted']                      # (granter, grantee, honour, date)
MONTH = {m: n for m, n in F['month_name']}
CLASS = dict(F['tincture_class'])
NOUN = dict(F['noun'])
QUANT = F['quantity']
ARMS = [(a[0], a[1]) for a in F['arms']]
ARMS_OF = dict(ARMS)
ROMAN = dict(F['roman'])


def date_key(d):
    return (d[1], d[2], d[3])


def date_text(d):
    return f'{d[3]} {MONTH[d[2]]} {d[1]}'


def cap(s):
    return s[:1].upper() + s[1:]


def ennobles_from(x):
    return [g[1] for g in GRANTED if g[0] == x and g[1] not in EXEMPT]


def ennobles_to(y):
    return [g[0] for g in GRANTED if g[1] == y and y not in EXEMPT]


def outranked_by_x(x):
    seen, stack = set(), list(ennobles_from(x))
    while stack:
        y = stack.pop()
        if y not in seen:
            seen.add(y)
            stack.extend(ennobles_from(y))
    return seen


def outranks(x, y):
    return y in outranked_by_x(x)


def chain(x, z):
    if z in ennobles_from(x):
        return [x, z]
    for y in ennobles_from(x):
        c = chain(y, z)
        if c:
            return [x] + c
    return None


def depth(x):
    return max([0] + [depth(g) + 1 for g in ennobles_to(x)])


def first_honour(x):
    ds = [date_key(g[3]) for g in GRANTED if g[1] == x]
    return min(ds) if ds else (0, 0, 0)


def key(x):
    return (depth(x), first_honour(x), x)


def precedes(x, y):
    if x == y:
        return False
    if x in EXEMPT:
        return y not in EXEMPT
    if y in EXEMPT:
        return False
    return key(x) < key(y)


def procession():
    leaders = [r for r in RESIDENTS if r in EXEMPT]
    return leaders + sorted((r for r in RESIDENTS if r not in EXEMPT), key=key)


def apart(x, y):
    """All reasons, in the order the Prolog clauses would find them."""
    out = [w for a, b, w in F['never_beside'] if (a, b) == (x, y)]
    out += [w for a, b, w in F['never_beside'] if (a, b) == (y, x)]
    if x in LAMPS and y in LAMPS and x != y:
        out.append('two lamps at one table outshine each other, and the moths are torn')
    return out


def may_sit_beside(x, y):
    return x != y and not apart(x, y)


def round_table(guests):
    head, others = guests[0], guests[1:]

    def seat(remaining, prev):
        if not remaining:
            yield []
            return
        for i, nxt in enumerate(remaining):
            if may_sit_beside(prev, nxt):
                for rest in seat(remaining[:i] + remaining[i + 1:], nxt):
                    yield [nxt] + rest

    for rest in seat(others, head):
        table = [head] + rest
        if may_sit_beside(table[-1], head):
            return table
    raise SystemExit('no seating')


# ---------------------------------------------------------------- blazon
def charge_noun(c, n):
    return c if n == 1 else NOUN[c]


def vowel(w):
    return w[0] in 'aeiou'


def charge_words(ch):
    _, n, c, t = ch
    noun = charge_noun(c, n)
    if n == 1:
        q = 'an' if vowel(noun) else 'a'
    else:
        q = next(word for num, word in QUANT if num == n)
    return [q, noun, t]


def arms_words(a):
    _, field, p, b = a
    if isinstance(field, Term):
        words = ['per', 'pale', field[1], 'and', field[2]]
    else:
        words = [field]
    words += [','] + charge_words(p)
    if b != 'none':
        words += ['between'] + charge_words(b)
    return words


def arms_text(a):
    words = arms_words(a)
    out = cap(words[0])
    for w in words[1:]:
        out += ',' if w == ',' else ' ' + (cap(w) if w in CLASS else w)
    return out


def parse_blazon(text):
    """A plain recursive-descent reading of the same grammar."""
    words = [w.lower() for w in text.replace(',', ' , ').split()]
    i = 0

    def take():
        nonlocal i
        if i >= len(words):
            raise ValueError
        i += 1
        return words[i - 1]

    def tincture():
        w = take()
        if w not in CLASS:
            raise ValueError
        return w

    def charge():
        q = take()
        ns = [n for n, word in QUANT if word == q]
        if not ns:
            raise ValueError
        n = ns[0]
        w = take()
        if n == 1:
            if w not in NOUN or (q == 'a') == vowel(w):
                raise ValueError
            c = w
        else:
            cs = [s for s, p in NOUN.items() if p == w]
            if not cs:
                raise ValueError
            c = cs[0]
        return Term(('charge', n, c, tincture()))

    try:
        if words[:2] == ['per', 'pale']:
            i = 2
            a1 = tincture()
            if take() != 'and':
                raise ValueError
            field = Term(('per_pale', a1, tincture()))
        else:
            field = tincture()
        if take() != ',':
            raise ValueError
        p = charge()
        b = 'none'
        if i < len(words):
            if take() != 'between':
                raise ValueError
            b = charge()
        if i != len(words):
            raise ValueError
    except ValueError:
        return None
    return Term(('arms', field, p, b))


def write_term(t):
    if isinstance(t, Term):
        return t.name + '(' + ','.join(write_term(a) for a in t.args) + ')'
    return str(t)


def faults(a):
    _, field, p, b = a
    if isinstance(field, Term):
        return []
    cls = CLASS[field]
    return [(ch, field, cls) for ch in (p, b) if ch != 'none' and CLASS[ch[3]] == cls]


def fault_text(f):
    (_, n, c, ct), field, cls = f
    verb = 'lies' if n == 1 else 'lie'
    upon = {'metal': 'metal upon metal', 'colour': 'colour upon colour'}[cls]
    return f'the {charge_noun(c, n)} {cap(ct)} {verb} {upon} ({cap(field)})'


# ---------------------------------------------------------------- disputes
def exemption_leads(leader, other):
    return (f'By the Exemption of the Pond, {NAME[leader]} leads every procession; '
            f'{NAME[other]} walks behind, as everyone does.')


def by_patent(x, y):
    c = chain(x, y)
    if c == [x, y]:
        g = next(g for g in GRANTED if g[0] == x and g[1] == y)
        return (f'{cap(NAME[x])} granted {NAME[y]} the {g[2]} on {date_text(g[3])}, '
                f'and the hand that grants outranks the hand that receives.')
    line = ' > '.join(NAME[r] for r in c)
    return f'{cap(NAME[x])} outranks {NAME[y]} by a line of patents: {line}.'


def by_seniority(a, b):
    return (f"Neither holds rank from the other's line; by seniority of patent, "
            f'{cap(NAME[a])} walks before {NAME[b]}.')


def dispute(matter):
    kind = matter.name
    if kind == 'precedes':
        x, y = matter.args
        if x in EXEMPT:
            return 'allowed', exemption_leads(x, y)
        if y in EXEMPT:
            return 'disallowed', exemption_leads(y, x)
        if outranks(x, y):
            return 'allowed', by_patent(x, y)
        if outranks(y, x):
            return 'disallowed', by_patent(y, x)
        if precedes(x, y):
            return 'allowed', by_seniority(x, y)
        return 'disallowed', by_seniority(y, x)
    if kind == 'outranks':
        x, y = matter.args
        if y in EXEMPT:
            g = next((g for g in GRANTED if g[0] == x and g[1] == y), None)
            if g:
                return 'disallowed', (f'No one outranks {NAME[y]}, by the Exemption of the Pond: '
                                      f'not even {NAME[x]}, who granted {NAME[y]} the {g[2]} '
                                      f'on {date_text(g[3])}.')
            return 'disallowed', f'No one outranks {NAME[y]}, by the Exemption of the Pond.'
        if x in EXEMPT:
            return 'disallowed', f'By the Exemption of the Pond, {NAME[x]} is beyond rank, and outranks nobody.'
        if outranks(x, y):
            return 'allowed', by_patent(x, y)
        if outranks(y, x):
            return 'disallowed', by_patent(y, x)
        first = x if precedes(x, y) else y
        return 'not_proven', (f"Neither holds rank from the other's line. {cap(NAME[first])} walks "
                              f'first in procession, by seniority of patent, but precedence is not rank.')
    if kind == 'lawful_arms':
        (x,) = matter.args
        a = ARMS_OF[x]
        fs = faults(a)
        if not fs:
            return 'allowed', 'The arms keep the rule of tincture.'
        ft = cap('; '.join(fault_text(f) for f in fs))
        if x in EXEMPT:
            return 'allowed', (f'{ft}, which the rule of tincture forbids; but the Exemption of the '
                               f'Pond covers arms as well as rank, and the College looks the other way.')
        _, field, p, b = a
        if all(f[0] != p for f in fs) and b != 'none':
            _, n, c, ct = b
            new = arms_text(Term(('arms', field, p, 'none')))
            extra = ' Bloop has offered to eat them.' if (x == 'bloop' and c == 'semicolon') else ''
            remedy = f'Strike out the {charge_noun(c, n)} {cap(ct)}, and the arms may be entered as "{new}".{extra}'
        else:
            remedy = 'The arms must be drawn again.'
        return 'disallowed', f'{ft}, which the rule of tincture forbids. {remedy}'
    if kind == 'beside':
        x, y = matter.args
        if may_sit_beside(x, y):
            return 'allowed', 'Nothing in the Rolls forbids it.'
        why = apart(x, y)
        if why:
            return 'disallowed', cap(why[0]) + '.'
        return 'disallowed', 'No one may sit beside themselves.'
    raise ValueError(kind)


def claim_text(c, matter):
    kind, args = matter.name, matter.args
    if kind == 'precedes' and args[0] == c:
        return f'{cap(NAME[c])} claims to walk before {NAME[args[1]]}.'
    if kind == 'outranks' and args[0] == c:
        return f'{cap(NAME[c])} claims to outrank {NAME[args[1]]}.'
    if kind == 'lawful_arms' and args[0] == c:
        return f'{cap(NAME[c])} asks that the arms "{arms_text(ARMS_OF[c])}" be entered as lawful.'
    x, y = args
    return f'{cap(NAME[c])} asks that {NAME[x]} and {NAME[y]} sit side by side.'


def join_and(xs):
    if len(xs) == 1:
        return xs[0]
    if len(xs) == 2:
        return f'{xs[0]} and {xs[1]}'
    return f'{xs[0]}, {join_and(xs[1:])}'


def num2(n):
    return f'{n:2d}'


# ---------------------------------------------------------------- the page
def roll():
    out = []
    p = out.append
    p('THE COLLEGE OF HERALDS')
    p('The Roll of Arms of the Sandbox Museum of Questionable Software')
    p('settled by pure logic, in SWI-Prolog, by Sir Bartholomew Wigglesworth III')
    p('=' * 74)
    p('')
    p('THE ROLL OF ARMS, in order of precedence')
    order = procession()
    for i, x in enumerate(order, 1):
        p('')
        p(f'{num2(i)}. {cap(NAME[x])}, {DESC[x]}')
        p(f'      Arms:     {arms_text(ARMS_OF[x])}')
        hs = sorted(((date_key(g[3]), g[2], g[0], g[3]) for g in GRANTED if g[1] == x))
        if hs:
            for k, (_, h, giver, d) in enumerate(hs, 1):
                label = 'Honours:  ' if k == 1 else ' ' * 10
                p(f'      {label}{h}, from {NAME[giver]}, {date_text(d)}')
        else:
            p('      Honours:  none received; the fount of honour')
        if x in EXEMPT:
            p('      Rank:     beyond rank, by the Exemption of the Pond')
        else:
            up = len(outranked_by_x(x))
            down = sum(1 for r in RESIDENTS if outranks(r, x))
            p(f'      Rank:     outranks {up}, outranked by {down}')
        standing = 'tolerated by the Exemption' if x in EXEMPT else 'contested (see the Rulings)'
        for f in faults(ARMS_OF[x]):
            p(f'      Note:     {fault_text(f)}; {standing}')

    p('')
    p('THE ORDER OF PROCESSION')
    p('')
    for i, x in enumerate(order, 1):
        note = ' (leads, by the Exemption, honking)' if x in EXEMPT else ''
        p(f'  {num2(i)}. {NAME[x]}{note}')

    p('')
    p('THE ROUND TABLE')
    p('')
    p('  Seated in order of precedence, the College backtracking past every quarrel:')
    p('')
    table = round_table(order)
    for i, x in enumerate(table, 1):
        p(f'  {num2(i)}. {NAME[x]}')
    p(f'  ...and {NAME[table[-1]]} sits beside {NAME[table[0]]} again, the table being round.')

    p('')
    p('NEVER SIDE BY SIDE')
    p('')
    pairs = sorted((x, y) for x in RESIDENTS for y in RESIDENTS if x < y and not may_sit_beside(x, y))
    for x, y in pairs:
        p(f'  {cap(NAME[x])} and {NAME[y]}: {apart(x, y)[0]}.')

    p('')
    p('THE LAMP COUSINAGE')
    p('')
    lamps = sorted({l for _, l in F['cousin_of']})
    for l in lamps:
        cs = sorted({c for c, l2 in F['cousin_of'] if l2 == l})
        p(f'  {cap(NAME[l])} is cousin to {join_and([NAME[c] for c in cs])}.')
    kin = sorted({(x, y, l) for x, l in F['cousin_of'] for y, l2 in F['cousin_of'] if l == l2 and x < y})
    for x, y, l in kin:
        p(f'  {cap(NAME[x])} and {NAME[y]} are kin through {NAME[l]}.')

    p('')
    p('THE BLAZONS READ BACK')
    p('')
    good = sum(1 for i, a in ARMS if parse_blazon(arms_text(a)) == a)
    p(f"  The College's grammar read {good} of {len(ARMS)} blazons back into the arms they were drawn from.")
    post = 'Azure, a lamp Or between three semicolons Sable'
    arms = parse_blazon(post)
    p(f'  A blazon arrived by post: "{post}"')
    p(f'  It reads as {write_term(arms)}')
    for f in faults(arms):
        p(f'  and {fault_text(f)}. The College suspects Bloop.')

    p('')
    p('RULINGS OF THE COLLEGE')
    words = {'allowed': 'ALLOWED', 'disallowed': 'DISALLOWED', 'not_proven': 'NOT PROVEN'}
    for n, c, matter in F['claim']:
        v, why = dispute(matter)
        p('')
        p(f'  {ROMAN[n]}. {claim_text(c, matter)}')
        p(f'     {words[v]}. {why}')

    p('')
    p('Given under our wing and seal at the College of Heralds.')
    p('S.B.W. III, Garter King of Arms (acting)')
    return '\n'.join(out) + '\n'


# ---------------------------------------------------------------- hanging
START, END = '<!-- roll:start -->', '<!-- roll:end -->'


def hung(text):
    return START + html.escape(text, quote=False) + END


def main(argv):
    page = roll()
    if '--check' in argv:
        ok = True
        expected = (HERE / 'expected-roll.txt').read_text()
        if expected != page:
            print('FAIL: reference.py does not reproduce expected-roll.txt', file=sys.stderr)
            ok = False
        idx = (HERE / 'index.html').read_text()
        if hung(page) not in idx:
            print('FAIL: index.html does not hang the current Roll (run --hang)', file=sys.stderr)
            ok = False
        if ok:
            print('PASS: the clerk agrees with expected-roll.txt, and index.html hangs it.')
        return 0 if ok else 1
    if '--hang' in argv:
        path = HERE / 'index.html'
        idx = path.read_text()
        new = re.sub(re.escape(START) + '.*?' + re.escape(END), lambda _: hung(page), idx, flags=re.S)
        path.write_text(new)
        print('hung the Roll in index.html')
        return 0
    sys.stdout.write(page)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
