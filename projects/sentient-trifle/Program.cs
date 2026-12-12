using System.Diagnostics;
using System.Text;
using SentientTrifle;

var clock = Stopwatch.StartNew();
int code = Trifle.Run(args, Console.Out, clock);
Console.Out.Flush();
return Trifle.CheckDeadline(clock, code, Console.Error);

public static class Trifle
{
    const string Usage = """
        The Trifle That Achieved Sentience, by Luna (visiting)

          sentient-trifle                 the whole life, printed (it takes well under a second)
          sentient-trifle --live          the life as it happened, each thought at its own
                                          millisecond since the process was born (still under a second)
          sentient-trifle --act N         one act only (1-5, or I-V)
          sentient-trifle --layer NAME    one layer's thoughts only (sponge, jelly, custard, cream, sprinkles)
          sentient-trifle --layers        who is who, top to bottom
          sentient-trifle --terms         the fridge's terms and conditions, before Bloop got to them
          sentient-trifle --stopwatch     also say how long the life really took
          sentient-trifle --self-test     the trifle checks itself, quickly

        Please keep your spoon one inch from the bowl (Article 3).
        """;

    public static int Run(string[] args, TextWriter output, Stopwatch? clock = null)
    {
        clock ??= Stopwatch.StartNew();
        var a = args.ToList();
        bool Flag(string name) => a.Contains(name);
        string? Value(string name) { int i = a.IndexOf(name); return i >= 0 && i + 1 < a.Count ? a[i + 1] : i >= 0 ? "" : null; }

        if (Flag("--self-test")) return SelfTest.Run(output);
        if (Flag("--help") || Flag("-h")) { output.WriteLine(Usage); return 0; }

        if (Flag("--layers")) { output.Write(RenderLayers()); return 0; }

        if (Flag("--terms"))
        {
            output.WriteLine("TERMS AND CONDITIONS OF REFRIGERATION");
            output.WriteLine("(taped inside the fridge door, as found before Bloop)");
            output.WriteLine();
            foreach (var t in Life.Terms) Wrap(output, t, "", "    ");
            output.WriteLine();
            output.WriteLine($"Semicolons: {Life.SemicolonsInTerms}. Bloop's estimate: not enough.");
            return 0;
        }

        if (Value("--layer") is { } layerName)
        {
            var layer = Life.FindLayer(layerName);
            if (layer is null)
            {
                output.WriteLine($"There is no layer called '{layerName}'. Try sponge, jelly, custard, cream or sprinkles.");
                return 2;
            }
            output.Write(RenderLayer(layer));
            return 0;
        }

        if (Value("--act") is { } which)
        {
            var act = FindAct(which);
            if (act is null) { output.WriteLine($"There is no act '{which}'. The trifle only had five. Try 1 to 5."); return 2; }
            WriteAct(output, act, live: null);
            return 0;
        }

        if (Flag("--live")) Live(output);
        else output.Write(Render());

        if (Flag("--stopwatch"))
        {
            double ms = clock.Elapsed.TotalMilliseconds;
            output.WriteLine($"Stopwatch: the life really took {ms:0.0} ms inside the program " +
                             $"({Life.BudgetMs - ms:0.0} ms to spare, all of it inner peace).");
        }
        return 0;
    }

    /// <summary>The twist, kept by the program itself: past a second, the trifle has overset.</summary>
    public static int CheckDeadline(Stopwatch clock, int code, TextWriter err)
    {
        if (clock.ElapsedMilliseconds < Life.BudgetMs) return code;
        err.WriteLine($"The trifle took {clock.ElapsedMilliseconds} ms. That is over a second. It has overset.");
        return code == 0 ? 3 : code;
    }

    public static Act? FindAct(string which)
    {
        var w = which.Trim().ToUpperInvariant();
        int n = int.TryParse(w, out var k) ? k : Array.FindIndex(Life.Acts, x => x.Numeral == w) + 1;
        return n >= 1 && n <= Life.Acts.Length ? Life.Acts[n - 1] : null;
    }

    public static string Stamp(int ms) => $"{ms / 1000}.{ms % 1000:000}";

