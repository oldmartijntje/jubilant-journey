import java.nio.file.*;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

/** The Office's inspection. Plain Java 8, no JUnit: run it and it exits non-zero if anything fails. */
public class TelegraphTest {
    static int passed = 0, failed = 0;

    static void check(boolean ok, String what) {
        if (ok) passed++;
        else { failed++; System.out.println("FAIL: " + what); }
    }

    static void eq(Object got, Object want, String what) {
        check(Objects.equals(got, want), what + " (got <" + got + ">, want <" + want + ">)");
    }

    static boolean refuses(String to, String text) {
        try { new Telegraph.Telegram(to, "TESTER", text, T0, 1); return false; }
        catch (Telegraph.Refused r) { return r.getMessage().contains("vegetables"); }
    }

    static int le32(byte[] b, int at) {
        return (b[at] & 0xff) | (b[at + 1] & 0xff) << 8 | (b[at + 2] & 0xff) << 16 | (b[at + 3] & 0xff) << 24;
    }
    static int le16(byte[] b, int at) { return (short) ((b[at] & 0xff) | (b[at + 1] & 0xff) << 8); }
    static String ascii(byte[] b, int at) { return new String(b, at, 4, java.nio.charset.StandardCharsets.US_ASCII); }

    static final LocalDateTime T0 = LocalDateTime.of(2026, 12, 5, 23, 40);

