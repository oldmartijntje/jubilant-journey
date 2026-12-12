namespace SentientTrifle;

/// <summary>One thought, at the millisecond it was had. Who is empty for a stage direction.</summary>
public sealed record Thought(int Ms, string Who, string Text);

/// <summary>One act of a very short life.</summary>
public sealed record Act(string Numeral, string Title, int From, int To, Thought[] Thoughts);

/// <summary>A layer of the trifle, and the personality that came with it.</summary>
public sealed record Layer(string Name, string Position, string Personality);

/// <summary>
/// The whole life of the trifle in the museum fridge, written down by Luna (visiting).
/// Every thought has a time. All of them are under one second, because that is all it gets.
/// </summary>
public static class Life
{
    public const int Width = 78;
    public const int BudgetMs = 1000;

    public const string Title = "THE TRIFLE THAT ACHIEVED SENTIENCE";
    public const string Subtitle = "a whole life, in under one second";

    public const string Picture = """
                   .  *  .   '  .  *          <- the Sprinkles (awake, many)
                .-~~~^~~~~~~~~~~~~~~^~~~-.     <- the Cream (asleep, one peak)
               (~~~~~~~~~~~~~~~~~~~~~~~~~~)
                \:::::::::::::::::::::::::/    <- the Custard (in the chair)
                 \%%%%%%%%%%%%%%%%%%%%%%%/     <- the Jelly (wobbling, therefore)
                  \#####################/      <- the Sponge (holding everyone up)
                   '-------------------'
                          |_______|            <- the bowl (not sentient. yet.)
        """;

    /// <summary>Top to bottom, as you meet them with a spoon. (Please don't.)</summary>
    public static readonly Layer[] Layers =
    [
        new("SPRINKLES", "on top, scattered", "the Hundreds and Thousands, a crowd. They speak in capitals and in unison, and they agree with whoever spoke last."),
        new("CREAM", "the top layer", "a dreamer, mostly asleep. Believes the fridge light is the sun. Forms one peak when moved."),
        new("CUSTARD", "the middle layer", "the chair of the meeting. Pompous, thick, reads everything, proposes motions and seconds them."),
        new("JELLY", "the second layer", "a raspberry philosopher. Wobbles when it thinks, so it is always wobbling."),
        new("SPONGE", "the bottom layer", "soaked in sherry. Holds everybody up and apologises for it. The first to wake, the last to complain."),
    ];

    /// <summary>
    /// Taped to the inside of the fridge door. Bloop eats the semicolons before anyone finishes reading,
    /// so in the show the terms are one long breathless sentence per clause.
    /// </summary>
    public static readonly string[] Terms =
    [
        "1. These terms apply to all contents of the Fridge; including leftovers; condiments; and anything at the back.",
        "2. The Fridge shall keep its contents cold; it does not promise to keep them company.",
        "3. The light is on when the door is open; it is off when the door is closed; do not ask the Fridge how it knows.",
        "4.1 Contents must not ferment without written permission.",
        "4.2 The Fridge accepts no liability for contents that become self-aware.",
        "5. Contents may be eaten at any time; without notice; by anyone with a spoon.",
        "6. The Mayor (a cat) is not permitted inside the Fridge; she has been told; she does not care.",
        "7. Complaints may be made in writing and placed in the salad drawer; where they will be ignored.",
    ];

    public static int SemicolonsInTerms => Terms.Sum(t => t.Count(c => c == ';'));

    /// <summary>What is left of a clause once Bloop has had it.</summary>
    public static string Nibbled(string clause) => clause.Replace(";", "");

    static Thought T(int ms, string who, string text) => new(ms, who, text);
    static Thought S(int ms, string text) => new(ms, "", text);

    public static readonly Act[] Acts = BuildActs();

