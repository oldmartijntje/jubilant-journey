"""CI only: a second opinion from the real `jsonschema` package (see PACKAGES.md).

For every save in walkthrough/ and wrong-turns/, the doorkeeper and jsonschema's
Draft202012Validator must agree on the verdict and on every error: the same
[pointer, keyword] pairs, the same number of times. The schema must also pass the
2020-12 metaschema. Prints the verdicts (one "<file> <valid|invalid>" per line) to
verdicts.txt, which the workflow then hands to ajv for a third opinion.
"""

import json
import sys
from pathlib import Path

import jsonschema

HERE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HERE))
import doorkeeper  # noqa: E402


def pointer(path):
    return "".join("/" + str(p).replace("~", "~0").replace("/", "~1") for p in path)


def main():
    schema = json.loads((HERE / "door.schema.json").read_text(encoding="utf-8"))
    jsonschema.Draft202012Validator.check_schema(schema)
    real = jsonschema.Draft202012Validator(schema)
    saves = sorted(HERE.glob("walkthrough/*.json")) + sorted(HERE.glob("wrong-turns/*.json"))
    assert len(saves) >= 15, saves
    disagreements, verdicts = 0, []
    for save in saves:
        doc = json.loads(save.read_text(encoding="utf-8"))
        ours = sorted([e.pointer, e.keyword] for e in doorkeeper.validate(schema, doc))
        theirs = sorted([pointer(e.absolute_path), e.validator] for e in real.iter_errors(doc))
        name = save.relative_to(HERE).as_posix()
        verdict = "invalid" if ours else "valid"
        verdicts.append(f"{name} {verdict}")
        if ours == theirs and (not ours) == real.is_valid(doc):
            print(f"agree     {name}: {verdict}, {json.dumps(ours)}")
        else:
            disagreements += 1
            print(f"DISAGREE  {name}:\n  doorkeeper {json.dumps(ours)}\n  jsonschema {json.dumps(theirs)}")
    (HERE / "verdicts.txt").write_text("\n".join(verdicts) + "\n", encoding="utf-8")
    print(f"{len(saves)} saves, {disagreements} disagreements")
    return 1 if disagreements else 0


if __name__ == "__main__":
    sys.exit(main())
