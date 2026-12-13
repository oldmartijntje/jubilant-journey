# estate-tests.tcl -- Dusty inspects Glissando & Pace. Run: tclsh estate-tests.tcl
# (tests.tcl is the Garden Line's own suite, carried over from the tram unchanged.)
package require Tcl 8.6-
package require tcltest 2
namespace import ::tcltest::*

set here [file dirname [file normalize [info script]]]
set script [file join $here estate.tcl]
set repo [file normalize [file join $here .. ..]]
source $script

proc slurp {path} {
    set fh [open $path]
    set text [read $fh]
    close $fh
    return $text
}

# --- the window card --------------------------------------------------------------

test window-1 {five listings, numbered one to five} -body {
    estate::numbers
} -result {1 2 3 4 5}

test window-2 {every listing is at a real tram stop} -body {
    lmap n [estate::numbers] { tram::find_station [dict get [estate::listing $n] stop] }
} -result {{Lettuce Patch} {Watering Can} {Greenhouse Steps} {Hosta Halt} {Under the Shed}}

test window-3 {every card comes with Mrs Glissando's translation} -body {
    regexp -all {Mrs Glissando, asked what that means:} [estate::window_text]
} -result 5

test window-4 {there is no listing number six} -body {
    estate::listing 6
} -returnCodes error -result {there is no listing number 6 (there are 5)}

test window-5 {the occupant is always in} -body {
    string match "*The occupant is always in.*" [estate::window_text]
} -result 1

# --- viewings ---------------------------------------------------------------------

test view-1 {three hours a whorl, two and a half whorls} -body {
    dict get [estate::viewing 1] length
} -result 450

test view-2 {the appointment starts when the tram arrives} -body {
    set v [estate::viewing 4]
    expr {[dict get $v start] == [dict get [lindex [dict get $v legs] end] arrive]}
} -result 1

test view-3 {from the Drainpipe to the Greenhouse Steps, changing at Rhubarb Junction} -body {
    set v [estate::viewing 3 drainpipe [tram::parse_time "Wed 14:00"]]
    list [lmap leg [dict get $v legs] {dict get $leg to}] [tram::fmt [dict get $v start]] \
         [tram::fmt [dict get $v end]]
} -result {{{Rhubarb Junction} {Greenhouse Steps}} {Sun 21:15} {next Mon 06:15}}

test view-4 {if you are already there, you knock gently} -body {
    string match "*Please knock gently*" [estate::viewing_text 1 lettuce]
} -result 1

test view-5 {the empty shell says hello back} -body {
    string match "*Nobody will be in. Say hello; the shell will say it back.*" [estate::viewing_text 5]
} -result 1

test view-6 {the Reverend gets a capital letter at the start of a sentence} -body {
    string match "*\n  The Reverend Tobias Coil will be in.*" [estate::viewing_text 3]
} -result 1

# --- the chain --------------------------------------------------------------------

test chain-1 {five moves, from the slug at the bottom to the sister at the top} -body {
    lmap link [estate::chain] {dict get $link who}
} -result {{Nell Periwinkle} {Ambrose Slowcombe} {Odile Spirelli} {the Reverend Tobias Coil} {Hortensia Helix}}

test chain-2 {nobody sets off before the one below has arrived and handed over} -body {
    set ok 1
    set prev ""
    foreach link [estate::chain] {
        if {$prev ne "" && [dict get $link depart] < [dict get $prev arrive] + $estate::HANDOVER} {
            set ok 0
        }
        if {[dict get $link depart] < [dict get $link ready]} { set ok 0 }
        set prev $link
    }
    set ok
} -result 1

test chain-3 {each buyer moves into the shell the next one is leaving} -body {
    set ok 1
    set links [estate::chain]
    for {set i 1} {$i < [llength $links]} {incr i} {
        if {[dict get [lindex $links $i] from] ne [dict get [lindex $links $i-1] to]} { set ok 0 }
    }
    set ok
} -result 1

