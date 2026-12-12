//! The Night Porter's Lost-Key Ledger. Gallery CLXXXII.
//! Kept by Mr Horace Quillfeather, Deputy Assistant Under-Keeper of Keys (Third Class).
//! Written for Zig 0.14. Standard library only.
//!
//!   zig run main.zig                 the night's ledger, and the reconciliation
//!   zig run main.zig -- --form 5     Form LK-3 for entry 5, in triplicate
//!   zig run main.zig -- --bloop      this file, after Bloop has had the semicolons
//!   zig test main.zig                the Under-Keeper checks his own work

const std = @import("std");

pub const Status = enum {
    returned,
    unclaimed,
    held_by_goose,
    opens_nothing,
    eaten,
    disputed,

    /// The words on the rubber stamp.
    pub fn stamp(self: Status) []const u8 {
        return switch (self) {
            .returned => "RETURNED (SIGNED FOR)",
            .unclaimed => "UNCLAIMED",
            .held_by_goose => "HELD BY A GOOSE (DIPLOMATIC)",
            .opens_nothing => "OPENS NOTHING (UNDER REVIEW, INDEFINITELY)",
            .eaten => "EATEN (SEE FORM LK-9, DIGESTION)",
            .disputed => "DISPUTED (REFERRED UPWARDS)",
        };
    }
};

pub const Entry = struct {
    key: []const u8,
    found: []const u8,
    opens: []const u8,
    status: Status,
    claimant: ?[]const u8 = null,
    remark: []const u8,
};

pub const KEEPER = "Mr Horace Quillfeather, Deputy Assistant Under-Keeper of Keys (Third Class)";
pub const SIGNATURE = "H. Quillfeather, D.A.U.-K.K. (3rd Cl.)";

/// The three copies of every form. White for the File, pink for the Other File,
/// canary for the drawer nobody opens.
pub const COPIES = [_][]const u8{
    "WHITE, for the File",
    "PINK, for the Other File",
    "CANARY, for the Under-Keeper's own drawer",
};

pub const STATUS_ORDER = [_]Status{ .returned, .unclaimed, .held_by_goose, .opens_nothing, .eaten, .disputed };

pub const LEDGER = [_]Entry{
    .{
        .key = "a small brass key, still warm",
        .found = "the lift, between the second floor and the second floor",
        .opens = "Mrs Quireworth's sewing box",
        .status = .returned,
        .claimant = "Mrs Quireworth",
        .remark = "Claimed within the hour. She brought her own pen, which is irregular.",
    },
    .{
        .key = "an iron key, very serious",
        .found = "the cloakroom, in the pocket of a coat nobody owns",
        .opens = "unknown (a door that takes itself seriously)",
        .status = .unclaimed,
        .remark = "The coat has also been entered, in the Lost-Coat Ledger, which is not my department.",
    },
    .{
        .key = "a ring of eleven keys",
        .found = "the goose pond, at the deep end",
        .opens = "most of the east wing",
        .status = .held_by_goose,
        .claimant = "Baron Gerald (a goose)",
        .remark = "The Baron declines to return it. He honked at the form, then sat on the pink copy.",
    },
    .{
        .key = "a key to nothing",
        .found = "the lobby, behind the fern",
        .opens = "nothing",
        .status = .opens_nothing,
        .remark = "Tried in every lock in the building. Every lock was very polite about it.",
    },
    .{
        .key = "a tiny silver key, suitcase size",
        .found = "the porch, under the light",
        .opens = "a suitcase, formerly",
        .status = .eaten,
        .claimant = "Bloop (a gremlin)",
        .remark = "Swallowed during the inventory. Bloop says it tasted of semicolons. It did not.",
    },
    .{
        .key = "the key to the city, gilded",
        .found = "the Mayor's cushion, under the Mayor",
        .opens = "the city, allegedly",
        .status = .disputed,
        .claimant = "Mayor Mittens",
        .remark = "The Mayor says it is hers. The city says it never had a key. Referred upwards.",
    },
    .{
        .key = "a key-shaped biscuit",
        .found = "the kitchen, in the trifle",
        .opens = "an appetite",
        .status = .returned,
        .claimant = "the kitchen",
        .remark = "Not a key. Logged anyway. Procedure is procedure.",
    },
    .{
        .key = "the lift key",
        .found = "the lift, again",
        .opens = "the lift",
        .status = .unclaimed,
        .remark = "Found inside the lift it opens. The lift has been asked to hold still.",
    },
    .{
        .key = "the key to this ledger",
        .found = "this ledger, which it locks",
        .opens = "this ledger",
        .status = .returned,
        .claimant = "the Deputy Assistant Under-Keeper of Keys (Third Class)",
        .remark = "Signed for by myself, to myself, in triplicate. I was very reasonable about it.",
    },
    .{
        .key = "a winding key for a clockwork moth",
        .found = "the moth lamp, on the landing",
        .opens = "nothing, but it winds things",
        .status = .returned,
        .claimant = "Sir Bartholomew Wigglesworth III",
        .remark = "Returned on presentation of three forms of identification, all of them him.",
    },
};

