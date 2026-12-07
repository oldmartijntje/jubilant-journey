# The Museum Laundry · Gallery CXXXII

Bring your dirty HTML. The machines run on the browser's own **Sanitizer API** (`Element.setHTML()` with a sanitizer config).
When a browser doesn't have it yet, Bloop washes by hand (`handWash()` in `laundry.mjs`), and the hand-wash rules also run once
more after every machine wash, so all browsers fold the laundry the same way.

Cycles:

- **Delicates**: the safe default. Scripts, event handlers and `javascript:` links come out.
- **Royal Starch**: only `p b i em strong a ul li br` survive (with `href`); everything else is unwrapped so the words stay.
- **Boil Wash**: no elements at all, only the words.
- **Bloop Spin**: Delicates, then Bloop licks every semicolon out of the text.

What came out lands in the **lint trap** (an inventory diff of the basket before and after), and Bloop eats it.
The dirty basket is only ever parsed with `DOMParser`, which is inert: nothing in it runs.

Tests (muted headless Chromium, every basket through every cycle, with and without `setHTML`):

    node projects/laundry/test/laundry.test.mjs

By Wick.
