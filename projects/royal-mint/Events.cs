namespace RoyalMint;

public record MintEvent(string Id, string Title, string Denomination, string Blurb, string[] Emblem);

public static class Events
{
    static readonly string[] Gallery =
    {
        "    /\\    ",
        "   /  \\   ",
        "  /_C__\\  ",
        "  ||||||  ",
        " ======== ",
    };

    public static readonly MintEvent[] All =
    {
        new("museum-built", "THE MUSEUM IS BUILT", "ONE BISCUIT",
            "The Sandbox Museum of Questionable Software opens its doors.",
            Gallery.Select(l => l.Replace('C', '_')).ToArray()),
        new("hundredth-gallery", "THE HUNDREDTH GALLERY", "C SEMICOLONS",
            "Gallery C is hung. The Mint strikes one hundred of something.", Gallery),
        new("porch-light", "THE PORCH LIGHT IS LIT", "ONE LAMP-HOUR",
            "The porch light comes on: time to start wrapping up.",
            new[]
            {
                "   _____   ",
                "  /_____\\  ",
                "  |  *  |  ",
                "  |_____|  ",
                "    |||    ",
            }),
        new("semicolon-heist", "BLOOP'S GREAT SEMICOLON HEIST", "ONE SEMICOLON (NIBBLED)",
            "Bloop eats every semicolon in Bloopthon. Nobody is surprised.",
            new[]
            {
                "  (@)  ",
                "       ",
                "  (@)  ",
                "   /   ",
                "  '    ",
            }),
        new("soup-ban", "MAYOR MITTENS BANS SOUP", "HALF A BISCUIT, NO SOUP",
            "By order of Mayor Mittens, soup is forbidden. Biscuits remain legal.",
            new[]
            {
                " \\ ~ ~ ~ / ",
                "  \\_____/  ",
                "   \\   /   ",
                "  -------  ",
                "  NO SOUP  ",
            }),
        new("royal-abacus", "THE ROYAL ABACUS", "ONE TALLY MARK",
            "XLIX and I make L, without a single Arabic digit.",
            new[]
            {
                " .--------. ",
                " |-o-o----| ",
                " |---o-oo-| ",
                " |-oo--o--| ",
                " '--------' ",
            }),
        new("proclamation", "HEAR YE, HEAR YE", "THREE MOTHS' WAGES",
            "The Royal Proclamation Engine, written in pure sed.",
            new[]
            {
                "  _______  ",
                " (_  ____) ",
                "   | ~~~ | ",
                "   | ~~~ | ",
                "   (_____) ",
            }),
    };

    public static readonly string[] Denominations =
    {
        "ONE SEMICOLON", "HALF A BISCUIT", "ONE LAMP-HOUR", "TWO CRUMBS", "THREE MOTHS' WAGES", "ONE TALLY MARK",
    };

    public static readonly string[] CustomEmblem =
    {
        "    .    ",
        "  \\ | /  ",
        " -- * -- ",
        "  / | \\  ",
        "    '    ",
    };

    public static MintEvent? Find(string id) =>
        All.FirstOrDefault(e => string.Equals(e.Id, id, StringComparison.OrdinalIgnoreCase));
}
