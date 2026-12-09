// Wigglesworth & Sons, Purveyors of the Middle. By Royal Warrant (1871).
// Gallery CLXIII of the Sandbox Museum of Questionable Software,
// composed by Sir Bartholomew Wigglesworth III.
//
// A bakery that sells only the middle of bread. The crusts are not sold.
// The crusts are kept. Kotlin, stdlib only; compiled in the cloud, because
// there is no kotlinc on Wick's machine.
//
//   kotlinc Bakery.kt -include-runtime -d bakery.jar
//   java -cp bakery.jar BakeryKt            (a day at the shop)
//   java -cp bakery.jar BakeryKt menu
//   java -cp bakery.jar BakeryKt order the middle of a sourdough please
//
// Everything printed is plain ASCII and fits in 80 columns. Weights are in
// grams and money is in shillings and pence (12d to the shilling, 20s to the
// pound), as the Warrant requires. There is only one ending. Probably.

import kotlin.system.exitProcess

const val FOUNDED = 1871
const val THIS_YEAR = 2026
const val ARCHIVE_G = 41_871_000 // every crust kept since the Warrant, in grams
const val GRAMS_PER_DUCK = 9_000 // a duck's lifetime of crusts, by Royal estimate

data class Bread(
    val key: String,
    val name: String,
    val loafG: Int,
    val crustG: Int,
    val pencePer100g: Int,
    val middle: String,
) {
    val middleG: Int get() = loafG - crustG
    val isHole: Boolean get() = middleG == 0
    val priceD: Int get() = (middleG * pencePer100g + 50) / 100
}

val MENU: List<Bread> = listOf(
    Bread("sourdough", "Sourdough", 800, 260, 9, "the open, tangy crumb, holes and all"),
    Bread("bloomer", "Bloomer", 800, 200, 6, "a white cloud, sliced at the equator"),
    Bread("baguette", "Baguette", 250, 160, 14, "a thin seam of crumb, mined by tunnel"),
    Bread("rye", "Rye", 750, 230, 8, "dense, dark and frankly serious"),
    Bread("brioche", "Brioche", 500, 80, 11, "buttery; the crust barely tried"),
    Bread("pretzel", "Pretzel", 120, 75, 20, "the soft bit inside the knot"),
    Bread("crumpet", "Crumpet", 60, 60, 0, "a hole (several, in fact)"),
    Bread("bagel", "Bagel", 110, 110, 0, "a hole, the classic cut"),
)

val FILLER = setOf("the", "a", "an", "of", "middle", "middles", "please", "and", "some", "one")
val SECRET = setOf("end", "ends", "heel", "heels")

const val RULE = "----------------------------------------------------------------"

fun money(d: Int): String {
    if (d == 0) return "complimentary"
    val pounds = d / 240
    val shillings = (d % 240) / 12
    val pence = d % 12
    val parts = mutableListOf<String>()
    if (pounds > 0) parts += "${pounds} pound" + if (pounds == 1) "" else "s"
    if (shillings > 0) parts += "${shillings}s"
    if (pence > 0) parts += "${pence}d"
    return parts.joinToString(" ")
}

fun commas(n: Int): String {
    val s = n.toString()
    val out = StringBuilder()
    for ((i, c) in s.withIndex()) {
        if (i > 0 && (s.length - i) % 3 == 0) out.append(',')
        out.append(c)
    }
    return out.toString()
}

fun centre(s: String, width: Int = RULE.length): String {
    val pad = ((width - s.length) / 2).coerceAtLeast(0)
    return " ".repeat(pad) + s
}

fun findBread(word: String): Bread? =
    MENU.firstOrNull { it.key == word }
        ?: if (word.endsWith("s")) MENU.firstOrNull { it.key == word.dropLast(1) } else null

