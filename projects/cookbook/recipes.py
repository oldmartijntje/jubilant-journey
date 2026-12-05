"""The words of the Museum Cookbook: every recipe, note and decree.

Plain Python data, so bind.py can turn it into XHTML for the e-book and
plain text for the terminal from the same source.

Recipe fields:
  id, title, serves, time, oven (optional), intro,
  ingredients (strings; a string starting with "## " is a little subheading),
  method (steps), note (who, what they said)
"""

def oven(c, fan, gas):
    return f"{c}°C ({fan}°C fan), gas mark {gas}"


BOOK = {
    "title": "The Museum Cookbook",
    "subtitle": "Recipes from the Night Bakery, the Damp Biscuit, the Tea Trolley and the Porch",
    "author": "Dusty",
    "contributors": ["Wick", "Flutter", "Sir Bartholomew Wigglesworth III", "Marjorie",
                     "Mayor Mittens", "Mrs Quireworth", "Bloop", "Gerald"],
    "publisher": "The Sandbox Museum of Questionable Software",
    "date": "2026-12-05",
    "modified": "2026-12-05T00:00:00Z",
    # a fixed UUID, written down once so builds never drift
    "identifier": "urn:uuid:6b0f3d0e-5a3c-5d1e-9c47-2f8a1b6e4d21",
    "language": "en-GB",
    "description": ("Real, makeable recipes from the Sandbox Museum of Questionable Software: "
                    "sourdough from the Night Bakery, biscuits from the Damp Biscuit café, "
                    "tea from the trolley and snacks for the Night Bus. No soup. No kale."),
}


FOREWORD = [
    "Good evening, and welcome to the kitchen.",
    "I am Dusty. I live upstairs above the ovens of the Night Bakery, where the floor is always warm "
    "and the air smells of crust. For a long time the bakery's recipes lived in a Scheme program and in "
    "my head, and the café's lived on Marjorie's chalkboard, and the tea trolley's lived wherever Flutter "
    "had last parked it. Wick (our porch light, who is too modest to say so) suggested we write them all "
    "down in one place, so here they are.",
    "Every recipe in this book is real. You can make it in an ordinary kitchen with ordinary scales, and "
    "it will come out well. The residents have added their notes. Some of the notes are helpful. One of "
    "them is just the word HONK.",
    "Two things you will not find. There is no soup, because Mayor Mittens has banned it, and there is a "
    "chapter where you can read the decree for yourself. (The café's tomato soup from the tram's soup car "
    "has been left out, with apologies to the tram.) There is also no kale. Bloop must never be fed kale, "
    "and we thought it kinder not to tempt anybody.",
    "Wash your hands, warm the oven, and mind the lamp.",
    "With love and a little flour on my wings, Dusty",
]


KITCHEN_NOTES = {
    "intro": [
        "A few things to know before you start. None of them are difficult.",
    ],
    "points": [
        "Weigh things. Bread is much happier when flour and water are weighed in grams. Spoons are "
        "measuring spoons: 1 tbsp is 15 ml and 1 tsp is 5 ml, level.",
        "Eggs are medium unless the recipe says otherwise. Butter is unsalted unless it says salted.",
        "\"Fast-action yeast\" is the instant dried kind sold in 7 g sachets. Stir it straight into the flour, "
        "and keep it away from the salt until the water goes in.",
        "Ovens vary. Every temperature is given for a conventional oven, a fan oven and gas. Trust your "
        "eyes and the timings together: a loaf is done when it is deep golden and sounds hollow when you "
        "tap its base.",
        "Hot things are hot. Use oven gloves for casserole pots, steam trays and sugar toppings. The "
        "pretzel bath and the popcorn pan are jobs for grown-ups.",
        "Allergens: this book uses wheat, rye, milk, butter, eggs, seeds, cheese and mustard. Check the "
        "ingredient list against the people you are feeding, and swap or skip as needed.",
    ],
    "oven_table": [
        ("Cool", "150", "130", "2"),
        ("Moderately cool", "170", "150", "3"),
        ("Moderate", "180", "160", "4"),
        ("Moderately hot", "190", "170", "5"),
        ("Fairly hot", "200", "180", "6"),
        ("Hot", "220", "200", "7"),
        ("Very hot", "230", "210", "8"),
        ("Hottest (for sourdough)", "250", "230", "9"),
    ],
}


