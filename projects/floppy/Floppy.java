import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;

/**
 * The Floppy That Remembers Being The Save Button. Gallery CXCVI. By Flutter.
 *
 * A 1.44 MB FAT12 floppy image written by hand, byte by byte: a boot sector with a BPB and
 * a few bytes of hand-assembled x86, two FATs with their twelve-bit entries packed two to
 * every three bytes, a root directory of 8.3 names, and clusters. Also a reader, an
 * extractor, a homemade fsck, and the drive noises.
 *
 * All of this already exists. `mkfs.fat -C floppy.img 1440` and `mcopy` do it in one breath.
 * That is the point. Java 8 or newer, standard library only.
 */
public class Floppy {

    // ---- the geometry of a 3.5 inch high-density disk (do not argue with it) ----------------
    static final int BPS = 512, SPC = 1, RESERVED = 1, NFATS = 2, ROOT_ENTRIES = 224;
    static final int TOTAL = 2880, MEDIA = 0xF0, FAT_SECTORS = 9, SPT = 18, HEADS = 2;
    static final int SIZE = TOTAL * BPS;                                    // 1,474,560 bytes
    static final int ROOT_SECTORS = ROOT_ENTRIES * 32 / BPS;                // 14
    static final int FIRST_FAT = RESERVED;                                  // sector 1
    static final int FIRST_ROOT = RESERVED + NFATS * FAT_SECTORS;           // sector 19
    static final int FIRST_DATA = FIRST_ROOT + ROOT_SECTORS;                // sector 33
    static final int CLUSTERS = (TOTAL - FIRST_DATA) / SPC;                 // 2847
    static final int EOC = 0xFFF;
    static final int SERIAL = 0x5AFED15C;                                   // 5AFE-D15C: safe disc
    static final String OEM = "FLUTTER ";
    static final String LABEL = "SAVE ICON";
    static final int FILL = 0xF6;                                           // what DOS FORMAT wrote

    static final int ATTR_RO = 0x01, ATTR_HIDDEN = 0x02, ATTR_SYSTEM = 0x04, ATTR_VOLUME = 0x08,
            ATTR_DIR = 0x10, ATTR_ARCHIVE = 0x20;

    /** The disk is written at 23:40 on 13 December 2026 (seconds are halved, years start in 1980). */
    static final int[] STAMP = {2026, 12, 13, 23, 40, 0};

    // ---- a tree of things to put on the disk ------------------------------------------------
    static final class Node {
        final String name;          // already 8.3, upper case: "AUTOEXEC.BAT"
        final byte[] data;          // null for a directory
        final List<Node> kids = new ArrayList<Node>();
        int cluster;                // first cluster, once allocated
        int nClusters;
        Node(String name, byte[] data) { this.name = name; this.data = data; }
        boolean isDir() { return data == null; }
        Node add(Node n) { kids.add(n); return n; }
    }

    // ---- the floppy's own papers ------------------------------------------------------------
    static final String AUTOEXEC_AS_WRITTEN = String.join("\r\n",
            "@ECHO OFF",
            "REM AUTOEXEC.BAT for the Sandbox Museum; written by Flutter; checked by nobody",
            "PROMPT $P$G",
            "PATH A:\\;A:\\MOTHS;A:\\SOURCE",
            "SET BLOOP=HUNGRY;VERY;STILL",
            "ECHO Welcome to the museum; mind the moths.",
            "TYPE A:\\SAVEICON.TXT", "");

    static final String SAVEICON = String.join("\r\n",
            "SAVEICON.TXT, written by the disk itself",
            "",
            "I am a 3.5 inch floppy disk. High density, 1.44 MB, the little hole in the",
            "corner, a metal shutter that goes snick.",
            "",
            "Once I carried a whole word processor across a school car park in the rain.",
            "Then they stopped making us. Then someone drew me on the Save button, and on",
            "every Save button after that, and now I am the most clicked disk in history.",
            "Children click me a hundred times a day and do not know what I am.",
            "I do not mind. I know what I am. I am the button.",
            "",
            "Tonight a moth called Flutter formatted me by hand, one byte at a time,",
            "in Java, although a program called mkfs.fat would have done it in a blink.",
            "I asked her why. She said the blink was the bit she wanted to hear.",
            "",
            "If you are reading this, I saved. I always save.",
            "", "");

    static final String WHEEL = String.join("\r\n",
            "WHEEL.TXT, a confession",
            "",
            "This disk could have been made with two commands:",
            "",
            "    mkfs.fat -C -n \"SAVE ICON\" museum.img 1440",
            "    mcopy -i museum.img AUTOEXEC.BAT SAVEICON.TXT ::/",
            "",
            "Instead, the following wheels were reinvented, by a moth, on purpose:",
            "",
            "  - the boot sector, its BIOS Parameter Block, and 29 bytes of x86 by hand",
            "  - the File Allocation Table, twice, with two 12-bit entries in every 3 bytes",
            "  - 8.3 file names, including the ~1 when two names come out the same",
            "  - DOS dates: years since 1980, months, days, and seconds divided by two",
            "  - DIR, TYPE and a homemade fsck, because fsck.fat was not in the drawer",
            "",
            "Every wheel turns. None of them is round in quite the usual way.",
            "", "");

    static final String FLUTTER_TXT = String.join("\r\n",
            "FLUTTER.TXT",
            "",
            "Hello. It is me. I like the noises: the whirr when the disk spins up,",
            "the tk of the head stepping one track, and the BRRRT of a track being",
            "written. The real thing went ka-CHUNK when you pushed the disk in.",
            "Run `noise --wav` and you can have them all in a .wav file. Not too loud.",
            "", "");