/** Turns "the middle of a Sourdough, please" into ["sourdough"]. */
fun tokens(words: List<String>): List<String> =
    words.joinToString(" ")
        .lowercase()
        .split(' ', ',', ';', '\t')
        .map { w -> w.filter { it.isLetter() || it == '-' } }
        .filter { it.isNotEmpty() && it !in FILLER }

fun saidPlease(words: List<String>): Boolean =
    words.joinToString(" ").lowercase().contains("please")

class Shop {
    var middleSoldG = 0
        private set
    var crustInBackRoomG = 0
        private set
    var loavesG = 0
        private set
    var takingsD = 0
        private set
    var ending = 0 // 0: still open, 1: the end, 2: the other end
        private set

    fun sell(b: Bread): List<String> {
        middleSoldG += b.middleG
        crustInBackRoomG += b.crustG
        loavesG += b.loafG
        takingsD += b.priceD
        val what = "the middle of a ${b.name}".padEnd(30)
        val grams = "${b.middleG} g".padStart(7)
        val line = "  $what$grams   ${money(b.priceD)}"
        return if (b.isHole) {
            listOf(line, "      (${b.middle}. The crust, ${b.crustG} g, goes to the back room.)")
        } else {
            listOf(line, "      (${b.middle})")
        }
    }

    /** One customer's order. Returns what is said and handed over the counter. */
    fun order(words: List<String>): List<String> {
        val out = mutableListOf<String>()
        for (t in tokens(words)) {
            if (t in SECRET) {
                out += theOtherEnd()
                return out
            }
            val b = findBread(t)
            when {
                b != null -> out += sell(b)
                t == "toast" -> out += listOf(
                    "  \"Toast?\" Sir Bartholomew Wigglesworth III does not raise his voice.",
                    "  \"Toast is bread that has made its choice. Good day.\""
                )
                t == "crust" || t == "crusts" -> out += listOf(
                    "  \"We do not SELL crusts.\" A pause. \"We keep them.\"",
                    "  (Sir Bartholomew Wigglesworth III glances, very briefly, at the back room.)"
                )
                t == "hole" || t == "holes" -> out += listOf(
                    "  \"A hole of what, madam? Holes are cut to order.\""
                )
                else -> out += "  \"We have no '$t'. We have only middles.\""
            }
        }
        if (out.isEmpty()) out += "  \"Nothing? A connoisseur. The middle of nothing is free.\""
        if (saidPlease(words) && ending == 0) out += "  \"And thank you for the please.\""
        return out
    }

    /** The first ending: closing time. */
    fun close(): List<String> {
        ending = 1
        return listOf(
            RULE,
            "  Middles sold today:       ${middleSoldG} g",
            "  Crusts to the back room:  ${crustInBackRoomG} g",
            "  Takings:                  ${money(takingsD)}",
            RULE,
            "  The shop closes. The middles have gone home in paper bags.",
            "  In the back room, ${crustInBackRoomG} g of crusts settle onto the pile,",
            "  which is ${commas((ARCHIVE_G + crustInBackRoomG) / 1000)} kg now. Nobody goes in there.",
            "",
            centre("THE END"),
            centre("(of the day, that is. We do not sell the end.)"),
        )
    }

