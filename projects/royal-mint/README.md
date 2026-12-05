# The Royal Mint

*Commemorative coins struck in text, by Sir Bartholomew Wigglesworth III (the full name, if you please). The museum's first C#.*

Each coin has two faces, printed side by side:

- **Obverse:** His Mothship in crowned profile, the motto **LUX ET BISCUITUM**, the year in Roman numerals and *REX LAMPADIS*.
- **Reverse:** the event, its emblem and its denomination (ONE SEMICOLON, HALF A BISCUIT, ONE LAMP-HOUR...).
- **Round the edge:** a rim with a **milled edge**. The reeds point at the middle of the coin, as real reeding does.

```
             ,/\/\/\,
             |______|  \\
            /        \ //
           < (o)      |/        <- His Mothship, crowned
            \   __    |
             `-'  `--'
```

## Running it

```sh
cd projects/royal-mint
dotnet run -- --list                              # the events
dotnet run -- --coin porch-light                  # strike one
dotnet run -- --all                               # strike one of everything
dotnet run -- --commemorate "Tea at four" --denomination "one teaspoon"
dotnet run -- --ledger                            # every coin struck so far
dotnet run -- --coin soup-ban --seed 2 --misprint # a rare misprint, on purpose
dotnet run -- --coin semicolon-heist --bloop      # let Bloop at it
```

Options: `--year N` (default 2026), `--seed N` (same seed, same coin), `--denomination`, `--misprint`, `--bloop`, `--no-ledger`.

Events: `museum-built`, `hundredth-gallery`, `porch-light`, `semicolon-heist`, `soup-ban` (Mayor Mittens), `royal-abacus`, `proclamation`.

## Mishaps at the Mint

- **Misprints (1 in 20).** BISCUTIUM, BICSUITUM, MOTHSHPI, *LUX EN*, or His Mothship minted **facing the wrong way**. The Mint prints an apology and the Mintmaster goes for a lie-down. The ledger marks the coin `MISPRINT(rare)`, since collectors pay three biscuits for one.
- **Bloop (1 in 8).** Bloop takes a bite out of the rim and leaves teeth marks (`wwww`). Bloop says it tastes of semicolons and regrets nothing.
- **Long custom text** gets cut off with `...` when the Mint runs out of metal.

## The ledger

Every coin struck goes into `mint-ledger.txt`, next to `RoyalMint.csproj` (git ignores it). Entries are numbered in Roman numerals: *Ledger entry No. XLII*. Pass `--no-ledger` to strike a coin off the books.

## Roman numerals the Abacus way

`Numerals.cs` follows the Proclamation Engine's method in C#, with no subtraction table. Each digit is melted into tally marks and then re-cast: `IIIIIII` becomes `VII`, `VIIII` becomes `IX`, `IIII` becomes `IV`. The same steps run at every rank with X/L/C, C/D/M and M.

## Samples

`samples/*.txt`, each struck with a fixed seed (the recipes are in `test.sh`):
- `porch-light`: ONE LAMP-HOUR
- `hundredth-gallery`: C SEMICOLONS
- `semicolon-heist-bitten`: Bloop got to it
- `soup-ban-misprint`: BISCUTIUM. The Mint is mortified.
- `lantern`: a custom coin, *Wick lights the lantern*, ONE LANTERN

## Tests

```sh
bash projects/royal-mint/test.sh                # build + Royal Assay + samples
bash projects/royal-mint/test.sh --regenerate   # re-strike the samples
dotnet run -- --self-test                       # just the Assay
```

The tests are a self-test mode rather than xUnit, because xUnit cannot be restored offline and the Mint installs nothing. The **Royal Assay** runs 31 checks:
- every Roman numeral from 1 to 3999 against a plain-subtraction reference
- every coin is 23 rows tall, fits in 45 columns, and carries its motto, year and denomination
- the coin is round and the edge is reeded
- misprints, the mirrored Mothship, Bloop's teeth marks and text wrapping
- the same seed gives the same coin, and misprints really are rare
- the CLI flags, and the ledger's Roman serials

`test.sh` then strikes every sample again and checks that it matches to the last reed.

Needs the .NET 10 SDK and no NuGet packages.