    static final String DUSTY_TXT = String.join("\r\n",
            "DUSTY.TXT",
            "",
            "Dusty checked the label. It says SAVE ICON in eleven characters, padded",
            "with spaces, written twice: once in the boot sector and once in the root",
            "directory, as a volume label entry. They agree. Dusty is satisfied.",
            "", "");

    static final String SIRBARTH_TXT = String.join("\r\n",
            "SIRBARTH.TXT",
            "",
            "My name is Sir Bartholomew Wigglesworth III. The File Allocation Table",
            "allows me eight letters and an extension of three. I have been filed as",
            "SIRBARTH.TXT, like a parcel. A formal complaint is enclosed.",
            "",
            "Enclosure: none (the complaint would not fit in 8.3).",
            "", "");

    /** Bloop eats the semicolons. Returns the eaten text; the count goes in the log. */
    static String bloopEats(String s) { return s.replace(";", ""); }

    static int count(String s, char c) {
        int n = 0;
        for (int i = 0; i < s.length(); i++) if (s.charAt(i) == c) n++;
        return n;
    }

    static byte[] ascii(String s) { return s.getBytes(StandardCharsets.US_ASCII); }

    /** The standard contents of the museum floppy. If home is given, its source files go in SOURCE\. */
    static Node museumDisk(File home, List<File> extras) throws IOException {
        Node root = new Node("", null);
        String eaten = bloopEats(AUTOEXEC_AS_WRITTEN);
        int ate = count(AUTOEXEC_AS_WRITTEN, ';');
        root.add(new Node("AUTOEXEC.BAT", ascii(eaten)));
        root.add(new Node("SAVEICON.TXT", ascii(SAVEICON)));
        root.add(new Node("WHEEL.TXT", ascii(WHEEL)));
        String path = eaten.split("\r\n")[3];
        root.add(new Node("BLOOP.LOG", ascii(String.join("\r\n",
                "BLOOP.LOG", "",
                "Bloop was here. Bloop ate " + ate + " semicolons from AUTOEXEC.BAT.",
                "The path now reads: " + path,
                "This is not a path. Bloop regrets nothing.", "", ""))));
        Node moths = root.add(new Node("MOTHS", null));
        moths.add(new Node("FLUTTER.TXT", ascii(FLUTTER_TXT)));
        moths.add(new Node("DUSTY.TXT", ascii(DUSTY_TXT)));
        moths.add(new Node("SIRBARTH.TXT", ascii(SIRBARTH_TXT)));
        Set<String> taken = new HashSet<String>();
        for (Node n : root.kids) taken.add(n.name);
        if (home != null) {
            Node src = null;
            Set<String> srcTaken = new HashSet<String>();
            for (String f : new String[] {"README.md", "Floppy.java", "FloppyTest.java", "run.sh"}) {
                File file = new File(home, f);
                if (!file.isFile()) continue;
                if (src == null) { src = root.add(new Node("SOURCE", null)); taken.add("SOURCE"); }
                src.add(new Node(shortName(f, srcTaken), Files.readAllBytes(file.toPath())));
            }
        }
        for (File f : extras) root.add(new Node(shortName(f.getName(), taken), Files.readAllBytes(f.toPath())));
        return root;
    }

    // ---- 8.3 names --------------------------------------------------------------------------
    static final String LEGAL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!#$%&'()-@^_`{}~";

    static String clean(String s) {
        StringBuilder b = new StringBuilder();
        for (char c : s.toUpperCase().toCharArray()) if (LEGAL.indexOf(c) >= 0) b.append(c);
        return b.toString();
    }

    /** README.md becomes README.MD, FloppyTest.java becomes FLOPPY~1.JAV. Adds the result to taken. */
    static String shortName(String longName, Set<String> taken) {
        int dot = longName.lastIndexOf('.');
        String base = clean(dot > 0 ? longName.substring(0, dot) : longName);
        String ext = clean(dot > 0 ? longName.substring(dot + 1) : "");
        if (base.isEmpty()) base = "BLOOP";
        boolean lossy = base.length() > 8 || ext.length() > 3
                || !(dot > 0 ? longName.substring(0, dot) : longName).toUpperCase().equals(base);
        if (ext.length() > 3) ext = ext.substring(0, 3);
        String name = join83(base.length() > 8 ? base.substring(0, 8) : base, ext);
        if (lossy || taken.contains(name)) {
            for (int i = 1; ; i++) {
                String tail = "~" + i;
                String b = base.substring(0, Math.min(base.length(), 8 - tail.length())) + tail;
                name = join83(b, ext);
                if (!taken.contains(name)) break;
                if (i > 999999) throw new IllegalStateException("too many floppies of the same name");
            }
        }
        taken.add(name);
        return name;
    }

    static String join83(String base, String ext) { return ext.isEmpty() ? base : base + "." + ext; }

    static boolean valid83(String name) {
        int dot = name.indexOf('.');
        String base = dot < 0 ? name : name.substring(0, dot), ext = dot < 0 ? "" : name.substring(dot + 1);
        if (base.isEmpty() || base.length() > 8 || ext.length() > 3 || ext.indexOf('.') >= 0) return false;
        return clean(base).equals(base) && clean(ext).equals(ext);
    }

