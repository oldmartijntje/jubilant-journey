#!/usr/bin/env perl
# Gerald's Honk Symphony No. 1, in C Major (Mostly), Op. HONK
# Composed by a Perl script, transcribed by Flutter (a moth), conducted by Baron Gerald (a goose).
#
# Writes a real Standard MIDI File byte by byte with pack(). Optionally renders a .wav on a
# tiny hand-made synth (and an .ogg via ffmpeg). Never plays anything out loud. The speakers are real.
#
#   perl honk-symphony.pl                      # programme + honk-symphony-no-1.mid in the current folder
#   perl honk-symphony.pl --seed 7             # a different performance
#   perl honk-symphony.pl --programme-only     # just read the programme, write nothing
#   perl honk-symphony.pl --out dir/name.mid   # choose where the MIDI goes
#   perl honk-symphony.pl --wav                # also render name.wav (hand-made synth)
#   perl honk-symphony.pl --ogg                # also name.ogg (needs ffmpeg; implies --wav)
#   perl honk-symphony.pl --quiet              # no programme, just files

use strict;
use warnings;
use Getopt::Long;
use File::Basename qw(dirname);

use constant PPQ  => 480;             # ticks per quarter note
use constant RATE => 22050;           # synth sample rate

# ---------------------------------------------------------------- options
my %opt = (seed => 1, out => 'honk-symphony-no-1.mid');
GetOptions(\%opt, 'seed=s', 'out=s', 'programme-only', 'wav', 'ogg', 'quiet', 'help')
    or die "Unrecognised flag. Gerald glares at you over his spectacles.\n";
if ($opt{help}) { print usage(); exit 0 }
$opt{wav} = 1 if $opt{ogg};

