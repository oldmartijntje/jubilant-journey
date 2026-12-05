import java.util.*;

/**
 * The Night Bus: after curfew, a little bus takes the museum's residents home.
 *
 * It is a discrete-event simulation: a priority queue of events (the bus
 * arrives at a stop, someone boards, someone gets off, something happens),
 * popped in time order. A seed decides who turns up and what goes wrong, so
 * the same seed always gives the same night.
 *
 * By Wick. Java 8 or newer, no libraries.
 */
public class NightBus {

    // ------------------------------------------------------------- the route
    static final String[] STOPS = {
        "The Porch", "Gift Shop", "Museum Café", "Gerald's Pond", "The Cloakroom",
        "Observatory Steps", "Lamp Row", "Bloop's Burrow", "Dawn Depot"
    };
    /** Minutes from one stop to the next. */
    static final int[] HOPS = { 4, 3, 5, 2, 6, 3, 4, 7 };
    static final int DEPART = 23 * 60 + 40;   // 23:40, just after the porch light
    static final int SEATS = 6;
    static final int FARE = 2;                // semicolons

    // ------------------------------------------------------------ passengers
    static final class Rider {
        final String name, quirk;
        final int from, to;
        boolean aboard, home, paid;
        int seat = -1;
        Rider(String name, int from, int to, String quirk) {
            this.name = name; this.from = from; this.to = to; this.quirk = quirk;
        }
    }

    static List<Rider> regulars() {
        List<Rider> r = new ArrayList<Rider>();
        r.add(new Rider("Dusty", 0, 6, "reads a bedtime book by the bus lamp"));
        r.add(new Rider("Flutter", 0, 6, "bonks the bus lamp"));
        r.add(new Rider("Sir Bartholomew Wigglesworth III", 0, 5, "insists on the front seat"));
        r.add(new Rider("Baron Gerald", 3, 4, "honks"));  // his stop is decided by the seed, see the constructor
        r.add(new Rider("Bloop", 1, 7, "eats the ticket"));
        r.add(new Rider("Mayor Mittens", 2, 8, "sleeps on the heater"));
        r.add(new Rider("Mrs Quireworth", 4, 8, "knits very quietly"));
        return r;
    }

    // ---------------------------------------------------------------- events
    static final int ARRIVE = 0, ALIGHT = 1, BOARD = 2, INCIDENT = 3;

    static final class Event implements Comparable<Event> {
        final int time, kind, stop, order;
        final Rider who;
        final String text;
        Event(int time, int kind, int stop, Rider who, String text, int order) {
            this.time = time; this.kind = kind; this.stop = stop; this.who = who; this.text = text; this.order = order;
        }
        public int compareTo(Event o) {
            if (time != o.time) return Integer.compare(time, o.time);
            if (kind != o.kind) return Integer.compare(kind, o.kind);  // people get off before others get on
            return Integer.compare(order, o.order);
        }
    }

    // ------------------------------------------------------------ simulation
    final long seed;
    final Random rng;
    final List<Rider> riders;
    final PriorityQueue<Event> queue = new PriorityQueue<Event>();
    final List<String> log = new ArrayList<String>();
    final Rider[] seats = new Rider[SEATS];
    int fareBox = 0, delay = 0, order = 0, honks = 0, kaleIncidents = 0;
    boolean geraldStanding = false;
    /** The seat map is drawn as the bus leaves this stop (the Observatory). */
    static final int MAP_STOP = 5;
    String snapshot = "";

    NightBus(long seed) {
        this.seed = seed;
        this.rng = new Random(seed);
        this.riders = regulars();
        // Gerald gets on at his pond and rides the bus one whole loop of the
        // pond, which is to say one stop, then gets off at the pond again
        // (the bus goes round it). On some nights he stays on to the end.
        Rider g = riders.get(3);
        riders.set(3, new Rider(g.name, 3, rng.nextInt(3) == 0 ? 8 : 4, g.quirk));
    }

    void push(int time, int kind, int stop, Rider who, String text) {
        queue.add(new Event(time, kind, stop, who, text, order++));
    }

    static String clock(int minutes) {
        int m = ((minutes % 1440) + 1440) % 1440;
        return String.format("%02d:%02d", m / 60, m % 60);
    }

    void say(int time, String text) { log.add(clock(time) + "  " + text); }

