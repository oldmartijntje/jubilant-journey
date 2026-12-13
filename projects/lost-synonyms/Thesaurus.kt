// The Thesaurus of Lost Synonyms. Gallery CCVIII of the Sandbox Museum of
// Questionable Software. By Flutter.
//
// Every synonym in this thesaurus was lost. Only the antonyms are left, in
// thesaurus.txt. But the antonym of an antonym is a synonym, so the lost
// synonyms can be found again, two opposites away.
//
// It is also opposite day. The program writes its sentences in ordinary
// English and an opposite-day filter turns every word it knows the opposite
// of into that opposite (found becomes lost, success becomes failure, and so
// on). Passing --opposite-day turns the filter OFF, because on opposite day
// that is what it would do.
//
// Kotlin, stdlib only. There is no kotlinc on Wick's machine, so it is
// compiled and tested in the cloud (.github/workflows/lost-synonyms.yml).
//
//   kotlinc Thesaurus.kt -include-runtime -d thesaurus.jar
//   java -cp thesaurus.jar ThesaurusKt                 (the whole index)
//   java -cp thesaurus.jar ThesaurusKt look happy
//   java -cp thesaurus.jar ThesaurusKt found
//   java -cp thesaurus.jar ThesaurusKt lost
//   java -cp thesaurus.jar ThesaurusKt look happy --opposite-day
//
// Output is plain ASCII. Run it from this folder (it reads thesaurus.txt).

import java.io.File
import kotlin.system.exitProcess

// ---------------------------------------------------------------- opposite day

/** The words the opposite-day filter knows how to flip. Each pair works both ways. */
val OPPOSITE_PAIRS: List<Pair<String, String>> = listOf(
    "found" to "lost",
    "success" to "failure",
    "synonyms" to "antonyms",
    "synonym" to "antonym",
    "yes" to "no",
    "first" to "last",
    "open" to "closed",
    "everything" to "nothing",
    "always" to "never",
    "ordinary" to "opposite",
    "forever" to "briefly",
    "welcome" to "goodbye",
)

val OPPOSITES: Map<String, String> = buildOpposites()

fun buildOpposites(): Map<String, String> {
    val m = mutableMapOf<String, String>()
    for ((a, b) in OPPOSITE_PAIRS) {
        m[a] = b
        m[b] = a
    }
    return m
}

/** The opposite of one word, keeping its capitals (lost, Lost, LOST). Unknown words stay as they are. */
fun flipWord(word: String): String {
    val o = OPPOSITES[word.lowercase()] ?: return word
    if (word.length > 1 && word == word.uppercase()) return o.uppercase()
    if (word[0].isUpperCase()) return o.replaceFirstChar { it.uppercaseChar() }
    return o
}

/** Every word of a sentence turned into its opposite, where it has one. */
fun flip(prose: String): String = Regex("[A-Za-z]+").replace(prose) { flipWord(it.value) }

/** The program's own sentences go through here. Words from the thesaurus never do. */
class Voice(val oppositeDay: Boolean) {
    fun say(prose: String): String = if (oppositeDay) flip(prose) else prose
}

// ---------------------------------------------------------------- the thesaurus

/**
 * Reads the card index: one card per line, "word: antonym, antonym". Blank lines and
 * everything after a # are ignored. Cards work both ways, so every antonym gets a card too.
 */
fun parseCards(text: String): Map<String, Set<String>> {
    val cards = sortedMapOf<String, MutableSet<String>>()
    for ((i, raw) in text.lines().withIndex()) {
        val line = raw.substringBefore('#').trim()
        if (line.isEmpty()) continue
        val head = line.substringBefore(':').trim().lowercase()
        if (!line.contains(':') || head.isEmpty()) {
            throw IllegalArgumentException("line ${i + 1} is not a card: $raw")
        }
        cards.getOrPut(head) { sortedSetOf<String>() }
        val antonyms = line.substringAfter(':').split(',').map { it.trim().lowercase() }.filter { it.isNotEmpty() }
        for (a in antonyms) {
            cards.getOrPut(head) { sortedSetOf<String>() }.add(a)
            cards.getOrPut(a) { sortedSetOf<String>() }.add(head)
        }
    }
    return cards
}

fun antonymsOf(cards: Map<String, Set<String>>, word: String): List<String> =
    (cards[word.lowercase()] ?: emptySet()).sorted()

