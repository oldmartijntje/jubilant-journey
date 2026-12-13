"""The doorkeeper: a small JSON Schema (draft 2020-12) validator, standard library only.

It knows exactly the keywords the door is written with, and no others. A schema that
uses any other keyword is refused, loudly, before a single document is looked at: a
validator that quietly ignores what it doesn't understand would let anybody through.

Known keywords:
  annotations  $schema (root only), $comment, title, description, $defs
  applicators  properties, allOf, not, if / then / else, $ref ("#/$defs/<name>" only)
  assertions   type, required, dependentRequired, const, enum, pattern, minLength

Patterns are a careful subset of regular expressions on which Python and ECMA-262 (what
JSON Schema means by a regex) agree: no backslashes, no anchors, no dots, no (?...).
They are searched for anywhere in the string, as the spec says.

By Sir Bartholomew Wigglesworth III, Gallery CCXXI.
"""

import json
import re
from dataclasses import dataclass

DRAFT = "https://json-schema.org/draft/2020-12/schema"
ANNOTATIONS = {"$comment", "title", "description"}
SUBSCHEMA = {"not", "if", "then", "else"}            # a single schema
SUBSCHEMA_LIST = {"allOf"}                          # a list of schemas
SUBSCHEMA_MAP = {"properties", "$defs"}             # a map of name -> schema
ASSERTIONS = {"type", "required", "dependentRequired", "const", "enum", "pattern", "minLength", "$ref"}
KNOWN = ANNOTATIONS | SUBSCHEMA | SUBSCHEMA_LIST | SUBSCHEMA_MAP | ASSERTIONS | {"$schema"}
TYPES = {"object", "array", "string", "number", "integer", "boolean", "null"}
UNSAFE_REGEX = re.compile(r"[\\^$.]|\(\?")


class SchemaError(Exception):
    """The schema asked for something the doorkeeper doesn't know. It will not guess."""


@dataclass
class Error:
    path: tuple          # where in the document (keys)
    keyword: str         # the keyword that failed
    message: str         # what a validator would say
    title: str           # the stage direction (nearest title, with the line)
    line: str            # what the door says (nearest description)

    @property
    def pointer(self):
        return "".join("/" + str(p).replace("~", "~0").replace("/", "~1") for p in self.path)


def _where(spath):
    return "#" + "".join("/" + str(p) for p in spath)


def check_schema(schema):
    """Walk the whole schema; refuse anything unknown. Returns the schema."""
    if not isinstance(schema, dict):
        raise SchemaError("the root of the schema must be an object")
    if schema.get("$schema") != DRAFT:
        raise SchemaError(f"the doorkeeper only reads draft 2020-12 ($schema must be {DRAFT!r})")
    _check(schema, (), schema)
    return schema


def _check(node, spath, root):
    if isinstance(node, bool):
        return
    if not isinstance(node, dict):
        raise SchemaError(f"{_where(spath)}: a schema must be an object or a boolean")
    for key, value in node.items():
        here = spath + (key,)
        if key not in KNOWN:
            raise SchemaError(f"{_where(here)}: UNKNOWN KEYWORD {key!r}. The doorkeeper does not know it, "
                              "and will not pretend to.")
        if key == "$schema" and spath:
            raise SchemaError(f"{_where(here)}: $schema belongs at the root only")
        if key in ANNOTATIONS and not isinstance(value, str):
            raise SchemaError(f"{_where(here)}: must be a string")
        if key in SUBSCHEMA:
            _check(value, here, root)
        elif key in SUBSCHEMA_LIST:
            if not isinstance(value, list) or not value:
                raise SchemaError(f"{_where(here)}: must be a non-empty list of schemas")
            for i, sub in enumerate(value):
                _check(sub, here + (i,), root)
        elif key in SUBSCHEMA_MAP:
            if not isinstance(value, dict):
                raise SchemaError(f"{_where(here)}: must be an object of schemas")
            for name, sub in value.items():
                _check(sub, here + (name,), root)
        elif key == "$ref":
            _resolve(value, root, here)
        elif key == "type":
            if not isinstance(value, str) or value not in TYPES:
                raise SchemaError(f"{_where(here)}: the doorkeeper takes one type, by name, not {value!r}")
        elif key == "required":
            if not isinstance(value, list) or not all(isinstance(v, str) for v in value) or len(set(value)) != len(value):
                raise SchemaError(f"{_where(here)}: must be a list of different strings")
        elif key == "dependentRequired":
            if not isinstance(value, dict) or not all(
                    isinstance(v, list) and all(isinstance(s, str) for s in v) for v in value.values()):
                raise SchemaError(f"{_where(here)}: must map names to lists of names")
        elif key == "enum":
            if not isinstance(value, list) or not value:
                raise SchemaError(f"{_where(here)}: must be a non-empty list")
        elif key == "minLength":
            if not isinstance(value, int) or isinstance(value, bool) or value < 0:
                raise SchemaError(f"{_where(here)}: must be a whole number, nought or more")
        elif key == "pattern":
            if not isinstance(value, str):
                raise SchemaError(f"{_where(here)}: must be a string")
            if UNSAFE_REGEX.search(value):
                raise SchemaError(f"{_where(here)}: the pattern {value!r} uses \\, ^, $, . or (?...), on which "
                                  "Python and ECMA-262 do not quite agree; the doorkeeper refuses it")
            re.compile(value)


