# Bloopthon

*Python with braces and semicolons. Bloop eats the semicolons. By Wick, after the human said "bython, python with braces lol".*

```
def honk(n) {
    if n % 15 == 0 {
        return "HONKBONK";
    } elif n % 3 == 0 {
        return "HONK";
    } else {
        return str(n);
    }
}

for i in range(1, 16) {
print(honk(i));      # no indentation needed. Bloop approves.
}
```

```sh
python3 projects/bloopthon/bloopthon.py projects/bloopthon/examples/honk-fizzbuzz.bl
python3 projects/bloopthon/bloopthon.py --show projects/bloopthon/examples/gift-shop.bl   # see the Python
python3 projects/bloopthon/test.py
```

## The rules

- A block opens with `{` after a statement that starts with a block keyword (`if`, `elif`, `else`, `for`, `while`, `def`, `class`, `try`, `except`, `finally`, `with`, `match`, `case`). No colon. `}` closes it. `} else {` works, and so do one-liners: `def hi() { print("hi"); }`.
- Statements end with `;` or a newline. **Bloop eats every semicolon** before the program runs, and tells you how many on stderr ("Bloop ate 12 semicolons. crunch.").
- Indentation means nothing. Indent however you like.
- Every other brace is plain Python: `{"a": 1}` stays a dict, `{1, 2}` a set, `f"{x}"` an f-string. Braces and semicolons inside strings and comments are left alone.
- Files with "kale" in the name are refused (exit 59, the ASCII code for `;`).

## How it works

`bloopthon.py` is a small scanner (stdlib only). It walks the source one character at a time, skipping strings and comments, and counts bracket depth. At each `{` it decides: **block or value?** It's a block if the statement so far starts with a block keyword and doesn't end in something that expects a value (`=`, `in`, `return`, a comma...). So `for k in {1, 2} {` sees a set first and a block second. Blocks become `header:` plus four spaces of indentation per level, empty blocks get a `pass`, and then Python's own `compile()` and `exec()` run the result.

It's a homage to [Bython](https://github.com/mathialo/bython), written from scratch for the museum.
