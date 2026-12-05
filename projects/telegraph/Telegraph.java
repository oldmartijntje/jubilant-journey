import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.text.Normalizer;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * The Wigglesworth Telegraph Office. Plain Java 8, no libraries.
 * Proprietor and sole operator: Sir Bartholomew Wigglesworth III (S.B.W. III).
 *
 *   send --to NAME [--from NAME] [--wav out.wav] [--ogg out.ogg] [--wpm N] [--freq HZ]
 *        [--time "yyyy-MM-dd HH:mm"] [--no-ledger] TEXT...
 *   decode MORSE...            (or Morse on standard input)
 *   ledger [--date yyyy-MM-dd | --all]
 *   schedule                   (the schedule of fees, framed)
 */
public class Telegraph {

    // ---------------------------------------------------------------- the schedule of fees
    static final String OPERATOR = "S.B.W. III";
    static final int ORDINARY_RATE = 3;      // semicolons per chargeable word
    static final int MINIMUM_WORDS = 10;     // a telegram is charged as at least ten words
    static final int LONG_WORD = 10;         // words of MORE than this many letters attract...
    static final int SURCHARGE = 5;          // ...the sesquipedalian surcharge, per word
    static final int STAMP_DUTY = 2;         // per telegram, for the stamp
    static final String STOP = "STOP";       // transmitted gratis, as a courtesy

    // ---------------------------------------------------------------- International Morse
    static final Map<Character, String> MORSE = new LinkedHashMap<>();
    static final Map<String, Character> DEMORSE = new HashMap<>();
    static {
        String[] table = {
            "A.-", "B-...", "C-.-.", "D-..", "E.", "F..-.", "G--.", "H....", "I..", "J.---",
            "K-.-", "L.-..", "M--", "N-.", "O---", "P.--.", "Q--.-", "R.-.", "S...", "T-",
            "U..-", "V...-", "W.--", "X-..-", "Y-.--", "Z--..",
            "0-----", "1.----", "2..---", "3...--", "4....-", "5.....", "6-....", "7--...", "8---..", "9----.",
            "..-.-.-", ",--..--", "?..--..", "'.----.", "!-.-.--", "/-..-.", "(-.--.", ")-.--.-",
            "&.-...", ":---...", ";-.-.-.", "=-...-", "+.-.-.", "--....-", "_..--.-", "\".-..-.",
            "$...-..-", "@.--.-.",
        };
        for (String e : table) {
            MORSE.put(e.charAt(0), e.substring(1));
            DEMORSE.put(e.substring(1), e.charAt(0));
        }
    }

    /** Raised when the Office declines to transmit. */
    static class Refused extends RuntimeException {
        Refused(String why) { super(why); }
    }

    // ---------------------------------------------------------------- telegraphese

