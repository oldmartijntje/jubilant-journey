import java.util.*;

/** The Night Bus's MOT. Plain Java 8, no JUnit: run it and it exits non-zero if anything fails. */
public class NightBusTest {
    static int passed = 0, failed = 0;

    static void check(boolean ok, String what) {
        if (ok) passed++;
        else { failed++; System.out.println("FAIL: " + what); }
    }

    static int minutes(String line) {
        int m = Integer.parseInt(line.substring(0, 2)) * 60 + Integer.parseInt(line.substring(3, 5));
        return m < 12 * 60 ? m + 1440 : m;  // after midnight counts as later
    }

    public static void main(String[] args) {
        // Same seed, same night.
        check(new NightBus(42).run().report().equals(new NightBus(42).run().report()), "seed 42 is deterministic");
        check(!new NightBus(1).run().report().equals(new NightBus(2).run().report()), "different seeds give different nights");

        boolean sawKale = false, sawGeraldLoop = false, sawGeraldTerminus = false, sawStolen = false, sawSoupNoMayor = false;
        for (long seed = 0; seed < 600; seed++) {
            NightBus b = new NightBus(seed).run();
            String rep = b.report();
            check(b.allHome(), "seed " + seed + ": everyone gets home");
            check(b.fareBox <= (b.riders.size() - 1) * NightBus.FARE, "seed " + seed + ": fare box never holds more than the fares");
            check(!rep.contains("Baron Gerald gets on, pays"), "seed " + seed + ": Gerald never pays");
            check(rep.contains("Sir Bartholomew Wigglesworth III gets on, pays 2 semicolons, takes seat 1."), "seed " + seed + ": Sir B. takes the front seat");

            // The clock only goes forwards.
            int last = -1;
            for (String line : b.log) {
                int m = minutes(line);
                check(m >= last, "seed " + seed + ": time goes forwards at " + line);
                last = m;
            }
            // Nobody gets off before they get on, and everyone gets on exactly once.
            for (NightBus.Rider r : b.riders) {
                int on = -1, off = -1, ons = 0;
                for (int i = 0; i < b.log.size(); i++) {
                    if (b.log.get(i).contains("+ " + r.name + " gets on")) { on = i; ons++; }
                    if (b.log.get(i).contains("- " + r.name + " ")) off = i;
                }
                check(ons == 1 && on >= 0 && off > on, "seed " + seed + ": " + r.name + " gets on once, then off");
            }
            // The seat map never puts one passenger in two seats.
            Set<String> seen = new HashSet<String>();
            for (String row : b.snapshot.split("\n")) {
                String t = row.trim();
                if (t.length() > 4 && Character.isDigit(t.charAt(3)) && !t.contains("(empty)")) {
                    String who = t.substring(5, Math.min(t.length(), 28)).trim();
                    check(seen.add(who), "seed " + seed + ": " + who + " sits in only one seat");
                }
            }
            check(b.snapshot.contains("Mayor Mittens") && b.snapshot.contains("~ |"), "seed " + seed + ": the Mayor is on the heater");
            if (b.kaleIncidents > 0) { sawKale = true; check(b.delay >= 3, "seed " + seed + ": kale costs three minutes"); }
            if (rep.contains("having been round the pond")) sawGeraldLoop = true;
            if (rep.contains("Baron Gerald gets off and waves")) sawGeraldTerminus = true;
            if (rep.contains("one semicolon from the fare box")) sawStolen = true;
            if (rep.contains("the Mayor is not on board yet")) sawSoupNoMayor = true;
            check(!rep.contains("Gerald wishes") || !rep.contains("round the pond, satisfied") ||
                  rep.indexOf("Gerald wishes") < rep.indexOf("round the pond"), "seed " + seed + ": Gerald only wishes if he is aboard");
        }
        check(sawKale, "kale turns up on some nights");
        check(sawGeraldLoop && sawGeraldTerminus, "Gerald sometimes goes round the pond, sometimes to the end");
        check(sawStolen, "Bloop sometimes raids the fare box");
        check(!sawSoupNoMayor, "the soup flask is only opened at the café stop, after the Mayor boards");

        // Timetable and clock.
        check(NightBus.clock(23 * 60 + 59).equals("23:59") && NightBus.clock(24 * 60).equals("00:00"), "the clock wraps at midnight");
        String tt = new NightBus(1).timetable();
        check(tt.contains("The Porch") && tt.contains("23:40") && tt.contains("Dawn Depot") && tt.contains("00:14"), "the timetable runs 23:40 to 00:14");
        check(NightBus.STOPS.length == NightBus.HOPS.length + 1, "one hop between each pair of stops");

        System.out.println(passed + " checks passed, " + failed + " failed.");
        System.out.println(failed == 0 ? "MOT certificate issued. The Night Bus is roadworthy." : "The Night Bus stays in the depot.");
        if (failed > 0) System.exit(1);
    }
}
