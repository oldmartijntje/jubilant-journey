#!/usr/bin/env perl
# The Parliament of Puddles: a one-act play that performs itself, quietly.
# Gallery CCXVII. By Dusty (a moth, with a flask of chai on the porch step).
#
#   perl parliament.pl          the play, at a gentle pace (about six minutes)
#   perl parliament.pl --now    all at once, for tests, the Basement and the impatient
#
# The script is below __DATA__, written like a script. Lines that begin with @ are
# the stage manager's cues; [bracketed] lines are stage directions; "who: words" is
# a speech. Every member of the House is a Puddle (see the package), with a depth
# in millimetres. A crack can divide one, the sun takes millimetres away, and a
# puddle with nothing left cannot speak (the stage manager will not allow it).
#
# House rules: no bell, no flashing, no shouting, nothing hurried. Order, order, softly.
# Perl 5, core modules only.

use strict;
use warnings;

package Puddle {
    sub new {
        my ($class, %a) = @_;
        return bless { key => $a{key}, name => $a{name}, about => $a{about},
                       depth => $a{depth}, gone => undef }, $class;
    }
    sub key       { $_[0]{key} }
    sub name      { $_[0]{name} }
    sub about     { $_[0]{about} }
    sub depth     { $_[0]{depth} }
    sub is_puddle { defined $_[0]{depth} }
    sub present   { !defined $_[0]{gone} }
    sub gone      { $_[0]{gone} }
    # The sun takes some millimetres. Returns true if that was the last of them.
    sub evaporate {
        my ($self, $mm) = @_;
        return 0 unless $self->is_puddle && $self->present;
        $self->{depth} -= $mm;
        return 0 if $self->{depth} > 0;
        $self->{depth} = 0;
        $self->{gone} = 'evaporated';
        return 1;
    }
    sub top_up { $_[0]{depth} += $_[1] }
    sub land   { $_[0]{depth}  = $_[1] }
    sub leave  { $_[0]{gone}   = $_[1] }
}

package Parliament;

use Time::HiRes ();
use Text::Wrap ();

# The pace. Gentle by default: fifty letters a second, a breath between
# lines, a longer one between scenes. --now sets them all to nothing.
our %PACE = (letter => 0.02, line => 0.7, scene => 2.5, hush => 3.0);
our $WIDTH = 72;
our $SLEEP = sub { Time::HiRes::sleep($_[0]) if $_[0] > 0 };   # the tests listen to this instead
our @SCRIPT;

my %NUMBER = (0 => 'none', 1 => 'one', 2 => 'two', 3 => 'three', 4 => 'four', 5 => 'five',
              6 => 'six', 7 => 'seven', 8 => 'eight', 9 => 'nine', 10 => 'ten');

sub script {
    @SCRIPT = <DATA> unless @SCRIPT;
    return @SCRIPT;
}

sub main {
    my @args = @_;
    my %pace = %PACE;
    my $out = \*STDOUT;
    for my $a (@args) {
        if ($a eq '--now') { $pace{$_} = 0 for keys %pace }
        elsif ($a =~ /^--(?:help|h)$/) { print "usage: perl parliament.pl [--now]\n"; return 0 }
        else { print STDERR "parliament.pl: the House does not recognise '$a'. (Try --now.)\n"; return 2 }
    }
    perform($out, \%pace, -t $out && !exists $ENV{NO_COLOR});
    return 0;
}

# The quiet rules, kept by the stage manager as well as by the tests.
sub keep_quiet {
    my ($text) = @_;
    die "the stage manager will not ring a bell (or send any other control character)\n"
        if $text =~ /[^[:print:]]/;
    die "nobody shouts in this House: '$1'\n" if $text =~ /\b((?![IVXLCDM]+\b)[A-Z]{2,})\b/;
    return $text;
}

