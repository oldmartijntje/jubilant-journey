"""unity_yaml.py: reads the small part of YAML that Unity writes, with the Python standard library.

Unity's files are YAML 1.1 with a %TAG directive and one document per object:

    --- !u!4 &1234          (class 4 is a Transform; 1234 is its fileID in this file)
    Transform:
      m_GameObject: {fileID: 1233}
      m_Children:
      - {fileID: 1240}      (Unity puts list items at the same indent as their key)

Every scalar is kept as a string (a GUID can look like a number). Use num() to read numbers.
"""
import re

DOC = re.compile(r"^--- !u!(-?\d+) &(-?\d+)( stripped)?\s*$")


class UnityYAMLError(ValueError):
    pass


class Doc:
    def __init__(self, cls, ident, kind, body, line):
        self.cls, self.id, self.kind, self.body, self.line = int(cls), int(ident), kind, body, line

    def __repr__(self):
        return f"<{self.kind} &{self.id}>"


def num(s):
    s = str(s).strip()
    return int(s) if re.fullmatch(r"-?\d+", s) else float(s)


def parse_flow(s):
    """{a: 1, b: {c: 2}} and [x, y] and plain scalars."""
    pos = 0

    def skip():
        nonlocal pos
        while pos < len(s) and s[pos] == " ":
            pos += 1

    def value(stop):
        nonlocal pos
        skip()
        if pos < len(s) and s[pos] == "{":
            pos += 1
            out = {}
            skip()
            if s[pos:pos + 1] == "}":
                pos += 1
                return out
            while True:
                skip()
                k = s.find(":", pos)
                if k < 0:
                    raise UnityYAMLError("a flow mapping without a colon: " + s)
                key = s[pos:k].strip()
                pos = k + 1
                out[key] = value(",}")
                skip()
                if s[pos:pos + 1] == ",":
                    pos += 1
                elif s[pos:pos + 1] == "}":
                    pos += 1
                    return out
                else:
                    raise UnityYAMLError("an unclosed flow mapping: " + s)
        if pos < len(s) and s[pos] == "[":
            pos += 1
            out = []
            skip()
            if s[pos:pos + 1] == "]":
                pos += 1
                return out
            while True:
                out.append(value(",]"))
                skip()
                if s[pos:pos + 1] == ",":
                    pos += 1
                elif s[pos:pos + 1] == "]":
                    pos += 1
                    return out
                else:
                    raise UnityYAMLError("an unclosed flow sequence: " + s)
        start = pos
        while pos < len(s) and s[pos] not in stop:
            pos += 1
        return s[start:pos].strip()

    v = value("")
    if s[pos:].strip():
        raise UnityYAMLError("something after the value: " + s)
    return v


def scalar(text):
    text = text.strip()
    return parse_flow(text) if text[:1] in "{[" else text


def split_key(text):
    """'key: value' -> (key, value); 'key:' -> (key, None). Keys may contain spaces (field of view)."""
    if text.endswith(":"):
        return text[:-1], None
    i = text.find(": ")
    if i < 0:
        return None, None
    return text[:i], text[i + 2:]


def parse_block(lines, i, indent):
    """lines: list of (indent, text, lineno). Returns (value, next index)."""
    if i < len(lines) and lines[i][0] == indent and (lines[i][1] == "-" or lines[i][1].startswith("- ")):
        seq = []
        while i < len(lines) and lines[i][0] == indent and (lines[i][1] == "-" or lines[i][1].startswith("- ")):
            body = lines[i][1][2:]
            key, val = split_key(body)
            if key is not None and body[:1] not in "{[":
                # a mapping inside a list item: its keys sit at indent + 2
                sub = [(indent + 2, body, lines[i][2])]
                j = i + 1
                while j < len(lines) and lines[j][0] > indent:
                    sub.append(lines[j])
                    j += 1
                item, _ = parse_block(sub, 0, indent + 2)
                seq.append(item)
                i = j
            else:
                seq.append(scalar(body))
                i += 1
        return seq, i
    out = {}
    while i < len(lines) and lines[i][0] == indent:
        ind, text, lineno = lines[i]
        if text.startswith("- "):
            break
        key, val = split_key(text)
        if key is None:
            raise UnityYAMLError(f"line {lineno}: expected 'key: value', got {text!r}")
        if key in out:
            raise UnityYAMLError(f"line {lineno}: the key {key!r} appears twice")
        i += 1
        if val is None:
            if i < len(lines) and lines[i][0] > indent:
                out[key], i = parse_block(lines, i, lines[i][0])
            elif i < len(lines) and lines[i][0] == indent and lines[i][1].startswith("- "):
                out[key], i = parse_block(lines, i, indent)
            else:
                out[key] = ""
        else:
            out[key] = scalar(val)
    if i < len(lines) and lines[i][0] > indent:
        raise UnityYAMLError(f"line {lines[i][2]}: unexpected indentation")
    return out, i


def parse(text, name="<unity>"):
    """Returns the documents of a Unity YAML file, in order."""
    raw = text.split("\n")
    if not raw or raw[0] != "%YAML 1.1":
        raise UnityYAMLError(f"{name}: the first line must be '%YAML 1.1'")
    if len(raw) < 2 or raw[1] != "%TAG !u! tag:unity3d.com,2011:":
        raise UnityYAMLError(f"{name}: the second line must be '%TAG !u! tag:unity3d.com,2011:'")
    docs, cur = [], None
    for n, line in enumerate(raw[2:], 3):
        if line.startswith("---"):
            m = DOC.match(line)
            if not m:
                raise UnityYAMLError(f"{name} line {n}: a document header must look like '--- !u!<classID> &<fileID>'")
            cur = [m.group(1), m.group(2), n, []]
            docs.append(cur)
        elif line.strip():
            if cur is None:
                raise UnityYAMLError(f"{name} line {n}: text before the first document")
            stripped = line.lstrip(" ")
            cur[3].append((len(line) - len(stripped), stripped.rstrip(), n))
    out = []
    for cls, ident, n, lines in docs:
        if not lines or lines[0][0] != 0:
            raise UnityYAMLError(f"{name} line {n}: a document must start with its type name")
        top, i = parse_block(lines, 0, 0)
        if i != len(lines) or len(top) != 1:
            raise UnityYAMLError(f"{name} line {n}: a document must hold exactly one object")
        (kind, body), = top.items()
        out.append(Doc(cls, ident, kind, body if isinstance(body, dict) else {}, n))
    return out


def parse_meta(text):
    """A .meta file is plain YAML (no %TAG, no documents)."""
    lines = []
    for n, line in enumerate(text.split("\n"), 1):
        if line.strip():
            stripped = line.lstrip(" ")
            lines.append((len(line) - len(stripped), stripped.rstrip(), n))
    value, i = parse_block(lines, 0, 0)
    if i != len(lines):
        raise UnityYAMLError(f"line {lines[i][2]}: could not read past here")
    return value


def refs(value, path=""):
    """Every {fileID: ...} reference inside a value, as (path, dict)."""
    if isinstance(value, dict):
        if "fileID" in value:
            yield path, value
        else:
            for k, v in value.items():
                yield from refs(v, f"{path}.{k}" if path else k)
    elif isinstance(value, list):
        for k, v in enumerate(value):
            yield from refs(v, f"{path}[{k}]")
