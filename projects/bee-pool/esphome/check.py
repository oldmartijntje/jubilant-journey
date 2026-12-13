#!/usr/bin/env python3
"""check.py: Flutter's poolside inspector for bee-pool.yaml (ESPHome is not installed, so a moth does it).

  python3 check.py              inspect the device, the secrets, the contract and the home; exit 1 on any fault
  python3 check.py --entities   print every Home Assistant entity id the device would expose

Standard library only. It reads a YAML subset: block mappings, block sequences, plain and quoted scalars,
block literals (| and |-), comments, and ESPHome's tags (!secret, !lambda) kept as Tagged values.
"""
import os
import re
import sys
from dataclasses import dataclass

HERE = os.path.dirname(os.path.abspath(__file__))
POOL = os.path.dirname(HERE)


@dataclass(frozen=True)
class Tagged:
    tag: str
    value: str


class YamlError(ValueError):
    pass


# ---------------------------------------------------------------- the little YAML reader

def _strip_comment(s):
    """Remove a trailing ' # comment' that is not inside quotes."""
    q = None
    for i, c in enumerate(s):
        if q:
            if c == q:
                q = None
        elif c in '"\'':
            q = c
        elif c == '#' and (i == 0 or s[i - 1] in ' \t'):
            return s[:i].rstrip()
    return s.rstrip()


def _scalar(text):
    text = text.strip()
    if text.startswith('!'):
        tag, _, rest = text.partition(' ')
        return Tagged(tag[1:], _scalar(rest) if rest else '')
    if len(text) >= 2 and text[0] == text[-1] and text[0] in '"\'':
        return text[1:-1]
    if text in ('true', 'false'):
        return text == 'true'
    if re.fullmatch(r'-?\d+', text):
        return int(text)
    if re.fullmatch(r'-?\d+\.\d*', text):
        return float(text)
    if text in ('', '~', 'null'):
        return None
    return text


def parse(src):
    """Parse the YAML subset into dicts, lists and scalars."""
    lines = []  # (indent, content, raw line) with blank and comment-only lines removed
    raw = src.splitlines()
    for raw_line in raw:
        if '\t' in raw_line[:len(raw_line) - len(raw_line.lstrip())]:
            raise YamlError('tabs are not allowed for indentation: %r' % raw_line)
        lines.append(raw_line)
    pos = [0]

    def peek():
        while pos[0] < len(lines):
            s = lines[pos[0]]
            if s.strip() == '' or s.lstrip().startswith('#'):
                pos[0] += 1
                continue
            return len(s) - len(s.lstrip()), _strip_comment(s.strip())
        return None

    def block_literal(parent_indent):
        out, ind = [], None
        while pos[0] < len(lines):
            s = lines[pos[0]]
            if s.strip() == '':
                out.append('')
                pos[0] += 1
                continue
            n = len(s) - len(s.lstrip())
            if n <= parent_indent:
                break
            ind = n if ind is None else ind
            out.append(s[ind:])
            pos[0] += 1
        while out and out[-1] == '':
            out.pop()
        return '\n'.join(out)

    def value_after(rest, indent):
        """The value of 'key: rest' or '- rest' whose own indent is indent."""
        tag = None
        if rest.startswith('!') and ' ' not in rest:
            tag, rest = rest[1:], ''
        elif rest.startswith('!') and rest.split(' ', 1)[1].strip() in ('|', '|-'):
            tag, rest = rest[1:].split(' ', 1)
            rest = rest.strip()
        if rest in ('|', '|-', '>', '>-'):
            pos[0] += 1
            v = block_literal(indent)
            if rest.startswith('>'):
                v = ' '.join(v.split('\n'))
        elif rest == '':
            pos[0] += 1
            nxt = peek()
            if nxt and (nxt[0] > indent or (nxt[0] == indent and nxt[1].startswith('- '))):
                v = node(nxt[0])
            else:
                v = None
        else:
            pos[0] += 1
            v = _scalar(rest)
            return v
        return Tagged(tag, v) if tag else v

    def node(indent):
        first = peek()
        if first is None:
            return None
        if first[1] == '-' or first[1].startswith('- '):
            out = []
            while True:
                p = peek()
                if p is None or p[0] != indent or not (p[1] == '-' or p[1].startswith('- ')):
                    break
                body = p[1][1:].strip()
                if re.match(r'^[^\s"\'!][^:]*:(\s|$)', body):
                    # '- key: value' starts a mapping whose keys sit at indent + 2
                    lines[pos[0]] = ' ' * (indent + 2) + body
                    out.append(node(indent + 2))
                else:
                    out.append(value_after(body, indent))
            return out
        out = {}
        while True:
            p = peek()
            if p is None or p[0] < indent:
                break
            if p[0] > indent:
                raise YamlError('unexpected indentation at line %d: %r' % (pos[0] + 1, lines[pos[0]]))
            m = re.match(r'^("[^"]*"|\'[^\']*\'|[^:]+?):(?:\s+(.*))?$', p[1])
            if not m:
                if p[1].startswith('- '):
                    break
                raise YamlError('expected "key: value" at line %d: %r' % (pos[0] + 1, lines[pos[0]]))
            key = _scalar(m.group(1))
            if key in out:
                raise YamlError('duplicate key %r at line %d' % (key, pos[0] + 1))
            out[key] = value_after((m.group(2) or '').strip(), indent)
        return out

    doc = node(0)
    if peek() is not None:
        raise YamlError('could not read past line %d: %r' % (pos[0] + 1, lines[pos[0]]))
    return doc


