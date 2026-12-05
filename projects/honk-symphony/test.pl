#!/usr/bin/env perl
# Tests for Gerald's Honk Symphony No. 1. Parses the MIDI back with its own little reader
# (independent of the composer's) and checks it is a real, tidy Standard MIDI File.
# Writes only to a temp folder. Plays nothing out loud, ever.
use strict;
use warnings;
use Test::More;
use File::Temp qw(tempdir);
use File::Spec;
use FindBin qw($Bin);

my $script = File::Spec->catfile($Bin, 'honk-symphony.pl');
my $tmp = tempdir(CLEANUP => 1);

sub perform {
    my ($seed, @extra) = @_;
    my $out = File::Spec->catfile($tmp, "honk-$seed-" . scalar(@extra) . '.mid');
    system($^X, $script, '--seed', $seed, '--out', $out, '--quiet', @extra) == 0 or die "script failed for seed $seed\n";
    open my $fh, '<:raw', $out or die $!;
    local $/; my $bytes = <$fh>;
    return ($bytes, $out);
}

sub read_vlq {
    my ($d, $ip) = @_;
    my ($v, $c, $n) = (0, 0, 0);
    do { $c = ord substr($d, $$ip++, 1); $v = ($v << 7) | ($c & 0x7F); $n++ } while ($c & 0x80);
    die "VLQ longer than 4 bytes\n" if $n > 4;
    return $v;
}

# Returns { format, ntracks, division, tracks => [ { name, events => [...], end_ok } ] }
sub parse {
    my $b = shift;
    my %m;
    is(substr($b, 0, 4), 'MThd', 'header chunk id is MThd');
    my $hlen = unpack('N', substr($b, 4, 4));
    is($hlen, 6, 'header chunk length is 6');
    @m{qw(format ntracks division)} = unpack('n n n', substr($b, 8, 6));
    my $pos = 8 + $hlen;
    for my $t (1 .. $m{ntracks}) {
        is(substr($b, $pos, 4), 'MTrk', "track $t chunk id is MTrk");
        my $len = unpack('N', substr($b, $pos + 4, 4));
        ok($pos + 8 + $len <= length $b, "track $t length ($len) fits inside the file");
        my $d = substr($b, $pos + 8, $len);
        $pos += 8 + $len;
        my ($i, $tick, $status) = (0, 0, 0);
        my %tr = (events => [], end_ok => 0, len => $len);
        while ($i < length $d) {
            my $delta = read_vlq($d, \$i);
            $tick += $delta;
            my $s = ord substr($d, $i, 1);
            if ($s == 0xFF) {
                my $type = ord substr($d, $i + 1, 1); $i += 2;
                my $l = read_vlq($d, \$i);
                my $data = substr($d, $i, $l); $i += $l;
                push @{ $tr{events} }, { tick => $tick, meta => $type, data => $data };
                $tr{name} = $data if $type == 0x03;
                if ($type == 0x2F) { $tr{end_ok} = ($i == length $d) ? 1 : 0; last }
                next;
            }
            if ($s & 0x80) { $status = $s; $i++ }
            my $hi = $status & 0xF0;
            my $nd = ($hi == 0xC0 || $hi == 0xD0) ? 1 : 2;
            my @data = map { ord } split //, substr($d, $i, $nd); $i += $nd;
            push @{ $tr{events} }, { tick => $tick, type => $hi, ch => $status & 0x0F, data => \@data };
        }
        push @{ $m{tracks} }, \%tr;
    }
    is($pos, length $b, 'chunk lengths add up to exactly the file size');
    return \%m;
}