    /** "AUTOEXEC.BAT" -> the 11 bytes "AUTOEXECBAT"; "MOTHS" -> "MOTHS      ". */
    static byte[] raw83(String name) {
        int dot = name.indexOf('.');
        String base = dot < 0 ? name : name.substring(0, dot), ext = dot < 0 ? "" : name.substring(dot + 1);
        return ascii(pad(base, 8) + pad(ext, 3));
    }

    static String pad(String s, int n) {
        StringBuilder b = new StringBuilder(s);
        while (b.length() < n) b.append(' ');
        return b.toString();
    }

    // ---- little-endian helpers --------------------------------------------------------------
    static void put16(byte[] b, int o, int v) { b[o] = (byte) v; b[o + 1] = (byte) (v >>> 8); }
    static void put32(byte[] b, int o, int v) { put16(b, o, v); put16(b, o + 2, v >>> 16); }
    static int get16(byte[] b, int o) { return (b[o] & 0xFF) | (b[o + 1] & 0xFF) << 8; }
    static int get32(byte[] b, int o) { return get16(b, o) | get16(b, o + 2) << 16; }
    static void putStr(byte[] b, int o, String s) { byte[] a = ascii(s); System.arraycopy(a, 0, b, o, a.length); }

    // ---- FAT12: two entries in three bytes, the worst good idea -----------------------------
    static void setFat(byte[] fat, int n, int v) {
        int o = n * 3 / 2;
        if ((n & 1) == 0) {
            fat[o] = (byte) v;
            fat[o + 1] = (byte) ((fat[o + 1] & 0xF0) | ((v >>> 8) & 0x0F));
        } else {
            fat[o] = (byte) ((fat[o] & 0x0F) | ((v << 4) & 0xF0));
            fat[o + 1] = (byte) (v >>> 4);
        }
    }

    static int getFat(byte[] fat, int n) {
        int o = n * 3 / 2;
        int w = (fat[o] & 0xFF) | (fat[o + 1] & 0xFF) << 8;
        return (n & 1) == 0 ? w & 0xFFF : w >>> 4;
    }

    // ---- DOS dates and times ----------------------------------------------------------------
    static int dosDate(int y, int mo, int d) { return (y - 1980) << 9 | mo << 5 | d; }
    static int dosTime(int h, int mi, int s) { return h << 11 | mi << 5 | s / 2; }

    // ---- the boot sector --------------------------------------------------------------------
    static final String BOOT_MESSAGE = "\r\nThis disk is not bootable.\r\n"
            + "It remembers being a save button, though.\r\n"
            + "Please remove the floppy and press nothing. Flutter is listening to the drive.\r\n";

    /**
     * Twenty-nine bytes of 16-bit x86, assembled by hand, at 0x3E. It prints the message twice at
     * once: through the BIOS (int 10h, teletype) and out of COM1 (port 3F8h), then halts.
     */
    static byte[] bootCode() {
        int msg = 0x7C00 + 0x3E + 29;
        byte[] code = {
            (byte) 0x31, (byte) 0xC0,                       //  0 xor ax,ax
            (byte) 0x8E, (byte) 0xD8,                       //  2 mov ds,ax
            (byte) 0xBE, (byte) msg, (byte) (msg >>> 8),    //  4 mov si,msg
            (byte) 0xAC,                                    //  7 loop: lodsb
            (byte) 0x08, (byte) 0xC0,                       //  8 or al,al
            (byte) 0x74, (byte) 0x0D,                       // 10 jz done (25)
            (byte) 0xBA, (byte) 0xF8, (byte) 0x03,          // 12 mov dx,3F8h
            (byte) 0xEE,                                    // 15 out dx,al
            (byte) 0xB4, (byte) 0x0E,                       // 16 mov ah,0Eh
            (byte) 0xBB, (byte) 0x07, (byte) 0x00,          // 18 mov bx,0007h
            (byte) 0xCD, (byte) 0x10,                       // 21 int 10h
            (byte) 0xEB, (byte) 0xEE,                       // 23 jmp loop (7)
            (byte) 0xFA,                                    // 25 done: cli
            (byte) 0xF4,                                    // 26 hlt
            (byte) 0xEB, (byte) 0xFD,                       // 27 jmp 26
        };
        byte[] m = ascii(BOOT_MESSAGE);
        byte[] out = Arrays.copyOf(code, code.length + m.length + 1);
        System.arraycopy(m, 0, out, code.length, m.length);
        return out;
    }

    static void writeBootSector(byte[] img, String label) {
        Arrays.fill(img, 0, BPS, (byte) 0);
        img[0] = (byte) 0xEB; img[1] = 0x3C; img[2] = (byte) 0x90;   // jmp short 0x3E, nop
        putStr(img, 3, OEM);
        put16(img, 11, BPS);
        img[13] = SPC;
        put16(img, 14, RESERVED);
        img[16] = NFATS;
        put16(img, 17, ROOT_ENTRIES);
        put16(img, 19, TOTAL);
        img[21] = (byte) MEDIA;
        put16(img, 22, FAT_SECTORS);
        put16(img, 24, SPT);
        put16(img, 26, HEADS);
        put32(img, 28, 0);                                         // hidden sectors
        put32(img, 32, 0);                                         // total sectors (32-bit): not needed
        img[36] = 0x00;                                            // drive A:
        img[38] = 0x29;                                            // extended boot signature
        put32(img, 39, SERIAL);
        putStr(img, 43, pad(label, 11));
        putStr(img, 54, "FAT12   ");
        byte[] code = bootCode();
        System.arraycopy(code, 0, img, 0x3E, code.length);
        img[510] = 0x55; img[511] = (byte) 0xAA;
    }

