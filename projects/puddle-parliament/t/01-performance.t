# The act runs from the first line to the curtain, the same way every time,
# and everybody in the cast list speaks (and nobody else does).
use strict;
use warnings;
use Test::More;
use FindBin;
no warnings 'once';
require "$FindBin::Bin/lib.pl";

my ($text, $status) = perform_now();
is $status, 0, 'the act runs start to finish';
like $text, qr/\A\s+The Parliament of Puddles\n/, 'it opens with the title';
like $text, qr/Curtain\. \(It does not make a sound\.\)\n\z/, 'and ends with the curtain';

my ($again) = perform_now();
is $again, $text, 'with --now it is word for word the same every time';

# The cast list, as performed: the lines between "Dramatis personae" and the first stage direction.
my ($cast_block) = $text =~ /^Dramatis personae\n\n(.*?)\n\n/ms;
ok $cast_block, 'there is a cast list';
my @cast = $cast_block =~ /^  (The [^,]+),/mg;
is scalar(@cast), 9, 'nine in the cast';

my %spoke;
$spoke{$1}++ while $text =~ /^  (The [^:\n]+?):  /mg;
is_deeply [sort keys %spoke], [sort @cast], 'the cast list matches exactly who speaks';
cmp_ok $spoke{'The Speaker'}, '>', 10, 'the Speaker keeps order (a lot)';

# The guests are in the stage directions, and do not speak.
for my $guest ('Baron Gerald', 'Mayor Mittens', 'a moth') {
    like $text, qr/\[[^\]]*\Q$guest\E/, "$guest is in a stage direction";
    unlike $text, qr/^  \Q$guest\E[^:\n]*:  /m, "$guest does not speak";
}
like $text, qr/very quietly does not\s+honk/, 'the goose does not honk';

# The business of the House.
like $text, qr/The ayes to the right, five\. The noes to the left, two\./, 'the division is counted';
like $text, qr/is carried\. I have written it on\s+myself\./, 'the motion is carried';
like $text, qr/the Honourable Member for the Gutter becomes two puddles/, 'a crack divides the house, literally';
my ($roll) = $text =~ /The roll of the House:\n((?:    .*\n)+)/;
ok $roll, 'the roll is called on Tuesday';
my @still = $roll =~ /^    (The .+?)\s+\d+ mm$/mg;
is_deeply \@still, ['The Speaker', 'The Member for the Bird Bath'], 'only the deep and the topped-up are left';
like $roll, qr/Gutter \(South\)\s+down the drain, to see the sea/, 'the south went to see the sea';

# Nobody speaks after they have dried up.
my %gone_at;
while ($text =~ /\[[^\]]*\]/g) {
    my ($dir, $at) = ($&, $-[0]);
    (my $flat = $dir) =~ s/\s+/ /g;
    $gone_at{$1} //= $at while $flat =~ /(The [A-Z][\w ()]+?) (?:is|are) no longer with us/g;
}
ok keys(%gone_at) >= 3, 'some members evaporate';
for my $who (sort keys %gone_at) {
    my $after = substr $text, $gone_at{$who};
    unlike $after, qr/^  \Q$who\E:  /m, "$who does not speak after evaporating";
}

# The stage manager refuses a puddle that has dried up or never landed.
require $main::PLAY;
my $bad = sub {
    my ($script) = @_;
    local @Parliament::SCRIPT = map { "$_\n" } split /\n/, $script;
    open my $fh, '>', \my $sink;
    eval { Parliament::perform($fh, { letter => 0, line => 0, scene => 0, hush => 0 }, 0); 1 } ? '' : $@;
};
like $bad->("\@cast p | The Puddle | small | 2\n\@sun 5 Noon\np: Hello."), qr/cannot speak: it has evaporated/, 'an evaporated puddle cannot speak';
like $bad->("\@cast c | The Clerk | a leaf | -\n\@motion x\n\@vote c aye"), qr/not a puddle and has no vote/, 'a leaf cannot vote';
like $bad->("\@cast p | The Puddle | small | 2\np: ORDER."), qr/nobody shouts/, 'the stage manager does not allow shouting';
is $bad->("\@cast p | The Puddle | small | 2\np: Order, order. Gallery CCXVII."), '', 'roman numerals are not shouting';

done_testing;