    /** The other ending. Sir Bartholomew Wigglesworth III would rather you did not look. */
    fun theOtherEnd(): List<String> {
        ending = 2
        val pile = ARCHIVE_G + crustInBackRoomG
        val years = THIS_YEAR - FOUNDED
        val ducks = pile / GRAMS_PER_DUCK
        crustInBackRoomG = 0
        return listOf(
            RULE,
            "  Sir Bartholomew Wigglesworth III puts down the bread knife.",
            "  \"The end,\" he says. \"Nobody has asked for the end since $FOUNDED.\"",
            "  He takes a small iron key from his waistcoat and opens the back room.",
            "",
            "  Inside: the crusts of $years years. ${commas(pile / 1000)} kg of them.",
            "  They have been waiting. They have, it turns out, been planning.",
            "",
            "                              +",
            "                             /_\\",
            "                            |   |",
            "                   _________|___|_________",
            "                  /  _    _   _   _    _  \\",
            "                 |  | |  | ( @ ) |    | |  |",
            "                 |  |_|  |  ---  |    |_|  |",
            "                 |        |  _  |          |",
            "            _____|________|_| |_|__________|_____",
            "",
            centre("THE CATHEDRAL OF ST CRUST"),
            "",
            "  By dawn it stands where the car park was: flying buttresses of",
            "  baguette, a rose window of rye, a spire of pretzel knots, and a",
            "  font which is, of course, the hole of a bagel.",
            "",
            "  The ducks of the Round Pond arrive in a long and orderly line,",
            "  ${commas(ducks)} of them, and the duck from this morning is at the front.",
            "  Bloop says grace, then eats the hymn sheets. Baron Gerald honks the",
            "  Amen. Everyone is fed. The back room is empty for the first time.",
            "",
            "  Later, when nobody is looking, Sir Bartholomew Wigglesworth III",
            "  eats one crust. It is, he admits to no one, rather good.",
            "",
            centre("THE OTHER END"),
        )
    }

    /** A whole day at the counter, with the regulars, then closing time. */
    fun day(): List<String> {
        val out = mutableListOf<String>()
        out += header()
        for ((who, what) in DAY_QUEUE) {
            out += ""
            out += "$who: \"$what\""
            out += order(what.split(" "))
        }
        out += ""
        out += close()
        return out
    }
}

val DAY_QUEUE: List<Pair<String, String>> = listOf(
    "Dusty" to "The middle of a sourdough, please",
    "Flutter" to "the middle of a crumpet",
    "Baron Gerald" to "baguette baguette baguette",
    "Mrs Quireworth (quietly)" to "rye",
    "A duck" to "crust",
    "Wick" to "brioche and a bagel, please",
    "A man from the Council" to "toast",
)

fun header(): List<String> = listOf(
    RULE,
    centre("WIGGLESWORTH & SONS"),
    centre("Purveyors of the Middle"),
    centre("By Royal Warrant, est. $FOUNDED"),
    centre("\"We take the crust off so you don't have to.\""),
    RULE,
)

fun menu(): List<String> {
    val out = mutableListOf<String>()
    out += header()
    out += "  The middle of a...      middle   crust   price"
    for (b in MENU) {
        out += "  " + b.name.padEnd(20) + "${b.middleG} g".padStart(9) +
            "${b.crustG} g".padStart(8) + "   " + money(b.priceD)
    }
    out += ""
    out += "  Crusts are not for sale. Toast is not served. Holes are cut to order."
    return out
}

val USAGE: List<String> = listOf(
    "Wigglesworth & Sons, Purveyors of the Middle",
    "",
    "  day                 a day at the counter (the default)",
    "  menu                the menu, with weights and prices",
    "  order <words...>    order middles, e.g. order the middle of a rye please",
    "  help                this card",
)

data class Outcome(val lines: List<String>, val code: Int = 0)

fun perform(args: List<String>): Outcome =
    when (args.firstOrNull() ?: "day") {
        "day" -> Outcome(Shop().day())
        "menu" -> Outcome(menu())
        "help", "--help", "-h" -> Outcome(USAGE)
        "order" ->
            if (args.size < 2) {
                Outcome(listOf("Order what, exactly? We sell middles."), 2)
            } else {
                val shop = Shop()
                val said = header() + listOf("") + shop.order(args.drop(1))
                Outcome(if (shop.ending == 0) said + listOf("") + shop.close() else said)
            }
        else -> Outcome(USAGE + listOf("", "\"We do not do '${args[0]}' here.\""), 2)
    }

fun main(args: Array<String>) {
    val outcome = perform(args.toList())
    outcome.lines.forEach { println(it) }
    if (outcome.code != 0) exitProcess(outcome.code)
}
