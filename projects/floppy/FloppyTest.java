import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.TimeUnit;

/** The floppy's inspection. Plain Java, no libraries: java FloppyTest (run.sh test does it all). */
public class FloppyTest {
    static int passed = 0, failed = 0, skipped = 0;
    static final File WORK = new File(System.getProperty("floppy.work", "work"), "test");

    interface Check { void run() throws Exception; }

    static void test(String name, Check c) {
        try {
            c.run();
            passed++;
            System.out.println("  ok    " + name);
        } catch (Skip s) {
            skipped++;
            System.out.println("  skip  " + name + " (" + s.getMessage() + ")");
        } catch (Throwable t) {
            failed++;
            System.out.println("  FAIL  " + name + ": " + t);
        }
    }

    static final class Skip extends RuntimeException { Skip(String m) { super(m); } }

    static void ok(boolean b, String what) { if (!b) throw new AssertionError(what); }
    static void eq(Object want, Object got) { if (!want.equals(got)) throw new AssertionError("wanted " + want + ", got " + got); }

    static Floppy.Node bare() throws IOException { return Floppy.museumDisk(null, new ArrayList<File>()); }
    static byte[] disk() throws IOException { return Floppy.format(bare(), Floppy.LABEL); }

    static boolean complains(byte[] img, String about) {
        for (String s : Floppy.check(img)) if (s.contains(about)) return true;
        return false;
    }

    static boolean on(String prog) {
        for (String dir : System.getenv("PATH").split(File.pathSeparator)) if (new File(dir, prog).canExecute()) return true;
        return false;
    }

    static void walk(Floppy.Disk d, Floppy.Node n, String path) {
        for (Floppy.Node k : n.kids) {
            Floppy.Entry e = d.find(path + k.name);
            ok(e != null && e.isDir() == k.isDir(), "found " + path + k.name);
            if (k.isDir()) walk(d, k, path + k.name + "\\");
            else ok(Arrays.equals(k.data, d.read(e)), path + k.name + " reads back byte for byte");
        }
    }

