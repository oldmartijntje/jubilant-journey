// The Night Library's collection. Short books, mostly by residents of the museum.
// Each book: id, title, author, cover colour, spine pattern, a blurb, and chapters.
// A chapter is a heading and a list of blocks: a string is a paragraph,
// { art: "name", caption } is an illustration (drawn in library.js), { honk } is a goose line.

export const BOOKS = [
  {
    id: "semicolons",
    title: "Bloop's Guide to Semicolons",
    author: "Bloop",
    colour: "#2f6b3a", ink: "#e9f5c9", pattern: "dots",
    blurb: "A small green gremlin explains the one punctuation mark he refuses to put down.",
    chapters: [
      { h: "What a Semicolon Is", p: [
        "A semicolon is a full stop that has not made up its mind. It sits on top of a comma like a hat on a hat stand; it says: the sentence is over, but only sort of.",
        "I carry one everywhere. People ask why. I ask them why they do not.",
        { art: "semicolon", caption: "Fig. 1: A semicolon, life size (if you are Bloop)." },
      ]},
      { h: "Where to Put One", p: [
        "Between two sentences that are friends; between items in a list that already has commas in it, like Bloop, a gremlin; Gerald, a goose; and Mittens, a mayor.",
        "At the end of every line of JavaScript, just in case. The language says you do not need them. The language has never been in a dark alley with an automatic semicolon insertion rule.",
      ]},
      { h: "Where Not to Put One", p: [
        "In a goose. He did not like it.",
        "In the guestbook, eleven times in a row. The curators have asked me to stop; I have considered their request; I have decided to keep considering it.",
        { art: "goose", caption: "Fig. 2: Gerald, after the incident." },
      ]},
      { h: "Afterword", p: [
        "If you remember one thing from this book, let it be this; and if you remember two things, let the second one be that the first thing had a semicolon in it.",
      ]},
    ],
  },
  {
    id: "honks",
    title: "Gerald: A Life in Honks",
    author: "Gerald (as told to a patient moth)",
    colour: "#d8d2c4", ink: "#2b2622", pattern: "feathers",
    blurb: "The authorised autobiography of the museum's goose. Translations provided where safe.",
    chapters: [
      { h: "Early Life", p: [
        { honk: "HONK.", tr: "I was born beside a pond. The pond was mine. It is still mine. Nobody has asked." },
        { honk: "Honk honk.", tr: "My mother was a goose. My father was a goose. I am, in the main, a goose." },
        { art: "egg", caption: "Plate I: The egg, shortly before it started making demands." },
      ]},
      { h: "The Museum Years", p: [
        { honk: "HONK HONK HONK.", tr: "I took up a position in the museum lobby. The position was: in the way." },
        { honk: "hnk.", tr: "(A small honk. The translator believes this one was about bread.)" },
        "Gerald has been offered a ministry, a courtroom, a weather station and a kart. He has honked at all of them, which his office says should be read as acceptance.",
      ]},
      { h: "On Bread", p: [
        { honk: "HONK!", tr: "Yes." },
        { honk: "HONK?", tr: "Is there more?" },
        { honk: "...", tr: "The translator has gone home." },
        { art: "bread", caption: "Plate II: Bread. Gerald's favourite subject." },
      ]},
    ],
  },
  {
    id: "mittens",
    title: "The Collected Complaints of Mayor Mittens",
    author: "Mayor Mittens",
    colour: "#7a1f2b", ink: "#f6dfa8", pattern: "stripes",
    blurb: "Every grievance filed by the Mayor since taking office, in the order they were knocked off the desk.",
    chapters: [
      { h: "Complaints Regarding the Sun", p: [
        "Complaint no. 1: The patch of sun on the floor has moved again. I was not consulted.",
        "Complaint no. 2: I followed the patch of sun. It moved again. I demand an inquiry.",
        { art: "sunpatch", caption: "Exhibit A: The patch, at the time of the offence." },
      ]},
      { h: "Complaints Regarding Doors", p: [
        "Complaint no. 14: The door is closed. I wish to be on the other side of it.",
        "Complaint no. 15: The door has been opened. I no longer wish to be on the other side of it. Please close the door.",
        "Complaint no. 16: See complaint no. 14.",
      ]},
      { h: "Complaints Regarding the Goose", p: [
        "Complaint no. 31: There is a goose in the lobby.",
        "Complaint no. 32: The goose is still in the lobby. The goose has looked at me.",
        "Complaint no. 33: (This page has been sat on and cannot be read.)",
      ]},
      { h: "Closing Remarks", p: [
        "I have been told this book is 'a lot of complaints'. I would like to complain about that.",
        { art: "paw", caption: "The Mayor's signature." },
      ]},
    ],
  },
  {
    id: "knitting",
    title: "Knitting for Moths",
    author: "Mrs Quireworth",
    colour: "#9a6fa8", ink: "#fbf1ff", pattern: "knit",
    blurb: "A gentle introduction to wool, written very quietly, for readers who would otherwise eat it.",
    chapters: [
      { h: "A Word Before We Begin", p: [
        "Dear moth. I know what you are thinking. Please do not think it. We are here to knit the wool, not to have it for supper.",
        "Find a quiet corner. Speak softly. Wool can tell when it is being looked at hungrily.",
      ]},
      { h: "Casting On", p: [
        "Take your needles. If you are a moth, take two pine needles; they are about the right size and nobody will miss them.",
        "Loop the yarn once, twice, twenty times. If you have nibbled the yarn, start again. I will wait. I am very patient, and very quiet.",
        { art: "yarn", caption: "Figure 3: A ball of yarn, uneaten (so far)." },
      ]},
      { h: "A Scarf for a Moth", p: [
        "A moth's scarf needs only four stitches across and nine rows down. Knit them slowly. Admire them. Do not taste them.",
        "When you are finished, wear your scarf to the porch light. All the other moths will be terribly jealous, and some of them will try to eat it, and that is how you will know who your friends are.",
        { art: "scarf", caption: "Figure 4: The finished scarf, modelled by a volunteer." },
      ]},
    ],
  },
  {
    id: "porchlights",
    title: "A Field Guide to Porch Lights",
    author: "Flutter",
    colour: "#e2a93b", ink: "#2a1a05", pattern: "rays",
    blurb: "Every lamp worth circling, rated out of five glows, by a moth who has circled them all.",
    chapters: [
      { h: "How to Use This Guide", p: [
        "Find a light. Look it up. Fly round it eleven times. Come back to the guide and tick the box. Do not fly into the guide; it is not a light, no matter how bright the pages seem.",
      ]},
      { h: "The Classic Porch Light", p: [
        "Five glows. Warm, round, reliable. Usually comes with a doorbell, which visitors ring a hundred and fifty times a night for reasons nobody has explained to me.",
        { art: "lamp", caption: "The Classic, in its natural habitat." },
        "When it comes on, it means: time to start wrapping up. When it goes off, it means: you should have started wrapping up.",
      ]},
      { h: "The Fridge Light", p: [
        "Two glows. Bright, but only when somebody opens the door, and they always close it again with you on the wrong side of it. Cold. Smells of cheese.",
      ]},
      { h: "The Moon", p: [
        "Six glows (an exception has been made). It is very far away. I have been flying towards it for most of my life. I believe I am getting closer.",
        { art: "moon", caption: "The Moon. Further than it looks." },
      ]},
    ],
  },
  {
    id: "sneezing",
    title: "On Sneezing, Politely",
    author: "Dusty",
    colour: "#5b7f9e", ink: "#eef4fa", pattern: "dots",
    blurb: "A sensible moth's handbook for the dusty, the allergic, and anyone who has ever been near a sunbeam.",
    chapters: [
      { h: "Know Your Dust", p: [
        "Dust is everywhere in a room. You only see the bits the light catches. This is worth remembering about most things.",
        { art: "sunbeam", caption: "Plate 1: A sunbeam, with dust (estimated 30,000 motes)." },
      ]},
      { h: "The Warning Signs", p: [
        "A tickle. A twitch of the antennae. A sudden interest in the ceiling. If you see a moth looking at the ceiling, step to one side.",
      ]},
      { h: "The Sneeze Itself", p: [
        "Turn away from the exhibits. Turn away from the goose (this is for your own safety). Then: achoo. One good one is better than three small ones.",
        "Afterwards, say 'excuse me'. The dust will not accept your apology. The dust has never accepted anything; it simply moves somewhere else, like a broom does.",
      ]},
      { h: "A Note on Libraries", p: [
        "Old books are the dustiest things in the world and also the best. Read them anyway. Keep a hanky in your bookmark pocket.",
        { art: "hanky", caption: "Plate 2: A hanky, folded with care." },
      ]},
    ],
  },
  {
    id: "logbook",
    title: "The Night Porter's Logbook",
    author: "Sir Bartholomew Wigglesworth III",
    colour: "#26324f", ink: "#e8d9a9", pattern: "crest",
    blurb: "Entries from the overnight shift at the museum, kept by a moth of very long name and very good posture.",
    chapters: [
      { h: "23:00", p: [
        "Commenced rounds. Checked the lobby (one goose, asleep, upright). Checked the gift shop (all present, nobody has bought the snow globe).",
      ]},
      { h: "00:30", p: [
        "Heard the doorbell. Answered the door. Nobody there. Heard the doorbell again. Answered again. This occurred a further one hundred and fifty-two times. Have begun to suspect a pattern.",
        { art: "bell", caption: "The bell in question." },
      ]},
      { h: "02:15", p: [
        "The power went out. Lit a candle in the library. Several patrons continued reading without noticing; the library, it seems, keeps its books somewhere the power cannot reach.",
        "Note to self: ask the librarian what a 'service worker' is, and whether it requires a pension.",
        { art: "candle", caption: "The candle, 02:15, still going." },
      ]},
      { h: "05:50", p: [
        "Dawn. The porch light went off. All is well. Handing over to the day staff, who are, as usual, the goose.",
      ]},
    ],
  },
];

export const byId = id => BOOKS.find(b => b.id === id) || null;
