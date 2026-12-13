# The quiet rules: no bell, no blinking, no shouting, and a gentle pace by default.
use strict;
use warnings;
use Test::More;
use FindBin;
no warnings 'once';
require "$FindBin::Bin/lib.pl";

my ($text) = perform_now();
my $source = slurp($main::PLAY);
my $readme = slurp(File::Spec->catfile($main::DIR, 'README.md'));

for ([output => $text], [source => $source], [README => $readme]) {
    my ($what, $s) = @$_;
    unlike $s, qr/\x07/, "no BEL byte in the $what";
    unlike $s, qr/\e\[[0-9;]*[56]m/, "no blink escape codes in the $what";
}
# Nor any way of spelling the bell in the source.
unlike $source, qr/\\a|\\x\{?0*7\}?\b|\\0?07\b|\\cG|chr\s*\(?\s*7\b|\\N\{(?:BEL|ALERT|BELL)\}/i, 'the source never spells the bell';
unlike $source, qr/\\e\[\s*[56]m|\\033\[\s*[56]m|\\x1b\[\s*[56]m/i, 'the source never spells a blink';
unlike $text, qr/\e/, 'piped, the output has no escape codes at all';

# Order, order, softly: no word in capitals (Roman numerals excepted: Gallery CCXVII).
my @shouts = $text =~ /\b((?![IVXLCDM]+\b)[A-Z]{2,})\b/g;
is_deeply \@shouts, [], 'nobody shouts in the House';
unlike $text, qr/!/, 'not even one exclamation mark';
like $text, qr/Order\. Order, softly\./, 'order, order, softly';

# No fast scrolling, even with --now: the lines are no wider than the stage.
my @wide = grep { length > 72 } split /\n/, $text;
is_deeply \@wide, [], 'every line fits in 72 columns';

# The default pace, measured by listening to the play's own sleeps instead of sleeping.
require $main::PLAY;
my @events;   # [kind, value]: 'sleep' seconds, or 'text' characters printed
{
    package Ear;
    sub TIEHANDLE { bless {}, shift }
    sub PRINT { shift; push @events, [text => join '', @_]; 1 }
    sub PRINTF { shift; my $f = shift; push @events, [text => sprintf $f, @_]; 1 }
}
local $Parliament::SLEEP = sub { push @events, [sleep => $_[0]] };
tie *LISTEN, 'Ear';
Parliament::perform(\*LISTEN, {%Parliament::PACE}, 0);
untie *LISTEN;

my ($clock, $letters, $pending, @line_at) = (0, 0, 0, 0);
for my $e (@events) {
    if ($e->[0] eq 'sleep') { $clock += $e->[1] }
    else {
        my $t = $e->[1];
        for my $ch (split //, $t) {
            if ($ch ne "\n") { $letters++; $pending = 1 }
            elsif ($pending) { push @line_at, $clock; $pending = 0 }   # a line of words has arrived
        }
    }
}
my $heard = join '', map { $_->[1] } grep { $_->[0] eq 'text' } @events;
is $heard, $text, 'the gentle performance says exactly what --now says';

my %p = %Parliament::PACE;
cmp_ok $p{letter}, '>=', 1 / 60, 'letters appear no faster than sixty a second';
cmp_ok $p{line}, '>=', 0.5, 'a breath of at least half a second after each line';
cmp_ok $p{scene}, '>', $p{line}, 'a longer breath between scenes';
cmp_ok $letters / $clock, '<=', 60, sprintf('overall, %.0f letters a second', $letters / $clock);
cmp_ok $clock, '>=', 180, sprintf('the act takes its time (%.1f minutes)', $clock / 60);
my $fastest = 1e9;
$fastest = $_ < $fastest ? $_ : $fastest for map { $line_at[$_] - $line_at[$_ - 1] } 1 .. $#line_at;
cmp_ok $fastest, '>=', 0.5, 'no two lines of words arrive within half a second of each other';
my $busiest = 0;
for my $i (0 .. $#line_at) {
    my $n = grep { $_ >= $line_at[$i] && $_ < $line_at[$i] + 10 } @line_at;
    $busiest = $n if $n > $busiest;
}
cmp_ok $busiest, '<=', 12, "no more than a dozen lines in any ten seconds ($busiest at the busiest)";

# And --now really is now.
my ($fast) = do { my $t0 = time; perform_now(); time - $t0 };
cmp_ok $fast, '<=', 3, '--now takes no time worth mentioning';

done_testing;
