using ToasterCoronation;

return Coronation.Run(args, Console.In, Console.Out);

public static class Coronation
{
    const string Usage = """
        The Coronation of Toastimus I: an order of service, kept by Dusty

          toaster-coronation                 the whole service, printed
          toaster-coronation --live          the service one part at a time (Enter)
          toaster-coronation --part N        one part only (1-5, or I-V)
          toaster-coronation --list          the order of service, contents only
          toaster-coronation --self-test     the Lord Chamberlain checks everything

        Please do not touch the crumb tray.
        """;

    public static int Run(string[] args, TextReader input, TextWriter output)
    {
        var a = args.ToList();
        bool Flag(string name) => a.Contains(name);

        if (Flag("--self-test")) return SelfTest.Run(output);
        if (Flag("--help") || Flag("-h")) { output.WriteLine(Usage); return 0; }

        // Not in the usage. Dusty would rather you didn't.
        bool tidy = Flag("--tidy-up");

        if (Flag("--list"))
        {
            output.WriteLine("THE ORDER OF SERVICE");
            foreach (var p in Service.Parts) output.WriteLine($"  {p.Numeral,-4} {p.Title}");
            output.WriteLine("       THE RECESSIONAL");
            return 0;
        }

        int i = a.IndexOf("--part");
        if (i >= 0)
        {
            var which = i + 1 < a.Count ? a[i + 1] : "";
            var part = FindPart(which, tidy);
            if (part is null)
            {
                output.WriteLine($"There is no part '{which}' in the order of service. Try 1 to 5.");
                return 2;
            }
            WritePart(output, part);
            return 0;
        }

        if (Flag("--live")) return Live(input, output, tidy);

        output.Write(Render(tidy));
        return 0;
    }

    public static Part? FindPart(string which, bool tidy = false)
    {
        var w = which.Trim().ToUpperInvariant();
        int n = int.TryParse(w, out var k) ? k : Array.FindIndex(Service.Parts, p => p.Numeral == w) + 1;
        if (n < 1 || n > Service.Parts.Length) return null;
        return n == Service.Parts.Length && tidy ? Service.Tidying : Service.Parts[n - 1];
    }

    static void WritePart(TextWriter output, Part p)
    {
        var heading = $"{p.Numeral}. {p.Title}";
        output.WriteLine(heading);
        output.WriteLine(new string('~', heading.Length));
        output.WriteLine(p.Text);
        output.WriteLine();
    }

    /// <summary>The whole service, as one string. With tidy, the other ending.</summary>
    public static string Render(bool tidy = false)
    {
        var w = new StringWriter();
        w.WriteLine(Service.TitlePage);
        w.WriteLine();
        for (int n = 0; n < Service.Parts.Length; n++)
            WritePart(w, n == Service.Parts.Length - 1 && tidy ? Service.Tidying : Service.Parts[n]);
        w.WriteLine(tidy ? Service.OtherRecessional : Service.Recessional);
        return w.ToString();
    }

    /// <summary>Is this line from the congregation a moth reaching for the crumb tray?</summary>
    public static bool Tidies(string? line) =>
        line is not null && (line.Contains("tidy", StringComparison.OrdinalIgnoreCase)
                             || line.Contains("tray", StringComparison.OrdinalIgnoreCase));

    static int Live(TextReader input, TextWriter output, bool tidy)
    {
        output.WriteLine(Service.TitlePage);
        for (int n = 0; n < Service.Parts.Length; n++)
        {
            output.Write("        [Enter for the next part of the service, q to slip out] ");
            output.Flush();
            var line = input.ReadLine();
            output.WriteLine();
            if (line is not null && line.Trim().Equals("q", StringComparison.OrdinalIgnoreCase))
            {
                output.WriteLine("You slip out of the Pantry. Toastimus is crowned without you. Probably.");
                return 0;
            }
            if (!tidy && Tidies(line))
            {
                tidy = true;
                output.WriteLine("        (A small moth near the back looks at the crumbs. And looks.)");
                output.WriteLine();
            }
            WritePart(output, n == Service.Parts.Length - 1 && tidy ? Service.Tidying : Service.Parts[n]);
        }
        output.WriteLine(tidy ? Service.OtherRecessional : Service.Recessional);
        return 0;
    }
}