    /** Run the night. Returns this, for chaining. */
    NightBus run() {
        int t = DEPART;
        for (int s = 0; s < STOPS.length; s++) {
            push(t, ARRIVE, s, null, null);
            if (s < HOPS.length) t += HOPS[s];
        }
        // The night's incidents, decided by the seed.
        for (int s = 0; s < STOPS.length - 1; s++) push(timeOf(s) + 2, INCIDENT, s, null, "moment");
        push(timeOf(MAP_STOP + 1) - 1, INCIDENT, MAP_STOP, null, "snapshot");
        if (rng.nextInt(4) == 0) {
            int at = 1 + rng.nextInt(STOPS.length - 2);
            push(timeOf(at) + 1, INCIDENT, at, null, "kale");
        }
        if (rng.nextInt(3) == 0) push(timeOf(5) + 1, INCIDENT, 5, null, "shooting star");
        if (rng.nextBoolean()) push(timeOf(2) + 1, INCIDENT, 2, null, "soup");

        while (!queue.isEmpty()) handle(queue.poll());
        return this;
    }

    int timeOf(int stop) {
        int t = DEPART;
        for (int s = 0; s < stop; s++) t += HOPS[s];
        return t;
    }

    void handle(Event e) {
        int now = e.time + delay;
        switch (e.kind) {
            case ARRIVE: arrive(now, e.stop); break;
            case ALIGHT: alight(now, e.who); break;
            case BOARD: board(now, e.who); break;
            case INCIDENT: incident(now, e); break;
        }
    }

    void arrive(int now, int stop) {
        if (stop == 0) say(now, "The porch light clicks on. The Night Bus pulls away from " + STOPS[0] + ".");
        else if (stop == STOPS.length - 1) say(now, "Terminus: " + STOPS[stop] + ". The engine ticks as it cools.");
        else say(now, "Next stop: " + STOPS[stop] + ".");
        for (Rider r : riders) if (r.aboard && r.to == stop) push(now - delay, ALIGHT, stop, r, null);
        for (Rider r : riders) if (!r.aboard && !r.home && r.from == stop) push(now - delay, BOARD, stop, r, null);
    }

    void board(int now, Rider r) {
        r.aboard = true;
        String pay;
        if (r.name.equals("Baron Gerald")) {
            pay = "does not pay (\"a baron does not carry change\") and honks at the driver";
            honks++; delay += 1;
        } else if (r.name.equals("Bloop")) {
            r.paid = true; fareBox += FARE;
            pay = "pays " + FARE + " semicolons, takes the ticket and eats it";
            if (fareBox > FARE && rng.nextBoolean()) { fareBox -= 1; pay += ", and then one semicolon from the fare box"; }
        } else {
            r.paid = true; fareBox += FARE;
            pay = "pays " + FARE + " semicolons";
        }
        int seat = pickSeat(r);
        String where;
        if (seat >= 0) { seats[seat] = r; r.seat = seat; where = "takes seat " + (seat + 1); }
        else if (r.name.equals("Baron Gerald")) { geraldStanding = true; where = "stands in the aisle (standing room: one goose)"; }
        else where = "squeezes in on the step";
        say(now, "  + " + r.name + " gets on, " + pay + ", " + where + ".");
    }

    int pickSeat(Rider r) {
        if (r.name.startsWith("Sir Bartholomew")) {
            if (seats[0] != null) {  // move whoever is there, with great dignity
                Rider moved = seats[0];
                int free = firstFree(1);
                if (free >= 0) { seats[free] = moved; moved.seat = free; }
                seats[0] = null;
            }
            return 0;
        }
        if (r.name.equals("Mayor Mittens")) {
            int heater = SEATS - 1;  // the back seat, over the heater
            if (seats[heater] == null) return heater;
        }
        if (r.name.equals("Baron Gerald")) return -1;  // geese do not sit
        return firstFree(r.name.equals("Bloop") ? 2 : 1);
    }

    int firstFree(int from) {
        for (int i = from; i < SEATS; i++) if (seats[i] == null) return i;
        for (int i = 1; i < from; i++) if (seats[i] == null) return i;
        return -1;
    }

