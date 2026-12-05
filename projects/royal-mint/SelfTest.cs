namespace RoyalMint;

/// <summary>The Royal Assay: every coin is weighed before it leaves the Mint.</summary>
public static class SelfTest
{
    static int pass, fail;

    static void Check(string name, bool ok, string detail = "")
    {
        if (ok) { pass++; Console.WriteLine($"ok   {name}"); }
        else { fail++; Console.WriteLine($"FAIL {name} {detail}"); }
    }

    static string Reference(int n)  // plain subtraction, by a less dignified hand
    {
        int[] v = { 1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1 };
        string[] s = { "M", "CM", "D", "CD", "C", "XC", "L", "XL", "X", "IX", "V", "IV", "I" };
        var r = "";
        for (int i = 0; i < v.Length; i++) while (n >= v[i]) { r += s[i]; n -= v[i]; }
        return r;
    }

    static string Strike(params string[] args)
    {
        var w = new StringWriter();
        Mint.Run(args, w);
        return w.ToString();
    }

    public static int Run(TextWriter output)
    {
        pass = fail = 0;

        var bad = Enumerable.Range(1, 3999).Where(n => Numerals.ToRoman(n) != Reference(n)).ToList();
        Check("numerals: tally-cast Romans agree with the reference for 1..3999", bad.Count == 0, $"first bad: {bad.FirstOrDefault()}");
        Check("numerals: MMXXVI", Numerals.ToRoman(2026) == "MMXXVI");
        bool refused = false;
        try { Numerals.ToRoman(0); } catch (ArgumentOutOfRangeException) { refused = true; }
        Check("numerals: the Romans had no zero", refused);

        foreach (var ev in Events.All)
        {
            var s = new Strike { Event = ev };
            var o = Coin.Obverse(s); var r = Coin.Reverse(s);
            Check($"coin {ev.Id}: both faces are {Coin.Height} rows and no wider than {Coin.Width}",
                o.Length == Coin.Height && r.Length == Coin.Height && o.Concat(r).All(l => l.Length <= Coin.Width));
            Check($"coin {ev.Id}: carries title, denomination, motto and year",
                string.Join("\n", r).Contains(ev.Denomination.Split(' ')[0])
                && string.Join("\n", o).Contains(Coin.Motto) && string.Join("\n", o).Contains("MMXXVI"));
        }

        var blank = Coin.Obverse(new Strike { Event = Events.All[0] });
        Check("rim: the coin is round (top row mirrors bottom row in width)",
            blank[0].Trim().Length == blank[^1].Trim().Length && blank[0].Trim().Length > 0);
        Check("rim: the milled edge is reeded", blank[1].Contains('|') && blank[Coin.R].Contains("- "));

        var mis = new Strike { Event = Events.All[0], Misprint = Coin.Misprints[0] };
        Check("misprint: the motto is misspelt on the obverse", string.Join("\n", Coin.Obverse(mis)).Contains("BISCUTIUM"));
        var mirrored = new Strike { Event = Events.All[0], Misprint = Coin.Misprints[^1] };
        Check("misprint: His Mothship can face the wrong way",
            string.Join("\n", Coin.Obverse(mirrored)).Contains("(o) >") && !string.Join("\n", Coin.Obverse(mirrored)).Contains("< (o)"));

        var bitten = string.Join("\n", Coin.Obverse(new Strike { Event = Events.All[0], BloopBiteAngle = 0 }));
        var whole = string.Join("\n", blank);
        Check("bloop: a bite leaves teeth marks", bitten.Contains('w') && !whole.Contains('w'));

        Check("wrap: long custom text is trimmed when the Mint runs out of metal",
            Coin.Wrap("THE GREAT AND TERRIBLE BISCUIT FAMINE OF THE WINTER SEASON", 21, 2) is var w && w.Count == 2 && w[1].EndsWith("..."));

        var a = Strike("--coin", "porch-light", "--seed", "7", "--no-ledger");
        Check("seed: the same seed strikes the same coin", a == Strike("--coin", "porch-light", "--seed", "7", "--no-ledger"));
        Check("cli: --misprint makes the Mint mortified", Strike("--coin", "soup-ban", "--misprint", "--seed", "1", "--no-ledger").Contains("mortified"));
        Check("cli: --bloop lets Bloop at it", Strike("--coin", "soup-ban", "--bloop", "--seed", "1", "--no-ledger").Contains("BLOOP HAS BITTEN"));
        Check("cli: --commemorate takes custom text", Strike("--commemorate", "Tea at four", "--denomination", "one teaspoon", "--no-ledger").Contains("ONE TEASPOON"));
        Check("cli: unknown events are declined", Strike("--coin", "gravy-ban", "--no-ledger").StartsWith("The Mint declines"));

        int rares = Enumerable.Range(0, 400).Count(i => Strike("--coin", "royal-abacus", "--seed", i.ToString(), "--no-ledger").Contains("MISPRINT"));
        Check($"misprints are rare ({rares} in 400 strikes)", rares > 0 && rares < 60);

        var tmp = Path.Combine(AppContext.BaseDirectory, $"royal-mint-test-{Environment.ProcessId}.txt");
        try
        {
            var ledger = new Ledger(tmp);
            ledger.Record(new Strike { Event = Events.All[1] });
            int? second = ledger.Record(new Strike { Event = Events.All[2], Misprint = Coin.Misprints[0] });
            Check("ledger: entries are numbered", second == 2);
            Check("ledger: shows Roman serials and flags rare coins", ledger.Show().Contains("No. II") && File.ReadAllText(tmp).Contains("MISPRINT"));
        }
        finally { File.Delete(tmp); }

        output.WriteLine($"\nThe Royal Assay: {pass} passed, {fail} failed.");
        return fail == 0 ? 0 : 1;
    }
}
