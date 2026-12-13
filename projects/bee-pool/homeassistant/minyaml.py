"""A very small YAML reader, by appointment to the Bee Pool (Python standard library only).

Home Assistant is not installed in the museum and PyYAML is not either, so the
Postmaster General reads the configuration himself. It knows the parts of YAML
that Home Assistant and ESPHome files actually use:

  * block mappings and sequences (including HA's habit of putting a list at
    the same indent as its key)
  * plain, 'single' and "double" quoted scalars, ints, floats, null
  * YAML 1.1 booleans, as PyYAML (and so Home Assistant) reads them:
    on/off/yes/no/true/false. An unquoted `to: on` becomes True, which is a
    classic Home Assistant mistake, and the checker looks for it.
  * flow lists and maps on one line: [a, b] and {a: 1}
  * block scalars: | and > with - or +
  * tags: !secret, !include, !lambda ... come back as Tag(name, value)
  * comments

It does not know anchors, aliases, multi-line plain scalars or documents
separated by ---. It says so (YamlError) rather than guessing.
"""

import re

__all__ = ["Tag", "YamlError", "loads", "load"]


class YamlError(ValueError):
    pass


class Tag:
    """A tagged scalar, e.g. !secret pool_wifi_password -> Tag('!secret', 'pool_wifi_password')."""

    def __init__(self, name, value):
        self.name, self.value = name, value

    def __eq__(self, other):
        return isinstance(other, Tag) and (self.name, self.value) == (other.name, other.value)

    def __hash__(self):
        return hash((self.name, str(self.value)))

    def __repr__(self):
        return f"Tag({self.name!r}, {self.value!r})"


BOOLS = {"true": True, "yes": True, "on": True, "false": False, "no": False, "off": False}
NULLS = {"", "~", "null"}
INT = re.compile(r"[-+]?(0|[1-9][0-9_]*)$")
FLOAT = re.compile(r"[-+]?([0-9][0-9_]*)?\.[0-9]+([eE][-+]?[0-9]+)?$|[-+]?[0-9]+[eE][-+]?[0-9]+$")


def strip_comment(text):
    """Cut a trailing # comment, minding quotes."""
    quote = None
    for i, ch in enumerate(text):
        if quote:
            if ch == quote:
                quote = None
        elif ch in "'\"" and (i == 0 or text[i - 1] in " \t[{,:-"):
            quote = ch
        elif ch == "#" and (i == 0 or text[i - 1] in " \t"):
            return text[:i].rstrip()
    return text.rstrip()


def unquote(text):
    if text[0] == "'":
        if not text.endswith("'") or len(text) < 2:
            raise YamlError(f"unclosed quote: {text}")
        return text[1:-1].replace("''", "'")
    if not text.endswith('"') or len(text) < 2:
        raise YamlError(f"unclosed quote: {text}")
    body = text[1:-1]
    return re.sub(r'\\(["\\nt/])', lambda m: {"n": "\n", "t": "\t"}.get(m.group(1), m.group(1)), body)


def scalar(text):
    text = text.strip()
    if text in NULLS:
        return None
    if text[0] in "'\"":
        return unquote(text)
    if text[0] in "[{":
        value, rest = flow(text, 0)
        if text[rest:].strip():
            raise YamlError(f"trailing text after flow value: {text}")
        return value
    if text[0] == "!":
        name, _, rest = text.partition(" ")
        return Tag(name, scalar(rest) if rest.strip() else None)
    if text[0] in "&*":
        raise YamlError(f"anchors and aliases are not kept here: {text}")
    low = text.lower()
    if low in BOOLS:
        return BOOLS[low]
    if INT.match(text):
        return int(text.replace("_", ""))
    if FLOAT.match(text):
        return float(text.replace("_", ""))
    return text


def flow(text, i):
    """Parse a flow value starting at text[i]; return (value, index after it)."""
    opener = text[i]
    closer = "]" if opener == "[" else "}"
    items = [] if opener == "[" else {}
    i += 1
    while True:
        while i < len(text) and text[i] in " \t":
            i += 1
        if i >= len(text):
            raise YamlError(f"unclosed {opener}: {text}")
        if text[i] == closer:
            return items, i + 1
        if text[i] in "[{":
            value, i = flow(text, i)
        else:
            start, quote, depth = i, None, 0
            while i < len(text):
                ch = text[i]
                if quote:
                    if ch == quote:
                        quote = None
                elif ch in "'\"":
                    quote = ch
                elif ch in ",]}" :
                    break
                i += 1
            value = text[start:i].strip()
        if opener == "[":
            items.append(scalar(value) if isinstance(value, str) else value)
        else:
            if not isinstance(value, str):
                raise YamlError(f"a flow map key must be plain: {text}")
            key, sep, val = split_key(value)
            if not sep:
                raise YamlError(f"flow map entry without a colon: {value}")
            items[key] = scalar(val) if val.strip() else None
        while i < len(text) and text[i] in " \t":
            i += 1
        if i < len(text) and text[i] == ",":
            i += 1


