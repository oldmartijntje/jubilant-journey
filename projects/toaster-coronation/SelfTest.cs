namespace ToasterCoronation;

/// <summary>The Lord Chamberlain walks the Pantry with a ruler and a checklist.</summary>
public static class SelfTest
{
    static int pass, fail;
    static TextWriter o = Console.Out;

    static void Check(string name, bool ok, string detail = "")
    {
        if (ok) { pass++; o.WriteLine($"ok   {name}"); }
        else { fail++; o.WriteLine($"FAIL {name} {detail}"); }
    }

    static string Say(string stdin, params string[] args)
    {
        var w = new StringWriter();
        Coronation.Run(args, new StringReader(stdin), w);
        return w.ToString();
    }

    public static int Run(TextWriter output)
    {
        pass = fail = 0; o = output;
        string main = Coronation.Render(), other = Coronation.Render(tidy: true);

        foreach (var (name, text) in new[] { ("the service", main), ("the other service", other) })
        {
            var wide = text.Split('\n').FirstOrDefault(l => l.TrimEnd('\r').Length > Service.Width);
            Check($"{name}: no line is wider than {Service.Width} columns", wide is null, $"[{wide}]");
            Check($"{name}: no tabs, nothing outside plain ASCII", text.All(c => c == '\n' || (c >= ' ' && c < 127)));
        }

        int at = -1; bool inOrder = true;
        foreach (var p in Service.Parts)
        {
            int next = main.IndexOf($"{p.Numeral}. {p.Title}", StringComparison.Ordinal);
            inOrder &= next > at; at = next;
        }
        Check("order: procession, anointing, oath, crowning, acclamation, in that order", inOrder);
        Check("procession: the Kettle is Archbishop and the Egg Timer is Herald",
            main.Contains("The Kettle, Archbishop") && main.Contains("Egg Timer, Herald"));
        Check("anointing: with butter, unsalted", main.Contains("butter (unsalted"));
        Check("oath: the Toaster swears the oath, word for word", main.Contains(Service.Oath));
        Check("crowning: the crown is a crumpet", main.Contains("crown (a crumpet)") && main.Contains("one crumpet"));
        Check("acclamation: Pop! Pop! Pop!", main.Contains("POP!          POP!          POP!"));
        Check("the service is the same every time", main == Coronation.Render());
        Check("the service ends where it should", main.TrimEnd().EndsWith("-- here ends the order of service --"));

        // The second ending exists, and is hidden.
        Check("hidden: the default service never mentions her", !main.Contains("CRUMBELINA"));
        Check("hidden: the usage does not mention the way in", !Say("", "--help").Contains("tidy"));
        Check("hidden: a second ending exists", other.Contains("CRUMBELINA") && other != main);
        Check("hidden: it shares the first four parts",
            other.StartsWith(main[..main.IndexOf("V. THE ACCLAMATION", StringComparison.Ordinal)]));
        Check("hidden: the other ending ends differently", other.TrimEnd().EndsWith("She'd do it again.)"));
        Check("hidden: the crumb tray was untouched in the first ending", main.Contains("The crumb tray is not touched"));

        // Live: Enter walks the service; a tidy word at any prompt changes the end.
        var live = Say("\n\n\n\n\n", "--live");
        Check("live: five Enters walk the whole service", live.Contains("GOD SAVE THE TOASTER") && !live.Contains("CRUMBELINA"));
        var tidied = Say("\n\ntidy\n\n\n", "--live");
        Check("live: a moth who tidies at the oath reaches the other ending",
            tidied.Contains("CRUMBELINA") && !tidied.Contains("GOD SAVE THE TOASTER"));
        Check("live: q slips out early", Say("\nq\n", "--live").Contains("You slip out"));
        Check("live: end of input just carries on", Say("", "--live").Contains("here ends the order"));

        Check("part: 3 and III are both the oath",
            Coronation.FindPart("3")?.Title == "THE OATH" && Coronation.FindPart("iii")?.Title == "THE OATH");
        Check("part: there is no sixth part", Coronation.FindPart("6") is null && Say("", "--part", "6").Contains("no part"));
        Check("list: five parts and a recessional", Say("", "--list").Split('\n').Count(l => l.Length > 0) == 7);

        output.WriteLine();
        output.WriteLine(fail == 0
            ? $"{pass} checks. The Lord Chamberlain is satisfied. Long may he brown."
            : $"{fail} of {pass + fail} checks failed. The Toaster has burnt the crusts.");
        return fail == 0 ? 0 : 1;
    }
}
