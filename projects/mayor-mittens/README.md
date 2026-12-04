# AN AFTERNOON WITH MAYOR MITTENS

Mayor Mittens is a grey cat with white mittens and a dark "M" on his forehead (M is for Mayor). He governs Snowglobe Town, hosts its radio station (90.7 FM, see `../sandbox-radio`), and spends most of his time on the most important job: lying in the sunbeam.

Open `index.html`. It's one file with no dependencies, and everything is drawn on a canvas.

## The room

A window looks out on snowy rooftops. Light comes through it and makes a sunbeam that slides slowly across the floor as the day goes on. There's a red rug, a radiator that ticks, a little radio on a side table, a door with the mayoral sash on its hook, and a cardboard box marked MAYORAL OFFICE. Now and then Gerald looks in the window.

**Time** has three speeds: *a quick afternoon* (the default, 1 second = 2 minutes), *real time* (your actual clock), or *whirlwind*. At night the sunbeam goes home, so the Mayor sleeps by the radiator.

## The Mayor

- He **follows the sunbeam**. Once he gets there he sits for a moment, then falls asleep in it. If the sunbeam reaches the box, he naps in the box. That makes it a historic day.
- **Stroke him** by dragging slowly over him. He purrs, and the purr gets louder the longer you keep going.
- **Too many pats**, or stroking too fast, and his tail flicks. He gets up and goes to sit in his box for a while. While he's in there, the Mayor is in a meeting.
- **Dangle the semicolon** and he'll bat at it.
- **Bring a tiny bowl of café soup** and he'll refuse it. He turns his back and closes his eyes. If you look away (move the pointer off the room, switch tabs, or press *Look away politely*), he eats it. If you look back while he's eating, he freezes. Once the bowl is empty he washes a paw and tells you there was never any soup.
- **Mayoral duties**: every so often the Town Clerk knocks and slides a decree under the door. The Mayor puts on his sash and walks over to it. Then you can either *offer the inkpad* so he signs it with a paw print, or *let him table it*, which means he falls asleep on it. Decrees are generated and are quite silly. The page remembers how many decrees there have been.
- The **mood meter** goes up when he's warm, being stroked, playing, or eating soup he says he didn't eat. It goes down when he gets pats he didn't want. **Thought bubbles** show what he's thinking.

## Sound

The page is silent until you click. All the sound is made with Web Audio:
- a **purr**: low filtered noise, shaped into pulses about 25 times a second, which breathes in and out
- a little **mrrp**: a sawtooth that glides up through two filters
- the radiator's **tick**
- a **knock** at the door
- **Radio 90.7**, which you turn on with its button or by clicking the radio: a soft lo-fi loop of Fmaj7, Em7, Dm7, Cmaj7 at 70 bpm, with a wobbly e-piano and vinyl crackle

The **Sound** button mutes everything, and the page remembers your choice.

**Calm motion** turns off the snow, tail swishing and breathing bob, and he moves straight to his spot without walking. It's switched on automatically if your system asks for reduced motion.
