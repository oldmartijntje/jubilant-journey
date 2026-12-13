#!/usr/bin/env tclsh
# estate.tcl -- Glissando & Pace, Estate Agents to the Garden (established gradually).
# Gallery CCXX of the Sandbox Museum of Questionable Software.
#
# Snails carry their houses, so the agency lists shells. It is built on top of a
# copy of the Garden Line snail tram (timetable.tcl, unchanged but for its header):
# every viewing is a real tram journey from the agency's office in the Old Boot,
# and the chain of buyers is a run of tram journeys, each of which can only start
# when the one before it has arrived. Drawn out, it is a slime trail.
#
#   tclsh estate.tcl                       the window card and the chain
#   tclsh estate.tcl window                the window card (every listing)
#   tclsh estate.tcl view N [FROM] [WHEN]  book a viewing of listing N
#   tclsh estate.tcl chain                 the chain, as a slime trail
#
# Plain Tcl 8.6 (it also runs on 9), no packages.

package require Tcl 8.6-

set ::estate_here [file dirname [file normalize [info script]]]
source [file join $::estate_here timetable.tcl]

namespace eval estate {
    variable AGENCY "Glissando & Pace, Estate Agents to the Garden"
    variable OFFICE "Old Boot"
    variable NEGOTIATORS {
        "Mrs Perpetua Glissando, senior negotiator (forty years in shells)"
        "Cedric Pace, junior negotiator (keen; nearly four centimetres a minute)"
    }
    # How long a viewing takes: three hours a whorl, looked round slowly.
    variable PER_WHORL 180
    # Contracts are exchanged on Monday at nine; each handover takes an hour.
    variable EXCHANGE 540
    variable HANDOVER 60
    # One ~ of slime trail for every twelve hours on the tram.
    variable TRAIL_UNIT 720

    # Each listing: number, the shell, where it is (a tram stop), who lives in it,
    # whorls, asking price in lettuce leaves, what the window card says, and
    # what Mrs Glissando says when you ask her what that means.
    variable LISTINGS {
        {1 "A compact two-and-a-half-whorl shell" "Lettuce Patch" "Ambrose Slowcombe" 2.5 40
         "Compact, characterful, comes with its own occupant."
         "It is small, it has a chip by the door, and he is still in it."}
        {2 "A banded three-whorl shell" "Watering Can" "Odile Spirelli" 3 65
         "Generous banded accommodation, recently polished. Water feature."
         "It rained. The watering can leaks onto it at eleven every morning."}
        {3 "A period left-handed shell" "Greenhouse Steps" "the Reverend Tobias Coil" 3 90
         "Rare sinistral period property with views of the greenhouse. Some wear to the lip."
         "It coils the other way. Visitors keep walking into the wall."}
        {4 "A substantial four-whorl family shell" "Hosta Halt" "Hortensia Helix" 4 120
         "Substantial family home in a sought-after hosta. In need of some modernisation."
         "There is moss on it. The moss has been asked to stay on."}
        {5 "An empty shell, no occupant" "Under the Shed" "nobody" 2 15
         "Vacant possession. Viewing strongly encouraged."
         "Nobody knows who lived in it. It echoes when you say hello, and it says hello back."}
    }

    # The chain, from the bottom up: who buys which listing, and where they start.
    # Nell has nothing to sell (a slug, a first-time buyer); Hortensia, at the top,
    # is moving in with her sister at the Birdbath, who has a spare whorl.
    variable BOTTOM {"Nell Periwinkle" "Mossy Wall" "a slug, first-time buyer, nothing to sell"}
    variable CHAIN {1 2 3 4}
    variable SISTER "Euphemia Helix"
    variable TOP_MOVES_TO {"Birdbath" "her sister Euphemia's spare whorl"}
}

proc estate::listing {n} {
    variable LISTINGS
    foreach l $LISTINGS {
        if {[lindex $l 0] == $n} {
            lassign $l num title stop occupant whorls price says means
            return [dict create num $num title $title stop $stop occupant $occupant \
                        whorls $whorls price $price says $says means $means]
        }
    }
    error "there is no listing number $n (there are [llength $LISTINGS])"
}

# Capitalise the first letter, for when "the Reverend" starts a sentence.
proc estate::cap {text} {
    return [string toupper $text 0 0]
}

