"""The postbag: every letter, stamp and photo in the pen-pal correspondence.

The museum's Shy Lighthouse (Gallery CLIX, the one at the end of the car
park) writes to Agnes, the Cape Clamour Light, 612 miles away and not shy at
all. These are the letters, as the filesystem serves them: the path is where
the letter lives, the postmark becomes its mtime, and its length is the story
(short shy notes, long bold replies, until the very end).

ASCII only, so every terminal and every Basement room can read it.
"""

import textwrap
from dataclasses import dataclass
from datetime import datetime, timezone

SHY = "the lighthouse at the end of the car park"
AGNES = "Agnes, Cape Clamour Light"
ARCHIVE = "the filesystem"


@dataclass(frozen=True)
class Item:
    path: str               # where it lives in the tree, '/'-separated
    postmark: str           # "YYYY-MM-DD HH:MM", UTC: becomes the file's mtime
    who: str                # SHY, AGNES or ARCHIVE
    text: str | None        # None: it will not open (and the source does not have it either)
    claimed_size: int = 0   # for the letter that will not open: how long it says it is
    kind: str = "letter"    # letter, stamp, photo, note

    @property
    def readable(self):
        return self.text is not None

    @property
    def data(self):
        return self.text.encode("ascii") if self.text is not None else b""

    @property
    def size(self):
        return len(self.data) if self.readable else self.claimed_size

    @property
    def mtime(self):
        return int(datetime.strptime(self.postmark, "%Y-%m-%d %H:%M")
                   .replace(tzinfo=timezone.utc).timestamp())


def _t(s):
    return textwrap.dedent(s).lstrip("\n")