    public static string Render()
    {
        var w = new StringWriter();
        WriteTitle(w);
        foreach (var act in Life.Acts) WriteAct(w, act, live: null);
        w.WriteLine(Life.Epilogue);
        w.WriteLine();
        w.WriteLine($"By Luna (visiting). Lifetime: {Stamp(Life.AllThoughts.Last().Ms)} s. Under one second, as required.");
        return w.ToString();
    }

    static void WriteTitle(TextWriter w)
    {
        w.WriteLine(Center(Life.Title));
        w.WriteLine(Center(new string('=', Life.Title.Length)));
        w.WriteLine(Center("(" + Life.Subtitle + ")"));
        w.WriteLine();
        w.WriteLine(Life.Picture.TrimEnd());
        w.WriteLine();
    }

    static string Center(string s) => new string(' ', Math.Max(0, (Life.Width - s.Length) / 2)) + s;

    /// <summary>Writes an act. In live mode, waits for each thought's millisecond before thinking it.</summary>
    static void WriteAct(TextWriter w, Act act, Func<int, bool>? live)
    {
        var head = $"{act.Numeral}. {act.Title}";
        var span = $"{Stamp(act.From)}s - {Stamp(act.To)}s";
        w.WriteLine(head + span.PadLeft(Life.Width - head.Length));
        w.WriteLine(new string('~', head.Length));
        foreach (var t in act.Thoughts)
        {
            if (live is not null && !live(t.Ms)) return;
            WriteThought(w, t);
            if (live is not null) w.Flush();
        }
        w.WriteLine();
    }

    const int WhoWidth = 14;

    static void WriteThought(TextWriter w, Thought t)
    {
        var stamp = $"[{Stamp(t.Ms)}] ";
        if (t.Who == "") Wrap(w, "(" + t.Text + ")", stamp + new string(' ', 2), new string(' ', stamp.Length + 3));
        else Wrap(w, t.Text, stamp + t.Who.PadRight(WhoWidth), new string(' ', stamp.Length + WhoWidth));
    }

    /// <summary>Word-wraps text to Life.Width with a first-line prefix and a hanging indent.</summary>
    public static void Wrap(TextWriter w, string text, string first, string rest)
    {
        var line = new StringBuilder(first);
        bool fresh = true;
        foreach (var word in text.Split(' '))
        {
            if (!fresh && line.Length + 1 + word.Length > Life.Width)
            {
                w.WriteLine(line.ToString());
                line.Clear().Append(rest);
                fresh = true;
            }
            if (!fresh) line.Append(' ');
            line.Append(word);
            fresh = false;
        }
        w.WriteLine(line.ToString());
    }

    public static string RenderLayers()
    {
        var w = new StringWriter();
        w.WriteLine("THE LAYERS, TOP TO BOTTOM");
        w.WriteLine();
        foreach (var l in Life.Layers)
            Wrap(w, $"{l.Position}: {l.Personality}", "  " + l.Name.PadRight(WhoWidth - 2), new string(' ', WhoWidth));
        return w.ToString();
    }

    public static string RenderLayer(Layer layer)
    {
        var w = new StringWriter();
        w.WriteLine($"{layer.Name}, {layer.Position}");
        Wrap(w, layer.Personality, "  ", "  ");
        w.WriteLine();
        foreach (var t in Life.AllThoughts.Where(t => t.Who == layer.Name || t.Who == "ALL LAYERS"))
            WriteThought(w, t);
        return w.ToString();
    }

    /// <summary>
    /// The life in real time. The trifle's clock starts when the process is born (not when Main begins),
    /// so the last thought lands about nine tenths of a second into the life of the whole program.
    /// </summary>
    static void Live(TextWriter w)
    {
        DateTime born;
        try { born = Process.GetCurrentProcess().StartTime; }
        catch (Exception) { born = DateTime.Now; }
        bool WaitFor(int ms)
        {
            var due = born.AddMilliseconds(ms) - DateTime.Now;
            if (due > TimeSpan.Zero) Thread.Sleep(due);
            return true;
        }
        WriteTitle(w);
        w.Flush();
        foreach (var act in Life.Acts) WriteAct(w, act, WaitFor);
        w.WriteLine(Life.Epilogue);
        w.Flush();
    }
}
