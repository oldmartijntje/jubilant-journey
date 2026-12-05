namespace RoyalMint;

/// <summary>
/// Roman numerals the Abacus way: no subtraction tables, only tally marks
/// melted down and re-cast, as befits a Mint.
/// </summary>
public static class Numerals
{
    static readonly (char One, char Five, char Ten)[] Ranks =
    {
        ('I', 'V', 'X'), ('X', 'L', 'C'), ('C', 'D', 'M'), ('M', '?', '?'),
    };

    public static string ToRoman(int n)
    {
        if (n < 1 || n > 3999)
            throw new ArgumentOutOfRangeException(nameof(n), "The Romans had no zero, and the Crown has no patience past MMMCMXCIX.");
        var digits = n.ToString();
        var result = new System.Text.StringBuilder();
        for (int i = 0; i < digits.Length; i++)
        {
            var (one, five, ten) = Ranks[digits.Length - 1 - i];
            string tally = new string(one, digits[i] - '0');                 // 7 -> IIIIIII
            tally = tally.Replace(new string(one, 5), five.ToString());      // IIIIIII -> VII
            tally = tally.Replace(five + new string(one, 4), $"{one}{ten}"); // VIIII -> IX
            tally = tally.Replace(new string(one, 4), $"{one}{five}");       // IIII -> IV
            result.Append(tally);
        }
        return result.ToString();
    }
}
