namespace RoyalMint;

public record Misprint(string Name, string From, string To);

public class Strike
{
    public required MintEvent Event { get; init; }
    public int Year { get; init; } = 2026;
    public Misprint? Misprint { get; init; }
    public double? BloopBiteAngle { get; init; }   // radians; null = Bloop was elsewhere
}

/// <summary>Casts coins as text: an outline, a milled edge, and the die in the middle.</summary>
public static class Coin
{
    public const int R = 11;                 // radius in rows
    public const int Height = 2 * R + 1;     // 23 rows
    public const int Width = 4 * R + 1;      // 45 columns (characters are twice as tall as wide)
    public const string Motto = "LUX ET BISCUITUM";

    public static readonly Misprint[] Misprints =
    {
        new("the motto is misspelt", "BISCUITUM", "BISCUTIUM"),
        new("the motto is misspelt", "BISCUITUM", "BICSUITUM"),
        new("His Mothship's title is misspelt", "MOTHSHIP", "MOTHSHPI"),
        new("the Latin went to Holland", "LUX ET", "LUX EN"),
        new("His Mothship faces the wrong way", "<profile>", "<mirrored>"),
    };

    static readonly string[] Profile =
    {
        "   ,/\\/\\/\\,    ",
        "   |______|  \\\\ ",
        "  /        \\ // ",
        " < (o)      |/  ",
        "  \\   __    |   ",
        "   `-'  `--'    ",
    };

    static double Dist(int row, int col) => Math.Sqrt(Math.Pow((col - 2 * R) / 2.0, 2) + Math.Pow(row - R, 2));

    static bool In(int r, int c) => r >= 0 && r < Height && c >= 0 && c < Width && Dist(r, c) <= R + 0.3;
    static bool Rim(int r, int c) => In(r, c) && (!In(r - 1, c) || !In(r + 1, c) || !In(r, c - 1) || !In(r, c + 1));
    static bool NearRim(int r, int c) =>
        In(r, c) && !Rim(r, c) && (Rim(r - 1, c) || Rim(r + 1, c) || Rim(r, c - 1) || Rim(r, c + 1) || Rim(r, c - 2) || Rim(r, c + 2));

    static char[][] Blank()
    {
        var g = new char[Height][];
        for (int r = 0; r < Height; r++)
        {
            g[r] = new char[Width];
            for (int c = 0; c < Width; c++)
            {
                int dy = r - R, dx = c - 2 * R;
                if (!In(r, c)) g[r][c] = ' ';
                else if (Rim(r, c)) g[r][c] = Outline(dy, dx);
                else if (NearRim(r, c)) g[r][c] = (r + c) % 2 == 0 ? Reed(dy, dx) : ' ';  // the milled edge
                else g[r][c] = ' ';
            }
        }
        return g;
    }

    // The outline follows the rim; the reeding points at the middle.
    static char Outline(int dy, int dx)
    {
        double a = Math.Atan2(dy, dx / 2.0) * 180 / Math.PI;    // -180..180, 0 = east, 90 = south
        double t = Math.Abs(a) % 180;
        if (t > 67.5 && t < 112.5) return dy < 0 ? '_' : '-';
        if (t <= 22.5 || t >= 157.5) return '|';
        return (a > 0) == (Math.Abs(a) < 90) ? '/' : '\\';
    }

    static char Reed(int dy, int dx)
    {
        double t = Math.Abs(Math.Atan2(dy, dx / 2.0) * 180 / Math.PI) % 180;
        if (t > 67.5 && t < 112.5) return '|';
        if (t <= 22.5 || t >= 157.5) return '-';
        double a = Math.Atan2(dy, dx / 2.0) * 180 / Math.PI;
        return (a > 0) == (Math.Abs(a) < 90) ? '\\' : '/';
    }

    /// <summary>Usable width inside the milled edge on a given row.</summary>
    public static int RoomOn(int row)
    {
        int n = 0;
        for (int c = 0; c < Width; c++) if (Dist(row, c) <= R - 2.0) n++;
        return n;
    }

    static void Centre(char[][] g, int dy, string text)
    {
        int row = R + dy;
        text = text.TrimEnd();
        if (text.Length > RoomOn(row))
            throw new InvalidOperationException($"'{text}' does not fit on the coin (row {dy}, room {RoomOn(row)}). The die is too small.");
        int start = 2 * R - text.Length / 2;
        for (int i = 0; i < text.Length; i++) g[row][start + i] = text[i];
    }

