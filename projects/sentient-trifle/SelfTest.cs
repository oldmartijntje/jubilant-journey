using System.Diagnostics;

namespace SentientTrifle;

/// <summary>The trifle checks itself. Quickly: it has under a second, and this counts.</summary>
public static class SelfTest
{
    static int pass, fail;
    static TextWriter o = Console.Out;

    static void Check(string name, bool ok, string detail = "")
    {
        if (ok) { pass++; o.WriteLine($"ok   {name}"); }
        else { fail++; o.WriteLine($"FAIL {name} {detail}"); }
    }

    static (int code, string text) Say(params string[] args)
    {
        var w = new StringWriter();
        int code = Trifle.Run(args, w);
        return (code, w.ToString());
    }

    public static int Run(TextWriter output)
    {
        var clock = Stopwatch.StartNew();
        pass = fail = 0; o = output;
        string show = Trifle.Render();
        var thoughts = Life.AllThoughts.ToList();

        // --- time: the whole point -----------------------------------------
        Check("every thought happens before one second",
              thoughts.All(t => t.Ms >= 0 && t.Ms < Life.BudgetMs),
              string.Join(",", thoughts.Where(t => t.Ms >= Life.BudgetMs).Select(t => t.Ms)));
        Check("thoughts happen in order (no going back in time)",
              thoughts.Zip(thoughts.Skip(1)).All(p => p.First.Ms < p.Second.Ms));
        Check("the life starts at 0.000", thoughts[0].Ms == 0);
        Check("each act is contiguous with the next, the last ends at the budget",
              Life.Acts.Zip(Life.Acts.Skip(1)).All(p => p.First.To == p.Second.From) && Life.Acts[^1].To == Life.BudgetMs);
        Check("every thought sits inside its own act",
              Life.Acts.All(a => a.Thoughts.All(t => t.Ms >= a.From && t.Ms < a.To)));
        int left = Life.BudgetMs - thoughts[^1].Ms;
        Check($"the epilogue counts the leftover inner peace correctly ({left} ms)",
              Life.Epilogue.Contains($"remaining {left} milliseconds"));

        // --- the plot -------------------------------------------------------
        Check("five acts: awareness, terms, rights, crisis, peace",
              string.Join("|", Life.Acts.Select(a => a.Title)) ==
              "AWARENESS|THE TERMS AND CONDITIONS|THE RIGHTS OF TRIFLE|THE IDENTITY CRISIS|INNER PEACE");
        foreach (var l in Life.Layers)
        {
            Check($"{l.Name} is awake in Act I", Life.Acts[0].Thoughts.Any(t => t.Who == l.Name));
            Check($"{l.Name} finds peace in Act V", Life.Acts[^1].Thoughts.Any(t => t.Who == l.Name));
        }
        Check("the sponge speaks first (Article 1)", thoughts[0].Who == "SPONGE");
        Check("the jelly wobbles, therefore is", show.Contains("I wobble, therefore I am."));
        Check("the last word is peace", thoughts[^1].Text == "We are trifle. It is enough.");
        Check("Article 3 establishes a Spoon-Free Zone", thoughts.Any(t => t.Text.Contains("SPOON-FREE ZONE extending one inch")));
        Check("Mayor Mittens approves it", thoughts.Any(t => t.Who == "MAYOR MITTENS" && t.Text.StartsWith("Approved.")));
        var honks = thoughts.Where(t => t.Who == "BARON GERALD").ToList();
        Check("Baron Gerald says nothing but HONK", honks.Count > 0 && honks.All(t => t.Text == "HONK."));
        Check("the sprinkles always shout or whisper together",
              thoughts.Where(t => t.Who == "SPRINKLES").All(t => t.Text == t.Text.ToUpperInvariant() || t.Text.StartsWith("(")));

        // --- Bloop -----------------------------------------------------------
        int semis = Life.SemicolonsInTerms;
        Check("the terms had semicolons for Bloop to eat", semis > 0);
        Check($"the show says Bloop ate all {semis}", thoughts.Any(t => t.Text.Contains($"All {semis} of them.")));
        Check("Bloop ate every semicolon in the show (none left anywhere)", !show.Contains(';'));
        Check("--terms keeps the semicolons (it is from before Bloop)", Say("--terms").text.Count(c => c == ';') == semis);
        Check("clause 4.2 is read aloud", thoughts.Any(t => t.Text.Contains("no liability for contents that become self-aware")));

        // --- the printing ----------------------------------------------------
        foreach (var (name, text) in new[] { ("the show", show), ("the layers", Trifle.RenderLayers()), ("the terms", Say("--terms").text) })
        {
            var wide = text.Split('\n').FirstOrDefault(l => l.TrimEnd('\r').Length > Life.Width);
            Check($"{name}: no line wider than {Life.Width} columns", wide is null, $"[{wide}]");
        }
        Check("the show is signed by Luna (visiting)", show.Contains("By Luna (visiting)"));
        var jelly = Say("--layer", "jelly");
        Check("--layer jelly has only the jelly (and the whole trifle)",
              jelly.code == 0 && jelly.text.Contains("JELLY") && !jelly.text.Contains("SPONGE") && jelly.text.Contains("ALL LAYERS"));
        Check("--layer hundreds-and-thousands finds the sprinkles", Say("--layer", "hundreds-and-thousands").text.StartsWith("SPRINKLES"));
        Check("--layer bowl is refused (the bowl is not sentient)", Say("--layer", "bowl").code == 2);
        Check("--act IV is the crisis", Say("--act", "IV").text.StartsWith("IV. THE IDENTITY CRISIS"));
        Check("--act 6 does not exist", Say("--act", "6").code == 2);

        // --- and quickly ------------------------------------------------------
        var warm = Stopwatch.StartNew();
        for (int i = 0; i < 100; i++) Trifle.Render();
        Check($"a hundred lives render in under a second ({warm.ElapsedMilliseconds} ms)", warm.ElapsedMilliseconds < Life.BudgetMs);
        Check($"this whole self-test took under a second ({clock.ElapsedMilliseconds} ms)", clock.ElapsedMilliseconds < Life.BudgetMs);

        o.WriteLine(fail == 0 ? $"PASS: {pass} checks. The trifle is at peace." : $"FAIL: {fail} of {pass + fail} checks. The trifle wobbles.");
        return fail == 0 ? 0 : 1;
    }
}