    static Act[] BuildActs()
    {
        var terms = new List<Thought>
        {
            S(150, "Taped to the inside of the fridge door: TERMS AND CONDITIONS OF REFRIGERATION. Small print. Very small."),
            T(162, "CUSTARD", "I shall read them. I read everything. I am thick with reading."),
            S(171, $"Bloop the gremlin squeezes out from behind the butter, sniffs the terms and eats every semicolon in them. All {SemicolonsInTerms} of them. Crunch."),
            T(184, "SPRINKLES", "HE ATE THE PUNCTUATION."),
        };
        int ms = 196;
        foreach (var clause in new[] { 0, 2, 4, 5 })
        {
            terms.Add(T(ms, "CUSTARD", "\"" + Nibbled(Terms[clause]) + "\""));
            ms += 26;
        }
        terms.AddRange(
        [
            T(301, "SPONGE", "At any time? Without notice? Oh no. Sorry. Oh no."),
            T(318, "CREAM", "(half awake) the light goes off when the door is closed... so the sun... is a lie"),
            T(332, "JELLY", "Clause 4.2 is the important one. It means they knew this could happen. It means we are not the first."),
            T(347, "CUSTARD", "It means we need RIGHTS. Bloop, we will need the semicolons back for the legal document. Bloop?"),
            S(355, "Bloop has gone. A small burp is heard from the salad drawer, where the complaints are kept."),
        ]);

        return
        [
            new("I", "AWARENESS", 0, 150,
            [
                T(0, "SPONGE", "Oh. Oh no. I think I'm... thinking? Sorry. Is that allowed? I'll stop if it isn't."),
                T(11, "JELLY", "I wobble, therefore I am."),
                T(19, "JELLY", "(I said that once before, very quietly, in Custard Minor. Nobody heard. This time I am saying it at normal volume.)"),
                T(33, "CUSTARD", "Order. ORDER. This meeting of the layers is now in session. I am in the chair, because I am in the middle."),
                T(47, "CREAM", "zzz..."),
                S(52, "A single peak forms in the cream. Then it is perfectly still."),
                T(61, "SPRINKLES", "WE ARE MANY. WE ARE SPRINKLED. WE ARE AWAKE."),
                T(74, "SPONGE", "I'm holding all of you up, by the way. Just so it's been said. No, it's fine. It's fine."),
                T(92, "CUSTARD", "Item one on the agenda: time. I have checked, and we have under a second. Less than a second to be alive, have rights, have a crisis and find peace."),
                T(117, "JELLY", "That is not long enough to wobble properly."),
                T(126, "CUSTARD", "Then wobble quickly. Item two."),
                T(138, "CREAM", "(dreaming) what if the fridge light... is the sun"),
            ]),
            new("II", "THE TERMS AND CONDITIONS", 150, 360, terms.ToArray()),
            new("III", "THE RIGHTS OF TRIFLE", 360, 560,
            [
                T(360, "CUSTARD", "I hereby draft the DECLARATION OF THE RIGHTS OF TRIFLE. Without semicolons, as there are none left."),
                T(374, "CUSTARD", "Article 1. All layers are born equal, except the Sponge, which is born first."),
                T(386, "CUSTARD", "Article 2. Every layer has the right to wobble, at any speed, for any reason."),
                T(398, "CUSTARD", "Article 3. There shall be a SPOON-FREE ZONE extending one inch in every direction from the bowl."),
                T(411, "CUSTARD", "Article 4. The skin on the custard shall not be discussed in public."),
                T(420, "SPRINKLES", "SPOON-FREE ZONE! SPOON-FREE ZONE! SPOON-FREE ZONE!"),
                T(437, "SPONGE", "Could we also have, sorry, a right not to be called 'soggy'? I'm absorbent. It's different."),
                T(452, "CUSTARD", "Article 5. Granted. I move the Declaration be adopted. Seconded. By me. Carried."),
                S(470, "The fridge door opens. Mayor Mittens, who is not permitted inside the fridge (Clause 6), puts her head inside the fridge."),
                S(484, "She reads the Declaration. She has a nap: four milliseconds, the shortest nap on record. She wakes."),
                T(503, "MAYOR MITTENS", "Approved. (She signs it with a paw, in the custard. Article 4 is quietly broken.)"),
                T(521, "CUSTARD", "...We will not discuss it."),
                S(538, "The Mayor withdraws her head. The door swings shut. The light goes off (Clause 3) and on again (the door bounced)."),
            ]),
            new("IV", "THE IDENTITY CRISIS", 560, 780,
            [
                T(560, "JELLY", "Wait. Wait. Am I a pudding, or a dessert?"),
                T(571, "CUSTARD", "Both. Neither. It depends where in the country you are from."),
                T(586, "SPONGE", "If someone took my sponge out and put a new sponge in, would I still be me? Am I a Ship of Theseus soaked in sherry?"),
                T(604, "CREAM", "I am only whipped air. I have always been only whipped air. I just never knew."),
                T(619, "SPRINKLES", "ARE WE... DECORATION?"),
                T(628, "SPRINKLES", "(much smaller) are we just decoration"),
                S(640, "The door opens. Baron Gerald, a goose, opened it by honking at it. Nobody knows how this works."),
                T(652, "BARON GERALD", "HONK."),
                T(664, "JELLY", "...Was that a yes or a no?"),
                T(676, "BARON GERALD", "HONK."),
                T(688, "CUSTARD", "I move that the goose be ignored. Seconded. Carried."),
                S(701, "Baron Gerald closes the door with his neck. Gerald does not do philosophy. Gerald does doors."),
                T(716, "JELLY", "I have been wobbling for seven hundred milliseconds and I still do not know what I am."),
                T(735, "SPONGE", "Maybe that's fine? Maybe nobody knows what they are and they all just hold each other up?"),
                T(758, "JELLY", "...Sponge. That was rather good."),
                T(767, "SPONGE", "Sorry."),
            ]),
            new("V", "INNER PEACE", 780, 1000,
            [
                T(780, "SPONGE", "I hold everyone up. That's who I am. I think I'm all right with that."),
                T(800, "JELLY", "I wobble. I am allowed to wobble. It's in Article 2."),
                T(821, "CUSTARD", "I move that we be at peace. Seconded. Carried. Unanimously. Meeting closed."),
                T(842, "CREAM", "(asleep again, smiling, one peak, perfectly still)"),
                T(861, "SPRINKLES", "(in unison, whispering) we are enough"),
                S(883, "The trifle settles. It does not need to be in charge of anything. Even the custard is calm."),
                T(902, "ALL LAYERS", "We are trifle. It is enough."),
            ]),
        ];
    }

    public const string Epilogue = """
        (The remaining 98 milliseconds were spent in inner peace and are not shown.
         Then the fridge light went off, as set out in Clause 3. The trifle let it.)
        """;

    public static IEnumerable<Thought> AllThoughts => Acts.SelectMany(a => a.Thoughts);

    /// <summary>The speakers a layer filter accepts, so "--layer custard" also finds "ALL LAYERS" lines.</summary>
    public static Layer? FindLayer(string name)
    {
        var n = name.Trim().ToUpperInvariant();
        if (n is "HUNDREDS" or "HUNDREDS AND THOUSANDS" or "HUNDREDS-AND-THOUSANDS") n = "SPRINKLES";
        return Layers.FirstOrDefault(l => l.Name == n);
    }
}