# Everyone in the piece, once each, in order of appearance: the negotiators,
# the occupants, the first-time buyer and the sister at the top of the chain.
# The tests check that nobody here has ever been seen in the museum before.
proc estate::cast {} {
    variable NEGOTIATORS
    variable LISTINGS
    variable BOTTOM
    variable SISTER
    set people {}
    foreach who $NEGOTIATORS {
        lappend people [lindex [split $who ,] 0]
    }
    foreach l $LISTINGS {
        set occupant [lindex $l 3]
        if {$occupant ne "nobody"} {
            lappend people $occupant
        }
    }
    lappend people [lindex $BOTTOM 0] $SISTER
    return $people
}

proc estate::numbers {} {
    variable LISTINGS
    return [lmap l $LISTINGS {lindex $l 0}]
}

proc estate::wrap {text width indent} {
    set out {}
    set line ""
    foreach word [split $text " "] {
        if {$line ne "" && [string length "$line $word"] > $width} {
            lappend out "$indent$line"
            set line $word
        } elseif {$line eq ""} {
            set line $word
        } else {
            append line " $word"
        }
    }
    if {$line ne ""} {
        lappend out "$indent$line"
    }
    return $out
}

proc estate::window_text {} {
    variable AGENCY
    variable OFFICE
    variable NEGOTIATORS
    set out {}
    lappend out [string repeat = 77]
    lappend out "  $AGENCY"
    lappend out "  In the $OFFICE (Garden Line). Viewings by appointment only."
    lappend out "  The appointments are very slow."
    lappend out [string repeat = 77]
    foreach who $NEGOTIATORS {
        lappend out "  $who"
    }
    foreach n [numbers] {
        set l [listing $n]
        lappend out ""
        lappend out [format "  No. %d  %s, %s" $n [dict get $l title] [dict get $l stop]]
        lappend out [format "         Offers in the region of %d lettuce leaves.  %s whorls." \
                         [dict get $l price] [dict get $l whorls]]
        lappend out "         Occupant: [dict get $l occupant]"
        foreach line [wrap "\"[dict get $l says]\"" 66 "         "] {
            lappend out $line
        }
        foreach line [wrap "Mrs Glissando, asked what that means: [dict get $l means]" 66 "           "] {
            lappend out $line
        }
    }
    lappend out ""
    lappend out [string repeat - 77]
    lappend out "  Every shell is sold with its occupant inside it until completion."
    lappend out "  The occupant is always in for viewings. The occupant is always in."
    lappend out [string repeat = 77]
    return [join $out \n]
}

# A viewing: the tram from FROM (the office, by default) to the shell, then three
# hours a whorl to look round. Returns a dict.
proc estate::viewing {n {fromText ""} {after ""}} {
    variable OFFICE
    variable PER_WHORL
    if {$fromText eq ""} {
        set fromText $OFFICE
    }
    if {$after eq ""} {
        set after $::tram::START
    }
    set l [listing $n]
    set legs [tram::plan $fromText [dict get $l stop] $after]
    set start [expr {[llength $legs] ? [dict get [lindex $legs end] arrive] : $after}]
    set length [expr {round([dict get $l whorls] * $PER_WHORL)}]
    return [dict create listing $l legs $legs from [tram::find_station $fromText] \
                start $start end [expr {$start + $length}] length $length]
}

proc estate::viewing_text {n {fromText ""} {after ""}} {
    variable AGENCY
    set v [viewing $n $fromText $after]
    set l [dict get $v listing]
    set out {}
    lappend out "$AGENCY: a viewing"
    lappend out "No. $n, [dict get $l title], [dict get $l stop]"
    lappend out ""
    if {[llength [dict get $v legs]] == 0} {
        lappend out "  You are already there. Please knock gently; the house is also a person."
    } else {
        foreach leg [dict get $v legs] {
            lappend out [format "  %s, tram %d: %s %s to %s %s" \
                             [tram::line [dict get $leg line] title] [dict get $leg trip] \
                             [dict get $leg from] [tram::fmt [dict get $leg depart]] \
                             [dict get $leg to] [tram::fmt [dict get $leg arrive]]]
        }
    }
    lappend out ""
    lappend out "  Your appointment: [tram::fmt [dict get $v start]] to [tram::fmt [dict get $v end]]\
                 ([tram::duration [dict get $v length]], three hours a whorl)."
    if {[dict get $l occupant] eq "nobody"} {
        lappend out "  Nobody will be in. Say hello; the shell will say it back."
    } else {
        lappend out "  [cap [dict get $l occupant]] will be in. [cap [dict get $l occupant]] is always in."
    }
    return [join $out \n]
}

