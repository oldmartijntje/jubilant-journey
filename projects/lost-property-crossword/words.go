package main

// Entry is one answer and its clue. The clues are cryptic-ish: most have a
// definition at one end and some wordplay at the other, the way the Sunday
// papers do it, only sillier. Every answer is something handed in to Lost
// Property at the Sandbox Museum, or someone who handed it in.
type Entry struct {
	Answer string
	Clue   string
}

// Pool is the word list. Answers are A-Z only (no spaces), and no answer is
// hidden inside another, so the grid never has to argue about MOTH and MOTHS.
var Pool = []Entry{
	{"BLOOP", "Gremlin dropped into the water? It eats semicolons"},
	{"SEMICOLON", "Half a gut, eaten nightly by a gremlin"},
	{"GERALD", "Baron glared, confused, and honked"},
	{"GOOSE", "His Excellency's species goes O, all over the place"},
	{"HONK", "Gerald's whole vocabulary, sounding like a horn"},
	{"BARON", "Gerald's rank: a pub, switched on"},
	{"MITTENS", "Warm paws for a mayor who banned soup"},
	{"MAYOR", "A month, or the alternative: Mittens holds this office"},
	{"SOUP", "Forbidden starter, hidden in 'also uproar'"},
	{"KALE", "Banned greens found in 'snack ales'"},
	{"PORCH", "The light's home: P, then orchestra without its 'estra'"},
	{"LIGHT", "Not heavy, and on the porch it means 'start wrapping up'"},
	{"CURFEW", "Dog with not many: the secret hour the porch light warns about"},
	{"MOTH", "Dusty, for one: mother, cut short before 'er'"},
	{"WICK", "The lamp in charge here, or the bit that burns"},
	{"LAMP", "Wick's body: a palm, shaken"},
	{"TRIFLE", "Pudding of little importance"},
	{"QUIREWORTH", "Mrs Q: a bundle of paper, plus its value"},
	{"GREMLIN", "Mingler, rearranged, chewing punctuation"},
	{"SANDBOX", "Beach in a crate, where the museum stands"},
	{"MUSEUM", "Inspiration, then hesitation: home of questionable software"},
	{"GALLERY", "Room for exhibits, or the cheap seats"},
	{"DUSTY", "Sensible moth, never once cleaned"},
	{"FLUTTER", "Moth colleague, or a small bet"},
	{"BASEMENT", "Lowest floor: base, men, and a T for the stairs"},
	{"CROSSWORD", "Angry promise? You're doing it now"},
	{"UMBRELLA", "Handed in to Lost Property, as always, under a rainy name"},
	{"SOCK", "Lost property's eternal single; punch"},
	{"KAZOO", "Orchestra instrument: K, a zoo"},
	{"TEA", "Trolley cargo, heard on the golf course"},
	{"COMMIT", "Do it often, say the house rules; pledge"},
	{"LIBRARY", "Mrs Quireworth's realm, quiet please"},
	{"BISCUIT", "Bis-cuit: twice cut, kept on the trolley"},
	{"GUESTBOOK", "Sign here, visitor: a guest, then a book"},
	{"SWITCHBOARD", "Exchange where callers ask for Mrs Q by name"},
	{"NIGHTGUARD", "Walks the halls complaining: a knight (silent K) on guard"},
	{"PUDDING", "Trifle, for instance: pud, then a ding"},
	{"CARDIGAN", "Lost property knitwear: a card, I, gan(der) half-gone"},
	{"BELL", "Never rung in the radio play; Liberty's crack"},
	{"LANTERN", "Wick's country cousin: learn, T and N stirred"},
}