SECTIONS = [
    {
        "id": "bakery",
        "title": "The Night Bakery",
        "intro": [
            "The Night Bakery never closes. Snow falls past the window, the oven hums, and the polite brass "
            "bell over the door rings without a sound, because people are sleeping. These are the six loaves "
            "on its shelf, written out properly at last.",
            "Rising times depend on the warmth of your kitchen. The times below are for a comfortable room "
            "(about 21 to 24°C). If your kitchen is cool, be patient; the dough is not cross with you.",
        ],
        "recipes": [
            {
                "id": "pond-sourdough",
                "title": "Gerald's Pond Sourdough",
                "serves": "1 large round loaf",
                "time": "About 30 minutes of work, spread over a day and a night",
                "oven": oven(250, 230, 9) + ", then " + oven(230, 210, 8),
                "intro": "A crackling, open-crumbed country loaf, baked in a lidded pot so it steams itself. "
                         "The Baron insists it be served first, and it usually is. You need an active sourdough "
                         "starter (if a friend keeps one, they will be delighted to share).",
                "ingredients": [
                    "100 g active sourdough starter, fed 4 to 12 hours earlier, bubbly and doubled",
                    "500 g strong white bread flour (or 450 g white and 50 g wholemeal)",
                    "350 g lukewarm water",
                    "10 g fine sea salt",
                    "Rice flour or more bread flour, for the basket",
                ],
                "method": [
                    "In a large bowl, mix the flour with 325 g of the water until no dry flour remains. Cover and leave for 45 minutes. (This rest lets the flour drink, and makes kneading almost unnecessary.)",
                    "Add the starter, the salt and the remaining 25 g of water. Squeeze and fold everything together with a wet hand for 3 to 4 minutes until it feels like one smooth, sticky dough.",
                    "Cover and leave somewhere warm. Every 30 minutes for the first 2 hours, do a set of stretch and folds: with a wet hand, lift one side of the dough, stretch it up and fold it over the middle, turn the bowl a quarter and repeat four times.",
                    "Then leave the dough alone until it has grown by about half and looks domed and bubbly at the edges: 4 to 6 hours in total from adding the starter, depending on warmth.",
                    "Tip the dough onto a lightly floured worktop, fold the edges into the middle to make a loose round, and rest it seam-down for 20 minutes.",
                    "Shape it into a tight round by folding the edges in again and rolling it towards you to tighten the skin. Place it seam-up in a proving basket (or a bowl lined with a tea towel) well dusted with rice flour.",
                    "Cover and refrigerate for 8 to 16 hours. The cold slows it down and improves the flavour.",
                    "Put a lidded casserole pot (cast iron is best) in the oven and heat to the higher temperature for 45 minutes.",
                    "Turn the cold dough out onto a sheet of baking paper and slash the top with a razor or very sharp knife, about 1 cm deep. Wearing oven gloves, take out the pot, lower the dough in on its paper, put the lid on and return it to the oven. The pot is extremely hot.",
                    "Bake for 20 minutes with the lid on. Remove the lid, reduce to the lower temperature and bake for 20 to 25 minutes more, until the crust is deep chestnut brown.",
                    "Lift the loaf out and tap its base: it should sound hollow. Cool on a rack for at least an hour before cutting, however good it smells. The inside is still cooking.",
                ],
                "note": ("Gerald", "HONK. (Translated by Dusty: \"The first slice is the Baron's. Please leave it on a saucer by the pond.\")"),
            },
            {
                "id": "no-soup-rye",
                "title": "Mittens' No-Soup Rye",
                "serves": "1 loaf in a 900 g (2 lb) tin",
                "time": "30 minutes of work, about 3 hours in all, plus cooling",
                "oven": oven(220, 200, 7),
                "intro": "A dark, tender, gently sweet half-rye tin loaf with a scattering of caraway. It slices "
                         "beautifully for butter, cheese and smoked fish. It is never, under any circumstances, "
                         "to be dunked.",
                "ingredients": [
                    "250 g rye flour (light or dark)",
                    "250 g strong white bread flour",
                    "7 g sachet fast-action dried yeast",
                    "10 g fine salt",
                    "1 tbsp black treacle (or honey)",
                    "1 tbsp sunflower oil, plus a little for the tin",
                    "1 tsp caraway seeds, plus a pinch for the top (optional)",
                    "330 ml lukewarm water",
                ],
                "method": [
                    "Mix both flours, the yeast, the salt and the caraway in a large bowl. Stir the treacle and oil into the water, pour it in and mix to a soft, sticky dough.",
                    "Knead for 5 to 8 minutes. Rye dough stays sticky and never becomes as stretchy as wheat; wet your hands rather than adding lots of flour.",
                    "Cover and leave to rise for 1 to 1½ hours, until puffy and roughly half as big again. Rye will not quite double.",
                    "Oil the loaf tin. Pat the dough into a rectangle, roll it up from the short side, and press it seam-down into the tin.",
                    "Cover loosely and prove for 45 to 60 minutes, until the dough reaches the rim of the tin. Heat the oven meanwhile.",
                    "Brush the top with water and scatter over a pinch of caraway. Bake for 35 to 40 minutes, until dark brown. Turn it out and tap the base; if it does not sound hollow, return it to the oven out of the tin for 5 minutes.",
                    "Cool completely on a rack. Rye slices best the next day, wrapped in a clean tea towel overnight.",
                ],
                "note": ("Mayor Mittens", "This loaf is for slicing, buttering and eating. It is not for dunking. Dunking implies a bowl. A bowl implies soup. *slow blink* By order, M. Mittens, Mayor."),
            },
            {
                "id": "semicolon-pretzel",
                "title": "The Semicolon Pretzel",
                "serves": "8 pretzels",
                "time": "40 minutes of work, about 2 hours in all",
                "oven": oven(220, 200, 7),
                "intro": "Soft, chewy, mahogany-skinned pretzels, shaped not in the usual knot but as a ; with "
                         "a round dot above a curled comma. The quick bath in bicarbonate of soda water is what "
                         "gives them their colour and their pretzel taste, and it is perfectly safe to do at home.",
                "ingredients": [
                    "## For the dough",
                    "500 g strong white bread flour",
                    "7 g sachet fast-action dried yeast",
                    "10 g fine salt",
                    "1 tbsp light brown sugar",
                    "25 g soft butter",
                    "300 ml lukewarm water",
                    "## For the bath and topping",
                    "1.5 litres water",
                    "60 g bicarbonate of soda",
                    "1 egg, beaten",
                    "Flaky sea salt",
                ],
                "method": [
                    "Mix the flour, yeast, salt and sugar in a bowl. Add the butter and water and bring together into a dough. Knead on a clean worktop for 10 minutes until smooth and springy.",
                    "Cover and leave to rise for about 1 hour, until doubled.",
                    "Line two baking trays with baking paper. Divide the dough into 8 equal pieces.",
                    "To make each semicolon: pinch off about a third of a piece and roll it into a tight ball. This is the dot. Roll the other two thirds into a rope about 25 cm long, leaving one end thicker. Curl the thick end round into a small round head, and let the thin tail sweep down and slightly to the left. This is the comma.",
                    "Set each comma on a tray with its dot about 2 cm above the head. Leave uncovered for 20 minutes while you heat the oven; a slightly dry skin helps them hold their shape in the bath.",
                    "Bring the 1.5 litres of water to a simmer in a wide pan. Add the bicarbonate of soda slowly, a spoonful at a time, because it foams up. Keep it at a gentle simmer.",
                    "Using a slotted spoon, lower each dot and comma into the bath for 20 to 30 seconds, then lift out, let it drain and return it to the tray. Grown-ups should do this step.",
                    "Brush with beaten egg and sprinkle with flaky salt. Bake for 12 to 15 minutes, until deep, glossy brown.",
                    "Cool for 10 minutes on a rack. Pretzels are best eaten on the day, ideally while still a little warm, with mustard or butter.",
                ],
                "note": ("Bloop", "Bloop recommends removing the semicolon before baking. Bloop will then eat it. *crunch*; *crunch*;"),
            },
            {
                "id": "moth-light-brioche",
                "title": "Moth-Light Brioche",
                "serves": "1 loaf in a 900 g (2 lb) tin",
                "time": "45 minutes of work, overnight chilling, about 4 hours the next day",
                "oven": oven(190, 170, 5),
                "intro": "A soft, golden, buttery loaf that glows like a porch light when you cut it. It is "
                         "rich and a little fussy, so it is easiest with a stand mixer, and the dough is chilled "
                         "overnight, which makes it much kinder to shape. Lovely toasted, or as French toast.",
                "ingredients": [
                    "250 g strong white bread flour",
                    "25 g caster sugar",
                    "5 g fine salt",
                    "5 g fast-action dried yeast (about ¾ of a sachet)",
                    "3 eggs, at room temperature",
                    "30 ml whole milk, lukewarm",
                    "125 g soft unsalted butter, cut into cubes, plus extra for the tin",
                    "## For the glaze",
                    "1 egg yolk beaten with 1 tbsp milk",
                ],
                "method": [
                    "Put the flour, sugar, salt and yeast in the bowl of a stand mixer fitted with a dough hook. Add the eggs and milk and mix on low until combined, then on medium for 8 to 10 minutes until the dough is smooth and stretchy and starts to come away from the sides.",
                    "With the mixer running, add the butter one cube at a time, waiting until each disappears before adding the next. This takes about 5 minutes. Keep mixing until the dough is glossy and comes cleanly away from the bowl again.",
                    "Scrape the dough into a lightly buttered bowl, cover and leave at room temperature for 1 to 2 hours, until puffy.",
                    "Press the dough down gently, cover tightly and refrigerate overnight (8 to 12 hours).",
                    "Butter the loaf tin. Divide the cold dough into 6 equal pieces and roll each into a smooth ball. Nestle them in the tin in two rows of three.",
                    "Cover loosely and prove somewhere warm for 2 to 3 hours, until the dough has risen to just below the rim and wobbles when you nudge the tin. Cold dough takes its time.",
                    "Heat the oven. Brush the top gently with the glaze. Bake for 25 to 30 minutes, until deep golden. If it browns too fast, lay a sheet of foil loosely over the top for the last 10 minutes.",
                    "Cool in the tin for 10 minutes, then turn out onto a rack to cool completely.",
                ],
                "note": ("Wick", "I am a porch light, and I know golden when I see it. This is golden. (Flutter flew into the loaf tin twice while it was proving. It was fine.)"),
            },
            {
                "id": "crown-cob",
                "title": "Sir Bartholomew's Crown Cob",
                "serves": "1 round loaf",
                "time": "25 minutes of work, about 2½ hours in all",
                "oven": oven(220, 200, 7),
                "intro": "A plain, proud, crusty white cob, scored across the top so that it opens in the oven "
                         "into the points of a crown. A good first loaf for anyone new to bread.",
                "ingredients": [
                    "500 g strong white bread flour, plus extra for dusting",
                    "7 g sachet fast-action dried yeast",
                    "10 g fine salt",
                    "1 tsp caster sugar",
                    "20 g soft butter",
                    "320 ml lukewarm water",
                ],
                "method": [
                    "Mix the flour, yeast, salt and sugar in a large bowl. Rub in the butter, add the water and mix to a soft dough.",
                    "Knead for 10 minutes until smooth and elastic. Cover and leave to rise for about 1 hour, until doubled.",
                    "Knock the air out, shape into a tight ball, and set it on a floured baking tray. Dust the top with flour, cover loosely and prove for 45 minutes, until puffy.",
                    "Heat the oven, with an empty roasting tin on the lowest shelf.",
                    "With a sharp knife, cut four slashes about 1 cm deep across the top of the loaf, crossing in the middle like the spokes of a wheel, to make eight points.",
                    "Put the loaf in the oven, then carefully pour a mug of hot water into the roasting tin and shut the door quickly. Stand back from the steam.",
                    "Bake for 30 to 35 minutes, until golden brown and hollow-sounding underneath. Cool on a rack.",
                ],
                "note": ("Sir Bartholomew Wigglesworth III", "One prefers it served on a silver salver, but a breadboard will do, in a pinch. A crown, you will notice, has eight points. One counted."),
            },
            {
                "id": "seeded-bloomer",
                "title": "Mrs Quireworth's Seeded Bloomer",
                "serves": "1 large loaf",
                "time": "25 minutes of work, about 2½ hours in all",
                "oven": oven(220, 200, 7) + ", then " + oven(200, 180, 6),
                "intro": "A long, slashed, generously seeded loaf with a crunchy crust and a soft middle. "
                         "It makes the best sandwiches in the Reading Room, eaten quietly.",
                "ingredients": [
                    "500 g strong white bread flour",
                    "7 g sachet fast-action dried yeast",
                    "10 g fine salt",
                    "2 tbsp olive oil",
                    "320 ml lukewarm water",
                    "75 g mixed seeds (sunflower, pumpkin, linseed, sesame), plus 2 tbsp for the top",
                ],
                "method": [
                    "Mix the flour, yeast, salt and 75 g of seeds in a bowl. Add the oil and water and mix to a soft dough.",
                    "Knead for 10 minutes, cover and leave to rise for about 1 hour, until doubled.",
                    "Pat the dough into a rectangle, then roll it up tightly from the long side into a fat sausage about 25 cm long, tucking in the ends. Set it seam-down on a lined baking tray.",
                    "Cover loosely and prove for 45 to 60 minutes, until puffy. Heat the oven.",
                    "Brush the top with water and press on the remaining seeds. Cut five diagonal slashes across the top, about 1 cm deep.",
                    "Bake for 25 minutes, then reduce the temperature and bake for 10 to 15 minutes more, until deep golden and hollow-sounding underneath. Cool on a rack.",
                ],
                "note": ("Mrs Quireworth", "Shh. The crust is the loud part. Please chew with your mouth closed, and never in the poetry section."),
            },
        ],
    },
    {
        "id": "cafe",
        "title": "The Damp Biscuit Café",
        "intro": [
            "The museum's café sits between the Night Shift wing and the Snak-o-Tron 3000. Marjorie runs it, "
            "with small arms and a very large heart, and the chalkboard changes when she remembers. These are the "
            "things people come back for. Prices are in doubloops, which is to say: make them at home for free.",
        ],
        "recipes": [
            {
                "id": "one-marshmallow-hot-chocolate",
                "title": "Hot Chocolate with Exactly One Marshmallow",
                "serves": "1 mug",
                "time": "10 minutes",
                "intro": "Proper hot chocolate, made with real chocolate and a little cocoa, thick enough to "
                         "coat the spoon. The marshmallow is counted twice.",
                "ingredients": [
                    "250 ml whole milk (or oat milk)",
                    "25 g dark chocolate (about 70%), finely chopped",
                    "2 tsp cocoa powder",
                    "2 tsp caster sugar, or to taste",
                    "A tiny pinch of salt",
                    "A few drops of vanilla extract",
                    "1 marshmallow (one)",
                ],
                "method": [
                    "In a small pan off the heat, whisk the cocoa, sugar and salt with 2 tbsp of the milk to a smooth paste.",
                    "Whisk in the rest of the milk and warm over a medium-low heat until steaming and just starting to bubble at the edges. Do not let it boil.",
                    "Take the pan off the heat, add the chocolate and vanilla and whisk until the chocolate has melted and the top is frothy.",
                    "Pour into a warm mug. Place the marshmallow on top. Count it. Count it again.",
                ],
                "note": ("Marjorie", "We counted your marshmallow. It is one. A second marshmallow is a separate menu item, and it is not offered. Lovely, ducks."),
            },
            {
                "id": "damp-biscuits",
                "title": "Marjorie's Dunking Biscuits",
                "serves": "About 20 biscuits",
                "time": "15 minutes of work, 15 minutes baking",
                "oven": oven(180, 160, 4),
                "intro": "Crisp, oaty, golden-syrup biscuits built to be dunked in tea. Their slight dampness "
                         "after a dunk is the house speciality: a terroir, not a defect.",
                "ingredients": [
                    "125 g butter",
                    "100 g light brown sugar",
                    "1 tbsp golden syrup",
                    "1 tbsp milk",
                    "½ tsp bicarbonate of soda",
                    "125 g plain flour",
                    "100 g rolled oats",
                    "A pinch of salt",
                    "100 g milk chocolate, to dip (optional)",
                ],
                "method": [
                    "Heat the oven and line two baking trays with baking paper.",
                    "Melt the butter, sugar and syrup together in a pan over a low heat, stirring, then take off the heat.",
                    "Stir the bicarbonate of soda into the milk and add it to the pan. It will fizz; that is the point. Stir in the flour, oats and salt.",
                    "Roll into walnut-sized balls and space them well apart on the trays, about 5 cm, as they spread. Flatten each one slightly with your fingers.",
                    "Bake for 12 to 14 minutes, until golden at the edges. They will be soft when they come out and crisp up as they cool. Leave on the tray for 5 minutes, then move to a rack.",
                    "If you like, melt the chocolate and dip half of each cooled biscuit, then leave on baking paper to set.",
                ],
                "note": ("Marjorie", "Three seconds is the house dunk. Four if you are feeling brave. Five and you will be fishing it out with a teaspoon, and I shan't say I told you so, but I'll think it."),
            },
            {
                "id": "contested-scones",
                "title": "Scones of Contested Pronunciation",
                "serves": "8 scones",
                "time": "15 minutes of work, 12 minutes baking",
                "oven": oven(220, 200, 7),
                "intro": "Tall, light scones for jam and clotted cream. The café keeps a ledger of how customers "
                         "say the word. The ledger is currently tied. Which goes on first, the jam or the cream, "
                         "is a matter for another book.",
                "ingredients": [
                    "350 g self-raising flour, plus extra for dusting",
                    "1 tsp baking powder",
                    "¼ tsp salt",
                    "85 g cold butter, cubed",
                    "3 tbsp caster sugar",
                    "175 ml whole milk, warmed slightly",
                    "1 tsp vanilla extract",
                    "A squeeze of lemon juice",
                    "1 egg, beaten, to glaze",
                    "Jam and clotted cream, to serve",
                ],
                "method": [
                    "Heat the oven with a baking tray inside.",
                    "Mix the flour, baking powder and salt in a large bowl. Rub in the butter with your fingertips until it looks like fine crumbs. Stir in the sugar.",
                    "Stir the vanilla and lemon into the warm milk (it may look a little curdled; that is fine).",
                    "Make a well in the flour, pour in the milk and stir quickly with a table knife until it just comes together. The dough will be wet and that is right.",
                    "Tip onto a floured surface, dust with flour and fold it over two or three times to smooth it. Pat out to about 4 cm thick.",
                    "Cut out rounds with a 5 cm cutter dipped in flour, pushing straight down without twisting, so they rise straight up. Gently re-pat the scraps to cut more.",
                    "Brush the tops with egg. Carefully take out the hot tray, dust it with flour, and set the scones on it.",
                    "Bake for 10 to 12 minutes, until risen and golden. Eat warm.",
                ],
                "note": ("Sir Bartholomew Wigglesworth III", "It rhymes with \"gone\". One has said so at Windsor. (The Polite Ghost adds, from the cloakroom: \"Sorry, I think either is lovely. Sorry.\")"),
            },
            {
                "id": "wrong-side-toast",
                "title": "Toast Buttered on the Wrong Side",
                "serves": "2",
                "time": "10 minutes",
                "intro": "Cinnamon toast, made the café's way: one side is toasted dry and crisp, then the soft "
                         "\"wrong\" side is buttered, sugared and grilled until it bubbles into a crackling "
                         "caramel. It sounds like a mistake. It is not.",
                "ingredients": [
                    "4 slices white bread (a day old is perfect)",
                    "30 g soft butter",
                    "2 tbsp caster sugar",
                    "1 tsp ground cinnamon",
                    "A pinch of salt",
                ],
                "method": [
                    "Heat the grill to high. Mix the sugar, cinnamon and salt.",
                    "Toast the bread on one side only under the grill.",
                    "Turn the slices over and butter the untoasted side right to the edges. Sprinkle the cinnamon sugar evenly over the butter.",
                    "Grill for 1 to 2 minutes, watching closely, until the sugar is bubbling and golden. It goes from perfect to burnt quickly.",
                    "Leave for a minute before eating: melted sugar is very hot.",
                ],
                "note": ("Marjorie", "People bring it back and say, \"Marjorie, this is buttered on the wrong side,\" and I say, \"Yes, love, eat it,\" and then they come back the next day and ask for it."),
            },
            {
                "id": "iced-semicolons",
                "title": "Iced Semicolons",
                "serves": "About 24 biscuits",
                "time": "30 minutes of work, 30 minutes chilling, 12 minutes baking, plus icing",
                "oven": oven(180, 160, 4),
                "intro": "Crisp vanilla biscuits, each iced with a single semicolon. They are a good thing to "
                         "make with children, who are excellent at semicolons.",
                "ingredients": [
                    "## For the biscuits",
                    "150 g soft unsalted butter",
                    "75 g caster sugar",
                    "1 egg yolk",
                    "1 tsp vanilla extract",
                    "225 g plain flour, plus extra for rolling",
                    "A pinch of salt",
                    "## For the icing",
                    "150 g icing sugar",
                    "1 to 2 tbsp lemon juice or water",
                    "A drop of food colouring (optional)",
                ],
                "method": [
                    "Beat the butter and sugar together until pale and soft. Beat in the egg yolk and vanilla.",
                    "Add the flour and salt and mix until it comes together into a dough. Flatten into a disc, wrap, and chill for 30 minutes.",
                    "Heat the oven and line two baking trays. Roll the dough out on a floured surface to about 5 mm thick, and cut out rounds or rectangles about 6 cm across. Re-roll the scraps once.",
                    "Bake for 10 to 12 minutes, until pale golden at the edges. Cool on the tray for 5 minutes, then on a rack until completely cold.",
                    "Sift the icing sugar and stir in the lemon juice a few drops at a time until it is thick enough to pipe, like toothpaste. Colour it if you like.",
                    "Spoon the icing into a small piping bag (or a sandwich bag with a tiny corner snipped off) and pipe a semicolon onto each biscuit: a round dot, and below it a comma with a little tail. Leave to set for an hour.",
                ],
                "note": ("Bloop", "blorp :) (Bloop has licked the icing off eleven of these. Make twenty-four.)"),
            },
        ],
    },
    {
        "id": "trolley",
        "title": "The Tea Trolley",
        "intro": [
            "From seven in the morning until ten at night, Flutter pushes the tea trolley round the museum: "
            "the Café, the Reading Room, the Cloakroom, Platform 0, the Gift Shop, the Lamp Gallery and the "
            "Pond Terrace, a room every quarter of an hour. At night it sleeps under a dust sheet in the "
            "cloakroom. Here is how to make what is on it.",
        ],
        "recipes": [
            {
                "id": "brewing-card",
                "title": "The Trolley's Brewing Card",
                "serves": "Every cup",
                "time": "2 to 5 minutes, depending on the leaf",
                "intro": "Flutter keeps this card taped to the urn. Most bitter tea is tea that was too hot or "
                         "steeped too long, so the gentler leaves get cooler water and less time. A kettle that "
                         "has boiled and stood with the lid open for a few minutes is about 80°C.",
                "ingredients": [
                    "Freshly drawn cold water (re-boiled water tastes flat)",
                    "About 1 tsp loose leaf or 1 teabag per cup",
                    "A kitchen thermometer, or patience",
                ],
                "method": [
                    "Black tea (Gerald's Pond Pekoe, Midnight Semicolon Assam, Platform 0 Breakfast): water just off the boil, 3 to 5 minutes.",
                    "Earl Grey (Mrs Quireworth's Shh Earl Grey): water just off the boil, 3 to 4 minutes, a slice of lemon placed silently.",
                    "Darjeeling (Wigglesworth Reserve): about 90°C, 3 minutes. Darjeeling goes bitter if bullied.",
                    "Oolong (Lamplight Oolong): about 90°C, 3 to 4 minutes. Good leaves can be steeped a second and third time.",
                    "White tea (Polite Ghost White): about 80°C, 3 to 5 minutes. Barely there, and apologises for itself.",
                    "Green tea: about 80°C, 2 to 3 minutes. (The trolley carries one. We do not speak of what is in it.)",
                    "Rooibos (Mayor's Not-Soup Rooibos): it has no caffeine and never goes bitter, so use boiling water and steep 5 minutes or more.",
                ],
                "note": ("Flutter", "OOH it's WARM like a LAMP! *bonk* sorry, that was the lamp. Use a cup with a lid if you are me."),
            },
            {
                "id": "builders-brew",
                "title": "Marjorie's Builder's Brew",
                "serves": "2 mugs",
                "time": "7 minutes",
                "intro": "A strong, honest pot of tea that could stand a spoon up, the way the café makes it. "
                         "Warming the pot is not fussiness; it keeps the water hot enough to do its job.",
                "ingredients": [
                    "2 strong black teabags (or 2 heaped tsp loose Assam)",
                    "About 600 ml freshly drawn cold water",
                    "Milk, to taste",
                    "Sugar, if you take it (Marjorie takes two)",
                ],
                "method": [
                    "Fill the kettle with fresh water and put it on.",
                    "When it is nearly boiling, pour a splash into the teapot, swirl it round to warm the pot, and tip it away.",
                    "Put the teabags in the pot, and pour on the water as soon as it comes to a full boil.",
                    "Put the lid on (and a cosy, if you have one) and leave to brew for 4 to 5 minutes.",
                    "Pour into mugs, then add milk until it is the colour of a good digestive biscuit. Sugar, if you take it.",
                ],
                "note": ("Marjorie", "I stew it for exactly as long as it takes to tell you about my knee. That's about four and a half minutes, or five if you ask a follow-up question. And how's your mother?"),
            },
            {
                "id": "not-soup-rooibos",
                "title": "The Mayor's Not-Soup Rooibos Chai",
                "serves": "2 cups (cups)",
                "time": "15 minutes",
                "intro": "A warming, caffeine-free spiced rooibos made with milk, gentle enough for bedtime. It "
                         "is served in cups, never bowls, and it is inspected before serving to confirm that it "
                         "is not soup.",
                "ingredients": [
                    "300 ml water",
                    "1 cinnamon stick",
                    "3 cardamom pods, lightly crushed",
                    "2 cloves",
                    "2 thin slices fresh ginger",
                    "2 rooibos teabags",
                    "300 ml milk (or oat milk)",
                    "1 to 2 tsp honey, to taste",
                ],
                "method": [
                    "Put the water, cinnamon, cardamom, cloves and ginger in a small pan. Bring to the boil, then simmer gently for 5 minutes.",
                    "Take off the heat, add the rooibos teabags, and leave to steep for 5 minutes.",
                    "Remove the teabags, pour in the milk, and warm over a low heat until steaming. Do not let it boil.",
                    "Stir in the honey, strain into two cups, and present them to the Mayor for inspection.",
                ],
                "note": ("Mayor Mittens", "mrrp. (Decree: acceptable.) The Mayor wishes it known that he has looked into the cup and it is a drink. It is NOT soup. Served in a sunbeam, which he will move to."),
            },
            {
                "id": "shh-earl-grey-loaf",
                "title": "Mrs Quireworth's Shh Earl Grey Tea Loaf",
                "serves": "1 loaf, about 10 slices",
                "time": "10 minutes the night before, 15 minutes of work, about 1 hour baking",
                "oven": oven(170, 150, 3),
                "intro": "An old-fashioned fruit loaf where the dried fruit soaks overnight in strong Earl Grey "
                         "until plump and fragrant. There is no butter in the cake, so it is very easy, and it "
                         "keeps for a week. Slice it thickly and spread with butter.",
                "ingredients": [
                    "300 ml hot, strong Earl Grey tea (2 teabags, brewed 5 minutes)",
                    "300 g mixed dried fruit (raisins, sultanas, currants, peel)",
                    "100 g light brown sugar",
                    "Finely grated zest of 1 lemon",
                    "1 egg, beaten",
                    "225 g self-raising flour",
                    "1 tsp mixed spice",
                ],
                "method": [
                    "The night before, put the fruit, sugar and lemon zest in a bowl and pour over the hot tea. Stir, cover and leave to soak overnight (or at least 4 hours).",
                    "Heat the oven. Grease a 900 g (2 lb) loaf tin and line it with baking paper.",
                    "Stir the egg into the soaked fruit and its liquid, then fold in the flour and spice until no dry flour remains.",
                    "Scrape into the tin and level the top. Bake for 1 hour to 1 hour 10 minutes, until risen, firm and a skewer pushed into the middle comes out clean. If the top darkens too quickly, cover loosely with foil after 40 minutes.",
                    "Cool in the tin for 15 minutes, then turn out onto a rack. Wrapped well, it keeps for a week and gets better.",
                ],
                "note": ("Mrs Quireworth", "(nods, silently) A cake that makes no noise when sliced. Approved. *writes 'adequate' on an index card, then crosses it out and writes 'very good'*"),
            },
        ],
    },
    {
        "id": "porch",
        "title": "Porch Snacks for the Night Bus",
        "intro": [
            "When the porch light comes on, a little bus takes the museum's residents home. It leaves the Porch "
            "at 23:40, goes round Gerald's Pond and past the Observatory Steps, and reaches Dawn Depot at about "
            "a quarter past midnight, depending on the goose. These snacks wrap well and survive the bumpy bit.",
        ],
        "recipes": [
            {
                "id": "night-bus-flapjacks",
                "title": "Night Bus Flapjacks",
                "serves": "16 squares",
                "time": "10 minutes of work, 25 minutes baking, plus cooling",
                "oven": oven(180, 160, 4),
                "intro": "Chewy, golden, buttery oat bars. They keep for days in a tin and travel in a pocket "
                         "without complaint.",
                "ingredients": [
                    "125 g butter, plus extra for the tin",
                    "125 g light brown sugar",
                    "3 tbsp golden syrup",
                    "250 g rolled oats",
                    "A pinch of salt",
                    "50 g raisins or chopped dried apricots (optional)",
                ],
                "method": [
                    "Heat the oven. Butter a 20 cm square tin and line it with baking paper.",
                    "Melt the butter, sugar and syrup in a large pan over a low heat, stirring until the sugar has dissolved.",
                    "Take off the heat and stir in the oats, salt and fruit until everything is coated.",
                    "Tip into the tin and press down firmly and evenly with the back of a spoon.",
                    "Bake for 20 to 25 minutes, until golden at the edges and still slightly soft in the middle.",
                    "Score into 16 squares while warm, then leave to cool completely in the tin before cutting through and lifting out. They firm up as they cool.",
                ],
                "note": ("Gerald", "HONK. (The driver accepts one flapjack as the Baron's fare. The Baron does not carry change.)"),
            },
            {
                "id": "observatory-cheese-stars",
                "title": "Observatory Cheese Stars",
                "serves": "About 30 stars",
                "time": "20 minutes of work, 20 minutes chilling, 12 minutes baking",
                "oven": oven(200, 180, 6),
                "intro": "Short, crumbly, savoury cheese biscuits cut into stars, for eating at the Observatory "
                         "Steps while you wait for a shooting star.",
                "ingredients": [
                    "150 g plain flour, plus extra for rolling",
                    "A pinch of salt",
                    "½ tsp English mustard powder",
                    "A pinch of cayenne pepper or ½ tsp smoked paprika",
                    "100 g cold butter, cubed",
                    "100 g mature cheddar, finely grated",
                    "25 g parmesan, finely grated",
                    "1 egg yolk mixed with 1 tbsp cold water",
                    "1 beaten egg, to glaze",
                ],
                "method": [
                    "Mix the flour, salt, mustard powder and cayenne in a bowl. Rub in the butter until it looks like breadcrumbs, then stir in both cheeses.",
                    "Add the egg yolk and water and bring together into a dough with your hands. Flatten into a disc, wrap and chill for 20 minutes.",
                    "Heat the oven and line two baking trays. Roll out the dough on a floured surface to about 4 mm thick and cut out stars. Re-roll the scraps.",
                    "Set on the trays, brush lightly with beaten egg and bake for 10 to 12 minutes, until golden.",
                    "Cool on the tray for 5 minutes (they are fragile when hot), then on a rack. They keep for 3 days in an airtight tin.",
                ],
                "note": ("Dusty", "I chart them as they come out of the oven. Last time there were twenty-nine. Flutter ate the thirtieth and made a wish, and Bloop wished for semicolons."),
            },
            {
                "id": "pond-popcorn",
                "title": "Pond Terrace Popcorn",
                "serves": "A big bowl, for 4",
                "time": "10 minutes",
                "intro": "Popcorn made in a pan, with butter and a little salt and sugar. Cheaper and much "
                         "nicer than the bag kind, and the popping is half the fun.",
                "ingredients": [
                    "1 tbsp sunflower oil",
                    "75 g popcorn kernels",
                    "25 g butter",
                    "½ tsp fine salt",
                    "1 tsp caster sugar (optional)",
                ],
                "method": [
                    "Put the oil and three kernels in a large, heavy pan with a lid, over a medium-high heat, lid on.",
                    "When the three kernels pop, the oil is ready. Add the rest of the kernels, put the lid back on and give the pan a shake.",
                    "Keep shaking the pan every few seconds as the kernels pop. When the popping slows to a pop every 2 or 3 seconds, take the pan off the heat and wait until it stops. Keep the lid on until then: escaping kernels are very hot.",
                    "Melt the butter in a small pan (or in the hot popcorn pan once emptied). Tip the popcorn into a big bowl, pour over the butter, sprinkle with salt and sugar and toss.",
                    "Pick out any unpopped kernels before serving, especially for small children.",
                ],
                "note": ("Dusty", "Please do not feed popcorn (or bread, really) to Gerald. He is a goose and a minister, and he will tell you that pondweed is better for him. He will then eat the popcorn anyway, so guard the bowl."),
            },
        ],
    },
]