# The chain, bottom to top. Each link is a dict: who moves, from where, to which
# shell, and the tram journey. Nobody sets off until the link before has arrived
# and handed over, because until then they are still living in what they sold.
proc estate::chain {} {
    variable BOTTOM
    variable CHAIN
    variable TOP_MOVES_TO
    variable EXCHANGE
    variable HANDOVER
    lassign $BOTTOM who at about
    set t $EXCHANGE
    set links {}
    set targets {}
    foreach n $CHAIN {
        set l [listing $n]
        lappend targets [list [dict get $l stop] "[dict get $l occupant]'s shell" $n [dict get $l occupant]]
    }
    lappend targets [list {*}$TOP_MOVES_TO 0 ""]
    foreach target $targets {
        lassign $target stop what n seller
        set legs [tram::plan $at $stop $t]
        set depart [dict get [lindex $legs 0] depart]
        set arrive [dict get [lindex $legs end] arrive]
        lappend links [dict create who $who about $about from $at to $stop into $what listing $n \
                           ready $t depart $depart arrive $arrive legs $legs]
        set t [expr {$arrive + $HANDOVER}]
        set who $seller
        set at $stop
        set about "has sold No. $n and is, for the moment, a slug"
    }
    return $links
}

proc estate::trail {minutes} {
    variable TRAIL_UNIT
    return [string repeat ~ [expr {max(1, ($minutes + $TRAIL_UNIT - 1) / $TRAIL_UNIT)}]]
}

proc estate::chain_text {} {
    variable AGENCY
    variable EXCHANGE
    set links [chain]
    set out {}
    lappend out "$AGENCY: the chain"
    lappend out "Contracts exchanged [tram::fmt $EXCHANGE]. Nobody may move until the one before"
    lappend out "has arrived, because until then they are still living in what they sold."
    foreach link $links {
        set mins [expr {[dict get $link arrive] - [dict get $link depart]}]
        set legs [dict get $link legs]
        set changes [lmap leg [lrange $legs 1 end] {dict get $leg from}]
        lappend out ""
        lappend out "  [cap [dict get $link who]], at [dict get $link from]"
        lappend out "  ([dict get $link about])"
        lappend out "    [trail $mins]"
        set how "leaves [tram::fmt [dict get $link depart]]"
        if {[llength $changes]} {
            append how ", changes at [join $changes { and }]"
        }
        append how ", arrives [dict get $link to] [tram::fmt [dict get $link arrive]]\
                    ([string map {" " \x01} [tram::duration $mins]]), and moves into [dict get $link into]."
        # A duration is never split across two lines: its spaces hold hands while wrapping.
        foreach line [wrap $how 72 "    "] {
            lappend out [string map {\x01 " "} $line]
        }
    }
    set last [lindex $links end]
    set total [expr {[dict get $last arrive] - $EXCHANGE}]
    lappend out ""
    lappend out "Completion: [tram::fmt [dict get $last arrive]], [tram::duration $total] after exchange."
    lappend out "The trail above is the chain. One ~ for every twelve hours of it."
    lappend out "A chain is only as fast as its slowest snail. Every snail is the slowest snail."
    return [join $out \n]
}

proc estate::usage {} {
    return [join {
        "Glissando & Pace, Estate Agents to the Garden."
        "  tclsh estate.tcl                       the window card and the chain"
        "  tclsh estate.tcl window                every listing"
        "  tclsh estate.tcl view N [FROM] [WHEN]  book a viewing, e.g."
        "      tclsh estate.tcl view 3 drainpipe \"Wed 14:00\""
        "  tclsh estate.tcl chain                 the chain of buyers, as a slime trail"
    } \n]
}

proc estate::main {argv} {
    set first [lindex $argv 0]
    if {[catch {
        switch -- $first {
            "" { puts [window_text]; puts ""; puts [chain_text] }
            window { puts [window_text] }
            chain { puts [chain_text] }
            view {
                if {[llength $argv] < 2 || [llength $argv] > 4} {
                    puts stderr [usage]
                    return 2
                }
                lassign $argv - n from when
                if {![string is integer -strict $n]} {
                    error "a listing has a number, not \"$n\""
                }
                set after [expr {$when eq "" ? "" : [tram::parse_time $when]}]
                puts [viewing_text $n $from $after]
            }
            -h - --help - help { puts [usage] }
            default { puts stderr [usage]; return 2 }
        }
    } msg opts]} {
        if {[dict get $opts -code] == 2} {
            return 2
        }
        puts stderr "Glissando & Pace regret: $msg"
        return 1
    }
    return 0
}

if {[info exists ::argv0] && [file normalize $::argv0] eq [file normalize [info script]]} {
    exit [estate::main $::argv]
}