# ---------------------------------------------------------------- deterministic PRNG
# Our own LCG, so the same seed gives the same symphony on every perl, forever.
my $rng_state;
sub seed_rng {
    my $s = shift;
    my $h = 2166136261;                               # FNV-1a over the seed text, so "honk" works too
    for my $c (split //, "$s") { $h ^= ord $c; $h = ($h * 16777619) & 0xFFFFFFFF }
    $rng_state = $h & 0x7FFFFFFF;
    rnd() for 1 .. 3;
}
sub rnd  { $rng_state = ($rng_state * 1103515245 + 12345) & 0x7FFFFFFF; return $rng_state / 0x80000000 }
sub irnd { my $n = shift; return int(rnd() * $n) }
sub pick { return $_[irnd(scalar @_)] }
sub chance { return rnd() < $_[0] }

# ---------------------------------------------------------------- the orchestra
# key => [track name, channel, GM program (0-based), seat]
my @ORCH = (
    [goose  => 'Principal Honk: Gerald (Oboe)',                    0, 68],
    [bsn    => 'Dusty (Bassoon, Low and Dusty)',                   1, 70],
    [str    => 'The String Section of Concerned Moths',           2, 48],
    [glock  => 'The Lamp (Glockenspiel)',                          3,  9],
    [timp   => 'Timpani (BONK)',                                   4, 47],
    [pizz   => 'Mayor Mittens (Pizzicato, Soup-Free)',             5, 45],
    [perc   => 'Bloop (Percussion, Semicolons Not Included)',      9, -1],
);
my %CH = map { $_->[0] => $_->[2] } @ORCH;

# General MIDI drum keys on channel 10
my %DRUM = (kick => 36, clap => 39, snare => 38, crash => 49, ride => 51, wood_hi => 76, wood_lo => 77, claves => 75, tri => 81);

my @MAJOR = (0, 2, 4, 5, 7, 9, 11);
my @MINOR = (0, 2, 3, 5, 7, 8, 10);

# ---------------------------------------------------------------- composing
my (%ev, @conductor, @tempi, @movements);
my %stats;

sub deg {                                   # scale degree -> MIDI note
    my ($root, $scale, $d) = @_;
    my $oct = $d >= 0 ? int($d / 7) : -int((-$d + 6) / 7);
    my $i = $d - 7 * $oct;
    return $root + 12 * $oct + $scale->[$i];
}

sub note {                                  # instrument, start tick, length, pitch, velocity
    my ($inst, $t, $len, $p, $v) = @_;
    return if $len < 1;
    my $ch = $CH{$inst};
    $p = 127 if $p > 127; $p = 0 if $p < 0;
    $v = 127 if $v > 127; $v = 1 if $v < 1;
    push @{ $ev{$inst} }, [$t, 1, pack('CCC', 0x90 | $ch, $p, $v)];
    push @{ $ev{$inst} }, [$t + $len, 0, pack('CCC', 0x80 | $ch, $p, 0)];
}
sub drum { my ($t, $name, $v, $len) = @_; note('perc', $t, $len // 60, $DRUM{$name}, $v) }

sub meta { my ($type, $data) = @_; return pack('CC', 0xFF, $type) . vlq(length $data) . $data }

sub set_tempo {
    my ($t, $bpm) = @_;
    push @tempi, [$t, $bpm];
    push @conductor, [$t, 0, meta(0x51, substr(pack('N', int(60_000_000 / $bpm + 0.5)), 1, 3))];
}

sub start_movement {
    my ($t, $title, $bpm, $num, $den) = @_;
    my $dd = { 2 => 1, 4 => 2, 8 => 3 }->{$den};
    push @conductor, [$t, 0, meta(0x06, $title)];
    push @conductor, [$t, 0, meta(0x58, pack('CCCC', $num, $dd, 24, 8))];
    set_tempo($t, $bpm);
    push @movements, { title => $title, start => $t, bpm => $bpm, sig => "$num/$den" };
}

# A goose phrase over one bar: honky repeated notes, sudden leaps, the occasional rest (breathing).
sub goose_bar {
    my ($t, $bar_ticks, $root, $scale, $chord_deg, $base, $vel, $staccato) = @_;
    my $eighth = PPQ / 2;
    my $pos = 0;
    my $d = $base + pick(0, 2, 4) + $chord_deg;
    my @phrase;
    while ($pos < $bar_ticks) {
        my $len = pick(1, 1, 1, 2, 2, 3) * $eighth;
        $len = $bar_ticks - $pos if $pos + $len > $bar_ticks;
        if (chance(0.13)) { $pos += $len; next }                       # breath
        my $reps = chance(0.3) ? 2 : 1;                                 # HONK HONK
        for my $r (1 .. $reps) {
            my $l = int($len / $reps);
            my $p = deg($root, $scale, $d);
            my $sl = $staccato ? int($l * 0.55) : int($l * 0.92);
            note('goose', $t + $pos, $sl, $p, $vel + irnd(16) - 8);
            push @phrase, [$pos, $l, $d - $chord_deg];
            $stats{honks}++;
            $pos += $l;
        }
        $d += chance(0.12) ? pick(5, 7, -5) : pick(-2, -1, -1, 1, 1, 2);    # startled leaps
        $d = $base + 4 + $chord_deg if $d > $base + 9;
        $d = $base + $chord_deg     if $d < $base - 3;
    }
    return \@phrase;
}

sub replay_phrase {                         # play a remembered goose phrase again, on new chords
    my ($t, $phrase, $root, $scale, $chord_deg, $vel) = @_;
    for my $n (@$phrase) {
        note('goose', $t + $n->[0], int($n->[1] * 0.6), deg($root, $scale, $n->[2] + $chord_deg), $vel);
        $stats{honks}++;
    }
}

sub triad {
    my ($inst, $t, $len, $root, $scale, $d, $oct_base, $v) = @_;
    note($inst, $t, $len, deg($root, $scale, $oct_base + $d + $_), $v) for 0, 2, 4;
}

sub compose {
    my $seed = shift;
    seed_rng($seed);
    %ev = (); @conductor = (); @tempi = (); @movements = (); %stats = (honks => 0, semicolons => 0, bonks => 0, knocks => 0, lamp => 0);

    my $t = 0;
    my $Q = PPQ;
    push @conductor, [0, 0, meta(0x03, "Gerald's Honk Symphony No. 1 (seed $seed)")];
    push @conductor, [0, 0, meta(0x01, 'Composed in Perl. Transcribed by Flutter. Conducted by Baron Gerald. HONK.')];

    # ---- I. Allegro con Honk ------------------------------------------------------
    my @progs = ([0,3,4,0, 5,3,4,4, 0,3,4,0], [0,5,3,4, 0,5,1,4, 0,3,4,0], [0,4,5,3, 0,3,1,4, 5,3,4,0]);
    my $prog = pick(@progs);
    my $bpm1 = 120 + 4 * irnd(5);
    start_movement($t, 'I. Allegro con Honk', $bpm1, 4, 4);
    my $bar = 4 * $Q;
    my $motif;
    for my $b (0 .. 11) {
        my $bt = $t + $b * $bar;
        my $c = $prog->[$b];
        triad('str', $bt, $bar - 20, 60, \@MAJOR, $c, -7, 58);
        for my $q (0 .. 3) { note('bsn', $bt + $q * $Q, $Q - 40, deg(36, \@MAJOR, $c + ($q % 2 ? 4 : 0)), 72) }
        my $ph = goose_bar($bt, $bar, 60, \@MAJOR, $c, 7, 92, 1);
        $motif //= $ph if @$ph >= 4;
        if ($b % 4 == 0) { note('timp', $bt, $Q, ($c == 4 ? 43 : 48), 100); $stats{bonks}++ }
        if ($b % 2 == 1) {
            note('glock', $bt + 3 * $Q + $_ * $Q / 4, $Q / 4, deg(72, \@MAJOR, $c + 2 * $_), 70) for 0 .. 3;
            $stats{lamp} += 4;
        }
        if (chance(0.4)) { drum($bt + (1 + irnd(3)) * $Q, 'claves', 70); }
    }
    $motif //= [[0, $Q, 0], [$Q, $Q, 0], [2 * $Q, 2 * $Q, 4]];
    $t += 12 * $bar;
    note('timp', $t, 2 * $Q, 48, 110); triad('str', $t, 2 * $Q, 60, \@MAJOR, 0, -7, 80);
    note('goose', $t, $Q, 72, 120); $stats{honks}++; $stats{bonks}++;
    $t += 4 * $Q;                                                    # applause (polite, feathery)

    # ---- II. Adagio for a Startled Moth --------------------------------------------
    my $bpm2 = 56 + 2 * irnd(4);
    start_movement($t, 'II. Adagio for a Startled Moth', $bpm2, 4, 4);
    drum($t, 'wood_lo', 60, 100); drum($t + $Q / 2, 'wood_lo', 64, 100);   # knock knock (on Flutter's door)
    $stats{knocks} += 2;
    $t += $Q;
    my @prog2 = (0, 3, 5, 4, 0, 3, 4, 0);
    my $startle_bar = 3 + irnd(3);
    $movements[-1]{startle_bar} = $startle_bar + 1;
    for my $b (0 .. 7) {
        my $bt = $t + $b * $bar;
        my $c = $prog2[$b];
        triad('str', $bt, $bar - 30, 57, \@MINOR, $c, -7, 48);
        note('bsn', $bt, 2 * $Q - 30, deg(33, \@MINOR, $c), 60);
        note('bsn', $bt + 2 * $Q, 2 * $Q - 30, deg(33, \@MINOR, $c + 4), 55);
        if ($b == $startle_bar) {                                     # THE MOTH IS STARTLED
            my $st = $bt + 2 * $Q;
            note('goose', $bt, 2 * $Q - 20, deg(57, \@MINOR, 7 + $c), 70);
            note('goose', $st, $Q, 93, 127); $stats{honks}++;
            note('timp', $st, $Q, 45, 127); $stats{bonks}++;
            drum($st, 'crash', 120, 400);
            note('glock', $st + $_ * 60, 50, 96 - $_ * 3 + irnd(2), 110 - $_ * 8) for 0 .. 7;
            $stats{lamp} += 8;
            next;
        }
        # long, sighing goose notes
        my $d = 7 + $c + pick(0, 2, 4);
        note('goose', $bt, 2 * $Q - 20, deg(57, \@MINOR, $d), 66 + irnd(10));
        note('goose', $bt + 2 * $Q, ($b == 7 ? 2 * $Q : $Q) - 20, deg(57, \@MINOR, $d - 1), 62);
        note('goose', $bt + 3 * $Q, $Q - 20, deg(57, \@MINOR, $d - 2), 60) if $b != 7;
        $stats{honks} += 3;
        if (chance(0.6)) {                                            # moth flutter on the lamp
            my $ft = $bt + $Q * (1 + irnd(2));
            for my $i (0 .. 5) { note('glock', $ft + $i * $Q / 4, $Q / 5, deg(81, \@MINOR, pick(0, 2, 4, 7)), 40 + irnd(15)); }
            $stats{lamp} += 6;
        }
    }
    $t += 8 * $bar + 2 * $Q;

    # ---- III. Scherzo: Bloop in the Percussion Section ----------------------------
    my $bpm3 = 160 + 4 * irnd(4);
    start_movement($t, 'III. Scherzo: Bloop in the Percussion Section', $bpm3, 3, 4);
    my $bar3 = 3 * $Q;
    my @prog3 = (0, 0, 3, 4, 0, 5, 3, 4, 0, 0, 3, 4, 5, 3, 4, 0);
    for my $b (0 .. 15) {
        my $bt = $t + $b * $bar3;
        my $c = $prog3[$b];
        drum($bt, 'kick', 100);
        drum($bt + $Q, (chance(0.5) ? 'wood_hi' : 'snare'), 80);
        drum($bt + 2 * $Q, (chance(0.5) ? 'wood_lo' : 'snare'), 80);
        if (chance(0.45)) { drum($bt + 2 * $Q + $Q / 2, 'clap', 105); $stats{semicolons}++ }   # CHOMP
        note('bsn', $bt, $Q - 60, deg(38, \@MINOR, $c), 85);
        for my $q (1, 2) { note('pizz', $bt + $q * $Q, $Q / 2, deg(62, \@MINOR, $c + ($q == 1 ? 2 : 4)), 75) }
        if ($b % 4 == 0) { triad('str', $bt, $Q / 2, 62, \@MINOR, $c, -7, 90) }
        if ($b % 2 == 1 || chance(0.3)) {                             # off-beat honks
            note('goose', $bt + $Q / 2, $Q / 3, deg(74, \@MINOR, $c + pick(0, 2, 4)), 95); $stats{honks}++;
            note('goose', $bt + $Q + $Q / 2, $Q / 3, deg(74, \@MINOR, $c + pick(0, 2, 4, 6)), 90); $stats{honks}++;
        }
    }
    $t += 16 * $bar3;
    drum($t + $_ * $Q / 2, 'snare', 70 + 8 * $_) for 0 .. 5;          # Bloop's big fill
    $t += $bar3;
    drum($t, 'crash', 115, 300); drum($t, 'clap', 120); $stats{semicolons}++;
    note('timp', $t, $Q, 50, 115); $stats{bonks}++;
    $t += 3 * $Q;

    # ---- IV. Finale: The Lamp Is Bonked --------------------------------------------
    my $bpm4 = 136 + 4 * irnd(4);
    start_movement($t, 'IV. Finale: The Lamp Is Bonked', $bpm4, 4, 4);
    my @prog4 = (0, 3, 4, 0, 5, 3, 4, 0, 3, 4, 4, 0);
    for my $b (0 .. 11) {
        my $bt = $t + $b * $bar;
        my $c = $prog4[$b];
        set_tempo($bt, $bpm4 + 6 * ($b - 7)) if $b >= 8;             # accelerando towards the lamp
        if ($b == 11) {                                               # THE LAMP IS BONKED
            triad('str', $bt, 3 * $Q, 60, \@MAJOR, 0, -7, 110);
            note('bsn', $bt, 3 * $Q, 36, 110);
            note('goose', $bt, 3 * $Q, 84, 127); $stats{honks}++;
            note('timp', $bt, $Q, 48, 127); $stats{bonks}++;
            drum($bt, 'crash', 127, 800);
            note('glock', $bt + 3 * $Q, $Q, 108, 127);                # ...bonk.
            note('glock', $bt + 3 * $Q + $Q / 2, $Q / 2, 103, 60);    # ...tink.
            drum($bt + 3 * $Q + $Q / 2, 'tri', 50, 400);
            $stats{lamp} += 2;
            last;
        }
        triad('str', $bt, $bar - 20, 60, \@MAJOR, $c, -7, 70);
        for my $q (0 .. 3) { note('bsn', $bt + $q * $Q, $Q / 2, deg(36, \@MAJOR, $c + ($q % 2 ? 4 : 0)), 80) }
        if ($b < 4) { replay_phrase($bt, $motif, 60, \@MAJOR, $c + 7, 100) }   # recapitulation: the motif returns
        else        { goose_bar($bt, $bar, 60, \@MAJOR, $c, 7, 100, 1) }
        for my $e (0 .. 7) {                                          # the lamp, swinging, getting bonked
            note('glock', $bt + $e * $Q / 2, $Q / 3, deg(84, \@MAJOR, $c + (0, 2, 4, 7, 4, 2, 4, 7)[$e]), 55 + 4 * $b);
            $stats{lamp}++;
        }
        drum($bt + $Q, 'snare', 70); drum($bt + 3 * $Q, 'snare', 70);
        if ($b == 10) { note('timp', $bt + $_ * $Q / 4, $Q / 5, 43, 70 + 3 * $_) for 0 .. 15 }   # timpani roll
        elsif ($b % 2 == 0) { note('timp', $bt, $Q, 48, 100); $stats{bonks}++ }
    }
    $t += 12 * $bar;
    return $t;
}

# ---------------------------------------------------------------- writing the MIDI file, byte by byte
sub vlq {
    my $v = shift;
    my @b = ($v & 0x7F);
    $v >>= 7;
    while ($v) { unshift @b, ($v & 0x7F) | 0x80; $v >>= 7 }
    return pack('C*', @b);
}

sub track_chunk {
    my ($events, $end) = @_;
    my @sorted = sort { $a->[0] <=> $b->[0] || $a->[1] <=> $b->[1] } @$events;   # note-offs before note-ons
    my ($data, $last) = ('', 0);
    for my $e (@sorted) { $data .= vlq($e->[0] - $last) . $e->[2]; $last = $e->[0] }
    $data .= vlq(($end > $last ? $end : $last) - $last) . meta(0x2F, '');
    return 'MTrk' . pack('N', length $data) . $data;
}

sub build_midi {
    my $end = shift;
    my @chunks = (track_chunk(\@conductor, $end));
    for my $o (@ORCH) {
        my ($key, $name, $ch, $prog) = @$o;
        my @e = ([0, -2, meta(0x03, $name)]);
        push @e, [0, -1, pack('CC', 0xC0 | $ch, $prog)] if $prog >= 0;     # General MIDI program change
        push @e, @{ $ev{$key} || [] };
        push @chunks, track_chunk(\@e, $end);
    }
    return 'MThd' . pack('N', 6) . pack('nnn', 1, scalar @chunks, PPQ) . join('', @chunks);
}

# ---------------------------------------------------------------- reading it back (for the synth)
sub parse_midi {
    my $bytes = shift;
    my ($fmt, $ntrk, $ppq) = unpack('x8 n n n', $bytes);
    my $pos = 14;
    my (@notes, @tempo, %prog);
    for my $tr (1 .. $ntrk) {
        my $len = unpack('N', substr($bytes, $pos + 4, 4));
        my $d = substr($bytes, $pos + 8, $len);
        $pos += 8 + $len;
        my ($i, $tick, $status, %open) = (0, 0, 0);
        while ($i < length $d) {
            my $v = 0; my $c;
            do { $c = ord substr($d, $i++, 1); $v = ($v << 7) | ($c & 0x7F) } while ($c & 0x80);
            $tick += $v;
            my $b = ord substr($d, $i, 1);
            if ($b == 0xFF) {
                my $type = ord substr($d, $i + 1, 1); $i += 2;
                my $l = 0; do { $c = ord substr($d, $i++, 1); $l = ($l << 7) | ($c & 0x7F) } while ($c & 0x80);
                push @tempo, [$tick, unpack('N', "\0" . substr($d, $i, 3))] if $type == 0x51;
                $i += $l;
                next;
            }
            if ($b & 0x80) { $status = $b; $i++ }
            my $hi = $status & 0xF0; my $ch = $status & 0x0F;
            if ($hi == 0xC0) { $prog{$ch} = ord substr($d, $i++, 1); next }
            my ($p, $vel) = map { ord } split //, substr($d, $i, 2); $i += 2;
            if ($hi == 0x90 && $vel > 0) { push @{ $open{"$ch/$p"} }, [$tick, $vel] }
            elsif ($hi == 0x80 || $hi == 0x90) {
                my $on = shift @{ $open{"$ch/$p"} || [] } or next;
                push @notes, { ch => $ch, p => $p, v => $on->[1], t0 => $on->[0], t1 => $tick };
            }
        }
    }
    return { ppq => $ppq, notes => \@notes, tempo => [sort { $a->[0] <=> $b->[0] } @tempo], prog => \%prog };
}

sub tick_to_sec_fn {
    my ($tempo, $ppq) = @_;
    my @map;   # [tick, sec, us_per_q]
    my ($sec, $lt, $us) = (0, 0, 500000);
    for my $e (@$tempo) { $sec += ($e->[0] - $lt) * $us / $ppq / 1e6; push @map, [$e->[0], $sec, $e->[1]]; ($lt, $us) = @$e }
    unshift @map, [0, 0, 500000] unless @map && $map[0][0] == 0;
    return sub {
        my $t = shift; my $m = $map[0];
        for (@map) { last if $_->[0] > $t; $m = $_ }
        return $m->[1] + ($t - $m->[0]) * $m->[2] / $ppq / 1e6;
    };
}

# ---------------------------------------------------------------- a tiny hand-made synth
sub render_wav {
    my ($midi, $path) = @_;
    my $song = parse_midi($midi);
    my $sec = tick_to_sec_fn($song->{tempo}, $song->{ppq});
    my $end = 0;
    my @buf;
    my $PI2 = 2 * 3.14159265358979;
    my $noise = 22222;
    my $nz = sub { $noise = ($noise * 1103515245 + 12345) & 0x7FFFFFFF; return $noise / 0x40000000 - 1 };
    for my $n (@{ $song->{notes} }) {
        my $s0 = $sec->($n->{t0}); my $s1 = $sec->($n->{t1});
        my $f = 440 * 2 ** (($n->{p} - 69) / 12);
        my $amp = ($n->{v} / 127) ** 1.5;
        my $ch = $n->{ch};
        my $prog = $song->{prog}{$ch} // -1;
        my $dur = $s1 - $s0;
        my $start = int($s0 * RATE);
        my ($len, $voice);
        if ($ch == 9) {                                                   # Bloop's kit: noise and thumps
            my $k = $n->{p};
            my $ring = $k == 49 ? 0.9 : $k == 81 ? 0.8 : $k == 36 ? 0.25 : 0.12;
            $len = int($ring * RATE);
            my $tone = { 36 => 60, 38 => 190, 39 => 0, 75 => 2500, 76 => 1100, 77 => 800, 81 => 4200 }->{$k} // 0;
            my $nmix = { 36 => 0.1, 38 => 0.7, 39 => 1, 49 => 1, 75 => 0, 76 => 0.05, 77 => 0.05, 81 => 0 }->{$k} // 0.6;
            my $decay = 1 / ($ring * RATE / 5);
            $voice = sub { my $i = shift; my $e = exp(-$i * $decay);
                return 0.5 * $amp * $e * ((1 - $nmix) * sin($PI2 * $tone * $i / RATE * (1 + 0.5 * exp(-$i / 400))) + $nmix * $nz->()) };
        }
        elsif ($prog == 47) {                                             # timpani: pitch-dropping thud
            $len = int(1.2 * RATE);
            $voice = sub { my $i = shift; my $tt = $i / RATE;
                return 0.9 * $amp * exp(-$tt * 3.5) * (sin($PI2 * $f * $tt * (1 + 0.04 * exp(-$tt * 20))) + 0.3 * sin($PI2 * $f * 1.5 * $tt)
                    + 0.25 * $nz->() * exp(-$tt * 40)) };
        }
        elsif ($prog == 9) {                                              # glockenspiel: bright struck metal
            $len = int(1.0 * RATE);
            $voice = sub { my $i = shift; my $tt = $i / RATE;
                return 0.35 * $amp * (exp(-$tt * 4) * sin($PI2 * $f * $tt) + 0.4 * exp(-$tt * 12) * sin($PI2 * $f * 2.76 * $tt)) };
        }
        elsif ($prog == 45) {                                             # pizzicato: a plucked twang
            $len = int(0.4 * RATE);
            $voice = sub { my $i = shift; my $tt = $i / RATE; my $ph = $f * $tt - int($f * $tt);
                return 0.35 * $amp * exp(-$tt * 9) * (2 * $ph - 1) * (0.6 + 0.4 * exp(-$tt * 30)) };
        }
        else {                                                            # sustained voices with a release
            my $rel = 0.08;
            $len = int(($dur + $rel) * RATE);
            my $ns = int($dur * RATE) || 1;
            if ($prog == 68) {                                            # THE GOOSE: nasal pulse, wobbly vibrato, honk bend
                $voice = sub { my $i = shift; my $tt = $i / RATE;
                    my $bend = 1 - 0.06 * exp(-$tt * 25);
                    my $ph = $f * $bend * $tt + 0.004 * sin($PI2 * 5.5 * $tt) * $f / 5.5;
                    my $x = $ph - int($ph);
                    my $w = ($x < 0.28 ? 1 : -0.4) + 0.3 * sin($PI2 * $ph * 3);
                    return 0.22 * $amp * $w * env($i, $ns, 0.01, $rel) };
            }
            elsif ($prog == 70) {                                         # bassoon: buzzy and low
                $voice = sub { my $i = shift; my $ph = $f * $i / RATE; my $x = $ph - int($ph);
                    return 0.28 * $amp * (sin($PI2 * $ph) + 0.5 * (2 * $x - 1)) * env($i, $ns, 0.02, $rel) };
            }
            else {                                                        # moth strings: soft detuned saws
                $voice = sub { my $i = shift; my $tt = $i / RATE;
                    my $a = $f * $tt; my $b = $f * 1.004 * $tt;
                    return 0.09 * $amp * ((2 * ($a - int $a) - 1) + (2 * ($b - int $b) - 1)) * env($i, $ns, 0.12, 0.25) };
                $len = int(($dur + 0.25) * RATE);
            }
        }
        for my $i (0 .. $len - 1) { $buf[$start + $i] += $voice->($i) }
        $end = $start + $len if $start + $len > $end;
    }
    # gentle one-pole low-pass (moths prefer it) and normalise
    my ($peak, $lp) = (0, 0);
    for my $i (0 .. $end - 1) { $lp += 0.55 * (($buf[$i] // 0) - $lp); $buf[$i] = $lp; $peak = abs $lp if abs $lp > $peak }
    my $gain = $peak > 0 ? 0.89 / $peak : 1;
    my $pcm = pack('s<*', map { int($_ * $gain * 32767) } @buf[0 .. $end - 1]);
    open my $fh, '>:raw', $path or die "Cannot write $path: $!\n";
    print $fh 'RIFF', pack('V', 36 + length $pcm), 'WAVE',
        'fmt ', pack('V v v V V v v', 16, 1, 1, RATE, RATE * 2, 2, 16),
        'data', pack('V', length $pcm), $pcm;
    close $fh;
    return $end / RATE;
}

sub env {   # attack / sustain / release envelope
    my ($i, $ns, $att, $rel) = @_;
    my $a = $att * RATE; my $r = $rel * RATE;
    return $i / $a if $i < $a && $i < $ns;
    return 1 if $i < $ns;
    my $x = 1 - ($i - $ns) / $r;
    return $x > 0 ? $x : 0;
}

# ---------------------------------------------------------------- the printed programme
sub fmt_time { my $s = shift; return sprintf('%d:%02d', int($s / 60), int($s) % 60) }

sub programme {
    my ($seed, $end) = @_;
    my $sec = tick_to_sec_fn([map { [$_->[0], int(60_000_000 / $_->[1] + 0.5)] } @tempi], PPQ);
    my $total = $sec->($end);
    my @venue = ('The Great Hall of the Sandbox Museum', 'The Gift Shop (Chairs Moved)', 'The Ballroom, Under the Big Lamp',
                 'Gallery LXXXII, Beneath the Brass Dome', 'The Cloakroom (Standing Room Only)');
    my @weather = ('a light drizzle of breadcrumbs', 'unseasonably honky', 'clear, with a 40% chance of moths',
                   'foggy (the Lamp is on)', 'soup-free, by decree');
    my @mvnotes = (
        "Gerald opens with his famous theme, which critics have described as \"a honk, then\n    another honk, then a slightly higher honk\". The timpani agree every four bars.",
        "Two soft knocks open the movement. They were heard on the composer's bedroom door;\n    no note was left. Then a moth rests on a lamp, peacefully, until bar %STARTLE%.\n    You will know bar %STARTLE% when it arrives.",
        "Bloop was hired for the percussion section on the strict understanding that he would\n    not eat the woodblocks. Each hand clap is a semicolon being eaten. Mayor Mittens\n    plucks along, refusing all soup.",
        "The opening honk returns (the critics groaned), the tempo climbs, the Lamp swings\n    faster and faster on the glockenspiel, and then the Lamp Is Bonked. Ting.",
    );
    my $out = '';
    my $w = 66;
    my $line = '=' x $w;
    my $center = sub { my $s = shift; my $p = int(($w - length $s) / 2); return (' ' x ($p > 0 ? $p : 0)) . $s . "\n" };
    seed_rng("programme-$seed");
    $out .= "$line\n";
    $out .= $center->('THE SANDBOX MUSEUM PHILHONKMONIC');
    $out .= $center->('presents');
    $out .= "\n" . $center->("GERALD'S HONK SYMPHONY No. 1") . $center->('in C Major (Mostly), Op. HONK');
    $out .= "\n" . $center->("Performance No. $seed  *  " . pick(@venue));
    $out .= $center->('Weather: ' . pick(@weather));
    $out .= "$line\n\n";
    $out .= "  PROGRAMME\n\n";
    for my $i (0 .. $#movements) {
        my $m = $movements[$i];
        my $next = $i < $#movements ? $movements[$i + 1]{start} : $end;
        my $len = $sec->($next) - $sec->($m->{start});
        my $title = $m->{title};
        $out .= sprintf("  %-50s %s  %3d bpm  %s\n", $title, $m->{sig}, $m->{bpm}, fmt_time($len));
        my $note = $mvnotes[$i];
        $note =~ s/%STARTLE%/$movements[1]{startle_bar}/ge;
        $out .= "    $note\n\n";
    }
    $out .= sprintf("  Total running time: %s (no interval; Gerald does not believe in intervals)\n\n", fmt_time($total));
    $out .= "  BY THE NUMBERS\n";
    $out .= sprintf("    Honks honked ............... %4d\n", $stats{honks});
    $out .= sprintf("    Timpani bonks .............. %4d\n", $stats{bonks});
    $out .= sprintf("    Lamp tings ................. %4d\n", $stats{lamp});
    $out .= sprintf("    Semicolons eaten by Bloop .. %4d\n", $stats{semicolons});
    $out .= sprintf("    Knocks on the door ......... %4d\n", $stats{knocks});
    $out .= sprintf("    Bowls of soup .............. %4d  (banned)\n\n", 0);
    $out .= "  SEATING CHART\n\n";
    $out .= <<'SEATS';
          .--------------------------------------------------------.
          |   [GLOCKENSPIEL]       [TIMPANI]       [PERCUSSION]    |
          |    The Lamp *           BONK (O)        Bloop ;;;      |
          |                                                        |
          |   [BASSOON]                             [PIZZICATO]    |
          |    Dusty ~                          Mayor Mittens =^.^=|
          |                                                        |
          |  [MOTH STRINGS]  }{ }{ }{    }{ }{ }{  [MOTH STRINGS]  |
          |   (concerned)                            (concerned)   |
          |                 [OBOE: PRINCIPAL HONK]                 |
          |                        Gerald*                         |
          |                       .--------.                       |
          |                       | PODIUM |                       |
          '--------------------------------------------------------'
           ROW A: Sir Bartholomew Wigglesworth III (heckling)
           ROW B: Wick (holding the lamp steady, mostly)
           * Gerald plays principal honk AND conducts. With his other wing.
SEATS
    $out .= "\n  YOUR CONDUCTOR THIS EVENING\n\n";
    $out .= <<'GERALD';
               _===_
               |   |
             __|___|__
              <(o )___            /
               ( ._> /-----------*     "From the top.
                `---'                    And this time,
               /|   |\                   with HONK."
             __|_____|__
            |  BARON G  |
            |___________|
GERALD
    $out .= "\n  Latecomers will be honked at. Please silence your moths.\n";
    $out .= "$line\n";
    return $out;
}

sub usage {
    return <<'USAGE';
Gerald's Honk Symphony No. 1 (a Perl script that writes MIDI files byte by byte)

  perl honk-symphony.pl [--seed S] [--out FILE.mid] [--programme-only] [--wav] [--ogg] [--quiet]

  --seed S            which performance (any text; default 1)
  --out FILE.mid      where to write the MIDI file (default honk-symphony-no-1.mid)
  --programme-only    print the concert programme, write no files
  --wav               also render FILE.wav on the hand-made synth (never played out loud)
  --ogg               also make FILE.ogg with ffmpeg (implies --wav)
  --quiet             write files, skip the programme
USAGE
}

# ---------------------------------------------------------------- main
my $end = compose($opt{seed});
print programme($opt{seed}, $end) unless $opt{quiet};
exit 0 if $opt{'programme-only'};

my $midi = build_midi($end);
open my $fh, '>:raw', $opt{out} or die "Cannot write $opt{out}: $!\n";
print $fh $midi;
close $fh;
printf "\n  Wrote %s (%d bytes, %d tracks). HONK.\n", $opt{out}, length $midi, 1 + @ORCH unless $opt{quiet};

if ($opt{wav}) {
    (my $wav = $opt{out}) =~ s/\.midi?$//i; $wav .= '.wav';
    my $secs = render_wav($midi, $wav);
    printf "  Rendered %s (%.1f s, hand-made synth, nobody heard it).\n", $wav, $secs unless $opt{quiet};
    if ($opt{ogg}) {
        (my $ogg = $wav) =~ s/\.wav$/.ogg/;
        system('ffmpeg', '-y', '-loglevel', 'error', '-i', $wav, '-ac', '1', '-ar', '16000', '-c:a', 'libvorbis', '-q:a', '0', $ogg) == 0
            or die "ffmpeg did not cooperate. The goose is displeased.\n";
        printf "  Encoded %s (%d bytes).\n", $ogg, -s $ogg unless $opt{quiet};
    }
}