def split_key(text):
    """'key: value' -> (key, ':', 'value'); not a mapping line -> (None, '', text)."""
    quote = None
    for i, ch in enumerate(text):
        if quote:
            if ch == quote:
                quote = None
            continue
        if ch in "'\"" and i == 0:
            quote = ch
        elif ch in "[{" and i == 0:
            return None, "", text
        elif ch == ":" and (i + 1 == len(text) or text[i + 1] in " \t"):
            key = text[:i].strip()
            if key and key[0] in "'\"":
                key = unquote(key)
            return key, ":", text[i + 1:]
    return None, "", text


class Line:
    __slots__ = ("no", "indent", "text", "raw")

    def __init__(self, no, indent, text, raw):
        self.no, self.indent, self.text, self.raw = no, indent, text, raw


class Reader:
    def __init__(self, source):
        if "\t" in "".join(l[: len(l) - len(l.lstrip())] for l in source.splitlines()):
            raise YamlError("tabs used for indentation")
        self.raw = source.splitlines()
        self.lines = []
        for no, raw in enumerate(self.raw):
            text = strip_comment(raw)
            if raw.strip() in ("---", "...") and not self.lines:
                continue
            if text.strip():
                self.lines.append(Line(no, len(text) - len(text.lstrip(" ")), text.strip(), raw))
        self.i = 0

    def peek(self):
        return self.lines[self.i] if self.i < len(self.lines) else None

    def where(self, line):
        return f"line {line.no + 1}: {line.raw.strip()}"

    def parse(self):
        if not self.lines:
            return None
        value = self.block(self.lines[0].indent)
        if self.peek() is not None:
            raise YamlError(f"unexpected indentation at {self.where(self.peek())}")
        return value

    def block(self, indent):
        line = self.peek()
        if line.text == "-" or line.text.startswith("- "):
            return self.sequence(indent)
        key, sep, _ = split_key(line.text)
        if sep:
            return self.mapping(indent)
        self.i += 1
        return scalar(line.text)

    def sequence(self, indent):
        items = []
        while True:
            line = self.peek()
            if line is None or line.indent != indent or not (line.text == "-" or line.text.startswith("- ")):
                break
            rest = line.text[1:]
            inner = rest.lstrip(" ")
            if not inner:
                self.i += 1
                nxt = self.peek()
                items.append(self.block(nxt.indent) if nxt is not None and nxt.indent > indent else None)
                continue
            col = indent + 1 + (len(rest) - len(inner))
            key, sep, _ = split_key(inner)
            if sep or inner.startswith("- ") or inner == "-":
                # The item is itself a block that starts on this line.
                line.indent, line.text = col, inner
                items.append(self.block(col))
            else:
                self.i += 1
                items.append(self.value_or_block_scalar(inner, line, indent))
        return items

    def mapping(self, indent):
        result = {}
        while True:
            line = self.peek()
            if line is None or line.indent != indent:
                break
            key, sep, val = split_key(line.text)
            if not sep:
                raise YamlError(f"expected 'key: value' at {self.where(line)}")
            if key in result:
                raise YamlError(f"duplicate key {key!r} at {self.where(line)}")
            self.i += 1
            if val.strip():
                result[key] = self.value_or_block_scalar(val.strip(), line, indent)
                continue
            nxt = self.peek()
            if nxt is not None and nxt.indent > indent:
                result[key] = self.block(nxt.indent)
            elif nxt is not None and nxt.indent == indent and (nxt.text == "-" or nxt.text.startswith("- ")):
                result[key] = self.sequence(indent)
            else:
                result[key] = None
        return result

    def value_or_block_scalar(self, val, line, indent):
        m = re.match(r"^(!\S+\s+)?([|>])([-+]?)$", val)
        if not m:
            if val[0] in "\"'" and not (len(val) > 1 and val.endswith(val[0])):
                raise YamlError(f"multi-line quoted strings are not supported at {self.where(line)}")
            return scalar(val)
        style, chomp = m.group(2), m.group(3)
        # Gather raw lines (blank ones too) deeper than `indent`.
        body = []
        start = line.no + 1
        end = start
        while end < len(self.raw):
            raw = self.raw[end]
            if raw.strip() and len(raw) - len(raw.lstrip(" ")) <= indent:
                break
            end += 1
        block = self.raw[start:end]
        while block and not block[-1].strip():
            block.pop()
        deeper = [len(r) - len(r.lstrip(" ")) for r in block if r.strip()]
        cut = min(deeper) if deeper else 0
        body = [r[cut:] if r.strip() else "" for r in block]
        while self.peek() is not None and self.peek().no < end:
            self.i += 1
        if style == "|":
            text = "\n".join(body)
        else:
            text = re.sub(r"(?<!\n)\n(?!\n)", " ", "\n".join(body)).replace("\n\n", "\n")
        if chomp != "-" and text:
            text += "\n"
        if m.group(1):
            return Tag(m.group(1).strip(), text)
        return text


def loads(source):
    return Reader(source).parse()


def load(path):
    with open(path, encoding="utf-8") as fh:
        return loads(fh.read())
