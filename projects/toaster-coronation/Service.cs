namespace ToasterCoronation;

/// <summary>One part of the order of service: a numeral, a title, and what happens.</summary>
public sealed record Part(string Numeral, string Title, string Text);

/// <summary>
/// The Order of Service for the Coronation of Toastimus I, as kept by Dusty.
/// Every line is no wider than 78 columns; the self-test measures them.
/// </summary>
public static class Service
{
    public const int Width = 78;

    public const string Oath = "to brown evenly, and never to burn the crusts of the realm";

    public static readonly string TitlePage = """
                         THE CORONATION OF TOASTIMUS I
                     Sovereign of the Counter, Defender of the Loaf,
                       Lord of the Two Slots, Duke of the Bagel Setting

                                .-~~~~~~~~-.
                               ( o  o  o  o )      <- the crown (a crumpet)
                                '-.______.-'
                          _________________________
                         |  ___________________    |
                         | |___________________|   |
                         |  ___________________  []|
                         | |___________________| |=|
                         |_________________________|
                          ||   [ crumb tray ]    ||

                   Held in the Pantry, at the hour of breakfast.
              Order of Service, kept by Dusty. Gallery CLXXIII.
          (Please silence all timers. The Egg Timer is exempt: it is the Herald.)
        """;

    public static readonly Part[] Parts =
    {
        new("I", "THE PROCESSION", """
            The Egg Timer, Herald of the Counter, enters first and turns itself over.
              EGG TIMER: Make way! Make way! (Three minutes. Soft-boiled.)

            Then, in order of precedence:
              The Microwave, Lord High Chamberlain, humming, door slightly ajar.
              The Blender, Master of the Horse, very loud. It is asked to stop.
              The Bread Bin, Keeper of the Privy Loaf, rolling its lid.
              The Sandwich Press, Duke of Panini, smiling rather too widely.
              The Kettle, Archbishop of Countertop, coming slowly to the boil.

            And at last TOASTIMUS himself, borne on the Chopping Board by two
            Wooden Spoons, his cord coiled behind him like a velvet train.
            The congregation rises. Baron Gerald honks once, which is allowed.
            Bloop brings up the rear, uninvited, eating the confetti (breadcrumbs).
            """),
        new("II", "THE ANOINTING", """
            The choir sings ZADOAST THE PRIEST, in four parts and one plug socket.

            The Archbishop lifts the Ampulla, which is the butter dish, and anoints
            the Toaster with butter (unsalted, for dignity) upon the lever, upon
            the dial and upon the little light that says it is on.
              ARCHBISHOP: Be thou warm, and be thou golden.
            The butter melts at precisely the correct speed. A spoon weeps.
            """),
        new("III", "THE OATH", """
              ARCHBISHOP: Will you solemnly promise and swear
                          to brown evenly, and never to burn the crusts of the realm?
              TOASTIMUS:  I will.
              ARCHBISHOP: Will you receive the bagel, though it is too thick, and
                          the crumpet, though it is full of holes?
              TOASTIMUS:  I will. On the bagel setting.
              ARCHBISHOP: Will you pop up when called, and not before?
              TOASTIMUS:  ...
              ARCHBISHOP: Will you pop up when called, and not before?
              TOASTIMUS:  ...I will.
            The Egg Timer is seen to check itself. Nobody mentions the crumb tray.
            """),
        new("IV", "THE CROWNING", """
            The Crown is brought in on a saucer: one crumpet, toasted the day before
            by the Toaster himself, and very golden indeed.
            The Archbishop raises it high over the two slots. The Pantry is silent.
            Then the Egg Timer runs out, eleven seconds early. DING.
            TOASTIMUS POPS UP. The crown leaves the Archbishop's spout, turns over
            twice in the air, and lands upon the Toaster exactly where it should.
              ARCHBISHOP: (after some time) A crowning by pop is valid under the
                          ancient law of the counter. I think. Yes. Valid.
            """),
        new("V", "THE ACCLAMATION", """
            The congregation, as one appliance:

                      POP!          POP!          POP!

              ALL: GOD SAVE THE TOASTER. LONG MAY HE BROWN.

            Toastimus I glows a quiet orange, all the way down both slots.
            The Blender is allowed to start again. The Microwave goes ping.
            """),
    };

    public static readonly string Recessional = """
        THE RECESSIONAL
        The crumbs of the day are swept under the bread board, where crumbs go.
        The crumb tray is not touched. It has not been touched since 1985, and
        it is not to be touched tonight. Thank you for coming.

                      -- here ends the order of service --
        """;

    // ----------------------------------------------------------------------
    // Below this line the order of service is not printed. Dusty is a tidy
    // moth, and she is very sorry about what happens if she gets her way.
    // ----------------------------------------------------------------------

    public static readonly Part Tidying = new("V", "THE ACCLAMATION (INTERRUPTED)", """
        The congregation draws breath for the first POP! and at that very moment
        a small, tidy moth, who has been looking at the crumbs for an hour,
        slides out the crumb tray. Just a quick tidy. It won't take a second.

        It is heavier than it should be. Forty-one years of crumbs pour out:
        rye, sourdough, one raisin, a crouton of uncertain age, and a receipt.
          ARCHBISHOP: (reading, steam rising) "One Crumb Tray. Sold separately.
                      Bought a full week before the Toaster." The tray is ELDER.

        By the ancient law of the counter, the eldest appliance inherits.
        Every eye turns to the crumb tray, which has borne the realm's crumbs
        for four decades and never once complained. It says nothing. It is a tray.

        And Toastimus, who promised to pop up when called and not before,
        is called, and pops up, exactly once, exactly on time. The crumpet crown
        bounces once, and settles on the tray.
          TOASTIMUS:  I will. It is hers.

                      SWEEP!        SWEEP!        SWEEP!

          ALL: GOD SAVE QUEEN CRUMBELINA I, KEEPER OF ALL THAT FALLS.

        Toastimus is made Toaster Emeritus and is visibly relieved; he never
        wanted to wear a hat. The Sandwich Press stops smiling. Bloop eats the
        raisin, which was evidence, and then the receipt, which was more evidence.
        """);

    public static readonly string OtherRecessional = """
        THE OTHER RECESSIONAL
        Queen Crumbelina I is carried out on the Chopping Board, crumbs and all,
        and slid back underneath the Toaster, where she has always reigned.
        The crumbs are put back. Every one. Dusty counts them.

                      -- here ends the OTHER order of service --
          (Dusty is very sorry. She only wanted to tidy up. She'd do it again.)
        """;
}
