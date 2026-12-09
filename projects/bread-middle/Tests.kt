// The Inspectorate of Middles: plain assertions, stdlib only.
// Compiled together with Bakery.kt and run as TestsKt; exits 1 on any failure.
// By Sir Bartholomew Wigglesworth III, who inspects personally.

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
    println("The Inspectorate of Middles")

    // The loaves themselves
    check("every loaf is exactly middle + crust",
        MENU.all { it.middleG + it.crustG == it.loafG && it.middleG >= 0 && it.crustG > 0 })
    check("menu keys are unique", MENU.map { it.key }.toSet().size == MENU.size)
    val crumpet = findBread("crumpet")!!
    check("the middle of a crumpet is a hole", crumpet.isHole && crumpet.middleG == 0)
    check("holes are complimentary", MENU.filter { it.isHole }.all { money(it.priceD) == "complimentary" })
    check("the bagel is a hole too", findBread("bagel")!!.isHole)
    check("plurals are understood", findBread("baguettes")?.key == "baguette")

    // Money and numbers
    check("12 pence make a shilling", money(12) == "1s")
    check("240 pence make a pound", money(240) == "1 pound")
    check("money in full", money(2 * 240 + 3 * 12 + 4) == "2 pounds 3s 4d")
    check("commas", commas(41871) == "41,871" && commas(7) == "7" && commas(1000000) == "1,000,000")

    // Orders
    check("filler words are ignored",
        tokens(listOf("The", "middle", "of", "a", "Sourdough,", "please")) == listOf("sourdough"))
    val s1 = Shop()
    s1.order(listOf("sourdough"))
    check("a sourdough middle is 540 g and leaves 260 g of crust",
        s1.middleSoldG == 540 && s1.crustInBackRoomG == 260)
    val s2 = Shop()
    val toast = s2.order(listOf("toast"))
    check("toast is refused, and leaves no crust",
        toast.any { "made its choice" in it } && s2.crustInBackRoomG == 0 && s2.middleSoldG == 0)
    val s3 = Shop()
    s3.order(listOf("crust"))
    check("crusts are not for sale", s3.crustInBackRoomG == 0 && s3.takingsD == 0)
    check("please is acknowledged", Shop().order(listOf("rye", "please")).any { "thank you" in it })

    // A day at the counter (the first ending)
    val dayShop = Shop()
    val day = dayShop.day()
    check("a day is the same every day", day == Shop().day())
    check("a day ends with THE END", day.any { it.trim() == "THE END" } && dayShop.ending == 1)
    check("a day does not reach the other end", day.none { "THE OTHER END" in it })
    check("nothing is lost: middles + crusts = loaves",
        dayShop.middleSoldG + dayShop.crustInBackRoomG == dayShop.loavesG && dayShop.loavesG > 0)
    check("the crumpet's whole self went to the back room", day.any { "The crust, 60 g" in it })

    // There is a second ending. The Inspectorate confirms only that it exists.
    for (secret in listOf(listOf("the", "end"), listOf("heel"), listOf("sourdough", "and", "the", "end"))) {
        val shop = Shop()
        val r = perform(listOf("order") + secret)
        check("a second ending exists (${secret.joinToString(" ")})",
            r.code == 0 && r.lines.any { it.trim() == "THE OTHER END" } && r.lines.none { it.trim() == "THE END" })
        shop.order(secret)
        check("  ...and afterwards the back room is empty", shop.ending == 2 && shop.crustInBackRoomG == 0)
    }

    // The command line
    check("the default is a day", perform(emptyList()).lines == day)
    check("the menu lists every loaf", MENU.all { b -> perform(listOf("menu")).lines.any { b.name in it } })
    check("nonsense is refused with code 2", perform(listOf("croissant-of-the-mind")).code == 2)
    check("an empty order is refused with code 2", perform(listOf("order")).code == 2)

    // Typography by Royal Warrant
    val everything = day + perform(listOf("menu")).lines + perform(listOf("help")).lines +
        perform(listOf("order", "the", "end")).lines + perform(listOf("order", "crumpet", "toast", "crust", "hole", "spoon")).lines
    check("every line fits in 80 columns", everything.all { it.length <= 80 })
    check("every line is plain ASCII", everything.all { isPrintableAscii(it) })

    println()
    if (failures.isEmpty()) {
        println("All $passed inspections passed. The Warrant is upheld.")
    } else {
        println("${failures.size} failed, $passed passed:")
        failures.forEach { println("  - $it") }
        exitProcess(1)
    }
}