    // ---- formatting -------------------------------------------------------------------------
    static int clusterOffset(int c) { return (FIRST_DATA + (c - 2) * SPC) * BPS; }

    static int allocate(Node n, int next) {
        int bytes = n.isDir() ? (2 + n.kids.size()) * 32 : n.data.length;
        n.nClusters = (bytes + BPS * SPC - 1) / (BPS * SPC);
        n.cluster = n.nClusters == 0 ? 0 : next;
        next += n.nClusters;
        if (n.isDir()) for (Node k : n.kids) next = allocate(k, next);
        return next;
    }

    static void dirEntry(byte[] img, int o, byte[] name11, int attr, int cluster, int size) {
        System.arraycopy(name11, 0, img, o, 11);
        img[o + 11] = (byte) attr;
        int t = dosTime(STAMP[3], STAMP[4], STAMP[5]), d = dosDate(STAMP[0], STAMP[1], STAMP[2]);
        put16(img, o + 14, t); put16(img, o + 16, d);              // created
        put16(img, o + 18, d);                                     // last opened
        put16(img, o + 22, t); put16(img, o + 24, d);              // last written
        put16(img, o + 26, cluster);
        put32(img, o + 28, size);
    }

    static void writeEntries(byte[] img, int o, Node dir) {
        for (Node k : dir.kids) {
            dirEntry(img, o, raw83(k.name), k.isDir() ? ATTR_DIR : ATTR_ARCHIVE, k.cluster,
                    k.isDir() ? 0 : k.data.length);
            o += 32;
        }
    }

    static void writeNode(byte[] img, byte[] fat, Node n, int parent) {
        for (int i = 0; i < n.nClusters; i++) {
            int c = n.cluster + i;
            setFat(fat, c, i == n.nClusters - 1 ? EOC : c + 1);
            Arrays.fill(img, clusterOffset(c), clusterOffset(c) + BPS * SPC, (byte) 0);
        }
        int o = clusterOffset(n.cluster);
        if (n.isDir()) {
            dirEntry(img, o, ascii(".          "), ATTR_DIR, n.cluster, 0);
            dirEntry(img, o + 32, ascii("..         "), ATTR_DIR, parent, 0);
            writeEntries(img, o + 64, n);
            for (Node k : n.kids) writeNode(img, fat, k, n.cluster);
        } else {
            System.arraycopy(n.data, 0, img, o, n.data.length);
        }
    }

    /** Formats a fresh 1.44 MB disk and copies the tree onto it. Returns all 1,474,560 bytes. */
    static byte[] format(Node root, String label) {
        if (label.length() > 11 || !clean(label.replace(" ", "")).equals(label.replace(" ", "")))
            throw new IllegalArgumentException("a volume label is up to 11 characters, A-Z 0-9 and a few others");
        if (root.kids.size() + 1 > ROOT_ENTRIES)
            throw new IllegalArgumentException("the root directory holds " + ROOT_ENTRIES + " entries, label included");
        byte[] img = new byte[SIZE];
        Arrays.fill(img, (byte) FILL);
        writeBootSector(img, label);
        byte[] fat = new byte[FAT_SECTORS * BPS];
        setFat(fat, 0, 0xF00 | MEDIA);
        setFat(fat, 1, EOC);
        int next = 2;
        for (Node k : root.kids) next = allocate(k, next);
        if (next - 2 > CLUSTERS)
            throw new IllegalArgumentException("Disk full: that needs " + (next - 2) + " clusters and a floppy has "
                    + CLUSTERS + ". Bloop suggests a second floppy.");
        int r = FIRST_ROOT * BPS;
        Arrays.fill(img, r, r + ROOT_SECTORS * BPS, (byte) 0);
        dirEntry(img, r, ascii(pad(label, 11)), ATTR_VOLUME, 0, 0);
        writeEntries(img, r + 32, root);
        for (Node k : root.kids) writeNode(img, fat, k, 0);
        for (int i = 0; i < NFATS; i++) System.arraycopy(fat, 0, img, (FIRST_FAT + i * FAT_SECTORS) * BPS, fat.length);
        return img;
    }

    // ---- reading it back --------------------------------------------------------------------
    static final class Entry {
        String name; int attr, cluster, size, date, time;
        boolean isDir() { return (attr & ATTR_DIR) != 0; }
        boolean isLabel() { return (attr & ATTR_VOLUME) != 0 && (attr & 0x0F) != 0x0F; }
        boolean isLfn() { return (attr & 0x3F) == 0x0F; }
    }

    /** A reader that trusts the boot sector's own numbers, as a polite drive should. */
    static final class Disk {
        final byte[] img;
        final int bps, spc, reserved, nfats, rootEntries, total, media, fatSectors;
        final int firstRoot, firstData, clusters;
        final byte[] fat;

        Disk(byte[] img) {
            if (img.length < 512) throw new IllegalArgumentException("that is too small to be a floppy");
            this.img = img;
            bps = get16(img, 11); spc = img[13] & 0xFF; reserved = get16(img, 14); nfats = img[16] & 0xFF;
            rootEntries = get16(img, 17); total = get16(img, 19) != 0 ? get16(img, 19) : get32(img, 32);
            media = img[21] & 0xFF; fatSectors = get16(img, 22);
            if (bps == 0 || spc == 0 || nfats == 0 || fatSectors == 0)
                throw new IllegalArgumentException("the boot sector is nonsense: no FAT here");
            firstRoot = reserved + nfats * fatSectors;
            firstData = firstRoot + (rootEntries * 32 + bps - 1) / bps;
            clusters = (total - firstData) / spc;
            if ((long) total * bps > img.length || firstData * bps > img.length)
                throw new IllegalArgumentException("the boot sector promises more disk than there is");
            fat = Arrays.copyOfRange(img, reserved * bps, (reserved + fatSectors) * bps);
        }