    void alight(int now, Rider r) {
        if (!r.aboard) return;
        r.aboard = false; r.home = true;
        if (r.seat >= 0) { seats[r.seat] = null; r.seat = -1; }
        if (r.name.equals("Baron Gerald")) geraldStanding = false;
        String bye;
        if (r.name.equals("Flutter")) bye = "gets off, bonks the stop's lamp too, and says goodnight to it";
        else if (r.name.equals("Mayor Mittens")) bye = "is carried off, still asleep, by the driver";
        else if (r.name.equals("Baron Gerald") && r.to == r.from + 1) bye = "gets off one stop later, having been round the pond, satisfied";
        else bye = "gets off and waves";
        say(now, "  - " + r.name + " " + bye + ".");
    }

    void incident(int now, Event e) {
        if ("moment".equals(e.text)) { moment(now); return; }
        if ("snapshot".equals(e.text)) { snapshot = seatMap(); return; }
        if ("kale".equals(e.text)) {
            kaleIncidents++; delay += 3;
            say(now, "  ! A leaf of KALE is found under a seat. The bus stops. Bloop hides behind Dusty."
                + " The driver removes the kale with tongs. Three minutes lost.");
        } else if ("shooting star".equals(e.text)) {
            StringBuilder w = new StringBuilder("  * A shooting star over the observatory. Everyone aboard makes a wish.");
            if (aboard("Bloop")) w.append(" Bloop wishes for semicolons.");
            if (aboard("Baron Gerald")) w.append(" Gerald wishes for a bigger pond.");
            if (aboard("Mrs Quireworth")) w.append(" Mrs Quireworth wishes, very quietly, for more wool.");
            say(now, w.toString());
        } else if ("soup".equals(e.text)) {
            boolean mayor = aboard("Mayor Mittens");
            say(now, mayor
                ? "  ! Someone opens a flask of soup. Mayor Mittens wakes, says \"banned\", and sleeps again. The flask is closed."
                : "  ! Someone opens a flask of soup. Nobody objects, because the Mayor is not on board yet.");
        }
        if (honks > 0 && rng.nextInt(5) == 0) { honks++; say(now, "  ~ HONK. (Gerald, for no reason.)"); }
    }

    boolean aboard(String name) {
        for (Rider r : riders) if (r.aboard && r.name.equals(name)) return true;
        return false;
    }

    /** Small things that happen between stops, depending on who is aboard. */
    void moment(int now) {
        List<String> m = new ArrayList<String>();
        if (aboard("Flutter")) {
            m.add("  ~ Flutter bonks the bus lamp. The lamp (Wick) flickers and says \"ow\", kindly.");
            m.add("  ~ Flutter hums the 3AM Synthwave hook. The driver joins in on the indicator: tick, tick.");
        }
        if (aboard("Dusty")) {
            m.add("  ~ Dusty reads a bedtime story aloud. Three passengers are asleep before the moral.");
            m.add("  ~ Dusty draws a little snowflake in the steam on the window.");
        }
        if (aboard("Sir Bartholomew Wigglesworth III")) {
            m.add("  ~ Sir Bartholomew Wigglesworth III asks for the window to be opened, then closed, then opened \"a monocle's width\".");
            m.add("  ~ Sir Bartholomew Wigglesworth III points out that the bus is, technically, on his land.");
        }
        if (aboard("Bloop")) {
            m.add("  ~ Bloop presses the STOP button eleven times. Nobody gets off.");
            m.add("  ~ Bloop finds a semicolon down the back of a seat. Crunch.");
        }
        if (aboard("Mrs Quireworth")) m.add("  ~ Mrs Quireworth knits the driver a scarf. It is one row long so far, and very quiet.");
        if (aboard("Mayor Mittens")) m.add("  ~ Mayor Mittens turns over on the heater. Everyone holds their breath. The Mayor stays asleep.");
        if (aboard("Baron Gerald")) {
            m.add("  ~ Baron Gerald looks out of the window at his own reflection and honks at it.");
            m.add("  ~ Baron Gerald reads the timetable upside down and announces it is wrong.");
        }
        m.add("  ~ The bus goes over a bump. Every passenger says \"oop\".");
        // The Night Bakery (projects/night-bakery, Dusty's) is on the route. Its loaves, from its menu:
        String[] loaves = { "Gerald's Pond Sourdough", "Mittens' No-Soup Rye", "Moth-Light Brioche",
                            "Sir Bartholomew's Crown Cob", "Mrs Quireworth's Seeded Bloomer", "Semicolon Pretzels" };
        String loaf = loaves[rng.nextInt(loaves.length)];
        m.add("  ~ The bus slows past the Night Bakery. The window glows and smells of " + loaf + "."
            + (aboard("Bloop") && loaf.startsWith("Semicolon") ? " Bloop's face is pressed flat against the glass." : " Everybody sighs."));
        m.add("  ~ A moth that is nobody we know taps at the window, admires the lamp, and flies on.");
        if (rng.nextInt(3) == 0) return;  // some hops are quiet
        String line = m.get(rng.nextInt(m.size()));
        if (line.contains("honks")) honks++;
        say(now, line);
    }