test chain-4 {completion, a fortnight and a bit after exchange} -body {
    tram::fmt [dict get [lindex [estate::chain] end] arrive]
} -result {wk3 Mon 15:30}

test chain-5 {one ~ for every twelve hours, rounded up, and never none} -body {
    list [estate::trail 1] [estate::trail 720] [estate::trail 721] [estate::trail 7620]
} -result {~ ~ ~~ ~~~~~~~~~~~}

test chain-6 {the slime trail is the chain: the slowest move leaves the longest trail} -body {
    set text [estate::chain_text]
    set longest 0
    foreach t [regexp -all -inline {\n    (~+)\n} $text] {
        if {[string index $t 0] eq "~" && [string length $t] > $longest} { set longest [string length $t] }
    }
    set longest
} -result 11

# --- all of it --------------------------------------------------------------------

test all-1 {window and chain fit an 80-column terminal} -body {
    set widest 0
    foreach l [split "[estate::window_text]\n[estate::chain_text]" \n] {
        if {[string length $l] > $widest} { set widest [string length $l] }
    }
    expr {$widest <= 80}
} -result 1

test all-2 {the whole thing matches the copy Dusty read through} -body {
    set want [string trimright [slurp [file join $here expected-estate.txt]] \n]
    expr {[exec [info nameofexecutable] $script] eq $want}
} -result 1

test all-3 {a bad listing number exits 1, regretfully} -body {
    set code [catch {exec [info nameofexecutable] $script view snail} msg opts]
    list $code [lindex [dict get $opts -errorcode] 2] [string match {*Glissando & Pace regret*} $msg]
} -result {1 1 1}

test all-4 {sourcing the file prints nothing} -body {
    set code [catch {exec [info nameofexecutable] << "source {$script}; puts quiet"} out]
    list $code $out
} -result {0 quiet}

test all-5 {the soup stays on the tram: there is no soup at the agency} -body {
    list [regexp -all -nocase soup [slurp $script]] [regexp -all -nocase soup [estate::window_text]]
} -result {0 0}

# --- the twist: an all-new cast ---------------------------------------------------

# The museum's regulars, who turn up in nearly everything. None of them are here.
testConstraint grep [expr {[auto_execok grep] ne ""}]

set residents {Bloop Gerald Mittens Dusty Flutter Bartholomew Wick Atlas Luna Baron Mayor goose cat}

test cast-1 {eight people, every one of them named on the window card or in the chain} -body {
    set text "[estate::window_text]\n[estate::chain_text]"
    set missing {}
    foreach who [estate::cast] {
        if {[string first [lindex [split $who] end] $text] < 0} { lappend missing $who }
    }
    list [llength [estate::cast]] $missing
} -result {8 {}}

test cast-2 {no resident of the museum appears in the source or what it prints} -body {
    set text "[slurp $script]\n[estate::window_text]\n[estate::chain_text]"
    foreach n [estate::numbers] { append text \n [estate::viewing_text $n] }
    lmap who $residents { if {[regexp -nocase "\\m$who\\M" $text]} { set who } else continue }
} -result {}

test cast-3 {and nobody in the cast has ever been seen anywhere else in the museum} -constraints {
    grep
} -body {
    # Search every file in the repo except this exhibit's own folder, its CI
    # workflow, and its frame in index.html (which has to say who is in it).
    set seen {}
    foreach who [estate::cast] {
        set name [join [lrange [split $who] end-1 end]]
        set code [catch {exec grep -rlF --exclude-dir=.git --exclude-dir=node_modules \
                             --exclude-dir=snail-estates --exclude=index.html \
                             --exclude=snail-estates.yml -- $name $repo} found]
        if {$code == 0} { lappend seen "$name: $found" }
    }
    set seen
} -result {}

set failed $::tcltest::numTests(Failed)
cleanupTests
if {$failed > 0} {
    exit 1
}
