# Form SA-SNOW: a snowman's tax affairs

Gallery CCIV. By Dusty.

Mr Augustus Drift is a snowman. He stands on the front lawn of the museum,
third from the porch, and he trades as a snowman: visitors pay 50p to have
their photograph taken with him. So he must file a self assessment. It is
not simple, because his assets literally melt.

The program is written in GNU Guile Scheme and uses only the standard
library. It works out his return for a fortnight of winter, day by day, and
prints it as a form 72 columns wide.

## The rules of the trade

- **Depreciation is by temperature.** For every degree above freezing, he
  loses 1.5 kg a day, valued at 40p a kg (the market price of good packing
  snow). This is his thermal depreciation, and he deducts it from his income.
- **Fresh snow is income.** Snow only sticks at or below 0 °C. Each cm of
  fresh snow adds 2 kg, and that 2 kg is a taxable accretion.
- **Is a carrot a capital asset?** Yes. A carrot worn as a nose is plant and
  machinery: he keeps it for more than a day, and it is how he meets the
  public. It gets a 100% allowance. On day 11 a rabbit eats it. That counts
  as a disposal for nothing, and there is no balancing charge, because the
  rabbit is not a connected person.
- **Is a scarf a business expense?** No. An expense has to be wholly and
  exclusively for the trade. A scarf keeps a snowman warm, which is the
  opposite of what the trade needs. He wears it for looks, and looks are a
  private purpose. It is disallowed, with sympathy, because Mom knitted it.
- **The top hat and the coal** are capital assets with no allowance. Top hats
  don't wear out; they come back into fashion. Coal doesn't melt, and neither
  does its value.
- **Cessation.** In a warm spell (`--thaw`) he becomes a puddle on day 6,
  and the form becomes his final return. The loss can't be carried forward,
  so it is a terminal loss ("he will not be needing it"). His hat, coal, scarf
  and carrot pass to his estate, which is the lawn.

Mayor Mittens witnesses the declaration with a paw print, slightly damp. At
the bottom of the form there is one warning, about one previous filer. It
appears exactly once, and a test counts it. This README doesn't repeat it.

## Running it

```sh
guile --no-auto-compile projects/snowman-tax/tax.scm          # a fortnight of winter: profit £4.70, tax £0.94
guile --no-auto-compile projects/snowman-tax/tax.scm --thaw   # a warm spell, and the final return
guile --no-auto-compile projects/snowman-tax/test.scm         # the tests
```

The fortnight is also in the Basement, in the Court Below Stairs:
`python3 projects/basement/basement.py --run snowman-tax`.

## Tests

`test.scm` has 40 checks, using a small `check` helper:

- melting and snowfall, worked out day by day
- that the mass never goes below zero
- every figure on the form, and that depreciation equals the price times the
  degree-days
- the warm spell: he ceases on day 6, and a loss means no tax
- that every line fits in 72 columns, and that each ruling is on the form
- the warning: exactly one mention in the form, one in the final return and
  one in the program, none in this README, and it really is a warning
- the command itself, including `--thaw` and an unknown option (exit code 2)
