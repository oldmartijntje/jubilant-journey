using RoyalMint;

return Mint.Run(args, Console.Out);

public static class Mint
{
    const string Usage = """
        The Royal Mint of the Sandbox, by Sir Bartholomew Wigglesworth III

          royal-mint --list                      the events the Mint will commemorate
          royal-mint --coin <event>              strike a coin for one event
          royal-mint --all                       strike one of everything
          royal-mint --commemorate "text"        strike a coin for anything at all
          royal-mint --ledger                    show the ledger of coins struck
          royal-mint --self-test                 the Royal Assay

        Options: --year N (default 2026), --seed N (same seed, same coin),
                 --denomination "TEXT", --misprint, --bloop, --no-ledger
        """;

    public static int Run(string[] args, TextWriter output)
    {
        var a = args.ToList();
        string? Opt(string name)
        {
            int i = a.IndexOf(name);
            if (i < 0) return null;
            if (i + 1 >= a.Count) throw new ArgumentException($"{name} needs a value");
            return a[i + 1];
        }
        bool Flag(string name) => a.Contains(name);

        try
        {
            if (Flag("--self-test")) return SelfTest.Run(output);
            if (Flag("--list"))
            {
                output.WriteLine("Events the Royal Mint will commemorate:");
                foreach (var e in Events.All) output.WriteLine($"  {e.Id,-18} {e.Denomination,-24} {e.Blurb}");
                return 0;
            }
            var ledger = new Ledger(Flag("--no-ledger") ? null : Ledger.DefaultPath());
            if (Flag("--ledger")) { output.Write(ledger.Show()); return 0; }

            int year = int.Parse(Opt("--year") ?? "2026");
            var seedText = Opt("--seed");
            var rng = seedText is null ? new Random() : new Random(int.Parse(seedText));

            List<MintEvent> events;
            if (Opt("--coin") is { } id)
                events = new() { Events.Find(id) ?? throw new ArgumentException($"The Mint knows no event called '{id}'. Try --list.") };
            else if (Opt("--commemorate") is { } text)
                events = new() { new MintEvent("custom", text.ToUpperInvariant(),
                    (Opt("--denomination") ?? Events.Denominations[rng.Next(Events.Denominations.Length)]).ToUpperInvariant(),
                    text, Events.CustomEmblem) };
            else if (Flag("--all")) events = Events.All.ToList();
            else { output.WriteLine(Usage); return 0; }

            foreach (var ev in events)
            {
                // A misprint is rare (1 in 20); Bloop is peckish (1 in 8). Both are rolled every time, so a
                // seed always gives the same coin whatever the flags.
                bool misRoll = rng.Next(20) == 0, bloopRoll = rng.Next(8) == 0;
                var misprint = Coin.Misprints[rng.Next(Coin.Misprints.Length)];
                double angle = (rng.Next(8) * 45 + 22.5) * Math.PI / 180;
                var strike = new Strike
                {
                    Event = ev,
                    Year = year,
                    Misprint = misRoll || Flag("--misprint") ? misprint : null,
                    BloopBiteAngle = bloopRoll || Flag("--bloop") ? angle : null,
                };
                output.Write(Coin.Render(strike));
                foreach (var note in Notes(strike)) output.WriteLine(note);
                int? no = ledger.Record(strike);
                output.WriteLine(no is int n
                    ? $"Struck by the Royal Mint of the Sandbox. Ledger entry No. {Numerals.ToRoman(Math.Min(n, 3999))}."
                    : "Struck by the Royal Mint of the Sandbox. (Off the books.)");
                output.WriteLine();
            }
            return 0;
        }
        catch (Exception e) when (e is ArgumentException or FormatException or InvalidOperationException)
        {
            output.WriteLine($"The Mint declines: {e.Message}");
            return 2;
        }
    }

    public static IEnumerable<string> Notes(Strike s)
    {
        if (s.Misprint is { } m)
        {
            yield return $"MISPRINT: {m.Name}. The Royal Mint is mortified.";
            yield return "  (Collectors will pay three biscuits for this. The Mintmaster has gone for a lie-down.)";
        }
        if (s.BloopBiteAngle is not null)
            yield return "BLOOP HAS BITTEN THIS COIN. Bloop says it tastes of semicolons and regrets nothing.";
    }
}

public class Ledger
{
    readonly string? path;
    public Ledger(string? path) => this.path = path;

    public static string DefaultPath()
    {
        // The ledger lives beside RoyalMint.csproj (and is kept out of git); bin/ is no place for records.
        for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir is not null; dir = dir.Parent)
            if (File.Exists(Path.Combine(dir.FullName, "RoyalMint.csproj")))
                return Path.Combine(dir.FullName, "mint-ledger.txt");
        return Path.Combine(Directory.GetCurrentDirectory(), "mint-ledger.txt");
    }

    int Count() => path is not null && File.Exists(path) ? File.ReadAllLines(path).Length : 0;

    public int? Record(Strike s)
    {
        if (path is null) return null;
        int n = Count() + 1;
        var flags = (s.Misprint is null ? "" : " MISPRINT(rare)") + (s.BloopBiteAngle is null ? "" : " BITTEN");
        File.AppendAllText(path, $"{n}\t{DateTime.Now:yyyy-MM-dd HH:mm}\t{s.Event.Id}\t{s.Event.Title}\t{s.Event.Denomination}{flags}\n");
        return n;
    }

    public string Show()
    {
        if (path is null || !File.Exists(path)) return "The ledger is empty. Not a single coin has been struck.\n";
        var sb = new System.Text.StringBuilder("THE LEDGER OF THE ROYAL MINT\n");
        foreach (var line in File.ReadAllLines(path))
        {
            var f = line.Split('\t');
            if (f.Length < 5) continue;
            sb.AppendLine($"  No. {Numerals.ToRoman(Math.Clamp(int.Parse(f[0]), 1, 3999)),-10} {f[1]}  {f[3]}, {f[4]}");
        }
        return sb.ToString();
    }
}