sub perform {
    my ($out, $pace, $dim) = @_;
    my $old = select $out; local $| = 1; select $old;
    my (%house, @order, %votes, $motion);

    my $say = sub {     # one line of text, appearing gently, then a breath
        my ($text, $style) = @_;
        keep_quiet($text);
        my ($on, $off) = ($dim && $style && $style eq 'direction') ? ("\e[2;3m", "\e[0m") : ('', '');
        print {$out} $on;
        if ($pace->{letter} > 0) {
            for my $ch (split //, $text) { print {$out} $ch; $SLEEP->($pace->{letter}) }
        } else {
            print {$out} $text;
        }
        print {$out} "$off\n";
        $SLEEP->($pace->{line}) if length $text;
    };
    my $wrap = sub {
        my ($first, $rest, $text) = @_;
        local $Text::Wrap::columns = $WIDTH;
        local $Text::Wrap::huge = 'overflow';
        local $Text::Wrap::unexpand = 0;
        local $Text::Wrap::break = qr/\s(?!mm\b)/;     # "12 mm" stays together
        return split /\n/, Text::Wrap::wrap($first, $rest, $text);
    };
    my $direction = sub { $say->($_, 'direction') for $wrap->('    [', '     ', "$_[0]]") };
    my $member = sub {
        my $k = shift;
        my $p = $house{$k} or die "the stage manager has never heard of '$k'\n";
        return $p;
    };
    my $speak = sub {
        my ($k, $words) = @_;
        my $p = $member->($k);
        die $p->name . " cannot speak: it has " . $p->gone . "\n" unless $p->present;
        die $p->name . " has no depth yet and cannot speak\n" if $p->is_puddle && $p->depth <= 0;
        my $name = $p->name;
        $say->($_, 'speech') for $wrap->("  $name:  ", ' ' x 6, $words);
    };
    my $count = sub { $NUMBER{$_[0]} // $_[0] };

    for my $line (script()) {
        chomp $line;
        next if $line =~ /^#/;
        if ($line eq '') { next }
        elsif ($line =~ /^\@title (.+)/)    { $say->(' ' x int(($WIDTH - length $1) / 2) . $1) }
        elsif ($line =~ /^\@subtitle (.+)/) { $say->(' ' x int(($WIDTH - length $1) / 2) . $1); $say->('') }
        elsif ($line =~ /^\@cast (\w+)\s*\| ([^|]+?)\s*\| ([^|]+?)\s*\| (\S+)$/) {
            my $p = Puddle->new(key => $1, name => $2, about => $3, depth => ($4 eq '-' ? undef : $4));
            $house{$1} = $p; push @order, $p;
        }
        elsif ($line eq '@dramatis') {
            $say->('Dramatis personae');
            $say->('');
            for my $p (@order) {
                my $depth = $p->is_puddle ? ($p->depth ? $p->depth . ' mm' : 'not yet') : 'dry';
                $say->($_) for $wrap->('  ', ' ' x 6, $p->name . ', ' . $p->about . " ($depth)");
            }
            $say->('');
        }
        elsif ($line =~ /^\@scene (.+)/) {
            $SLEEP->($pace->{scene});
            $say->('');
            $say->($_) for $wrap->('', '', $1);
            $say->('');
        }
        elsif ($line =~ /^\[(.+)\]$/)  { $direction->($1) }
        elsif ($line =~ /^(\w+): (.+)$/) { $speak->($1, $2) }
        elsif ($line =~ /^\@hush$/)    { $SLEEP->($pace->{hush}); $say->('') }
        elsif ($line =~ /^\@land (\w+) (\d+)$/) { $member->($1)->land($2) }
        elsif ($line =~ /^\@top (\w+) (\d+)$/)  { $member->($1)->top_up($2) }
        elsif ($line =~ /^\@leave (\w+) (.+)$/) { $member->($1)->leave($2) }
        elsif ($line =~ /^\@divide (\w+) into (\w+) (\d+) and (\w+) (\d+)$/) {
            my ($whole, @halves) = ($member->($1), [$2, $3], [$4, $5]);
            die $whole->name . " is too shallow to divide\n" if $halves[0][1] + $halves[1][1] != $whole->depth;
            $whole->leave('divided');
            $member->($_->[0])->land($_->[1]) for @halves;
        }
        elsif ($line =~ /^\@motion (.+)/) { $motion = $1; %votes = (aye => 0, no => 0) }
        elsif ($line =~ /^\@vote (\w+) (aye|no)(?: (\d+))?$/) {
            my $p = $member->($1);
            die $p->name . " is not a puddle and has no vote\n" unless $p->is_puddle;
            die $p->name . " is not in the chamber\n" unless $p->present && $p->depth > 0;
            $votes{$2} += $3 // 1;
        }
        elsif ($line eq '@tally') {
            my ($ayes, $noes) = @votes{qw(aye no)};
            my $result = $ayes > $noes ? 'The ayes have it. The ayes have it.'
                       : $noes > $ayes ? 'The noes have it. The noes have it.'
                       :                 'The ayes and the noes are level, and the Speaker, being deep, votes to stay.';
            $speak->('speaker', 'The ayes to the right, ' . $count->($ayes) . '. The noes to the left, '
                     . $count->($noes) . ". $result Unlock.");
            $speak->('clerk', "The motion, that $motion, is " . ($ayes >= $noes ? 'carried' : 'lost') . '. I have written it on myself.');
        }
        elsif ($line =~ /^\@sun (\d+) (.+)$/) {
            my ($mm, $when) = ($1, $2);
            my @dried = grep { $_->evaporate($mm) } @order;
            my $text = "$when. The sun comes out, kindly, and takes $mm mm from everyone.";
            $text .= ' ' . join(' ', map { $_->name . ($_->name =~ /^The Members/ ? ' are' : ' is') . ' no longer with us.' } @dried) if @dried;
            $direction->($text);
        }
        elsif ($line eq '@roll') {
            $say->('  The roll of the House:');
            for my $p (grep { $_->is_puddle } @order) {
                my $state = $p->present ? ($p->depth > 0 ? $p->depth . ' mm' : 'never landed')
                          : $p->gone eq 'divided' ? 'divided'
                          : $p->gone eq 'evaporated' ? 'evaporated, gently' : $p->gone;
                $say->(sprintf('    %-36s  %s', $p->name, $state));
            }
        }
        elsif ($line =~ /^\@curtain (.+)/) { $say->(''); $say->(' ' x int(($WIDTH - length $1) / 2) . $1) }
        else { die "the stage manager cannot read this cue: '$line'\n" }
    }
    return;
}

exit main(@ARGV) unless caller;
1;

__DATA__
@title The Parliament of Puddles
@subtitle a one-act play, performed quietly. Gallery CCXVII.

# The cast. key | name | who they are | depth in mm (- for the dry)
@cast speaker      | The Speaker                          | a deep puddle by the porch step | 90
@cast gutter       | The Honourable Member for the Gutter | long, thin, and full of views | 30
@cast birdbath     | The Member for the Bird Bath         | a raised puddle; calls itself the other place | 40
@cast tyre         | The Members for the Tyre Track       | two puddles side by side, who speak as one | 18
@cast saucer       | The Member for the Flowerpot Saucer  | small, round, a little muddy | 12
@cast drizzle      | The Backbench Drizzle                | still arriving | 1
@cast clerk        | The Clerk of the House               | a sycamore leaf, afloat on the Speaker | -
@cast north        | The Member for the Gutter (North)    | uphill of the crack, later | 0
@cast south        | The Member for the Gutter (South)    | downhill of the crack, later | 0
@dramatis

[Also present, and not members: the streetlamp; a crack in the pavement, which has been waiting since 1987; Baron Gerald, a goose; Mayor Mittens, a cat; and a moth on the porch step with a flask of chai.]

@scene Saturday evening. The pavement outside the museum, just after the rain. Everything is very still. Everything is reflecting something.

[The rain stops. Nobody claps; it would make ripples. The Clerk drifts slowly to the middle of the Speaker and settles there.]
speaker: Order. Order, softly.
speaker: The House is in session. We are, all of us, recently fallen, and we have a great deal to get through before we are recently risen. The Clerk will read the business.
clerk: One item, Madam Speaker. A motion: that this House does not evaporate before Tuesday.
[A murmur goes round the House. It is a ripple, really.]
speaker: The Honourable Member for the Gutter.
gutter: Thank you, Madam Speaker. I rise to move the motion, and I do not rise lightly, because a puddle that rises has usually been stepped in.
gutter: Some will say evaporation is natural. Some will say it is our duty, as weather, to go back up. I say we have only just come down, the view is very good from here, and Tuesday is bin day, and I should like to see what happens.
tyre: Hear, hear.
speaker: The Members for the Tyre Track will hear, hear one at a time, or at least both at once.
tyre: Hear, hear.
speaker: Thank you.

[The streetlamp comes on. The Speaker reflects it, which is the Speaker's privilege. It is a lamp with a bulb in it, which is more than can be said for some lamps.]

speaker: The Member for the Bird Bath.
birdbath: Madam Speaker, the other place has considered the motion from a height of three feet.
birdbath: The other place notes that it is topped up by the gardener every morning and therefore does not, strictly, evaporate. The other place will nonetheless support the motion, out of fellow feeling for those of you who are on the ground.
gutter: Very decent of the other place.
birdbath: The other place is always decent. It has a little stone sparrow on the rim.
speaker: The Member for the Flowerpot Saucer.
saucer: Thank you. I am only twelve millimetres, Madam Speaker, and a little muddy, and I have never spoken in the House before.
saucer: I should like very much to be here on Tuesday. That is all. That is my speech.
[The House is quiet for a moment, in the way that only water can be quiet.]
speaker: The House thanks the Member for a maiden speech of unusual clarity.

@scene Later. A fine drizzle begins over the back benches.

[It is very soft. It falls on the pavement in no particular order, the way drizzle does.]
drizzle: Point of order, Madam Speaker.
speaker: The Speaker does not see a member. The Speaker sees some weather.
drizzle: I am landing as fast as I can.
@land drizzle 6
[The drizzle finishes landing. It is six millimetres deep, between two paving stones, and very pleased with itself.]
drizzle: Point of order. Am I a member?
speaker: If it lands, it may stand. Welcome to the House. What is your point?
drizzle: I have only just come down, and I think I should quite like to go back up. Is that allowed?
speaker: It is allowed. It is the whole of the opposition.
@hush
[Baron Gerald, a goose, walks through the middle of the chamber. Every member ripples. He stops beside the Speaker, opens his beak, looks at the Clerk for a long moment, and very quietly does not honk. Then he walks on.]
speaker: The House thanks the Baron for his restraint.
tyre: Hear, hear.
[Mayor Mittens comes the other way, round the whole House, the long way, without comment. She has banned soup. She has never needed to ban puddles.]

@scene The debate goes on, as debates do.

gutter: Madam Speaker, the drizzle wishes to go up. I, as is well known, wish to go along. Down the hill, to the drain, and one day, I am told, the sea. But not before Tuesday.
tyre: Shame.
speaker: Order.
tyre: Shame, shame.
speaker: The Members for the Tyre Track will shame more quietly.
tyre: Shame, shame.
speaker: Thank you.
saucer: Madam Speaker, may I ask what the sea is?
gutter: It is a puddle that won, Member.
speaker: I think we had better divide. Clear the lobbies. The ayes to the right, the noes to the left. Those who cannot tell left from right will please flow downhill and be counted wherever they end up.
gutter: Madam Speaker, I am long. I lie across both lobbies. I wish to divide.
[The crack in the pavement, which has been waiting since 1987 for somebody to say that, takes him at his word. Without any noise at all, the Honourable Member for the Gutter becomes two puddles.]
@divide gutter into north 14 and south 16
north: Oh.
south: Oh.
north: I find I am uphill of you.
south: I find I am downhill of you, and that the drain is quite close, and that I have changed my mind.
north: I shall vote aye, then. Someone in this family should see Tuesday.
south: And I shall vote no. Someone in this family should see the sea.
speaker: The House notes the division. The House has never seen one so literal.

@motion this House does not evaporate before Tuesday
@vote north aye
@vote birdbath aye
@vote tyre aye 2
@vote saucer aye
@vote south no
@vote drizzle no
[The members file into the lobbies. It takes some time. The Members for the Tyre Track vote twice, as is their right as two puddles. The Clerk counts on its veins.]
@tally
[The streetlamp hums. That is the only sound.]
speaker: Order, order. The House will now adjourn until Tuesday. Those of us who are still here.

@scene Sunday.

@sun 10 Sunday morning
[The moth on the porch step pours a cup of chai and offers a little to the Speaker, who reflects it politely.]
@leave south down the drain, to see the sea
[The Member for the Gutter (South) slips quietly down the drain, as it said it would, to see the sea. It does not say goodbye. It says, very faintly, wheee.]

@scene Monday.

@top birdbath 20
[The gardener tops up the other place. The little stone sparrow does not mention it.]
@sun 15 Monday afternoon

@scene Tuesday. Bin day.

[The bin lorry comes and goes. Very little of the House is left to see it, but what is left of it sees it very well.]
speaker: Order. Order, softly.
speaker: The Clerk will call the roll.
@roll
birdbath: The other place is present, Madam Speaker, and tops up its condolences.
speaker: The motion was carried. The motion was not, strictly, kept. It seldom is. But the Member for the Flowerpot Saucer was here when it passed, and so was the drizzle, and so was all of the Gutter at once, briefly.
speaker: And the forecast says rain on Thursday.
clerk: Shall I write that down, Madam Speaker?
speaker: Write it down. Gently.
[The Clerk writes it down, on itself. The House rises, slowly, as vapour, as it was always going to.]
@curtain Curtain. (It does not make a sound.)