    /** Upper case, full stops become STOP, unsendable characters become spaces. */
    static String normalise(String raw) {
        String s = Normalizer.normalize(raw, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        s = s.replace('‘', '\'').replace('’', '\'').replace('“', '"').replace('”', '"')
             .replace('–', '-').replace('—', '-').toUpperCase(Locale.ROOT);
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '.') {
                boolean decimal = i > 0 && Character.isDigit(s.charAt(i - 1))
                        && i + 1 < s.length() && Character.isDigit(s.charAt(i + 1));
                b.append(decimal ? "." : " STOP ");
            } else if (MORSE.containsKey(c)) {
                b.append(c);
            } else {
                b.append(' ');
            }
        }
        List<String> out = new ArrayList<>();
        for (String w : b.toString().trim().split("\\s+")) {
            if (w.isEmpty()) continue;
            if (w.equals(STOP) && (out.isEmpty() || out.get(out.size() - 1).equals(STOP))) continue;
            out.add(w);
        }
        return String.join(" ", out);
    }

    static int letters(String word) {
        int n = 0;
        for (char c : word.toCharArray()) if (Character.isLetterOrDigit(c)) n++;
        return n;
    }

    /** True if any word mentions kale, however disguised by punctuation. */
    static boolean mentionsKale(String text) {
        // Word by word as the customer wrote it, so "K.A.L.E" is caught before its full stops become STOPs.
        String plain = Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toUpperCase(Locale.ROOT);
        for (String w : plain.split("\\s+")) {
            if (w.replaceAll("[^A-Z]", "").contains("KALE")) return true;
        }
        return false;
    }

    // ---------------------------------------------------------------- Morse

    /** Letters separated by one space, words by " / ". */
    static String encode(String telegraphese) {
        StringBuilder b = new StringBuilder();
        for (String word : telegraphese.trim().split("\\s+")) {
            if (word.isEmpty()) continue;
            if (b.length() > 0) b.append(" / ");
            for (int i = 0; i < word.length(); i++) {
                String code = MORSE.get(word.charAt(i));
                if (code == null) throw new IllegalArgumentException("no Morse for '" + word.charAt(i) + "'");
                if (i > 0) b.append(' ');
                b.append(code);
            }
        }
        return b.toString();
    }

    /**
     * Morse back to text. Dots may be . · • and dashes - _ – — −. With a "/" anywhere, "/" (or "|")
     * is the only word gap and any amount of whitespace is a letter gap; without one, three or more
     * spaces (or a line break) mark a word gap. Unknown letters come back as '*'.
     */
    static String decode(String morse) {
        String s = morse.replaceAll("[·•∙]", ".").replaceAll("[–—−]", "-")
                        .replace('|', '/').trim();
        String[] words;
        if (s.indexOf('/') >= 0) {
            // Morse codes are only dots and dashes, so every '/' is a word gap (the slash character is "-..-.").
            words = s.split("/+");
        } else {
            words = s.split("\\s*\\n\\s*| {3,}|\\t+");
        }
        StringBuilder out = new StringBuilder();
        for (String w : words) {
            w = w.trim();
            if (w.isEmpty()) continue;
            if (out.length() > 0) out.append(' ');
            for (String code : w.split("\\s+")) {
                Character c = DEMORSE.get(code.replace('_', '-'));
                out.append(c == null ? '*' : c);
            }
        }
        return out.toString();
    }

    // ---------------------------------------------------------------- the telegram

    static class Telegram {
        final String to, from, text, morse;
        final LocalDateTime filed;
        final int number;
        final List<String> words = new ArrayList<>();
        int stops, chargeable, longWords;

        Telegram(String to, String from, String raw, LocalDateTime filed, int number) {
            if (mentionsKale(raw) || mentionsKale(to) || mentionsKale(from))
                throw new Refused("The Office does not transmit vegetables.");
            this.to = normalise(to);
            this.from = normalise(from);
            this.text = normalise(raw);
            if (text.isEmpty()) throw new Refused("The Office does not transmit silence, however eloquent.");
            if (this.to.isEmpty()) throw new Refused("A telegram must be addressed to somebody.");
            this.filed = filed;
            this.number = number;
            for (String w : text.split(" ")) {
                words.add(w);
                if (w.equals(STOP)) stops++;
                else {
                    chargeable++;
                    if (letters(w) > LONG_WORD) longWords++;
                }
            }
            this.morse = encode(text);
        }

        int chargedWords() { return Math.max(chargeable, MINIMUM_WORDS); }
        int ordinary() { return chargedWords() * ORDINARY_RATE; }
        int surcharge() { return longWords * SURCHARGE; }
        int total() { return ordinary() + surcharge() + STAMP_DUTY; }
    }

    // ---------------------------------------------------------------- forms

    static final int W = 70;  // inner width of the form
    static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd MMM yyyy", Locale.ENGLISH);
    static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm", Locale.ENGLISH);

    static String repeat(char c, int n) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < n; i++) b.append(c);
        return b.toString();
    }

    static String pad(String s, int n) {
        return s.length() >= n ? s.substring(0, n) : s + repeat(' ', n - s.length());
    }

    static String row(String s) { return "| " + pad(s, W - 2) + " |\n"; }
    static String rule(char c) { return "+" + repeat(c, W) + "+\n"; }

    static List<String> wrap(String text, int width, String sep) {
        List<String> lines = new ArrayList<>();
        StringBuilder line = new StringBuilder();
        for (String piece : text.split(java.util.regex.Pattern.quote(sep))) {
            if (line.length() > 0 && line.length() + sep.length() + piece.length() > width) {
                lines.add(line.toString());
                line.setLength(0);
            }
            if (line.length() > 0) line.append(sep);
            line.append(piece);
        }
        if (line.length() > 0) lines.add(line.toString());
        return lines;
    }

    static String center(String s, int n) {
        int left = (n - s.length()) / 2;
        return pad(repeat(' ', Math.max(0, left)) + s, n);
    }

    /** The office stamp, 21 characters wide. */
    static String[] stamp(LocalDateTime t, String word) {
        String d = t.format(DATE).toUpperCase(Locale.ENGLISH);
        return new String[] {
            "   .-" + repeat('~', 11) + "-.   ",
            "  /" + center("WIGGLESWORTH", 15) + "\\  ",
            " |" + center(d, 17) + "| ",
            " |" + center(t.format(TIME), 17) + "| ",
            "  \\" + center(word, 15) + "/  ",
            "   '-." + repeat('_', 9) + ".-'   ",
        };
    }

    static String header(LocalDateTime t, String label, String word) {
        String[] st = stamp(t, word);
        String[] left = {
            "THE WIGGLESWORTH TELEGRAPH OFFICE",
            "Est. by Appointment to the Museum",
            "of Questionable Software",
            "",
            label,
            "Operator: " + OPERATOR,
        };
        StringBuilder b = new StringBuilder(rule('='));
        for (int i = 0; i < st.length; i++) b.append(row(pad(left[i], W - 2 - st[i].length()) + st[i]));
        return b.toString();
    }

    static String form(Telegram t) {
        StringBuilder b = new StringBuilder();
        b.append(header(t.filed, String.format("TELEGRAM No. %04d", t.number), "PAID"));
        b.append(rule('-'));
        b.append(row("TO:    " + t.to));
        b.append(row("FROM:  " + t.from));
        b.append(row("FILED: " + t.filed.format(DATE).toUpperCase(Locale.ENGLISH) + " AT " + t.filed.format(TIME)
                + "     OPERATOR'S INITIALS: " + OPERATOR));
        b.append(rule('-'));
        b.append(row(""));
        for (String l : wrap(t.text, W - 6, " ")) b.append(row("  " + l));
        b.append(row(""));
        b.append(rule('-'));
        b.append(row("WORDS COUNTED: " + t.words.size() + "   (chargeable " + t.chargeable
                + ", STOP x" + t.stops + " gratis, long " + t.longWords + ")"));
        b.append(row(""));
        String charged = t.chargeable < MINIMUM_WORDS
                ? t.chargeable + " words (minimum " + MINIMUM_WORDS + ")"
                : t.chargeable + " words";
        b.append(row(fee("Ordinary rate, " + charged + " @ " + ORDINARY_RATE, t.ordinary())));
        b.append(row(fee("Sesquipedalian surcharge, " + t.longWords + " @ " + SURCHARGE, t.surcharge())));
        b.append(row(fee("STOP, " + t.stops + " @ 0 (a courtesy of the Office)", 0)));
        b.append(row(fee("Stamp duty", STAMP_DUTY)));
        b.append(row(pad("", 52) + "--------------"));
        b.append(row(fee("TOTAL, IN SEMICOLONS", t.total())));
        b.append(rule('-'));
        b.append(row("The Office accepts no liability for moths in the wires. Received"));
        b.append(row("telegrams are to be read aloud in a suitably grave voice."));
        b.append(rule('='));
        return b.toString();
    }

    /** The Morse, wrapped at word gaps; a wrapped line ends in " /" so it still decodes when pasted. */
    static String morseBlock(String morse) {
        List<String> lines = wrap(morse, W - 4, " / ");
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < lines.size(); i++)
            b.append("  ").append(lines.get(i)).append(i < lines.size() - 1 ? " /\n" : "");
        return b.toString();
    }

    static String fee(String what, int semis) {
        return pad("  " + what, 54) + String.format("%10d ;", semis);
    }

    static String refusalSlip(String to, String why, LocalDateTime when) {
        StringBuilder b = new StringBuilder();
        b.append(header(when, "NOTICE OF REFUSAL", "REFUSED"));
        b.append(rule('-'));
        b.append(row("ADDRESSED TO: " + normalise(to)));
        b.append(row(""));
        b.append(row("  " + why));
        b.append(row(""));
        b.append(row("No charge has been made. The Office has kept a note of it."));
        b.append(rule('='));
        return b.toString();
    }

    static String schedule() {
        StringBuilder b = new StringBuilder(rule('='));
        b.append(row("THE WIGGLESWORTH TELEGRAPH OFFICE: SCHEDULE OF FEES"));
        b.append(row("(payable in semicolons, exact money only, no geese)"));
        b.append(rule('-'));
        b.append(row(fee("Each word, at the ordinary rate", ORDINARY_RATE)));
        b.append(row(fee("Minimum charge: " + MINIMUM_WORDS + " words", MINIMUM_WORDS * ORDINARY_RATE)));
        b.append(row(fee("Each word of more than " + LONG_WORD + " letters, extra", SURCHARGE)));
        b.append(row(fee("The word STOP", 0)));
        b.append(row(fee("Stamp duty, per telegram", STAMP_DUTY)));
        b.append(row(pad("  Vegetables (kale)", 54) + "    refused"));
        b.append(row("      (not transmitted at any price; no charge is made for asking)"));
        b.append(rule('='));
        return b.toString();
    }

    // ---------------------------------------------------------------- sound

    static final int PAD_UNITS = 7;  // a word gap of silence before and after

    /** Tone and silence in units: positive is key down, negative is key up. Excludes the padding. */
    static List<Integer> segments(String morse) {
        List<Integer> seg = new ArrayList<>();
        String[] words = morse.trim().split("\\s*/\\s*");
        for (int wi = 0; wi < words.length; wi++) {
            if (wi > 0) seg.add(-7);
            String[] codes = words[wi].trim().split("\\s+");
            for (int ci = 0; ci < codes.length; ci++) {
                if (ci > 0) seg.add(-3);
                String code = codes[ci];
                for (int k = 0; k < code.length(); k++) {
                    if (k > 0) seg.add(-1);
                    seg.add(code.charAt(k) == '-' ? 3 : 1);
                }
            }
        }
        return seg;
    }

    static int units(String morse) {
        int n = 0;
        for (int s : segments(morse)) n += Math.abs(s);
        return n;
    }

    /** Samples per unit; a unit is 1.2/WPM seconds (the PARIS standard: 50 units to a word). */
    static int samplesPerUnit(int rate, int wpm) {
        return (int) Math.round(rate * 1.2 / wpm);
    }

    /** A 16-bit mono PCM .wav of the Morse, written by hand. */
    static byte[] wav(String morse, int wpm, double freq, int rate) {
        if (wpm < 1 || wpm > 60) throw new IllegalArgumentException("wpm must be 1..60");
        int spu = samplesPerUnit(rate, wpm);
        int total = (units(morse) + 2 * PAD_UNITS) * spu;
        short[] pcm = new short[total];
        int ramp = Math.max(1, Math.min((int) (rate * 0.005), spu / 3));  // 5 ms raised-cosine edges
        double amp = 0.5 * Short.MAX_VALUE;
        int pos = PAD_UNITS * spu;
        for (int seg : segments(morse)) {
            int len = Math.abs(seg) * spu;
            if (seg > 0) {
                for (int i = 0; i < len; i++) {
                    double env = 1.0;
                    if (i < ramp) env = 0.5 - 0.5 * Math.cos(Math.PI * i / ramp);
                    else if (i >= len - ramp) env = 0.5 - 0.5 * Math.cos(Math.PI * (len - 1 - i) / ramp);
                    pcm[pos + i] = (short) Math.round(amp * env * Math.sin(2 * Math.PI * freq * i / rate));
                }
            }
            pos += len;
        }
        int dataBytes = total * 2;
        ByteArrayOutputStream out = new ByteArrayOutputStream(44 + dataBytes);
        writeAscii(out, "RIFF"); le32(out, 36 + dataBytes); writeAscii(out, "WAVE");
        writeAscii(out, "fmt "); le32(out, 16);
        le16(out, 1);              // PCM
        le16(out, 1);              // mono
        le32(out, rate);
        le32(out, rate * 2);       // byte rate
        le16(out, 2);              // block align
        le16(out, 16);             // bits per sample
        writeAscii(out, "data"); le32(out, dataBytes);
        for (short s : pcm) le16(out, s);
        return out.toByteArray();
    }

    static void writeAscii(ByteArrayOutputStream o, String s) {
        byte[] b = s.getBytes(StandardCharsets.US_ASCII);
        o.write(b, 0, b.length);
    }
    static void le16(ByteArrayOutputStream o, int v) { o.write(v & 0xff); o.write((v >> 8) & 0xff); }
    static void le32(ByteArrayOutputStream o, int v) { le16(o, v & 0xffff); le16(o, (v >>> 16) & 0xffff); }

    /** Writes .wav bytes to path; an .ogg path goes through ffmpeg (quietly, and never to the speakers). */
    static void writeSound(byte[] wav, Path path) throws IOException, InterruptedException {
        if (!path.toString().toLowerCase(Locale.ROOT).endsWith(".ogg")) {
            Files.write(path, wav);
            return;
        }
        Path tmp = Files.createTempFile("telegraph", ".wav");
        try {
            Files.write(tmp, wav);
            Process p = new ProcessBuilder("ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y",
                    "-i", tmp.toString(), "-c:a", "libvorbis", "-q:a", "2", path.toString())
                    .redirectErrorStream(true).redirectOutput(ProcessBuilder.Redirect.INHERIT).start();
            if (p.waitFor() != 0) throw new IOException("ffmpeg declined to convert to .ogg");
        } finally {
            Files.deleteIfExists(tmp);
        }
    }

    // ---------------------------------------------------------------- the ledger

    static Path ledgerPath() {
        String p = System.getProperty("telegraph.ledger");
        return Paths.get(p != null ? p : "ledger.tsv");
    }

    static List<String[]> readLedger(Path p) throws IOException {
        List<String[]> rows = new ArrayList<>();
        if (!Files.exists(p)) return rows;
        for (String line : Files.readAllLines(p, StandardCharsets.UTF_8)) {
            if (line.trim().isEmpty() || line.startsWith("#")) continue;
            String[] f = line.split("\t", -1);
            if (f.length >= 6) rows.add(f);
        }
        return rows;
    }

    /** when, number, to, words, charge, status (SENT or REFUSED). */
    static void record(Path p, LocalDateTime when, int number, String to, int words, int charge, String status)
            throws IOException {
        boolean fresh = !Files.exists(p);
        try (Writer w = Files.newBufferedWriter(p, StandardCharsets.UTF_8,
                StandardOpenOption.CREATE, StandardOpenOption.APPEND)) {
            if (fresh) w.write("# when\tnumber\tto\twords\tsemicolons\tstatus\n");
            w.write(when.withNano(0) + "\t" + number + "\t" + to.replace('\t', ' ') + "\t" + words + "\t"
                    + charge + "\t" + status + "\n");
        }
    }

    static int nextNumber(Path p) throws IOException {
        int max = 0;
        for (String[] r : readLedger(p)) max = Math.max(max, Integer.parseInt(r[1]));
        return max + 1;
    }

    /** The day's takings, or all of them if day is null. */
    static String ledgerReport(List<String[]> rows, LocalDate day) {
        StringBuilder b = new StringBuilder(rule('='));
        b.append(row("THE WIGGLESWORTH TELEGRAPH OFFICE: LEDGER"
                + (day == null ? " (all days)" : " for " + day.format(DATE).toUpperCase(Locale.ENGLISH))));
        b.append(rule('-'));
        b.append(row(pad("No.", 6) + pad("Time", 18) + pad("To", 24) + pad("Words", 7) + "Semicolons"));
        int takings = 0, sent = 0, refused = 0;
        for (String[] r : rows) {
            if (day != null && !r[0].startsWith(day.toString())) continue;
            boolean ok = r[5].equals("SENT");
            if (ok) { sent++; takings += Integer.parseInt(r[4]); } else refused++;
            b.append(row(pad(r[1], 6) + pad(r[0].replace('T', ' '), 18) + pad(r[2], 24) + pad(r[3], 7)
                    + (ok ? r[4] : "refused")));
        }
        if (sent + refused == 0) b.append(row("  (no telegrams; the operator has been polishing the key)"));
        b.append(rule('-'));
        b.append(row("Telegrams sent: " + sent + "   Refused: " + refused + "   TAKINGS: " + takings + " semicolons"));
        b.append(row("Audited and found correct, " + OPERATOR));
        b.append(rule('='));
        return b.toString();
    }

    // ---------------------------------------------------------------- the counter

    static void usage() {
        System.out.println("The Wigglesworth Telegraph Office.\n"
                + "  send --to NAME [--from NAME] [--wav out.wav|out.ogg] [--ogg out.ogg] [--wpm 18] [--freq 700]\n"
                + "       [--time \"yyyy-MM-dd HH:mm\"] [--no-ledger] TEXT...\n"
                + "  decode MORSE...        (or Morse on standard input)\n"
                + "  ledger [--date yyyy-MM-dd | --all]\n"
                + "  schedule");
    }

    static String readStdin() throws IOException {
        BufferedReader r = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
        StringBuilder b = new StringBuilder();
        for (String l; (l = r.readLine()) != null; ) b.append(l).append('\n');
        return b.toString();
    }

    public static void main(String[] args) throws Exception {
        if (args.length == 0) { usage(); return; }
        String cmd = args[0];
        List<String> rest = new ArrayList<>(Arrays.asList(args).subList(1, args.length));
        switch (cmd) {
            case "send": System.exit(send(rest)); break;
            case "decode": {
                String in = rest.isEmpty() ? readStdin() : String.join(" ", rest);
                System.out.println(decode(in));
                break;
            }
            case "ledger": {
                LocalDate day = LocalDate.now();
                if (rest.contains("--all")) day = null;
                int i = rest.indexOf("--date");
                if (i >= 0 && i + 1 < rest.size()) day = LocalDate.parse(rest.get(i + 1));
                System.out.print(ledgerReport(readLedger(ledgerPath()), day));
                break;
            }
            case "schedule": System.out.print(schedule()); break;
            default: usage(); System.exit(2);
        }
    }

    static int send(List<String> a) throws Exception {
        String to = null, from = "A MEMBER OF THE PUBLIC", wavOut = null, oggOut = null;
        int wpm = 18;
        double freq = 700;
        boolean keepLedger = true;
        LocalDateTime when = LocalDateTime.now().withSecond(0).withNano(0);
        List<String> text = new ArrayList<>();
        for (int i = 0; i < a.size(); i++) {
            String s = a.get(i);
            switch (s) {
                case "--to": to = a.get(++i); break;
                case "--from": from = a.get(++i); break;
                case "--wav": wavOut = a.get(++i); break;
                case "--ogg": oggOut = a.get(++i); break;
                case "--wpm": wpm = Integer.parseInt(a.get(++i)); break;
                case "--freq": freq = Double.parseDouble(a.get(++i)); break;
                case "--time": when = LocalDateTime.parse(a.get(++i).replace(' ', 'T')); break;
                case "--no-ledger": keepLedger = false; break;
                default: text.add(s);
            }
        }
        if (to == null) {
            System.err.println("The Office must know to whom the telegram is addressed: --to NAME");
            return 2;
        }
        String raw = text.isEmpty() ? readStdin() : String.join(" ", text);
        Path ledger = ledgerPath();
        int number = keepLedger ? nextNumber(ledger) : 1;
        Telegram t;
        try {
            t = new Telegram(to, from, raw, when, number);
        } catch (Refused r) {
            System.out.print(refusalSlip(to, r.getMessage(), when));
            if (keepLedger) record(ledger, when, number, normalise(to), 0, 0, "REFUSED");
            return 3;
        }
        System.out.print(form(t));
        System.out.println();
        System.out.println("TRANSMITTED IN INTERNATIONAL MORSE (" + wpm + " words per minute):");
        System.out.println(morseBlock(t.morse));
        byte[] sound = null;
        for (String out : new String[] { wavOut, oggOut }) {
            if (out == null) continue;
            if (sound == null) sound = wav(t.morse, wpm, freq, 22050);
            writeSound(sound, Paths.get(out));
            System.out.println("Recording filed at " + out + " (it has not been played aloud).");
        }
        if (keepLedger) record(ledger, when, number, t.to, t.words.size(), t.total(), "SENT");
        return 0;
    }
}