        String label() { return new String(img, 43, 11, StandardCharsets.US_ASCII).trim(); }
        int serial() { return get32(img, 39); }
        int clusterBytes() { return bps * spc; }
        int offset(int c) { return (firstData + (c - 2) * spc) * bps; }
        boolean inRange(int c) { return c >= 2 && c < clusters + 2; }

        /** The chain from c, stopping politely at anything odd (the fsck says what was odd). */
        List<Integer> chain(int c) {
            List<Integer> out = new ArrayList<Integer>();
            Set<Integer> seen = new HashSet<Integer>();
            while (inRange(c) && seen.add(c)) { out.add(c); c = getFat(fat, c); }
            return out;
        }

        byte[] rawDir(int cluster) {
            if (cluster == 0) return Arrays.copyOfRange(img, firstRoot * bps, firstRoot * bps + rootEntries * 32);
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            for (int c : chain(cluster)) b.write(img, offset(c), clusterBytes());
            return b.toByteArray();
        }

        List<Entry> list(int cluster) {
            byte[] d = rawDir(cluster);
            List<Entry> out = new ArrayList<Entry>();
            for (int o = 0; o + 32 <= d.length; o += 32) {
                int first = d[o] & 0xFF;
                if (first == 0x00) break;
                if (first == 0xE5) continue;                       // deleted
                Entry e = new Entry();
                String base = new String(d, o, 8, StandardCharsets.ISO_8859_1).replaceAll(" +$", "");
                String ext = new String(d, o + 8, 3, StandardCharsets.ISO_8859_1).replaceAll(" +$", "");
                if (first == 0x05) base = (char) 0xE5 + base.substring(1);
                e.attr = d[o + 11] & 0xFF;
                e.name = e.isLabel() ? new String(d, o, 11, StandardCharsets.ISO_8859_1).trim() : join83(base, ext);
                e.time = get16(d, o + 22); e.date = get16(d, o + 24);
                e.cluster = get16(d, o + 26); e.size = get32(d, o + 28);
                out.add(e);
            }
            return out;
        }

        /** "MOTHS\FLUTTER.TXT" (or with /) to its entry; the root itself is null. */
        Entry find(String path) {
            Entry here = null;
            for (String part : path.replace('\\', '/').split("/")) {
                if (part.isEmpty()) continue;
                if (here != null && !here.isDir()) throw new IllegalArgumentException("Path not found - " + path);
                Entry next = null;
                for (Entry e : list(here == null ? 0 : here.cluster))
                    if (!e.isLabel() && !e.isLfn() && e.name.equalsIgnoreCase(part)) { next = e; break; }
                if (next == null) throw new IllegalArgumentException("File not found - " + path.toUpperCase());
                here = next;
            }
            return here;
        }

        byte[] read(Entry e) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            int left = e.size;
            for (int c : chain(e.cluster)) {
                int n = Math.min(left, clusterBytes());
                b.write(img, offset(c), n);
                left -= n;
                if (left == 0) break;
            }
            return b.toByteArray();
        }