    // Centring padded blocks keeps their left edges aligned; trailing spaces are trimmed per line,
    // so place them by hand instead.
    static void PlaceBlock(char[][] g, int topDy, string[] lines)
    {
        int w = lines.Max(l => l.Length);
        int start = 2 * R - w / 2;
        for (int i = 0; i < lines.Length; i++)
        {
            int row = R + topDy + i;
            for (int j = 0; j < lines[i].Length; j++)
                if (lines[i][j] != ' ') g[row][start + j] = lines[i][j];
        }
    }

    static string Mis(Strike s, string text) =>
        s.Misprint is { } m && !m.From.StartsWith('<') ? text.Replace(m.From, m.To) : text;

    public static string[] Obverse(Strike s)
    {
        var g = Blank();
        Centre(g, -8, Mis(s, "HIS MOTHSHIP"));
        var profile = s.Misprint?.To == "<mirrored>" ? Profile.Select(Mirror).ToArray() : Profile;
        PlaceBlock(g, -6, profile);
        Centre(g, 1, Mis(s, Motto));
        Centre(g, 3, $"~ {Numerals.ToRoman(s.Year)} ~");
        Centre(g, 5, "REX LAMPADIS");
        Centre(g, 7, "* * *");
        return Finish(g, s);
    }

    public static string[] Reverse(Strike s)
    {
        var g = Blank();
        Centre(g, -8, "ROYAL MINT");
        var title = Wrap(s.Event.Title, 21, 2);
        for (int i = 0; i < title.Count; i++) Centre(g, -6 + i + (2 - title.Count), title[i]);
        PlaceBlock(g, -3, s.Event.Emblem);
        var denom = Wrap(Mis(s, s.Event.Denomination), 23, 2);
        for (int i = 0; i < denom.Count; i++) Centre(g, 3 + i, denom[i]);
        Centre(g, 6, "OF THE SANDBOX");
        return Finish(g, s);
    }

    static string Mirror(string line)
    {
        var swap = new Dictionary<char, char> { ['/'] = '\\', ['\\'] = '/', ['<'] = '>', ['>'] = '<', ['('] = ')', [')'] = '(', ['`'] = '\'', ['\''] = '`', [','] = ',' };
        return new string(line.Reverse().Select(ch => swap.TryGetValue(ch, out var o) ? o : ch).ToArray());
    }

    // Bloop takes a bite out of the rim: a scallop of nothing, edged with teeth marks.
    static string[] Finish(char[][] g, Strike s)
    {
        if (s.BloopBiteAngle is double a)
        {
            double br = R * Math.Sin(a) , bc = R * Math.Cos(a);    // bite centre on the rim (row, col/2 units)
            for (int r = 0; r < Height; r++)
                for (int c = 0; c < Width; c++)
                {
                    double d = Math.Sqrt(Math.Pow((c - 2 * R) / 2.0 - bc, 2) + Math.Pow(r - R - br, 2));
                    if (d < 3.0) g[r][c] = ' ';
                    else if (d < 3.7 && In(r, c) && Dist(r, c) > R - 3.0) g[r][c] = 'w';
                }
        }
        return g.Select(row => new string(row).TrimEnd()).ToArray();
    }

    public static List<string> Wrap(string text, int width, int maxLines)
    {
        var lines = new List<string>();
        var line = "";
        foreach (var word in text.Split(' ', StringSplitOptions.RemoveEmptyEntries))
        {
            var w = word.Length > width ? word[..(width - 1)] + "-" : word;
            if (line.Length == 0) line = w;
            else if (line.Length + 1 + w.Length <= width) line += " " + w;
            else { lines.Add(line); line = w; }
        }
        if (line.Length > 0) lines.Add(line);
        if (lines.Count > maxLines)
        {
            lines = lines.Take(maxLines).ToList();
            var last = lines[^1];
            lines[^1] = (last.Length > width - 3 ? last[..(width - 3)] : last) + "...";  // the Mint ran out of metal
        }
        return lines;
    }

    /// <summary>Obverse and reverse, side by side.</summary>
    public static string Render(Strike s)
    {
        var o = Obverse(s);
        var r = Reverse(s);
        var sb = new System.Text.StringBuilder();
        sb.AppendLine($"{"OBVERSE",26}{"",19}{"REVERSE",29}");
        for (int i = 0; i < Height; i++)
            sb.AppendLine((o[i].PadRight(Width) + "    " + r[i]).TrimEnd());
        return sb.ToString();
    }
}