# ---------------------------------------------------------------------------
my ($bytes) = perform(1);
my $m = parse($bytes);
is($m->{format}, 1, 'format 1 (many tracks, played together)');
is($m->{ntracks}, 8, '8 tracks: conductor + 7 sections of the orchestra');
is($m->{division}, 480, '480 ticks per quarter note');
ok($_->{end_ok}, "track '" . ($_->{name} // '?') . "' ends with exactly one End of Track") for @{ $m->{tracks} };

# every note-on has a note-off
my ($ons, $unmatched, $orphans) = (0, 0, 0);
for my $tr (@{ $m->{tracks} }) {
    my %open;
    for my $e (@{ $tr->{events} }) {
        next unless defined $e->{type};
        my ($p, $v) = @{ $e->{data} };
        my $k = "$e->{ch}/$p";
        if ($e->{type} == 0x90 && $v > 0) { $open{$k}++; $ons++ }
        elsif ($e->{type} == 0x80 || $e->{type} == 0x90) { if ($open{$k}) { $open{$k}-- } else { $orphans++ } }
    }
    $unmatched += $_ for values %open;
}
ok($ons > 200, "plenty of notes ($ons note-ons)");
is($unmatched, 0, 'every note-on has a note-off');
is($orphans, 0, 'no note-off without a note-on');

# tempo events
my $cond = $m->{tracks}[0];
my @tempo = grep { defined $_->{meta} && $_->{meta} == 0x51 } @{ $cond->{events} };
ok(@tempo >= 4 + 4, 'at least one tempo per movement, plus the finale accelerando (' . scalar(@tempo) . ' tempo events)');
ok((!grep { length $_->{data} != 3 } @tempo), 'every tempo event carries 3 bytes');
my @bpm = map { 60_000_000 / unpack('N', "\0" . $_->{data}) } @tempo;
ok((!grep { $_ < 40 || $_ > 220 } @bpm), 'all tempi are between 40 and 220 bpm (geese cannot honk faster)');
is($tempo[0]{tick}, 0, 'the first tempo arrives at tick 0');
my @tticks = map { $_->{tick} } @tempo;
is_deeply(\@tticks, [sort { $a <=> $b } @tticks], 'tempo events are in order');
my @fin = @bpm[-4 .. -1];
ok($fin[0] < $fin[1] && $fin[1] < $fin[2] && $fin[2] < $fin[3], 'the finale speeds up towards the lamp');

my @markers = map { $_->{data} } grep { defined $_->{meta} && $_->{meta} == 0x06 } @{ $cond->{events} };
is(scalar @markers, 4, 'four movement markers');
like($markers[0], qr/Allegro con Honk/, 'movement I is the Allegro con Honk');
like($markers[3], qr/Lamp Is Bonked/,   'movement IV bonks the lamp');
my @sigs = map { join '/', unpack('C C', $_->{data}) } grep { defined $_->{meta} && $_->{meta} == 0x58 } @{ $cond->{events} };
is_deeply(\@sigs, ['4/2', '4/2', '3/2', '4/2'], 'time signatures 4/4, 4/4, 3/4 (scherzo), 4/4');

# General MIDI program changes
my %prog;
for my $tr (@{ $m->{tracks} }) { for (@{ $tr->{events} }) { $prog{ $_->{ch} } = $_->{data}[0] if defined $_->{type} && $_->{type} == 0xC0 } }
is($prog{0}, 68, 'Gerald honks on the oboe (GM 69)');
is($prog{3}, 9,  'the lamp is a glockenspiel (GM 10)');
is($prog{4}, 47, 'timpani for the bonks (GM 48)');
my $perc = (grep { ($_->{name} // '') =~ /Bloop/ } @{ $m->{tracks} })[0];
ok((grep { defined $_->{type} && $_->{type} == 0x90 && $_->{ch} == 9 } @{ $perc->{events} }), 'Bloop plays on channel 10 (drums)');

# determinism
my ($again) = perform(1);
ok($bytes eq $again, 'same seed, same symphony, byte for byte');
my ($other) = perform(2);
ok($bytes ne $other, 'different seed, different symphony');
my ($word) = perform('honk');
ok(length $word > 1000, 'text seeds work too ("honk")');

# programme
my $prog_out = `"$^X" "$script" --seed 3 --programme-only`;
like($prog_out, qr/SEATING CHART/, 'the programme has a seating chart');
like($prog_out, qr/<\(o \)___/,    'the programme has a goose conductor');
like($prog_out, qr/IV\. Finale/,   'the programme lists the finale');
like($prog_out, qr/Bowls of soup \.+\s+0/, 'zero bowls of soup (banned by Mayor Mittens)');

# the hand-made synth (writes a wav to a temp folder; nobody listens)
my (undef, $mid) = perform(4, '--wav');
(my $wav = $mid) =~ s/\.mid$/.wav/;
ok(-s $wav, 'a .wav was rendered');
open my $wf, '<:raw', $wav or die $!;
read $wf, my $hdr, 44;
is(substr($hdr, 0, 4) . substr($hdr, 8, 4), 'RIFFWAVE', 'it is a RIFF/WAVE file');
my ($riff_len) = unpack('V', substr($hdr, 4, 4));
is($riff_len + 8, -s $wav, 'RIFF length matches the file size');
my ($rate) = unpack('V', substr($hdr, 24, 4));
is($rate, 22050, '22050 Hz mono');

done_testing();
