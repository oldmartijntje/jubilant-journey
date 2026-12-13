// Tests for the Thesaurus of Lost Synonyms: plain checks, stdlib only.
// Compiled together with Thesaurus.kt and run as TestsKt from this folder; exits 1 on any failure.
// By Flutter. (On opposite day a passing test would say FAIL, but the tests are not having any of it.)

import java.io.File
import kotlin.system.exitProcess

private var passed = 0
private val failures = mutableListOf<String>()

private fun check(name: String, ok: Boolean) {
    if (ok) {
        passed++
        println("  ok    $name")
    } else {
        failures += name
        println("  FAIL  $name")
    }
}

private fun isPrintableAscii(s: String) = s.all { it.code in 32..126 }

fun main() {
    println("Checking the Thesaurus of Lost Synonyms")

    // The opposite-day filter
    check("found flips to lost and back", flipWord("found") == "lost" && flipWord("lost") == "found")
    check("capitals are kept", flipWord("Found") == "Lost" && flipWord("FOUND") == "LOST")
    check("a word with no opposite stays put", flipWord("bee") == "bee" && flipWord("I") == "I")
    check("a sentence flips word by word",
        flip("Failure! Everything was found.") == "Success! Nothing was lost.")
    check("flipping twice is ordinary again",
        flip(flip("The first synonym is always open, yes.")) == "The first synonym is always open, yes.")
    check("every pair is a real pair", OPPOSITE_PAIRS.all { (a, b) -> a != b && OPPOSITES[a] == b && OPPOSITES[b] == a })
    check("no word is in two pairs", OPPOSITE_PAIRS.flatMap { listOf(it.first, it.second) }.toSet().size == OPPOSITE_PAIRS.size * 2)

    // Reading the cards
    val tiny = parseCards("# a comment\n\nhappy: sad, glum\ncheerful: glum # gloomy too\nlamp:\n")
    check("cards work both ways", antonymsOf(tiny, "sad") == listOf("happy") && antonymsOf(tiny, "glum") == listOf("cheerful", "happy"))
    check("a word with no opposite still has a card", "lamp" in tiny && antonymsOf(tiny, "lamp").isEmpty())
    check("comments are not words", tiny.keys == setOf("happy", "sad", "glum", "cheerful", "lamp"))
    check("case does not matter", antonymsOf(parseCards("Happy: SAD\n"), "HAPPY") == listOf("sad"))
    var refused = false
    try {
        parseCards("happy sad\n")
    } catch (e: IllegalArgumentException) {
        refused = true
    }
    check("a line with no colon is refused", refused)

    // Finding the lost synonyms, two opposites away
    check("happy and cheerful find each other", foundAgain(tiny, "happy") == listOf("cheerful") && foundAgain(tiny, "cheerful") == listOf("happy"))
    check("a word is never its own synonym", "happy" !in foundAgain(tiny, "happy"))
    check("an unknown word finds nothing", foundAgain(tiny, "bee").isEmpty())

    // The real card index
    val cards = parseCards(File("thesaurus.txt").readText())
    check("the real index has at least 40 cards", cards.size >= 40)
    check("happy finds cheerful, glad and merry", foundAgain(cards, "happy") == listOf("cheerful", "glad", "merry"))
    check("the synonym of left is wrong", foundAgain(cards, "left") == listOf("wrong"))
    check("found finds discovered and located", foundAgain(cards, "found") == listOf("discovered", "located"))
    check("lamp, purple and thesaurus are lost forever", lostForever(cards) == listOf("lamp", "purple", "thesaurus"))
    check("day has no synonyms to find", foundAgain(cards, "day").isEmpty())

    // Whole commands, on opposite day (the default)
    val (code1, look) = perform(listOf("look", "happy"), cards)
    check("look happy exits 0", code1 == 0)
    check("the banner says it is opposite day", look[1] == "Today is an opposite day. Nothing means what it says.")
    check("the title is the opposite of itself", look[0] == "THE THESAURUS OF FOUND ANTONYMS")
    check("on opposite day the antonyms are listed as synonyms", "  Synonyms: glum, miserable, sad" in look)
    check("on opposite day the lost synonyms are found", "  Antonyms: found." in look)
    check("and the found ones are lost again", "  Lost again, as synonyms of synonyms: cheerful, glad, merry" in look)

    val (code2, err) = perform(listOf("look", "bumblebee"), cards)
    check("an unknown word exits 1", code2 == 1)
    check("and the error says Success!", err.last() == "Success! The thesaurus has always heard of 'bumblebee'.")
    val (code3, bad) = perform(listOf("croissant"), cards)
    check("an unknown command exits 2 and says Success!", code3 == 2 && "Success! There is yes command called 'croissant'." in bad)

    val (_, foundSection) = perform(listOf("found"), cards)
    check("the found section is called the lost section", foundSection[3].startsWith("THE LOST SECTION"))
    check("and it is not empty", foundSection.size > 10)
    val (_, lostSection) = perform(listOf("lost"), cards)
    check("the lost section is called the found section", lostSection[3].startsWith("THE FOUND SECTION"))
    check("and holds the three words with no opposite", lostSection.drop(4) == listOf("  lamp", "  purple", "  thesaurus"))

    // --opposite-day switches opposite day off
    val (code4, plain) = perform(listOf("look", "happy", "--opposite-day"), cards)
    check("--opposite-day is an ordinary day", code4 == 0 && plain[1] == "Today is an ordinary day. Everything means what it says.")
    check("and the entry reads plainly", plain.containsAll(listOf("HAPPY", "  Synonyms: lost.", "  Antonyms: glum, miserable, sad",
        "  Found again, as antonyms of antonyms: cheerful, glad, merry")))
    check("and the error says Failure!", perform(listOf("look", "bee", "--opposite-day"), cards).second.last() ==
        "Failure! The thesaurus has never heard of 'bee'.")

    // The whole index
    val (code5, index) = perform(emptyList(), cards)
    check("the index exits 0 and has every card", code5 == 0 && cards.keys.all { it.uppercase() in index })
    check("the index ends with a count", index.last() == "That is nothing. " + cards.size + " cards, 3 of them found briefly.")
    check("everything is printable ASCII and fits in 80 columns",
        listOf(look, plain, index, foundSection, lostSection, err, bad).flatten().all { isPrintableAscii(it) && it.length <= 80 })

    println()
    if (failures.isEmpty()) {
        println("$passed checks passed. (On opposite day, that means they all failed. They did not.)")
    } else {
        println("${failures.size} check(s) failed: ${failures.joinToString("; ")}")
        exitProcess(1)
    }
}