/// Buttons are the Department's currency. One button per copy, so three a key.
/// Disputes cost two more. Geese carry a surcharge of five (billed, never paid).
/// A gremlin cannot be invoiced.
pub fn fee(e: Entry) u32 {
    return switch (e.status) {
        .eaten => 0,
        .disputed => 3 + 2,
        .held_by_goose => 3 + 5,
        else => 3,
    };
}

pub fn totalFees() u32 {
    var total: u32 = 0;
    for (LEDGER) |e| total += fee(e);
    return total;
}

pub fn countStatus(s: Status) usize {
    var n: usize = 0;
    for (LEDGER) |e| {
        if (e.status == s) n += 1;
    }
    return n;
}

const ONES = [_][]const u8{
    "Nought",  "One",     "Two",       "Three",    "Four",     "Five",    "Six",
    "Seven",   "Eight",   "Nine",      "Ten",      "Eleven",   "Twelve",  "Thirteen",
    "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
};
const TENS = [_][]const u8{ "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety" };

/// The Department writes every number in words, so that nobody can add a nought.
pub fn writeWords(w: anytype, n: u32) !void {
    if (n < 20) return w.writeAll(ONES[n]);
    if (n >= 100) return w.print("{d}", .{n});
    try w.writeAll(TENS[n / 10]);
    if (n % 10 != 0) try w.print("-{s}", .{ONES[n % 10]});
}

pub fn writeEntry(w: anytype, number: usize, e: Entry) !void {
    try w.print("LK-{d:0>3}  {s}\n", .{ number, e.key });
    try w.print("        found:    {s}\n", .{e.found});
    try w.print("        opens:    {s}\n", .{e.opens});
    try w.print("        claimant: {s}\n", .{e.claimant orelse "nobody, yet"});
    try w.print("        stamped:  [{s}]\n", .{e.status.stamp()});
    try w.print("        remarks:  {s}\n", .{e.remark});
}

pub fn writeTriplicate(w: anytype, number: usize) !void {
    const e = LEDGER[number - 1];
    for (COPIES, 1..) |colour, i| {
        try w.print("=== FORM LK-3, Declaration of a Found Key === copy {d} of 3 ({s})\n", .{ i, colour });
        try writeEntry(w, number, e);
        try w.writeAll("        fee:      ");
        try writeWords(w, fee(e));
        try w.print(" buttons\n        signed:   {s}\n\n", .{SIGNATURE});
    }
}

pub fn writeNight(w: anytype) !void {
    try w.writeAll(
        \\THE NIGHT PORTER'S LOST-KEY LEDGER
        \\The Sandbox Museum, Porters' Lodge. The night of the twelfth of December.
        \\
    );
    try w.print("Kept by {s}.\n\n", .{KEEPER});
    try w.writeAll(
        \\  "The Night Porter finds the keys. I write them down. This is the more
        \\   important job, and also the one with the chair."
        \\
        \\
    );

    for (LEDGER, 1..) |e, i| {
        try writeEntry(w, i, e);
        try w.writeByte('\n');
    }

    try w.writeAll("RECONCILIATION (to be read aloud to the Night Porter, who is asleep)\n");
    try w.writeAll("  Keys entered tonight: ");
    try writeWords(w, LEDGER.len);
    try w.writeAll("\n");
    for (STATUS_ORDER) |s| {
        try w.print("  {s}: ", .{s.stamp()});
        try writeWords(w, @intCast(countStatus(s)));
        try w.writeAll("\n");
    }
    try w.writeAll("  Copies filed (white, pink, canary): ");
    try writeWords(w, LEDGER.len * COPIES.len);
    try w.writeAll("\n  Rubber stamps applied: ");
    try writeWords(w, LEDGER.len * COPIES.len);
    try w.writeAll("\n  Fees owed: ");
    try writeWords(w, totalFees());
    try w.writeAll(" buttons\n  Fees collected: Nought buttons\n\n");

    try w.writeAll(
        \\NOTES FOR THE MORNING
        \\  1. One small key has been swallowed. Bloop has been issued Form LK-9
        \\     (Digestion) and has eaten the punctuation off it.
        \\  2. Baron Gerald is reminded that a pond is not a safe. He honked.
        \\  3. Mayor Mittens is reminded that a cushion is not a city. She is asleep.
        \\  4. The key to nothing is filed under N, for Nothing, next to the
        \\     file for Nobody, which is also empty, as is proper.
        \\  5. I have requested promotion to Second Class. The request is in triplicate.
        \\     The canary copy is in my own drawer, so I know it has been received.
        \\
        \\Signed,
        \\
    );
    try w.print("  {s}\n", .{SIGNATURE});
}