# ---------------------------------------------------------------- what the device means

ENTITY_DOMAINS = ['sensor', 'binary_sensor', 'switch', 'button', 'number', 'text_sensor', 'text']
# Home Assistant has no text_sensor domain: an ESPHome text sensor arrives as a sensor with a string state.
HA_DOMAIN = {'text_sensor': 'sensor'}
INPUT_ONLY = {34, 35, 36, 37, 38, 39}
SECRET_KEYS = {'password', 'key', 'ssid'}


def slug(s):
    return re.sub(r'_+', '_', re.sub(r'[^a-z0-9]+', '_', s.lower())).strip('_')


def substitute(node, subs):
    if isinstance(node, dict):
        return {k: substitute(v, subs) for k, v in node.items()}
    if isinstance(node, list):
        return [substitute(v, subs) for v in node]
    if isinstance(node, Tagged):
        return Tagged(node.tag, substitute(node.value, subs))
    if isinstance(node, str):
        def rep(m):
            if m.group(1) not in subs:
                raise YamlError('undefined substitution ${%s}' % m.group(1))
            return str(subs[m.group(1)])
        return re.sub(r'\$\{(\w+)\}', rep, node)
    return node


def load_device(path=os.path.join(HERE, 'bee-pool.yaml')):
    with open(path, encoding='utf-8') as f:
        doc = parse(f.read())
    subs = doc.pop('substitutions', {}) or {}
    return substitute(doc, subs)


def entities(dev):
    """{entity_id: config} as Home Assistant would name them: ha_domain.slug(friendly_name + ' ' + name)."""
    friendly = dev['esphome'].get('friendly_name') or dev['esphome']['name']
    out = {}
    for dom in ENTITY_DOMAINS:
        for item in dev.get(dom) or []:
            if isinstance(item, dict) and item.get('name'):
                out['%s.%s' % (HA_DOMAIN.get(dom, dom), slug(friendly + ' ' + item['name']))] = item
    return out


def walk(node, path=()):
    yield path, node
    if isinstance(node, dict):
        for k, v in node.items():
            yield from walk(v, path + (k,))
    elif isinstance(node, list):
        for i, v in enumerate(node):
            yield from walk(v, path + (i,))
    elif isinstance(node, Tagged):
        yield from walk(node.value, path + ('!' + node.tag,))


