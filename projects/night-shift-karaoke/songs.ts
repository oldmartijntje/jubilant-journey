// The Night Shift Karaoke Machine's songbook. Five originals, written by Flutter at the porch lamp.
//
// The format (parsed by lyrics.ts):
//   header lines  "name: value"   (slug, title, key, bpm, geese, starring)
//   a line "---"
//   lyric lines   "BEATS | words"  where syllables inside a word are split with "-"
//                                  and a stressed syllable starts with "^".
// Blank lines and lines starting with "#" are ignored. Nobody sings the "#" lines. Not even Gerald.

export const SONGBOOK: string[] = [
  `slug: bloop
title: Bloop's Semicolon Supper
key: C minor (Bloop ate all the sharps)
bpm: 100
geese: 2
starring: Bloop the gremlin
---
8 | ^Bloop came ^down at ^mid-night, as ^hun-gry ^as a ^moth
8 | he ^tip-toed ^through the ^source code in his ^lit-tle ^din-ner ^cloth
8 | he ^found a ^se-mi-^co-lon a-^sit-ting ^on its ^own
8 | and ^CRUNCH! he ^ate it ^whole, and ^left the ^line a-^lone
# chorus
4 | ^chomp, ^chomp,
4 | ^se-mi-^co-lon
8 | the ^build is ^red, the ^tests are ^sad, but ^Bloop is ^full and ^warm
8 | ^chomp, ^chomp, ^se-mi-^co-lon, he ^ate them ^through the ^storm`,

  `slug: gerald
title: Honk If You Love Baron Gerald
key: G (for Goose) major
bpm: 116
geese: 4
starring: Baron Gerald the goose
---
8 | ^Ba-ron ^Ger-ald ^owns the ^pond, he ^owns the ^bread as ^well
8 | he ^owns the ^ducks, he ^owns the ^bench, he ^owns the ^din-ner ^bell
4 | ^HONK if you ^love him
4 | ^HONK if you ^dare
8 | he ^took my ^sand-wich, ^took my ^hat, and ^stole my ^gar-den ^chair
4 | ^HONK! ^HONK!
8 | the ^Ba-ron ^will not ^tell you ^why, the ^Ba-ron ^does not ^care`,

  `slug: mittens
title: Mayor Mittens Banned the Soup
key: E-flat (a cat stepped on it)
bpm: 92
geese: 3
starring: Mayor Mittens
---
8 | ^May-or ^Mit-tens ^climbed the ^steps and ^cleared her ^lit-tle ^throat
8 | she ^said "the ^soup is ^banned to-^day", and ^no one ^got a ^vote
4 | no ^leek, no ^pea, no ^broth
8 | the ^la-dle ^hangs up-^on the ^wall in-^side a ^lit-tle ^cage
# chorus
4 | ^soup is ^banned, ^soup is ^banned
8 | so ^we ate ^ce-re-al ^cold and ^wet and ^called it ^"soup, a-^ged"
4 | (she ^knows, she ^knows)`,

  `slug: wick
title: Wick, Wick, Wick (A Porch Lamp Serenade)
key: A (for Absolutely Bright)
bpm: 126
geese: 1
starring: the moths, and Wick the porch lamp
---
4 | ^Wick, ^Wick, ^Wick,
4 | you ^bright and ^love-ly ^lamp
8 | we ^flew in ^from the ^gar-den and our ^wings are ^cold and ^damp
6 | ^Dus-ty ^dust-ed, ^Flut-ter ^flut-tered
4 | Sir ^Bar-tho-lo-^mew ^bowed
8 | and ^all of ^us went ^BONK a-^gainst the ^glass and ^bonked it ^loud
# chorus
4 | ^bonk, ^bonk, ^bonk
8 | the ^porch light ^means it's ^near-ly ^time to ^wrap it ^up and ^go
8 | but ^just one ^more song, ^Wick, one ^more, we ^love you ^so`,

  `slug: shush
title: Shush (A Duet for Mrs Quireworth and Sir Bartholomew Wigglesworth III)
key: Pianissimo minor
bpm: 76
geese: 5
starring: Mrs Quireworth the librarian, and Sir Bartholomew Wigglesworth III
---
4 | ^shhh
8 | said ^Mis-sus ^Quire-worth ^from be-^hind the ^lend-ing ^desk
8 | "Sir ^Bar-tho-lo-^mew ^Wig-gles-^worth the ^Third, I ^must pro-^test
8 | you ^can-not ^sing ka-^ra-o-^ke ^in the ^ref-er-ence ^room"
8 | said ^Sir ^Bar-tho-lo-^mew, "but ^Ma-dam, ^I'm a ^moth, I ^zoom"
4 | ^shhh, ^shhh
8 | ^Wig-gles-^worth the ^Third, the ^Third, the ^Third
8 | ^whis-per ^ev-ery ^verse so ^soft-ly ^no-one ^hears a ^word`,
];