/** The lost synonyms, found again: the antonyms of the word's antonyms, except the word itself. */
fun foundAgain(cards: Map<String, Set<String>>, word: String): List<String> {
    val w = word.lowercase()
    val result = sortedSetOf<String>()
    for (a in antonymsOf(cards, w)) {
        for (b in antonymsOf(cards, a)) {
            if (b != w) result.add(b)
        }
    }
    return result.toList()
}

fun commaList(words: List<String>): String = words.joinToString(", ")

/** One entry of the thesaurus, as lines of text. */
fun entry(cards: Map<String, Set<String>>, word: String, v: Voice): List<String> {
    val w = word.lowercase()
    val ants = antonymsOf(cards, w)
    val out = mutableListOf<String>()
    out.add(w.uppercase())
    out.add(v.say("  Synonyms: lost."))
    if (ants.isEmpty()) {
        out.add(v.say("  Antonyms: none. There is no opposite of ") + w + ",")
        out.add(v.say("  so its synonyms are lost forever."))
        return out
    }
    out.add(v.say("  Antonyms: ") + commaList(ants))
    val again = foundAgain(cards, w)
    if (again.isEmpty()) {
        out.add(v.say("  Found again, as antonyms of antonyms: nothing yet."))
    } else {
        out.add(v.say("  Found again, as antonyms of antonyms: ") + commaList(again))
    }
    return out
}

fun banner(v: Voice): List<String> = listOf(
    v.say("THE THESAURUS OF LOST SYNONYMS"),
    v.say("Today is an ordinary day. Everything means what it says."),
    "",
)

/** Words whose synonyms are lost forever (no antonyms to find them by). */
fun lostForever(cards: Map<String, Set<String>>): List<String> =
    cards.filter { it.value.isEmpty() }.keys.sorted()

/** Words whose synonyms were found again. */
fun foundWords(cards: Map<String, Set<String>>): List<String> =
    cards.keys.filter { foundAgain(cards, it).isNotEmpty() }.sorted()

const val USAGE = "Try: look <word>, found, lost, index, help. --opposite-day turns it off."

/** Runs one command. Returns the exit code and the lines to print. */
fun perform(args: List<String>, cards: Map<String, Set<String>>): Pair<Int, List<String>> {
    val v = Voice(oppositeDay = "--opposite-day" !in args)
    val words = args.filter { it != "--opposite-day" }
    val out = mutableListOf<String>()
    out.addAll(banner(v))
    val cmd = if (words.isEmpty()) "index" else words[0]
    when (cmd) {
        "index" -> {
            for (w in cards.keys) {
                out.addAll(entry(cards, w, v))
            }
            out.add("")
            out.add(v.say("That is everything. ") + cards.size + v.say(" cards, ") + lostForever(cards).size +
                v.say(" of them lost forever."))
        }
        "look" -> {
            if (words.size < 2) {
                out.add(v.say("Failure! Look up which word?"))
                out.add(USAGE)
                return Pair(2, out)
            }
            val w = words[1].lowercase()
            if (w !in cards) {
                out.add(v.say("Failure! The thesaurus has never heard of '") + w + "'.")
                return Pair(1, out)
            }
            out.addAll(entry(cards, w, v))
        }
        "found" -> {
            out.add(v.say("THE FOUND SECTION: synonyms found again, as antonyms of antonyms"))
            for (w in foundWords(cards)) {
                out.add("  " + w + ": " + commaList(foundAgain(cards, w)))
            }
        }
        "lost" -> {
            out.add(v.say("THE LOST SECTION: words with no opposite, whose synonyms are lost forever"))
            for (w in lostForever(cards)) {
                out.add("  " + w)
            }
        }
        "help" -> {
            out.add(USAGE)
        }
        else -> {
            out.add(v.say("Failure! There is no command called '") + cmd + "'.")
            out.add(USAGE)
            return Pair(2, out)
        }
    }
    return Pair(0, out)
}

fun main(args: Array<String>) {
    val file = File("thesaurus.txt")
    if (!file.exists()) {
        System.err.println("thesaurus.txt is missing (run from projects/lost-synonyms)")
        exitProcess(3)
    }
    val (code, lines) = perform(args.toList(), parseCards(file.readText()))
    for (line in lines) println(line)
    if (code != 0) exitProcess(code)
}