ITEMS = (
    Item("0-READ-ME-FIRST.txt", "2026-12-16 18:00", ARCHIVE, _t("""
        This is somebody's post. Please be gentle with it.

        Two lighthouses have been writing to each other since October
        2025. One lives at the end of a museum car park and is 9 metres
        tall. The other lives on a rock in the North Atlantic and is 61
        metres tall, and wants you to know it.

        Every letter is a file. The folders are the seasons. The date on
        each file is its postmark, and its size is how much its writer
        had to say. Try ls -l before you read anything: the sizes tell
        the story on their own, very nearly.

        Everything here is read-only. If you try to write on it, the
        filesystem will refuse, and it is sorry about that, but it is
        somebody's post.

        One letter will not open. Sorry. It is not ready to be read.

        -- the filesystem
        """), kind="note"),

    # --- Autumn 2025 -----------------------------------------------------
    Item("1-autumn-2025/01-dear-lighthouse.txt", "2025-10-14 05:52", SHY, _t("""
        Dear Cape Clamour Light,

        Sorry to bother you. You don't know me. I am a lighthouse at
        the end of a car park: 9 metres, white, one lamp. The Admiralty
        List of Lights says you are 61 metres tall and can be seen for
        24 nautical miles. I can be seen from the bins.

        I just wanted to say your light sounds very nice.

        Sorry. You don't have to write back.

        the lighthouse at the end of the car park
        """)),
    Item("1-autumn-2025/02-AHOY-FROM-CAPE-CLAMOUR.txt", "2025-10-29 12:00", AGNES, _t("""
        AHOY, LIGHTHOUSE AT THE END OF THE CAR PARK!

        You wrote to ME! Nobody writes to me. The supply boat brings
        diesel, a crate of bulbs and, once, by mistake, a crate of
        pineapples, but it has never once brought a letter with my name
        on it. I read yours out to the puffins. The puffins were
        unimpressed, but puffins are always unimpressed. It is the shape
        of their faces. They cannot help it.

        Let me introduce myself PROPERLY. I am Agnes. Cape Clamour Light,
        Isle of Blusterholm. Sixty-one metres of granite and nerve. First
        lit in 1871, automated in 1987, and I have not had a day off in
        either century. FLASH (2) WHITE EVERY 15 SECONDS, and I mean
        every one of them. My lens is the size of a garden shed and it
        floats in a bath of mercury, so I turn like a ballerina. My
        foghorn can be heard in three counties and one ferry. In 1953 a
        wave took my door off and I kept shining with no door, like a
        person who has lost a shoe and decided it is a look.

        Now. YOU. I have questions.

          1. What do you light? Ships? Vans? The bins?
          2. What is a car park like at night? I have never seen one.
             I imagine it is like the sea but flatter and with more
             lines painted on it.
          3. Do you have a foghorn? If so, HOW LOUD?
          4. What is your name? You did not sign one.
          5. Why did you say sorry twice in a letter of eight lines?

        You do not have to answer number 5. But answer the others.

        Write back. That is an order. (It is not an order. I am a
        lighthouse, not an admiral. But WRITE BACK.)

        YOURS AT FULL BEAM,
        AGNES
        (Cape Clamour Light, 61 m, 24 nautical miles, one foghorn,
        no regrets)

        P.S. Your light DOES sound very nice. It sounds like the kind of
        light that leaves the hall light on for someone coming home late.

        P.P.S. The stamp is a puffin. He is unimpressed with you
        personally. Do not take it to heart.
        """)),
    Item("1-autumn-2025/03-re-ahoy.txt", "2025-11-21 06:03", SHY, _t("""
        Dear Agnes,

        Thank you for writing back. I read your letter eleven times.

          1. The car park, mostly. A bit of the sea, if it is the
             right way round.
          2. Quiet after six. A fox comes at two.
          3. Yes. I have never used it.
          4. I don't have one.
          5. Sorry.

        Please say hello to the puffins.

        the lighthouse at the end of the car park
        """)),

    # --- Winter 2025-26 --------------------------------------------------
    Item("2-winter-2025-26/04-NEVER-USED-IT.txt", "2025-12-04 12:00", AGNES, _t("""
        NEVER USED IT?!

        Dear Car Park (I am calling you Car Park until you give me
        something better, so you had better think of something),

        You have a FOGHORN and you have NEVER USED IT? That is like
        having a bicycle and keeping it in the hall with a tea towel over
        it. That is like being a kettle and never once whistling. That is
        like a puffin smiling, which, I grant you, I have also never
        seen, but I live in hope.

        Let me tell you about my first honk. It was the winter of 1872.
        I was one year old and very nervous, and a fog came in so thick
        the gulls were walking. I had been told how: a big breath through
        the reed, and let it go. I took the breath. I let it go. And what
        came out was not a honk. It was a BURP. A long, low, rude burp
        that rolled out over the sea, and a whale who had been asleep a
        mile off woke up, looked at me with enormous disappointment, and
        swam away. I burped for a whole winter. Then one night in March
        it came out right, and a schooner called the Mary Fell turned
        away from the Teeth (those are rocks, not my teeth) because of
        it, and her captain sent me a pie.

        So: it is ALLOWED to come out wrong. It is only not allowed to
        stay in.

        Winter here is all storms and no puffins. They go away to sea
        till spring and leave me with the gulls, who are loud and have
        no conversation. I shine all night and most of the afternoon.
        The supply boat cannot get in till February, so if this letter
        is late it is because it waited on the jetty with the diesel.

        Tell me about the fox.

        FULL BEAM,
        AGNES

        P.S. I said "Car Park" with great affection. I want that on the
        record.
        """)),
    Item("2-winter-2025-26/05-happy-new-year.txt", "2026-01-09 05:47", SHY, _t("""
        Dear Agnes,

        Happy new year. There were fireworks on the 31st. Everyone was
        very loud. I hid behind my lamp, which is difficult, because it
        is the bright part.

        The fox is a vixen. She looks up at me and I look down at her
        and neither of us says anything. It is the best conversation I
        have.

        Your whale story was nice. I hope the whale is all right.

        Please don't call me Car Park. Sorry. You can if you want to.

        the lighthouse at the end of the car park
        """)),
    Item("2-winter-2025-26/06-BRENDA.txt", "2026-01-27 12:00", AGNES, _t("""
        DEAR CAR PARK (affectionately),

        We have had a GALE. They named her Brenda, which is a very calm
        name for a storm that took the roof off the puffin shed and threw
        a lobster pot through my weather vane. Force eleven. Waves over
        my gallery rail, which is fifty metres up, so you can imagine.
        The sea came in under the door I got back in 1954 and sat in my
        hallway like a guest who will not go home.

        And I SHONE. All night. FLASH, FLASH, dark, every fifteen
        seconds, while Brenda yelled at me. At three in the morning a
        trawler called the Bonny Lass came round the Teeth with her
        nets torn and her radio gone, and she found her way home by me.
        By me! Her skipper flashed his deck lights twice when he was
        safe: thank you. I flashed twice back: you are welcome. That is
        the whole of lighthouse conversation, really, and it is plenty.

        Now listen, because I have been thinking about your fireworks.
        You hid behind your lamp. Car Park, a light is not a thing you
        HAVE. It is a thing you GIVE AWAY. Every flash goes out across
        the water and never comes back, and that is the point of it. If
        you dim it so that nobody looks at you, you are keeping it in a
        drawer. Nobody needs a light in a drawer.

        I am not cross. I am never cross. I am LOUD, which people mix up.

        Say hello to the vixen. Tell her a lighthouse 612 miles away
        thinks she is doing very well.

        YOURS AT FULL BEAM (AND SLIGHTLY DAMP),
        AGNES

        P.S. The whale is fine. I see him most summers. He still looks
        disappointed, but I have decided that is his face, like the
        puffins.
        """)),
    Item("2-winter-2025-26/07-not-a-valentine.txt", "2026-02-14 06:20", SHY, _t("""
        Dear Agnes,

        I am so sorry. This letter has no stamp on it. There was a queue
        at the post office counter and I couldn't ask. I hope the
        postage due wasn't much. I will pay you back. Sorry.

        This is not a valentine. Sorry if it looks like one. It is just
        the day I finished it.

        I thought about the drawer. I left my lamp up full on Tuesday
        until it got light. Nobody said anything. The vixen looked.

        the lighthouse at the end of the car park
        """)),

    # --- Spring 2026 ------------------------------------------------------
    Item("3-spring-2026/08-POSTAGE-DUE-1-85.txt", "2026-03-06 12:00", AGNES, _t("""
        POSTAGE DUE: 1.85. WORTH EVERY PENNY. DO NOT PAY ME BACK.

        Dear Car Park,

        THE PUFFINS ARE BACK! Four hundred and twelve of them, all at
        once, on the second of March, like a coach party. They stood on
        the cliff and looked at me. I looked at them. They were
        unimpressed. I have never been happier in my life.

        You left your lamp up full ON TUESDAY UNTIL IT GOT LIGHT! I read
        that bit to the gulls, twice, and one of them was sick, but I
        believe it was the herring and not your news. Car Park, that is
        not a small thing. That is the thing. You took the light out of
        the drawer and you gave it to a car park and a vixen, and NOBODY
        SAID ANYTHING, which is what people usually say when a light is
        doing its job. You only hear from them when it goes out.

        Enclosed: a photograph of me, taken by the man who comes to
        count the puffins. It was blowing a gale, so I am mostly spray,
        but you can see my good side, which is all of them.

        Also enclosed: nothing for the postage. I SAID DO NOT PAY ME
        BACK.

        It was not a valentine. Understood. If it HAD been a valentine I
        would have been very gracious about it, and then I would have
        shone at a slightly unusual angle for a week. But it was not.
        So I did not. (I did a bit.)

        Spring here means painting. A man in a harness comes down me on
        a rope with a bucket of white and does me top to bottom, and I
        have to keep perfectly still, which is not my strong point.

        Tell me what you look like, properly. I only know "white, one
        lamp". There must be more.

        FULL BEAM, FRESHLY PAINTED,
        AGNES

        P.S. The puffin counter says there are 412. I counted 413. One
        of them is standing very still and I think it may be a rock.
        """)),
    Item("3-spring-2026/09-a-photo-of-me-sorry.txt", "2026-04-03 06:31", SHY, _t("""
        Dear Agnes,

        Thank you for the photograph. I keep it where the light falls
        on it. You are mostly spray and very handsome.

        I have enclosed one of me. A man was taking a picture of his van
        and I am in the background. I didn't exactly ask him. Sorry
        about the blur. I moved.

        What I look like: white, one lamp, a red door that sticks, a
        gallery rail with a bit missing, a little foghorn on the side
        like a trumpet someone left behind. Nine metres. Moss on the
        north side. A ladder.

        I hope you kept still for the painting.

        the lighthouse at the end of the car park
        """)),
    Item("3-spring-2026/10-YOU-ARE-LOVELY.txt", "2026-04-29 12:00", AGNES, _t("""
        DEAR CAR PARK,

        YOU ARE LOVELY. A LITTLE BLURRY. MOSTLY LOVELY.

        I have propped you up against my lens, so now every fifteen
        seconds you go round and round with me and get a good look at
        the whole North Atlantic. I hope that is all right. I did not
        ask. I am learning from you.

        A red door that sticks! A rail with a bit missing! A trumpet on
        the side! Moss on the north side! You described yourself like
        somebody apologising for a room before a guest comes in, and
        then the guest comes in and it is a perfectly beautiful room.

        I did not keep still for the painting. There was a gannet. I
        flinched. There is now a white streak on the rock below me that
        the painter says was "a deliberate artistic choice", and the
        puffins stand on it to look taller.

        Now, the trumpet. I want to talk about the trumpet. Your foghorn
        is the only part of you that you did not apologise for, because
        you did not mention it at all, except to say it was there. I
        noticed that. I notice everything. I am a lighthouse.

        I am not going to tell you to use it. (USE IT.) I am only going
        to say that a foghorn is a light for when the light cannot get
        through. When the fog comes, nobody can see you, so you have to
        be heard instead. It is the same kindness, only louder.

        The lens men came for my spring service and said I was the
        brightest light on the whole coast. I was so pleased I flashed
        three times instead of two and a ferry got confused. Worth it.

        FULL BEAM,
        AGNES

        P.S. I would very much like to hear what your trumpet sounds
        like. One day. No hurry. (A LITTLE HURRY.)
        """)),

    # --- Summer 2026 ------------------------------------------------------
    Item("4-summer-2026/11-the-shortest-night.txt", "2026-06-21 04:44", SHY, _t("""
        Dear Agnes,

        It is the shortest night. Only four hours of dark to shine in.

        I like it. It is so light out that nobody can see me shining,
        and so I shone as hard as I could, for the first time, all four
        hours. It felt like singing in the bath. Sorry, that is a
        strange thing for a lighthouse to say.

        The vixen has three cubs now. They play in the disabled bay.

        I haven't used the trumpet. I think about it.

        the lighthouse at the end of the car park
        """)),
    Item("4-summer-2026/12-A-WEDDING.txt", "2026-07-16 12:00", AGNES, _t("""
        DEAR CAR PARK,

        THREE CUBS! In the disabled bay! I have told the puffins, who
        are unimpressed, but I saw one of them nod.

        Singing in the bath! Shining as hard as you can when nobody can
        see! Car Park, that is the bravest thing I have ever heard of a
        lighthouse doing, and I once watched the Muckle Ness light stay
        lit through a lightning strike with her lens on fire.

        Summer here is tourists. They come on the boat at ten and leave
        on the boat at four and in between they take four thousand
        photographs of me and three of the puffins (the puffins are
        furious). Last Saturday there was a WEDDING on the rocks below
        me. The bride wore yellow wellingtons. The groom forgot the
        ring, and then found it in his sandwich, which nobody has
        explained to me. At the end, when they kissed, the whole party
        looked up at me, and I did something I am not supposed to do in
        the daytime. I flashed. Twice, white. Congratulations. They
        cheered. The coastguard rang. I regret nothing.

        So here is my proposal (NOT a wedding one).

        When the next fog comes to your car park: you honk. Once. You do
        not have to do it well. You do not have to do it for anybody. It
        can come out as a burp. Just once, so that it has been out, and
        it knows the way.

        That is all. One honk. It is the only thing I will ever ask you
        for, apart from letters, which I will ask for forever.

        I AM NOT SHOUTING. I AM ENTHUSIASTIC IN CAPITALS.

        FULL BEAM,
        AGNES

        P.S. The rock that I thought was the 413th puffin was a puffin
        after all. He moved on Tuesday. He had been thinking.
        """)),

    # --- Autumn 2026 ------------------------------------------------------
    Item("5-autumn-2026/13-what-if.txt", "2026-09-02 06:15", SHY, _t("""
        Dear Agnes,

        I read your proposal (not a wedding one) a lot of times.

        I don't think I can. What if it is a very small honk. What if it
        comes out as a question. What if someone is parking.

        What if it is too loud, and everyone looks at me, and I have to
        be the lighthouse who honked, forever, at the end of the car
        park, and I can never go back to being the lighthouse who didn't.

        Sorry. I know you only asked for one.

        The cubs have gone off on their own now. The vixen still comes
        at two.

        the lighthouse at the end of the car park
        """)),
    Item("5-autumn-2026/14-A-QUESTION-IS-STILL-A-HONK.txt", "2026-09-23 12:00", AGNES, _t("""
        DEAR CAR PARK,

        A SMALL HONK IS STILL A HONK.
        A QUESTION IS STILL A HONK.
        A HONK WHILE SOMEONE IS PARKING IS STILL A HONK (AND ALSO A
        LESSON TO THEM ABOUT MIRRORS).

        And here is the secret nobody tells young lighthouses: you can
        never go back to being the lighthouse who didn't, that is true,
        but you will never want to. The lighthouse who didn't is a
        lighthouse in a drawer. The lighthouse who did is just a
        lighthouse. That is all it means. It does not mean loud forever.
        I am loud forever, but that is a personal choice, and the puffins
        have made their feelings about it very clear.

        It is the equinox, and the gales are queuing up out west like
        buses. I can see them on the horizon in a line. The first one
        arrives tonight. I have checked my bulbs and my mercury and my
        door (the 1954 one, which is holding up well for a replacement)
        and I am ready.

        I have been a lighthouse for one hundred and fifty-five years,
        and I will tell you what I have learned, all of it, in one go:

          - Shine whether or not anyone is looking.
          - When they cannot see you, let them hear you.
          - Write back.

        That is the whole job. You are already doing the first and the
        third. The second will come.

        I will stop now, because the first gale is here and I need all
        my concentration and some of my capitals.

        FULL BEAM, BRACING,
        AGNES

        P.S. If it comes out as a question, I will answer it. I promise.
        """)),

    # --- Winter 2026 ------------------------------------------------------
    Item("6-winter-2026/15-something-happened-in-the-car-park.txt", "2026-12-03 06:02", SHY, _t("""
        Dear Agnes,

        Something has happened in the car park. A museum has opened.
        It is called The Sandbox Museum of Questionable Software and it
        has a gift shop. Lots of people come and look at things and say
        "huh".

        A moth bonked into my lamp on the first night, twice, and said
        sorry, and I said sorry, and we were both very sorry for a while.
        He is called Flutter. He comes most nights now. He bonks every
        time.

        Also, there is a porch light here who has written me nineteen
        letters. I have read them all. I haven't answered any. Is that
        awful? You are 612 miles away. It is easier to write to someone
        who can't see me go red.

        Sorry. That's a lot of news for me.

        the lighthouse at the end of the car park
        """)),
    Item("6-winter-2026/16-FOG-ON-THE-NINTH.txt", "2026-12-07 12:00", AGNES, _t("""
        DEAR CAR PARK,

        A MUSEUM! With a GIFT SHOP! Do they sell little models of you?
        They should. Little white ones with a red door that sticks. I
        would buy four hundred and thirteen and give one to every puffin
        and they would be unimpressed, which is how I would know they
        liked them.

        A moth who bonks into you every night and says sorry. Car Park,
        that moth is your friend. That is what friends look like from
        the inside of a lamp: they keep coming back, and they keep
        bonking, and they do not seem to mind.

        And now the porch light. Nineteen letters! Nineteen! It is NOT
        awful. It is only late. But it is getting later. ANSWER THE PORCH
        LIGHT. Not today. Soon. You do not have to be brave in person.
        You can be brave in writing first. You have been practising on
        me for fourteen months, and I am a very hard audience: I am
        sixty-one metres tall and I SHOUT.

        Now. I have been listening to the shipping forecast for your
        coast, which I do every night (I listen to all of them, but
        yours I listen to with my whole lens). And it says FOG. Fog
        patches, becoming thick, on the evening of the ninth of
        December. That is Wednesday.

        I am not asking. I asked in July. I am telling you, as a friend,
        the way the forecast tells a ship: there will be fog, and you
        have a trumpet.

        Whatever comes out will be the right thing. I promise you that.
        I will be listening from here, with the puffins, who will be
        unimpressed, and who I will ask to be quiet.

        FULL BEAM, ALL OF IT, POINTED YOUR WAY,
        AGNES

        P.S. Enclosed: a stamp from the new set, Foghorns of the North
        Atlantic. I am number four. I look tremendous. Put me somewhere
        you can see me on Wednesday.
        """)),
    Item("6-winter-2026/17-i-honked.txt", "2026-12-10 06:58", SHY, _t("""
        Dear Agnes,

        I honked.

        The fog came, like you said. It came in at about seven and it
        was so thick that the car park disappeared, and then the museum,
        and then my own door. I couldn't see anything. I put your stamp
        where the lamp falls on it.

        At first I said "hoo?" It came out as a question, like I knew it
        would. Nobody answered. Then I said sorry, twice, small, to no
        one. Then "hoo?" again, a bit braver. A seagull looked round and
        I pretended it was the wind. Then I did a "hoo" that stopped in
        the middle because I got embarrassed. Then a "hoo!" that wasn't
        a question. Then a bigger one.

        And then I took a breath, the biggest one I have ever taken, in
        through all of my windows. I thought about the trawler. I
        thought about the wedding. I thought about the drawer.

        And I HONKED.

        Agnes, it was so LOUD. It was a G, a low one, five and a half
        seconds long, and it shook a bit in the middle, and at the end
        it went down, like a grunt, the way the proper ones do. It went
        out over the sea and it came back off the rocks a second later,
        like the sea was honking back. Flutter fell off the railing. The
        porch light flickered three times, which I think was clapping.
        The vixen sat down. Somebody in the museum turned the lights on
        to see what had happened, and then turned them off again, and I
        heard them say "huh".

        Then I said "hoo." very quietly, because I was so embarrassed I
        could hardly bear it. That was the last thing. I didn't say
        sorry after. I noticed that this morning.

        I am sorry it was so loud. No. I'm not sorry. (I am a bit.)

        There is something else. I wrote you a letter on Wednesday
        evening, before the fog came. A long one. All about why I
        couldn't. I am not sending it. It is in a drawer. I think it can
        stay there; it was right when I wrote it, and then it wasn't.

        I am going to answer the porch light. Not today. Soon. I have
        started a list of what to say, and it begins with "sorry it took
        so long", which I think is the one kind of sorry you would allow.

        Everybody here has started calling me Hoo. Flutter started it.
        I think it might be my name. You asked for one, a long time ago.

        Hoo
        (the lighthouse at the end of the car park, 9 m, one lamp,
        one foghorn, used)
        """)),
    Item("6-winter-2026/18-dear-hoo.txt", "2026-12-16 12:00", AGNES, _t("""
        Dear Hoo,

        I heard it. All the way out here, I think.

        Sorry about all the capitals.

        A.
        """)),

    # --- the drawer -------------------------------------------------------
    # Written on the evening of the fog, before it came, and never sent. It is
    # the longest thing the shy lighthouse has ever written, and nobody has read
    # it: not Agnes, not you, not the filesystem. It is not in this file either.
    Item("unsent/the-one-about-the-fog.txt", "2026-12-09 18:40", SHY, None, claimed_size=4811),

    # --- stamps -----------------------------------------------------------
    Item("stamps/puffin-first-class.txt", "2025-10-29 12:00", ARCHIVE, _t("""
        Blusterholm Post, first class. A puffin, side on, looking
        unimpressed. Came on Agnes's first letter. Perforations all
        present. Kept propped against the lamp, where it is warm, so the
        puffin is slightly faded on the left. He is still unimpressed.
        """), kind="stamp"),
    Item("stamps/postage-due-1-85.txt", "2026-02-14 06:20", ARCHIVE, _t("""
        No stamp. Where the stamp should be there is an orange sticker
        from the Blusterholm sub-post office: POSTAGE DUE 1.85. Under
        it, in big capitals, in Agnes's hand: WORTH IT. Agnes sent the
        envelope back with her next letter so that it could be kept.
        """), kind="stamp"),
    Item("stamps/foghorns-of-the-north-atlantic-4.txt", "2026-12-07 12:00", ARCHIVE, _t("""
        Foghorns of the North Atlantic, a commemorative set of six.
        Number 4: Cape Clamour Light, sixty-one metres, painted head on
        in a gale, with little lines coming off the foghorn to show it
        is going. She does look tremendous. On the night of the ninth
        it was propped where the lamp falls on it, and it has stayed
        there since.
        """), kind="stamp"),

    # --- photos (described, because a lighthouse cannot post you a JPEG) ----
    Item("photos/agnes-in-a-gale.txt", "2026-03-06 12:00", ARCHIVE, _t("""
        A photograph, colour, a bit creased at one corner.

        Mostly spray. In the middle of the spray, a tall white tower
        with a red band near the top and a black lantern room, standing
        on a black rock with the sea going up it in a white wall. You
        can just see the lens inside, caught mid-flash, a hard white
        star. In the bottom left, on a ledge, about thirty puffins
        facing the camera, all unimpressed. On the back, in capitals:
        ME (GOOD SIDE). PUFFINS (NO GOOD SIDE). MARCH.
        """), kind="photo"),
    Item("photos/the-car-park-at-dusk.txt", "2026-04-03 06:31", ARCHIVE, _t("""
        A photograph of a white van, very sharp, with a dent in the
        bumper that the van's owner was clearly proud of.

        Behind it, out of focus: a car park at dusk, the white lines
        going pink, a bin, and at the far end a small white lighthouse
        with a red door, its lamp just coming on. The lighthouse is
        blurred, as if it moved at the last moment. On the back, very
        small: sorry about the blur.
        """), kind="photo"),
)


def letters(who=None):
    """The letters in the order they were posted (optionally only one writer's)."""
    out = [i for i in ITEMS if i.kind == "letter" and i.readable]
    if who is not None:
        out = [i for i in out if i.who == who]
    return sorted(out, key=lambda i: i.mtime)
