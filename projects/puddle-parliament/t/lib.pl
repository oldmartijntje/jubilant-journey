# Shared by the tests: where the play is, and how to watch it at once.
use strict;
use warnings;
use File::Basename qw(dirname);
use File::Spec;

our $DIR  = File::Spec->rel2abs(File::Spec->catdir(dirname(__FILE__), '..'));
our $PLAY = File::Spec->catfile($DIR, 'parliament.pl');

sub perform_now {
    my @extra = @_;
    open my $fh, '-|', $^X, $PLAY, '--now', @extra or die "cannot raise the curtain: $!";
    local $/;
    my $text = <$fh>;
    close $fh;
    return ($text, $? >> 8);
}

sub slurp {
    my ($path) = @_;
    open my $fh, '<:raw', $path or die "cannot read $path: $!";
    local $/;
    return scalar <$fh>;
}
1;