def _resolve(ref, root, here=()):
    m = re.fullmatch(r"#/\$defs/([A-Za-z0-9_-]+)", ref) if isinstance(ref, str) else None
    if not m or m.group(1) not in root.get("$defs", {}):
        raise SchemaError(f"{_where(here)}: the doorkeeper only follows refs to #/$defs/<name> that exist, "
                          f"not {ref!r}")
    return root["$defs"][m.group(1)]


def _is_type(value, t):
    if t == "object":
        return isinstance(value, dict)
    if t == "array":
        return isinstance(value, list)
    if t == "string":
        return isinstance(value, str)
    if t == "boolean":
        return isinstance(value, bool)
    if t == "null":
        return value is None
    if isinstance(value, bool):
        return False
    if t == "number":
        return isinstance(value, (int, float))
    return isinstance(value, int) or (isinstance(value, float) and value.is_integer())   # integer


def json_equal(a, b):
    """JSON equality: true is not 1, 1 is 1.0, and objects don't care about key order."""
    if isinstance(a, bool) or isinstance(b, bool):
        return type(a) is type(b) and a == b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return a == b
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(json_equal(a[k], b[k]) for k in a)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(json_equal(x, y) for x, y in zip(a, b))
    return type(a) is type(b) and a == b


def validate(schema, instance):
    """Every error, in the order the schema is written. An empty list means the door opens."""
    check_schema(schema)
    return list(_validate(schema, instance, (), [], schema))


def is_valid(schema, instance):
    return not validate(schema, instance)


def _validate(node, inst, ipath, voices, root):
    if node is True:
        return
    if node is False:
        yield _error(ipath, "false", "nothing is allowed here", voices)
        return
    voices = voices + [node]
    for key, value in node.items():
        if key in ANNOTATIONS or key in ("$schema", "$defs", "then", "else"):
            continue
        if key == "$ref":
            yield from _validate(_resolve(value, root), inst, ipath, voices, root)
        elif key == "type":
            if not _is_type(inst, value):
                yield _error(ipath, key, f"{json.dumps(inst)} is not of type {value!r}", voices)
        elif key == "properties":
            if isinstance(inst, dict):
                for name, sub in value.items():
                    if name in inst:
                        yield from _validate(sub, inst[name], ipath + (name,), voices, root)
        elif key == "required":
            if isinstance(inst, dict):
                for name in value:
                    if name not in inst:
                        yield _error(ipath, key, f"{name!r} is a required property", voices)
        elif key == "dependentRequired":
            if isinstance(inst, dict):
                for name, needs in value.items():
                    if name in inst:
                        for need in needs:
                            if need not in inst:
                                yield _error(ipath, key, f"{need!r} is a dependency of {name!r}", voices)
        elif key == "const":
            if not json_equal(inst, value):
                yield _error(ipath, key, f"{json.dumps(value)} was expected", voices)
        elif key == "enum":
            if not any(json_equal(inst, v) for v in value):
                yield _error(ipath, key, f"{json.dumps(inst)} is not one of {json.dumps(value)}", voices)
        elif key == "pattern":
            if isinstance(inst, str) and not re.search(value, inst):
                yield _error(ipath, key, f"{json.dumps(inst)} does not match the pattern", voices)
        elif key == "minLength":
            if isinstance(inst, str) and len(inst) < value:
                yield _error(ipath, key, f"{json.dumps(inst)} is shorter than {value}", voices)
        elif key == "allOf":
            for sub in value:
                yield from _validate(sub, inst, ipath, voices, root)
        elif key == "not":
            if not any(True for _ in _validate(value, inst, ipath, voices, root)):
                yield _error(ipath, key, "matches the 'not' schema, and should not", voices)
        elif key == "if":
            ok = not any(True for _ in _validate(value, inst, ipath, voices, root))
            branch = node.get("then" if ok else "else")
            if branch is not None:
                yield from _validate(branch, inst, ipath, voices, root)
        else:   # check_schema has already refused it; this is belt and braces
            raise SchemaError(f"UNKNOWN KEYWORD {key!r}")


def _error(ipath, keyword, message, voices):
    """The door's line is the description nearest the keyword that failed; the title comes with it."""
    for node in reversed(voices):
        if isinstance(node, dict) and "description" in node:
            return Error(ipath, keyword, message, node.get("title", ""), node["description"])
    return Error(ipath, keyword, message, "", "")