    // ---------------------------------------------------------------- output
    String seatMap() {
        StringBuilder b = new StringBuilder();
        b.append("        .-----------------------------.\n");
        b.append("        |  [DRIVER]    ( lamp: Wick ) |\n");
        for (int i = 0; i < SEATS; i++) {
            String who = seats[i] == null ? "(empty)" : seats[i].name;
            if (who.length() > 23) who = who.substring(0, 22) + ".";
            String note = (i == SEATS - 1) ? " heater" : "";
            b.append(String.format("        |  %d %-23s%-2s|%n", i + 1, who, note.isEmpty() ? "" : "~"));
        }
        b.append(String.format("        |  aisle: %-20s|%n", geraldStanding ? "a goose" : "clear"));
        b.append("        '--O-----------------------O--'\n");
        return b.toString();
    }

    String timetable() {
        StringBuilder b = new StringBuilder("THE NIGHT BUS: TIMETABLE (every night, after the porch light)\n\n");
        for (int s = 0; s < STOPS.length; s++) {
            String dots = new String(new char[Math.max(2, 28 - STOPS[s].length())]).replace('\0', '.');
            b.append("  ").append(STOPS[s]).append(' ').append(dots).append(' ').append(clock(timeOf(s))).append('\n');
        }
        b.append("\n  Fare: ").append(FARE).append(" semicolons. Geese ride free, they say. Kale may not be carried.\n");
        return b.toString();
    }

    String report() {
        StringBuilder b = new StringBuilder();
        b.append("THE NIGHT BUS, seed ").append(seed).append("\n");
        b.append("============================================\n");
        for (String line : log) b.append(line).append('\n');
        b.append("\n");
        b.append("Fare box: ").append(fareBox).append(" semicolons.");
        if (fareBox < (riders.size() - 1) * FARE) b.append(" (It should have more. Ask Bloop. Ask Gerald.)");
        b.append("\nHonks: ").append(honks).append(". Kale incidents: ").append(kaleIncidents)
         .append(". Minutes late: ").append(delay).append(".\n");
        b.append("Everyone home: ").append(allHome() ? "yes. Goodnight." : "no!").append('\n');
        return b.toString();
    }

    boolean allHome() {
        for (Rider r : riders) if (!r.home) return false;
        return true;
    }

    // ------------------------------------------------------------------ main
    public static void main(String[] args) {
        long seed = defaultSeed();
        boolean timetable = false, map = false;
        for (int i = 0; i < args.length; i++) {
            if (args[i].equals("--seed") && i + 1 < args.length) seed = Long.parseLong(args[++i]);
            else if (args[i].equals("--timetable")) timetable = true;
            else if (args[i].equals("--map")) map = true;
            else if (args[i].equals("--help") || args[i].equals("-h")) {
                System.out.println("usage: NightBus [--seed N] [--timetable] [--map]");
                return;
            } else { System.err.println("unknown option: " + args[i]); System.exit(2); }
        }
        NightBus bus = new NightBus(seed);
        if (timetable) { System.out.print(bus.timetable()); return; }
        bus.run();
        System.out.print(bus.report());
        if (map) {
            System.out.println("\nThe bus between " + STOPS[MAP_STOP] + " and " + STOPS[MAP_STOP + 1] + ":");
            System.out.print(bus.snapshot);
        }
    }

    /** Today's date as a seed, so each night has its own bus. */
    static long defaultSeed() {
        Calendar c = Calendar.getInstance();
        return c.get(Calendar.YEAR) * 10000L + (c.get(Calendar.MONTH) + 1) * 100L + c.get(Calendar.DAY_OF_MONTH);
    }
}