def read_table(md, first_col):
    """Rows of the markdown table whose first header cell is first_col."""
    rows, on = [], False
    for line in md.splitlines():
        cells = [c.strip() for c in line.strip().strip('|').split('|')] if line.strip().startswith('|') else None
        if cells and cells[0] == first_col:
            on = True
            continue
        if on and cells is None:
            on = False
        if on and cells and not set(cells[0]) <= set('-: '):
            rows.append(cells)
    return rows


def contract(path=os.path.join(POOL, 'ENTITIES.md')):
    with open(path, encoding='utf-8') as f:
        md = f.read()
    return {
        'entities': {r[0]: r for r in read_table(md, 'entity_id')},
        'services': {r[0] for r in read_table(md, 'service')},
        'events': {r[0] for r in read_table(md, 'event')},
    }


def ha_references(ha_dir=os.path.join(POOL, 'homeassistant')):
    """Every bee_pool entity id, esphome action and event the home mentions: {id: [files]}."""
    refs = {}
    pat = re.compile(r'\b((?:%s|esphome)\.bee_pool_[a-z0-9_]+)' % '|'.join(ENTITY_DOMAINS))  # text_sensor too, to catch the mistake
    if not os.path.isdir(ha_dir):
        return refs
    for root, _, files in os.walk(ha_dir):
        for fn in files:
            if fn.endswith(('.yaml', '.yml', '.json')):
                p = os.path.join(root, fn)
                with open(p, encoding='utf-8') as f:
                    for m in pat.finditer(f.read()):
                        refs.setdefault(m.group(1), set()).add(os.path.relpath(p, POOL))
    return refs


def rtttl_ok(s):
    m = re.fullmatch(r'[^:,]{1,20}:((?:[dob]=\d+,?)*):([a-gp#0-9.,\s]+)', s)
    if not m:
        return False
    return all(re.fullmatch(r'\d{0,2}(?:[a-g]#?|p)\.?\d?\.?', n.strip()) for n in m.group(2).split(','))