/// Bloop eats every semicolon. In Zig there are a great many.
pub fn writeBloop(w: anytype, source: []const u8) !void {
    for (source) |c| {
        if (c != ';') try w.writeByte(c);
    }
}

pub fn main() !void {
    const allocator = std.heap.page_allocator;
    const args = try std.process.argsAlloc(allocator);
    defer std.process.argsFree(allocator, args);
    const stdout = std.io.getStdOut().writer();

    if (args.len >= 2 and std.mem.eql(u8, args[1], "--bloop")) {
        return writeBloop(stdout, @embedFile("main.zig"));
    }
    if (args.len >= 2 and std.mem.eql(u8, args[1], "--form")) {
        const n: usize = if (args.len >= 3) (std.fmt.parseInt(usize, args[2], 10) catch 0) else 0;
        if (n == 0 or n > LEDGER.len) {
            try stdout.writeAll("No such entry. Form LK-404 (Entry Not Found) has been filed against you.\n");
            std.process.exit(2);
        }
        return writeTriplicate(stdout, n);
    }
    try writeNight(stdout);
}

// ---------------------------------------------------------------------------
// The Under-Keeper checks his own work. Twice, for the File and the Other File.

const testing = std.testing;

test "the ledger has ten keys" {
    try testing.expectEqual(@as(usize, 10), LEDGER.len);
}

test "every key is accounted for under exactly one stamp" {
    var sum: usize = 0;
    for (STATUS_ORDER) |s| sum += countStatus(s);
    try testing.expectEqual(@as(usize, LEDGER.len), sum);
    try testing.expectEqual(@as(usize, 4), countStatus(.returned));
    try testing.expectEqual(@as(usize, 1), countStatus(.eaten));
}

test "fees come to thirty-four buttons, and the gremlin owes none" {
    try testing.expectEqual(@as(u32, 34), totalFees());
    for (LEDGER) |e| {
        if (e.status == .eaten) {
            try testing.expectEqual(@as(u32, 0), fee(e));
            try testing.expect(std.mem.indexOf(u8, e.claimant.?, "Bloop") != null);
        }
    }
}

test "the key to nothing opens nothing" {
    var found = false;
    for (LEDGER) |e| {
        if (e.status == .opens_nothing) {
            try testing.expectEqualStrings("nothing", e.opens);
            found = true;
        }
    }
    try testing.expect(found);
}

test "numbers are written in words" {
    const cases = [_]struct { n: u32, words: []const u8 }{
        .{ .n = 0, .words = "Nought" },
        .{ .n = 17, .words = "Seventeen" },
        .{ .n = 30, .words = "Thirty" },
        .{ .n = 34, .words = "Thirty-Four" },
        .{ .n = 99, .words = "Ninety-Nine" },
        .{ .n = 100, .words = "100" },
    };
    for (cases) |c| {
        var buf = std.ArrayList(u8).init(testing.allocator);
        defer buf.deinit();
        try writeWords(buf.writer(), c.n);
        try testing.expectEqualStrings(c.words, buf.items);
    }
}

test "every form comes in triplicate" {
    var buf = std.ArrayList(u8).init(testing.allocator);
    defer buf.deinit();
    try writeTriplicate(buf.writer(), 3);
    try testing.expectEqual(@as(usize, 3), std.mem.count(u8, buf.items, "FORM LK-3"));
    try testing.expectEqual(@as(usize, 3), std.mem.count(u8, buf.items, "Baron Gerald"));
    try testing.expect(std.mem.indexOf(u8, buf.items, "CANARY") != null);
    try testing.expect(std.mem.indexOf(u8, buf.items, "Eight buttons") != null);
}

test "the night's ledger mentions everyone, and is signed" {
    var buf = std.ArrayList(u8).init(testing.allocator);
    defer buf.deinit();
    try writeNight(buf.writer());
    const out = buf.items;
    try testing.expect(std.mem.indexOf(u8, out, "Baron Gerald") != null);
    try testing.expect(std.mem.indexOf(u8, out, "Mayor Mittens") != null);
    try testing.expect(std.mem.indexOf(u8, out, "Bloop") != null);
    try testing.expect(std.mem.indexOf(u8, out, "LK-010") != null);
    try testing.expect(std.mem.indexOf(u8, out, "Fees owed: Thirty-Four buttons") != null);
    try testing.expect(std.mem.indexOf(u8, out, "Copies filed (white, pink, canary): Thirty") != null);
    try testing.expect(std.mem.endsWith(u8, out, SIGNATURE ++ "\n"));
}

test "Bloop eats every semicolon and nothing else" {
    const source = @embedFile("main.zig");
    try testing.expect(std.mem.count(u8, source, ";") > 50);
    var buf = std.ArrayList(u8).init(testing.allocator);
    defer buf.deinit();
    try writeBloop(buf.writer(), source);
    try testing.expectEqual(@as(usize, 0), std.mem.count(u8, buf.items, ";"));
    try testing.expectEqual(source.len - std.mem.count(u8, source, ";"), buf.items.len);
}