    public static void main(String[] args) throws Exception {
        // ------------------------------------------------ Morse round trip, every character
        check(Telegraph.MORSE.size() == 54, "54 characters in the table (26 + 10 + 18), got " + Telegraph.MORSE.size());
        Set<String> codes = new HashSet<>(Telegraph.MORSE.values());
        check(codes.size() == Telegraph.MORSE.size(), "no two characters share a code");
        for (Map.Entry<Character, String> e : Telegraph.MORSE.entrySet()) {
            String c = String.valueOf(e.getKey());
            eq(Telegraph.encode(c), e.getValue(), "encode " + c);
            eq(Telegraph.decode(e.getValue()), c, "decode " + e.getValue());
            check(e.getValue().matches("[.-]+"), "code for " + c + " is dots and dashes");
        }
        StringBuilder all = new StringBuilder();
        for (char c : Telegraph.MORSE.keySet()) all.append(c);
        eq(Telegraph.decode(Telegraph.encode(all.toString())), all.toString(), "the whole table as one word");
        eq(Telegraph.encode("SOS"), "... --- ...", "SOS");
        eq(Telegraph.encode("HI MUM"), ".... .. / -- ..- --", "word gap is ' / '");
        eq(Telegraph.encode("A/B"), ".- -..-. -...", "the slash character is not a word gap");
        eq(Telegraph.decode(".- -..-. -..."), "A/B", "and decodes back to a slash");

        String msg = Telegraph.normalise("Arrive porch 2340. Bring tea, 3.5 crumpets & no fuss! (Really?) \"Yes\": @ $9 = +1 - 2_x; 'ok'");
        eq(Telegraph.decode(Telegraph.encode(msg)), msg, "a message with punctuation round-trips");

        // ------------------------------------------------ decode tolerance
        eq(Telegraph.decode("   ....   ..  /   --   ..-   --   "), "HI MUM", "extra spaces around a slash");
        eq(Telegraph.decode(".... ..//-- ..- --"), "HI MUM", "doubled slash, no spaces");
        eq(Telegraph.decode(".... .. | -- ..- --"), "HI MUM", "bar as a word gap");
        eq(Telegraph.decode(".... ..   -- ..- --"), "HI MUM", "three spaces as a word gap when there is no slash");
        eq(Telegraph.decode(".... ..\n-- ..- --"), "HI MUM", "line break as a word gap");
        eq(Telegraph.decode("••• ——— ···"), "SOS", "typographic dots and dashes");
        eq(Telegraph.decode("... ___ ..."), "SOS", "underscores as dashes");
        eq(Telegraph.decode("........"), "*", "an unknown letter is a star");
        eq(Telegraph.decode(""), "", "silence decodes to nothing");

        // ------------------------------------------------ telegraphese and STOP
        eq(Telegraph.normalise("Arrive porch. Bring tea."), "ARRIVE PORCH STOP BRING TEA STOP", "full stops become STOP");
        eq(Telegraph.normalise("Hello... world"), "HELLO STOP WORLD", "an ellipsis is one STOP");
        eq(Telegraph.normalise("Done STOP."), "DONE STOP", "STOP then a full stop is one STOP");
        eq(Telegraph.normalise(". Leading"), "LEADING", "no STOP before anything has been said");
        eq(Telegraph.normalise("pi is 3.14."), "PI IS 3.14 STOP", "a decimal point is kept");
        eq(Telegraph.normalise("  café\tnaïve  "), "CAFE NAIVE", "accents and whitespace tidied");
        eq(Telegraph.normalise("it’s #1 ~ok~"), "IT'S 1 OK", "curly quote kept, unsendables dropped");
        eq(Telegraph.normalise("Go stop Stop STOP"), "GO STOP", "consecutive STOPs collapse");

        // ------------------------------------------------ word and fee counting
        Telegraph.Telegram g = new Telegraph.Telegram("Baron Gerald", "Sir B.", "Arrive porch 2340. Bring tea.", T0, 7);
        eq(g.words.size(), 7, "words counted, STOPs included");
        eq(g.stops, 2, "two STOPs");
        eq(g.chargeable, 5, "five chargeable words");
        eq(g.longWords, 0, "no long words");
        eq(g.chargedWords(), Telegraph.MINIMUM_WORDS, "short telegram charged at the minimum");
        eq(g.total(), 10 * 3 + 0 + 2, "minimum charge plus stamp duty");
        eq(g.to, "BARON GERALD", "addressee in telegraphese");
        eq(g.from, "SIR B STOP", "even the sender's full stop becomes STOP");

        String twelve = "one two three four five six seven eight nine ten eleven twelve";
        Telegraph.Telegram t12 = new Telegraph.Telegram("X", "Y", twelve, T0, 1);
        eq(t12.total(), 12 * 3 + 2, "twelve plain words");
        String stops = twelve + " stop stop. stop";
        eq(new Telegraph.Telegram("X", "Y", twelve.replace(" ", ". "), T0, 1).total(), 12 * 3 + 2, "STOP is free of charge");
        eq(new Telegraph.Telegram("X", "Y", stops, T0, 1).stops, 1, "trailing STOPs collapse to one");

        Telegraph.Telegram lng = new Telegraph.Telegram("X", "Y",
                "Extraordinary circumstances. Tenletters elevenlette unquestionably", T0, 1);
        eq(lng.longWords, 4, "words over ten letters: EXTRAORDINARY, CIRCUMSTANCES, ELEVENLETTE, UNQUESTIONABLY (TENLETTERS is not over)");
        eq(lng.total(), 10 * 3 + 4 * 5 + 2, "sesquipedalian surcharge");
        eq(Telegraph.letters("2340-HRS"), 7, "letters and digits counted, hyphen not");
        eq(new Telegraph.Telegram("X", "Y", "MOTH-ENTHUSIASTS", T0, 1).longWords, 1, "a long hyphenated word is surcharged");
        eq(new Telegraph.Telegram("X", "Y", "MOTH-LAMPS", T0, 1).longWords, 0, "a short hyphenated word is not");

        // ------------------------------------------------ kale
        check(refuses("Baron Gerald", "ARRIVE PORCH 2340 STOP BRING NO KALE STOP"), "even NO KALE is refused");
        check(refuses("X", "kale"), "lower case kale");
        check(refuses("X", "K.a.l.e"), "kale with full stops");
        check(refuses("X", "Kale-flavoured crisps"), "hyphenated kale");
        check(refuses("X", "Kaleidoscope"), "the Office is cautious about kaleidoscopes");
        check(refuses("Mr Kale", "Hello"), "kale in the address");
        check(!refuses("X", "Bring KAL E"), "KAL and E are separate words, and not kale");
        check(!refuses("X", "Cabbage"), "cabbage is not kale (the Office has views, but not on cabbage)");
        try { new Telegraph.Telegram("X", "Y", " . . ", T0, 1); check(false, "silence should be refused"); }
        catch (Telegraph.Refused r) { check(true, "silence refused"); }

        // ------------------------------------------------ the form
        String form = Telegraph.form(g);
        check(form.contains("S.B.W. III"), "operator's initials on the form");
        check(form.contains("TELEGRAM No. 0007"), "telegram number");
        check(form.contains("05 DEC 2026"), "date stamp");
        check(form.contains("23:40"), "time");
        check(form.contains("PAID"), "stamped PAID");
        check(form.contains("WORDS COUNTED: 7"), "words counted on the form");
        check(form.contains("32 ;"), "total charge on the form");
        for (String line : form.split("\n"))
            check(line.length() == Telegraph.W + 2, "form line is " + (Telegraph.W + 2) + " wide: [" + line + "]");
        String slip = Telegraph.refusalSlip("Baron Gerald", "The Office does not transmit vegetables.", T0);
        check(slip.contains("The Office does not transmit vegetables.") && slip.contains("REFUSED"), "refusal slip");

        String longMsg = Telegraph.normalise("Arrive porch 2340. Bring no vegetables whatsoever. Extraordinary circumstances. Regards to the goose.");
        String block = Telegraph.morseBlock(Telegraph.encode(longMsg));
        check(block.contains("\n"), "a long message wraps");
        for (String line : block.split("\n")) check(line.length() <= Telegraph.W, "Morse line fits: " + line);
        eq(Telegraph.decode(block), longMsg, "the printed, wrapped Morse decodes back to the telegram");

        // ------------------------------------------------ timing: PARIS is 50 units with its word gap
        eq(Telegraph.units(Telegraph.encode("PARIS")), 43, "PARIS is 43 units");
        eq(Telegraph.units(Telegraph.encode("PARIS PARIS")), 43 + 7 + 43, "word gap is 7 units");
        eq(Telegraph.units("."), 1, "dot is 1 unit");
        eq(Telegraph.units("-"), 3, "dash is 3 units");
        eq(Telegraph.units(".-"), 1 + 1 + 3, "gap within a letter is 1 unit");
        eq(Telegraph.units(". ."), 1 + 3 + 1, "gap between letters is 3 units");
        eq(Telegraph.units(". / ."), 1 + 7 + 1, "gap between words is 7 units");

        // ------------------------------------------------ the .wav
        int rate = 22050;
        for (int wpm : new int[] { 5, 12, 18, 20, 25, 40 }) {
            String m = Telegraph.encode("PARIS PARIS");
            byte[] w = Telegraph.wav(m, wpm, 700, rate);
            int spu = Telegraph.samplesPerUnit(rate, wpm);
            check(Math.abs(spu - rate * 1.2 / wpm) <= 0.5, wpm + " wpm: unit is 1.2/wpm seconds");
            int samples = (93 + 2 * Telegraph.PAD_UNITS) * spu;
            eq(ascii(w, 0), "RIFF", wpm + " wpm: RIFF");
            eq(le32(w, 4), 36 + samples * 2, wpm + " wpm: RIFF size");
            eq(ascii(w, 8), "WAVE", wpm + " wpm: WAVE");
            eq(ascii(w, 12), "fmt ", wpm + " wpm: fmt chunk");
            eq(le32(w, 16), 16, "fmt size");
            eq(le16(w, 20), 1, "PCM");
            eq(le16(w, 22), 1, "mono");
            eq(le32(w, 24), rate, "sample rate");
            eq(le32(w, 28), rate * 2, "byte rate");
            eq(le16(w, 32), 2, "block align");
            eq(le16(w, 34), 16, "16-bit");
            eq(ascii(w, 36), "data", "data chunk");
            eq(le32(w, 40), samples * 2, wpm + " wpm: data length");
            eq(w.length, 44 + samples * 2, wpm + " wpm: file length");
            // Two PARISes plus a word gap plus the padding is (50 + 50 + 14 - 7)... in seconds:
            double secs = samples / (double) rate, want = (93 + 14) * 1.2 / wpm;
            check(Math.abs(secs - want) < 0.001 * 107, wpm + " wpm: duration " + secs + "s ~ " + want + "s");
        }
        // Silence where there should be silence, soft edges where the key goes down.
        byte[] w = Telegraph.wav(".", 20, 700, rate);
        int spu = Telegraph.samplesPerUnit(rate, 20);
        int start = Telegraph.PAD_UNITS * spu, peak = 0;
        for (int i = 0; i < start; i++) check(le16(w, 44 + 2 * i) == 0, "leading silence at " + i);
        for (int i = start; i < start + spu; i++) peak = Math.max(peak, Math.abs(le16(w, 44 + 2 * i)));
        check(peak > 10000 && peak <= Short.MAX_VALUE / 2 + 1, "tone is half volume, peak " + peak);
        check(Math.abs(le16(w, 44 + 2 * start)) < 50, "tone starts softly");
        check(Math.abs(le16(w, 44 + 2 * (start + spu - 1))) < 50, "tone ends softly");
        check(Math.abs(le16(w, 44 + 2 * (start + 3))) < 0.1 * peak, "the edge ramps up rather than clicking");
        for (int i = start + spu; i < w.length / 2 - 22; i++) check(le16(w, 44 + 2 * i) == 0, "trailing silence at " + i);

        // ------------------------------------------------ determinism
        check(Arrays.equals(Telegraph.wav(g.morse, 18, 700, rate), Telegraph.wav(g.morse, 18, 700, rate)), "same telegram, same .wav");
        check(!Arrays.equals(Telegraph.wav(g.morse, 18, 700, rate), Telegraph.wav(g.morse, 18, 600, rate)), "pitch matters");
        eq(Telegraph.form(new Telegraph.Telegram("Baron Gerald", "Sir B.", "Arrive porch 2340. Bring tea.", T0, 7)), form, "same telegram, same form");
        eq(Telegraph.encode(Telegraph.normalise(twelve)), Telegraph.encode(Telegraph.normalise(twelve)), "same Morse");

        // ------------------------------------------------ the ledger
        Path tmp = Files.createTempFile("telegraph-ledger", ".tsv");
        Files.delete(tmp);
        try {
            eq(Telegraph.nextNumber(tmp), 1, "an empty ledger starts at No. 1");
            Telegraph.record(tmp, T0, 1, "BARON GERALD", 7, 32, "SENT");
            Telegraph.record(tmp, T0.plusMinutes(5), 2, "BARON GERALD", 0, 0, "REFUSED");
            Telegraph.record(tmp, T0.plusMinutes(10), 3, "WICK", 12, 38, "SENT");
            Telegraph.record(tmp, T0.minusDays(1), 4, "DUSTY", 10, 32, "SENT");
            eq(Telegraph.nextNumber(tmp), 5, "numbers carry on");
            List<String[]> rows = Telegraph.readLedger(tmp);
            eq(rows.size(), 4, "four entries");
            String today = Telegraph.ledgerReport(rows, LocalDate.of(2026, 12, 5));
            check(today.contains("TAKINGS: 70 semicolons"), "the day's takings exclude refusals and yesterday");
            check(today.contains("Telegrams sent: 2   Refused: 1"), "the day's counts");
            check(!today.contains("DUSTY"), "yesterday's telegram not in today's ledger");
            check(Telegraph.ledgerReport(rows, null).contains("TAKINGS: 102 semicolons"), "all-time takings");
            check(Telegraph.ledgerReport(rows, LocalDate.of(2027, 1, 1)).contains("polishing the key"), "an empty day");
        } finally {
            Files.deleteIfExists(tmp);
        }

        System.out.println(passed + " checks passed, " + failed + " failed.");
        System.out.println(failed == 0 ? "The Office is in good order. S.B.W. III" : "The Office is closed for repairs.");
        if (failed > 0) System.exit(1);
    }
}