def inspect(dev, secrets, con, refs):
    """Returns a list of faults (empty is a clean pool)."""
    faults = []
    for key in ('esphome', 'esp32', 'wifi', 'api', 'ota', 'logger'):
        if key not in dev:
            faults.append('missing top-level %s:' % key)
    if not (dev.get('esp32') or {}).get('board'):
        faults.append('esp32: needs a board:')
    if not re.fullmatch(r'[a-z0-9-]{1,31}', str((dev.get('esphome') or {}).get('name', ''))):
        faults.append('esphome name must be lowercase letters, digits and hyphens')

    # secrets: every password/key/ssid is a !secret (the fallback hotspot may have a made-up name)
    used = set()
    for path, v in walk(dev):
        if isinstance(v, Tagged) and v.tag == 'secret':
            used.add(v.value)
        if path and path[-1] in SECRET_KEYS and not isinstance(v, (dict, list)):
            if path[-2:] == ('ap', 'ssid'):
                continue
            if not (isinstance(v, Tagged) and v.tag == 'secret'):
                faults.append('%s is written in plain text; use !secret' % '.'.join(map(str, path)))
    for name in sorted(used - set(secrets)):
        faults.append('!secret %s is not in secrets.example.yaml' % name)
    for name, val in secrets.items():
        if not re.search(r'fake|not-a-real', _decoded(val), re.I):
            faults.append('secrets.example.yaml: %s does not look obviously fake' % name)

    # ids: unique, and every reference to one points somewhere
    ids = []
    for path, v in walk(dev):
        if path and path[-1] == 'id' and isinstance(v, str) and len(path) >= 2 and isinstance(path[-2], int):
            ids.append(v)
    for dup in sorted({i for i in ids if ids.count(i) > 1}):
        faults.append('id %s is declared twice' % dup)
    known = set(ids)
    for path, v in walk(dev):
        text = v.value if isinstance(v, Tagged) else v
        if isinstance(text, str):
            for ref in re.findall(r'\bid\((\w+)\)', text):
                if ref not in known:
                    faults.append('lambda at %s mentions id(%s), which nobody declared' % ('.'.join(map(str, path)), ref))
        if path and isinstance(path[-1], str) and re.fullmatch(r'(button\.press|switch\.turn_(on|off)|component\.update)', path[-1]):
            if v not in known:
                faults.append('%s: %s points at nothing' % (path[-1], v))

    # pins: no pin used twice, nothing driven from an input-only pin
    pins = {}
    for path, v in walk(dev):
        if path and path[-1] in ('pin', 'number') and isinstance(v, str) and re.fullmatch(r'GPIO\d+', v):
            pins.setdefault(int(v[4:]), []).append('.'.join(map(str, path[:2])))
    for n, where in sorted(pins.items()):
        if len(where) > 1:
            faults.append('GPIO%d is used twice (%s)' % (n, ', '.join(where)))
        if n in INPUT_ONLY and any(w.split('.')[0] in ('output', 'switch') for w in where):
            faults.append('GPIO%d is input-only but drives %s' % (n, where[0]))

    # tunes
    for path, v in walk(dev):
        if path and path[-1] == 'rtttl' and isinstance(v, str) and not rtttl_ok(v):
            faults.append('rtttl at %s is not a tune' % '.'.join(map(str, path)))

    # the contract, both ways
    ents = entities(dev)
    for e in sorted(set(ents) - set(con['entities'])):
        faults.append('device exposes %s but ENTITIES.md does not list it' % e)
    for e in sorted(set(con['entities']) - set(ents)):
        faults.append('ENTITIES.md lists %s but the device has no such entity' % e)
    for e, row in con['entities'].items():
        unit = (ents.get(e) or {}).get('unit_of_measurement')
        if e in ents and unit is not None and row[1] != unit:
            faults.append('%s: ENTITIES.md says %r, the device says %r' % (e, row[1], unit))
    node = slug(dev['esphome']['name'])
    actions = {'esphome.%s_%s' % (node, a['action']) for a in (dev.get('api') or {}).get('actions') or []}
    events = {v for p, v in walk(dev) if p and p[-1] == 'event' and isinstance(v, str)}
    if actions != con['services']:
        faults.append('actions %s != ENTITIES.md services %s' % (sorted(actions), sorted(con['services'])))
    if events != con['events']:
        faults.append('events %s != ENTITIES.md events %s' % (sorted(events), sorted(con['events'])))

    # the home: everything it mentions must exist on the device
    for r, files in sorted(refs.items()):
        if r not in ents and r not in actions and r not in events:
            faults.append('%s uses %s, which the device does not have' % (', '.join(sorted(files)), r))
    return faults


def _decoded(val):
    import base64
    import binascii
    s = str(val)
    try:
        return s + ' ' + base64.b64decode(s, validate=True).decode('ascii', 'replace')
    except (binascii.Error, ValueError):
        return s


def load_secrets(path=os.path.join(HERE, 'secrets.example.yaml')):
    with open(path, encoding='utf-8') as f:
        return parse(f.read()) or {}


def main(argv):
    dev = load_device()
    if '--entities' in argv:
        for e, cfg in entities(dev).items():
            print('%-44s %s' % (e, cfg.get('unit_of_measurement', '')))
        return 0
    refs = ha_references()
    faults = inspect(dev, load_secrets(), contract(), refs)
    ents = entities(dev)
    print('Bee Pool Lane Monitor: %d entities, %d home references checked.' % (len(ents), len(refs)))
    for f in faults:
        print('  FAULT  ' + f)
    print('  The pool is clean. The bee may swim.' if not faults else '  %d fault(s). Lane closed.' % len(faults))
    return 1 if faults else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