    static String run(String... args) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        Floppy.run(args, new PrintStream(b, true, "UTF-8"));
        return new String(b.toByteArray(), StandardCharsets.UTF_8);
    }

    public static void main(String[] args) throws Exception {
        WORK.mkdirs();
        System.out.println("The floppy's inspection:");

        test("a fresh disk is exactly 1,474,560 bytes and the homemade fsck finds nothing", () -> {
            byte[] img = disk();
            eq(1474560, img.length);
            eq(new ArrayList<String>(), Floppy.check(img));
        });

        test("formatting twice gives the same bytes (no clocks, no dice)", () ->
                ok(Arrays.equals(disk(), disk()), "identical"));

        test("the boot sector: jump, OEM, BPB, label, serial, FAT12, 55 AA", () -> {
            byte[] b = disk();
            eq(0xEB, b[0] & 0xFF); eq(0x3C, b[1] & 0xFF); eq(0x90, b[2] & 0xFF);
            eq("FLUTTER ", new String(b, 3, 8, "US-ASCII"));
            eq(512, Floppy.get16(b, 11)); eq(1, b[13] & 0xFF); eq(1, Floppy.get16(b, 14)); eq(2, b[16] & 0xFF);
            eq(224, Floppy.get16(b, 17)); eq(2880, Floppy.get16(b, 19)); eq(0xF0, b[21] & 0xFF);
            eq(9, Floppy.get16(b, 22)); eq(18, Floppy.get16(b, 24)); eq(2, Floppy.get16(b, 26));
            eq(0x29, b[38] & 0xFF); eq(0x5AFED15C, Floppy.get32(b, 39));
            eq("SAVE ICON  ", new String(b, 43, 11, "US-ASCII")); eq("FAT12   ", new String(b, 54, 8, "US-ASCII"));
            eq(0x55, b[510] & 0xFF); eq(0xAA, b[511] & 0xFF);
        });

        test("the hand-assembled boot code ends where the message begins", () -> {
            byte[] code = Floppy.bootCode();
            int msg = (code[5] & 0xFF) | (code[6] & 0xFF) << 8;
            eq(0x7C00 + 0x3E + 29, msg);
            ok(new String(code, 29, code.length - 30, "US-ASCII").equals(Floppy.BOOT_MESSAGE), "message after the code");
            eq(0, (int) code[code.length - 1]);
            ok(0x3E + code.length <= 510, "fits before the signature");
        });

        test("both FATs open F0 FF FF and agree", () -> {
            byte[] b = disk();
            for (int i = 0; i < 2; i++) {
                int o = (1 + 9 * i) * 512;
                eq(0xF0, b[o] & 0xFF); eq(0xFF, b[o + 1] & 0xFF); eq(0xFF, b[o + 2] & 0xFF);
            }
            ok(Arrays.equals(Arrays.copyOfRange(b, 512, 512 * 10), Arrays.copyOfRange(b, 512 * 10, 512 * 19)), "FAT 1 = FAT 2");
        });

        test("FAT12 packing: 2,849 twelve-bit entries in and out again, neighbours untouched", () -> {
            byte[] fat = new byte[9 * 512];
            int[] want = new int[2849];
            Random r = new Random(1440);
            for (int i = 0; i < want.length; i++) { want[i] = r.nextInt(0x1000); Floppy.setFat(fat, i, want[i]); }
            for (int i = 0; i < want.length; i++) eq(want[i], Floppy.getFat(fat, i));
            byte[] two = new byte[3];
            Floppy.setFat(two, 0, 0xABC); Floppy.setFat(two, 1, 0x123);
            eq(0xBC, two[0] & 0xFF); eq(0x3A, two[1] & 0xFF); eq(0x12, two[2] & 0xFF);
        });

        test("8.3 names, the ~1 included", () -> {
            Set<String> t = new HashSet<String>();
            eq("README.MD", Floppy.shortName("README.md", t));
            eq("FLOPPY~1.JAV", Floppy.shortName("Floppy.java", t));
            eq("FLOPPY~2.JAV", Floppy.shortName("FloppyTest.java", t));
            eq("RUN.SH", Floppy.shortName("run.sh", t));
            eq("RUN~1.SH", Floppy.shortName("RUN.SH", t));
            eq("MYGRAN~1.TXT", Floppy.shortName("my grandmother's.txt", t));
            eq("BLOOP~1", Floppy.shortName(";;;", t));   // Bloop ate the whole name
            ok(Floppy.valid83("AUTOEXEC.BAT") && Floppy.valid83("MOTHS"), "good names");
            ok(!Floppy.valid83("..") && !Floppy.valid83("A/B") && !Floppy.valid83("TOOLONGNAME") && !Floppy.valid83("A.B.C"), "bad names");
        });

        test("every file on the disk reads back byte for byte, subdirectories too", () -> {
            Floppy.Node root = Floppy.museumDisk(new File(System.getProperty("floppy.home", ".")), new ArrayList<File>());
            byte[] img = Floppy.format(root, Floppy.LABEL);
            eq(new ArrayList<String>(), Floppy.check(img));
            walk(new Floppy.Disk(img), root, "");
        });

        test("Bloop ate every semicolon in AUTOEXEC.BAT, and the log says how many", () -> {
            Floppy.Disk d = new Floppy.Disk(disk());
            String bat = new String(d.read(d.find("AUTOEXEC.BAT")), "US-ASCII");
            ok(bat.indexOf(';') < 0, "no semicolons left");
            ok(bat.contains("PATH A:\\A:\\MOTHSA:\\SOURCE"), "the path is ruined");
            ok(bat.contains("\r\n"), "DOS line endings");
            eq(7, Floppy.count(Floppy.AUTOEXEC_AS_WRITTEN, ';'));
            ok(new String(d.read(d.find("BLOOP.LOG")), "US-ASCII").contains("ate 7 semicolons"), "the log");
        });

        test("DIR looks like DOS: label, serial, sizes, 12-13-26 11:40p, bytes free", () -> {
            byte[] img = disk();
            Floppy.Disk d = new Floppy.Disk(img);
            String s = Floppy.dir(d, "");
            ok(s.contains(" Volume in drive A is SAVE ICON"), s);
            ok(s.contains("Serial Number is 5AFE-D15C"), s);
            ok(s.contains("AUTOEXEC BAT        222 12-13-26  11:40p"), s);
            ok(s.contains("MOTHS        <DIR>"), s);
            long free = (long) (2847 - (d.clusters - d.freeClusters())) * 512;
            ok(s.contains(String.format("%,d bytes free", free)), s);
            ok(Floppy.dir(d, "moths").contains("SIRBARTH TXT"), "DIR MOTHS, any case");
        });

        test("the fsck notices a second FAT that disagrees", () -> {
            byte[] img = disk();
            img[10 * 512 + 7] ^= 0x01;
            ok(complains(img, "FAT 2 does not match"), "FAT mismatch");
        });

        test("the fsck notices a missing 55 AA and a wrong media byte", () -> {
            byte[] img = disk();
            img[511] = 0;
            img[21] = (byte) 0xF8;
            ok(complains(img, "55 AA") && complains(img, "media byte"), "both");
        });

        test("the fsck notices a cross-link, a size that lies, and a lost cluster", () -> {
            byte[] img = disk();
            int root = 19 * 512;
            int sav = Floppy.get16(img, root + 64 + 26);           // SAVEICON.TXT is the third entry
            Floppy.put16(img, root + 32 + 26, sav);                // AUTOEXEC.BAT now starts there too
            ok(complains(img, "cross-linked"), "cross-link");
            byte[] img2 = disk();
            Floppy.put32(img2, root + 64 + 28, 5000);              // SAVEICON.TXT claims 5,000 bytes
            ok(complains(img2, "needs 10 clusters"), "size");
            byte[] img3 = disk();
            for (int f = 0; f < 2; f++) {
                byte[] fat = Arrays.copyOfRange(img3, (1 + 9 * f) * 512, (10 + 9 * f) * 512);
                Floppy.setFat(fat, 2000, 0xFFF);
                System.arraycopy(fat, 0, img3, (1 + 9 * f) * 512, fat.length);
            }
            ok(complains(img3, "cluster 2000 is marked in use but nobody owns it"), "lost");
        });

        test("the fsck notices a second volume label and an illegal name", () -> {
            byte[] img = disk();
            int root = 19 * 512, free = root + 32 * 6;              // after the label, 4 files and MOTHS
            Floppy.dirEntry(img, free, Floppy.ascii("SOUP       "), Floppy.ATTR_VOLUME, 0, 0);
            Floppy.dirEntry(img, free + 32, Floppy.ascii("A/B     TXT"), Floppy.ATTR_ARCHIVE, 0, 0);
            ok(complains(img, "2 volume labels"), "labels");
            ok(complains(img, "A/B.TXT is not a legal 8.3 name"), "name");
        });

        test("extract copies everything into a folder, and refuses a name that could climb out", () -> {
            byte[] img = disk();
            File out = new File(WORK, "extract");
            if (out.exists()) for (File f : walkFiles(out)) f.delete();
            int n = Floppy.extract(new Floppy.Disk(img), 0, out);
            eq(7, n);
            ok(new String(Files.readAllBytes(new File(out, "MOTHS/DUSTY.TXT").toPath()), "US-ASCII").contains("Dusty is satisfied"), "Dusty");
            int root = 19 * 512;
            System.arraycopy(Floppy.ascii("..      TXT"), 0, img, root + 32, 11);
            try { Floppy.extract(new Floppy.Disk(img), 0, new File(WORK, "escape")); ok(false, "refused"); }
            catch (IOException e) { ok(e.getMessage().contains("strange name"), e.getMessage()); }
        });

        test("TYPE through the command line, and nonsense is told off", () -> {
            File img = new File(WORK, "cli.img");
            ok(run("format", "--bare", "--out", img.getPath()).contains("by hand"), "format");
            ok(run("type", img.getPath(), "moths/sirbarth.txt").contains("eight letters"), "type");
            ok(run("check", img.getPath()).contains("sound"), "check");
            try { run("type", img.getPath(), "KALE.TXT"); ok(false, "no kale"); }
            catch (IllegalArgumentException e) { ok(e.getMessage().contains("File not found"), e.getMessage()); }
            try { run("dir", img.getPath(), "SAVEICON.TXT"); ok(false, "a file is not a directory"); }
            catch (IllegalArgumentException e) { ok(e.getMessage().contains("Invalid directory"), e.getMessage()); }
            try { Floppy.format(bare(), "MUCH TOO LONG LABEL"); ok(false, "label"); }
            catch (IllegalArgumentException e) { ok(e.getMessage().contains("11"), e.getMessage()); }
        });

        test("a disk that is too full says so (Bloop suggests a second floppy)", () -> {
            Floppy.Node root = bare();
            root.add(new Floppy.Node("BIG.DAT", new byte[1474560]));
            try { Floppy.format(root, "FULL"); ok(false, "full"); }
            catch (IllegalArgumentException e) { ok(e.getMessage().contains("second floppy"), e.getMessage()); }
        });

        test("the noises: busy cylinders BRRRT, empty ones tk, and a quiet 8-bit WAV", () -> {
            byte[] img = disk();
            String n = Floppy.noise(img);
            ok(n.startsWith("ka-CHUNK") && n.contains("tk-BRRRT") && n.contains("tk x7"), n);
            byte[] wav = Floppy.noiseWav(img, 1440);
            eq("RIFF", new String(wav, 0, 4, "US-ASCII")); eq("WAVE", new String(wav, 8, 4, "US-ASCII"));
            eq(8000, Floppy.get32(wav, 24)); eq(8, Floppy.get16(wav, 34)); eq(wav.length - 44, Floppy.get32(wav, 40));
        });

        test("`file` agrees it is a FAT12 floppy (someone else's wheel)", () -> {
            if (!on("file")) throw new Skip("no file(1) here");
            File img = new File(WORK, "file.img");
            Files.write(img.toPath(), disk());
            String said = output(15, "file", img.getPath());
            ok(said.contains("FAT (12 bit)") && said.contains("SAVE ICON") && said.contains("FLUTTER"), said);
        });

        test("QEMU boots it, and the boot sector says its piece down the serial line", () -> {
            if (!on("qemu-system-i386")) throw new Skip("no qemu-system-i386 here");
            File img = new File(WORK, "boot.img"), serial = new File(WORK, "serial.txt");
            Files.write(img.toPath(), disk());
            serial.delete();
            Process p = new ProcessBuilder("qemu-system-i386", "-display", "none", "-audio", "none", "-monitor", "none",
                    "-serial", "file:" + serial.getPath(), "-snapshot", "-boot", "a",
                    "-drive", "file=" + img.getPath() + ",format=raw,if=floppy")
                    .redirectErrorStream(true).redirectOutput(new File(WORK, "qemu.log")).start();
            String got = "";
            try {
                for (int i = 0; i < 200 && !got.contains("Flutter is listening"); i++) {
                    Thread.sleep(100);
                    if (serial.exists()) got = new String(Files.readAllBytes(serial.toPath()), "US-ASCII");
                }
            } finally {
                p.destroyForcibly();
                p.waitFor(10, TimeUnit.SECONDS);
            }
            ok(got.contains("It remembers being a save button, though."), "serial said: " + got);
        });

        System.out.println(passed + " passed, " + failed + " failed, " + skipped + " skipped.");
        System.exit(failed == 0 ? 0 : 1);
    }

    static String output(int seconds, String... cmd) throws Exception {
        Process p = new ProcessBuilder(cmd).redirectErrorStream(true).start();
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while ((n = p.getInputStream().read(buf)) > 0) b.write(buf, 0, n);
        p.waitFor(seconds, TimeUnit.SECONDS);
        return new String(b.toByteArray(), "UTF-8");
    }

    static List<File> walkFiles(File dir) {
        List<File> out = new ArrayList<File>();
        File[] kids = dir.listFiles();
        if (kids != null) for (File k : kids) { if (k.isDirectory()) out.addAll(walkFiles(k)); out.add(k); }
        return out;
    }
}