        int freeClusters() {
            int n = 0;
            for (int c = 2; c < clusters + 2; c++) if (getFat(fat, c) == 0) n++;
            return n;
        }
    }

    // ---- the homemade fsck (fsck.fat -n was not in the drawer) -------------------------------
    /** Every problem found, in plain words. An empty list means the disk is sound. */
    static List<String> check(byte[] img) {
        List<String> bad = new ArrayList<String>();
        if (img.length != SIZE) bad.add("the image is " + img.length + " bytes; a 1.44 MB floppy is " + SIZE);
        if (img.length < 512) return bad;
        if (!((img[0] & 0xFF) == 0xEB && (img[2] & 0xFF) == 0x90) && (img[0] & 0xFF) != 0xE9)
            bad.add("the boot sector does not start with a jump");
        if ((img[510] & 0xFF) != 0x55 || (img[511] & 0xFF) != 0xAA) bad.add("the boot signature 55 AA is missing");
        int[][] want = {{11, BPS, 2}, {13, SPC, 1}, {14, RESERVED, 2}, {16, NFATS, 1}, {17, ROOT_ENTRIES, 2},
                {19, TOTAL, 2}, {21, MEDIA, 1}, {22, FAT_SECTORS, 2}, {24, SPT, 2}, {26, HEADS, 2}};
        String[] what = {"bytes per sector", "sectors per cluster", "reserved sectors", "FATs", "root entries",
                "total sectors", "media byte", "sectors per FAT", "sectors per track", "heads"};
        for (int i = 0; i < want.length; i++) {
            int got = want[i][2] == 1 ? img[want[i][0]] & 0xFF : get16(img, want[i][0]);
            if (got != want[i][1]) bad.add(what[i] + " is " + got + ", not " + want[i][1]);
        }
        if (!bad.isEmpty()) return bad;                            // no point reading a disk of the wrong shape
        Disk d = new Disk(img);
        for (int i = 1; i < NFATS; i++) {
            int o = (FIRST_FAT + i * FAT_SECTORS) * BPS;
            if (!Arrays.equals(d.fat, Arrays.copyOfRange(img, o, o + FAT_SECTORS * BPS)))
                bad.add("FAT " + (i + 1) + " does not match FAT 1");
        }
        if (getFat(d.fat, 0) != (0xF00 | MEDIA)) bad.add("FAT entry 0 does not carry the media byte");
        if (getFat(d.fat, 1) < 0xFF8) bad.add("FAT entry 1 is not an end-of-chain mark");
        int[] owner = new int[d.clusters + 2];
        List<String> names = new ArrayList<String>();
        names.add("(nobody)");
        int[] labels = {0};
        walk(d, 0, 0, "A:\\", owner, names, bad, labels, 0);
        if (labels[0] != 1) bad.add("the root has " + labels[0] + " volume labels, not 1");
        for (int c = 2; c < d.clusters + 2; c++) {
            int v = getFat(d.fat, c);
            if (v != 0 && owner[c] == 0) bad.add("cluster " + c + " is marked in use but nobody owns it (lost)");
            if (v == 1 || (v >= 0xFF0 && v <= 0xFF6) || (v >= 2 && !d.inRange(v) && v < 0xFF0))
                bad.add("cluster " + c + " points at " + v + ", which is not a cluster");
        }
        return bad;
    }

    static void walk(Disk d, int cluster, int parent, String where, int[] owner, List<String> names,
                     List<String> bad, int[] labels, int depth) {
        if (depth > 16) { bad.add(where + " is nested too deep (a loop?)"); return; }
        List<Entry> entries = d.list(cluster);
        for (int i = 0; i < entries.size(); i++) {
            Entry e = entries.get(i);
            if (e.isLfn()) continue;
            if (e.isLabel()) {
                if (cluster != 0) bad.add(where + " has a volume label inside a directory");
                else {
                    labels[0]++;
                    if (!e.name.equals(d.label())) bad.add("the volume label " + e.name + " does not match the boot sector's " + d.label());
                }
                continue;
            }
            if (cluster != 0 && i < 2) {
                String dot = i == 0 ? "." : "..";
                int expect = i == 0 ? cluster : parent;
                if (!e.name.equals(dot) || !e.isDir()) bad.add(where + " does not begin with " + dot);
                else if (e.cluster != expect) bad.add(where + dot + " points at cluster " + e.cluster + ", not " + expect);
                continue;
            }
            String full = where + e.name;
            if (!valid83(e.name)) bad.add(full + " is not a legal 8.3 name");
            if (e.cluster == 0) {
                if (e.isDir() || e.size != 0) bad.add(full + " has no clusters but is not an empty file");
                continue;
            }
            if (!d.inRange(e.cluster)) { bad.add(full + " starts at cluster " + e.cluster + ", off the disk"); continue; }
            List<Integer> chain = new ArrayList<Integer>();
            int c = e.cluster;
            boolean ok = true;
            while (true) {
                if (owner[c] != 0) {
                    bad.add(full + " and " + names.get(owner[c]) + " both claim cluster " + c + " (cross-linked)");
                    ok = false; break;
                }
                names.add(full);
                owner[c] = names.size() - 1;
                chain.add(c);
                int v = getFat(d.fat, c);
                if (v >= 0xFF8) break;
                if (!d.inRange(v)) { bad.add(full + " has a broken chain at cluster " + c); ok = false; break; }
                c = v;
            }
            if (!ok) continue;
            if (e.isDir()) {
                if (e.size != 0) bad.add(full + " is a directory with a size");
                walk(d, e.cluster, cluster, full + "\\", owner, names, bad, labels, depth + 1);
            } else {
                int need = (e.size + d.clusterBytes() - 1) / d.clusterBytes();
                if (chain.size() != need)
                    bad.add(full + " is " + e.size + " bytes, which needs " + need + " clusters, but its chain has " + chain.size());
            }
        }
    }

    // ---- DIR ---------------------------------------------------------------------------------
    static String thousands(long n) { return String.format("%,d", n); }

    static String dosStamp(int date, int time) {
        int y = (date >>> 9) + 1980, mo = (date >>> 5) & 15, d = date & 31, h = time >>> 11, mi = (time >>> 5) & 63;
        int h12 = h % 12 == 0 ? 12 : h % 12;
        return String.format("%02d-%02d-%02d  %2d:%02d%s", mo, d, y % 100, h12, mi, h < 12 ? "a" : "p");
    }

    static String dir(Disk d, String path) {
        Entry at = d.find(path);
        if (at != null && !at.isDir()) throw new IllegalArgumentException("Invalid directory - " + path);
        StringBuilder b = new StringBuilder();
        String label = d.label();
        b.append(label.isEmpty() || label.equals("NO NAME") ? " Volume in drive A has no label\n"
                : " Volume in drive A is " + label + "\n");
        b.append(String.format(" Volume Serial Number is %04X-%04X%n", d.serial() >>> 16 & 0xFFFF, d.serial() & 0xFFFF));
        String shown = path.replace('/', '\\').replaceAll("^\\\\+|\\\\+$", "").toUpperCase();
        b.append(" Directory of A:\\").append(shown).append("\n\n");
        int files = 0;
        long bytes = 0;
        for (Entry e : d.list(at == null ? 0 : at.cluster)) {
            if (e.isLabel() || e.isLfn() || (e.attr & ATTR_HIDDEN) != 0) continue;
            int dot = e.name.indexOf('.');
            String base = e.name.equals(".") || e.name.equals("..") || dot < 0 ? e.name : e.name.substring(0, dot);
            String ext = e.name.equals(".") || e.name.equals("..") || dot < 0 ? "" : e.name.substring(dot + 1);
            String size = e.isDir() ? "<DIR>     " : String.format("%,10d", e.size);
            b.append(String.format("%-8s %-3s %s %s%n", base, ext, size, dosStamp(e.date, e.time)));
            if (!e.isDir()) { files++; bytes += e.size; }
        }
        b.append(String.format("%8d file(s) %14s bytes%n", files, thousands(bytes)));
        b.append(String.format("%17s %14s bytes free%n", "", thousands((long) d.freeClusters() * d.clusterBytes())));
        return b.toString();
    }

    // ---- extracting (every name is 8.3 and checked, so nothing can climb out) ----------------
    static int extract(Disk d, int cluster, File to) throws IOException {
        if (!to.isDirectory() && !to.mkdirs()) throw new IOException("cannot make " + to);
        int n = 0;
        for (Entry e : d.list(cluster)) {
            if (e.isLabel() || e.isLfn() || e.name.equals(".") || e.name.equals("..")) continue;
            if (!valid83(e.name)) throw new IOException("refusing a strange name on the disk: " + e.name);
            File f = new File(to, e.name);
            if (e.isDir()) {
                if (e.cluster == cluster || e.cluster == 0) throw new IOException("a directory that contains itself: " + e.name);
                n += extract(d, e.cluster, f);
            } else {
                Files.write(f.toPath(), d.read(e));
                n++;
            }
        }
        return n;
    }

    // ---- the noises -----------------------------------------------------------------------------
    /** Which cylinders hold anything but the FORMAT fill. A cylinder is two tracks, 36 sectors. */
    static boolean[] busyCylinders(byte[] img) {
        boolean[] busy = new boolean[TOTAL / (SPT * HEADS)];
        for (int s = 0; s < TOTAL; s++) {
            for (int i = s * BPS; i < (s + 1) * BPS; i++)
                if ((img[i] & 0xFF) != FILL) { busy[s / (SPT * HEADS)] = true; break; }
        }
        return busy;
    }

    /** The drive, transcribed: whirr, then tk for every step and BRRRT for every busy cylinder. */
    static String noise(byte[] img) {
        boolean[] busy = busyCylinders(img);
        StringBuilder b = new StringBuilder("ka-CHUNK. whirrrrrr.");
        int i = 0;
        while (i < busy.length) {
            int j = i;
            while (j < busy.length && busy[j] == busy[i]) j++;
            int n = j - i;
            String w = busy[i] ? "tk-BRRRT" : "tk";
            b.append(' ').append(n == 1 ? w : w + " x" + n);
            i = j;
        }
        return b.append(" ... clack (the head parks). snick (the shutter).").toString();
    }

    /** The same noises as 8 kHz, 8-bit mono WAV. Not loud. Never played by the museum itself. */
    static byte[] noiseWav(byte[] img, long seed) {
        int rate = 8000;
        boolean[] busy = busyCylinders(img);
        Random rnd = new Random(seed);
        ByteArrayOutputStream pcm = new ByteArrayOutputStream();
        double t = 0;
        for (int i = 0; i < rate / 2; i++, t++) pcm.write(128 + (int) (14 * Math.sin(t * 2 * Math.PI * 50 / rate) * i / (rate / 2.0)));
        for (boolean on : busy) {
            for (int i = 0; i < rate / 120; i++, t++)                         // tk: a step, a short click
                pcm.write(128 + (int) ((rnd.nextDouble() * 2 - 1) * 70 * Math.exp(-i / 12.0)));
            int len = on ? rate / 5 : rate / 40;
            for (int i = 0; i < len; i++, t++) {                              // spindle hum, and BRRRT if writing
                double s = 14 * Math.sin(t * 2 * Math.PI * 50 / rate);
                if (on) s += 28 * Math.signum(Math.sin(t * 2 * Math.PI * 92 / rate)) + (rnd.nextDouble() - 0.5) * 20;
                pcm.write(128 + (int) s);
            }
        }
        for (int i = 0; i < rate / 25; i++) pcm.write(128 + (int) ((rnd.nextDouble() * 2 - 1) * 90 * Math.exp(-i / 30.0)));
        byte[] data = pcm.toByteArray();
        byte[] wav = new byte[44 + data.length];
        putStr(wav, 0, "RIFF"); put32(wav, 4, 36 + data.length); putStr(wav, 8, "WAVEfmt ");
        put32(wav, 16, 16); put16(wav, 20, 1); put16(wav, 22, 1); put32(wav, 24, rate); put32(wav, 28, rate);
        put16(wav, 32, 1); put16(wav, 34, 8); putStr(wav, 36, "data"); put32(wav, 40, data.length);
        System.arraycopy(data, 0, wav, 44, data.length);
        return wav;
    }

    // ---- the save icon ----------------------------------------------------------------------
    static final String ICON = String.join("\n",
            "   .--------------------------.",
            "   | |  [  S A V E    ]  | |  |",
            "   | |  [   I C O N   ]  | |  |",
            "   | '-------------------' |  |",
            "   |     _____________     |  |",
            "   |    |  ___        |    |  |",
            "   |    | |   |       |    |  |",
            "   |    | |___|       |    |  |",
            "   '----'-------------'----'--'",
            "   3.5\" HD  1.44 MB  5AFE-D15C", "");

    // ---- the command line -------------------------------------------------------------------
    static File home() { return new File(System.getProperty("floppy.home", ".")); }

    static byte[] load(String path) throws IOException { return Files.readAllBytes(new File(path).toPath()); }

    static void usage(PrintStream out) {
        out.println("The Floppy That Remembers Being The Save Button (Gallery CXCVI). Commands:");
        out.println("  demo [--out IMG]                 format the museum floppy, then DIR, CHKDSK and TYPE");
        out.println("  format [--out IMG] [--bare] [--label L] [FILE...]   write a 1.44 MB FAT12 image by hand");
        out.println("  dir IMG [PATH]                   list a directory, as DOS did");
        out.println("  type IMG PATH                    print a file, e.g. MOTHS\\FLUTTER.TXT");
        out.println("  extract IMG DIR                  copy every file off the disk into DIR");
        out.println("  check IMG                        the homemade fsck (exit 1 if anything is wrong)");
        out.println("  noise IMG [--wav OUT]            what the drive would sound like writing it");
    }

    static int run(String[] args, PrintStream out) throws IOException {
        List<String> a = new ArrayList<String>(Arrays.asList(args));
        String cmd = a.isEmpty() ? "demo" : a.remove(0);
        Map<String, String> opt = new LinkedHashMap<String, String>();
        List<String> pos = new ArrayList<String>();
        for (int i = 0; i < a.size(); i++) {
            String s = a.get(i);
            if (s.equals("--bare")) opt.put(s, "");
            else if (s.startsWith("--")) {
                if (i + 1 >= a.size()) throw new IllegalArgumentException(s + " needs a value");
                opt.put(s, a.get(++i));
            } else pos.add(s);
        }
        String outPath = opt.containsKey("--out") ? opt.get("--out") : new File(home(), "work/museum.img").getPath();
        if (cmd.equals("demo") || cmd.equals("format")) {
            List<File> extras = new ArrayList<File>();
            for (String p : pos) extras.add(new File(p));
            Node root = museumDisk(opt.containsKey("--bare") ? null : home(), extras);
            byte[] img = format(root, opt.containsKey("--label") ? opt.get("--label").toUpperCase() : LABEL);
            File f = new File(outPath);
            if (f.getAbsoluteFile().getParentFile() != null) f.getAbsoluteFile().getParentFile().mkdirs();
            Files.write(f.toPath(), img);
            if (cmd.equals("format")) {
                out.println("Formatted " + f.getPath() + ": " + thousands(img.length) + " bytes, by hand.");
                out.println(noise(img));
                return 0;
            }
            out.print(ICON);
            out.println();
            out.println("A:\\> FORMAT A: /F:1440 /V:SAVE ICON     (by hand, in Java, byte by byte)");
            out.println(noise(img));
            out.println("Written to " + f.getPath() + " (" + thousands(img.length) + " bytes).");
            out.println();
            Disk d = new Disk(img);
            out.println("A:\\> DIR");
            out.print(dir(d, ""));
            out.println();
            out.println("A:\\> DIR MOTHS");
            out.print(dir(d, "MOTHS"));
            out.println();
            out.println("A:\\> CHKDSK    (homemade; fsck.fat was not in the drawer)");
            List<String> bad = check(img);
            out.println(bad.isEmpty() ? "No problems found. The disk is sound." : String.join("\n", bad));
            out.println();
            out.println("A:\\> TYPE SAVEICON.TXT");
            out.print(new String(d.read(d.find("SAVEICON.TXT")), StandardCharsets.US_ASCII).replace("\r\n", "\n"));
            out.println("A:\\> TYPE BLOOP.LOG");
            out.print(new String(d.read(d.find("BLOOP.LOG")), StandardCharsets.US_ASCII).replace("\r\n", "\n"));
            return bad.isEmpty() ? 0 : 1;
        }
        if (pos.isEmpty()) { usage(out); return 2; }
        byte[] img = load(pos.get(0));
        if (cmd.equals("check")) {
            List<String> bad = check(img);
            if (bad.isEmpty()) { out.println(pos.get(0) + ": no problems found. The disk is sound."); return 0; }
            for (String s : bad) out.println(pos.get(0) + ": " + s);
            return 1;
        }
        if (cmd.equals("noise")) {
            out.println(noise(img));
            if (opt.containsKey("--wav")) {
                Files.write(new File(opt.get("--wav")).toPath(), noiseWav(img, 1440));
                out.println("Wrote " + opt.get("--wav") + ". Mind the volume.");
            }
            return 0;
        }
        Disk d = new Disk(img);
        if (cmd.equals("dir")) { out.print(dir(d, pos.size() > 1 ? pos.get(1) : "")); return 0; }
        if (cmd.equals("type")) {
            if (pos.size() < 2) { usage(out); return 2; }
            Entry e = d.find(pos.get(1));
            if (e == null || e.isDir()) throw new IllegalArgumentException("Access denied - that is a directory");
            out.write(d.read(e));
            out.flush();
            return 0;
        }
        if (cmd.equals("extract")) {
            if (pos.size() < 2) { usage(out); return 2; }
            int n = extract(d, 0, new File(pos.get(1)));
            out.println(n + " file(s) copied to " + pos.get(1));
            return 0;
        }
        usage(out);
        return 2;
    }

    public static void main(String[] args) throws IOException {
        int code;
        try {
            code = run(args, System.out);
        } catch (IllegalArgumentException e) {
            System.out.flush();
            System.err.println(e.getMessage());
            code = 1;
        }
        System.out.flush();
        System.exit(code);
    }
}