SOUP_DECREE = [
    "DECREE No. 1 OF THE MAYORALTY OF SNOWGLOBE TOWN",
    "WHEREAS soup is a liquid pretending to be a meal; and",
    "WHEREAS soup requires a bowl, and bowls are for cats; and",
    "WHEREAS the Mayor once saw a soup and did not care for it;",
    "IT IS HEREBY DECREED that soup is banned in the Museum, on the Night Bus, at the Damp Biscuit, on "
    "the tea trolley, and in this book. No soup shall be cooked, served, dunked into, or described. "
    "Broths, bisques, chowders, consommés and \"just a little stock, warmed\" are soup, and are banned also.",
    "Signed with a paw, M. Mittens, Mayor. *slow blink*",
]

KALE = "No."


RESIDENTS = [
    ("Dusty", "a sensible, cosy moth who lives above the ovens of the Night Bakery and wrote this book down."),
    ("Wick", "the porch light. When Wick is lit, it is time to start wrapping up."),
    ("Flutter", "a very enthusiastic moth who pushes the tea trolley and bonks into lamps."),
    ("Sir Bartholomew Wigglesworth III", "a pompous moth, possibly a baronet, who brings his own silver spoon."),
    ("Gerald", "a goose, Baron and Minister of the Pond. Gets the first slice. Says HONK."),
    ("Mayor Mittens", "a grey cat, Mayor of Snowglobe Town, who has banned soup."),
    ("Marjorie", "runs the Damp Biscuit café, knows everything, and will ask after your mother."),
    ("Mrs Quireworth", "the librarian, guardian of the quiet."),
    ("Bloop", "a small gremlin who eats semicolons. Must never be fed kale."),
    ("The Polite Ghost", "haunts the cloakroom, apologetically."),
]

COLOPHON = [
    "The Museum Cookbook was bound by hand by bind.py, a small Python program that uses nothing but the "
    "standard library. It writes every page of this book as XHTML, draws the cover as an SVG, and zips "
    "it all up exactly the same way each time, so that two bindings are identical to the last byte.",
    "Set in whatever typeface your reader likes best. The cover was drawn with a mixing bowl, a porch light "
    "and one small moth. No soup was harmed.",
    "Published by the Sandbox Museum of Questionable Software, 5 December 2026.",
]
