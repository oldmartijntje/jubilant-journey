#!/usr/bin/env tclsh
# timetable.tcl -- the Garden Line snail tram: the timetable board and a
# journey planner. Gallery CLVII of the Sandbox Museum of Questionable
# Software. By Dusty.
#
# This is a copy, carried down the garden to Gallery CCXX (snail-estates),
# where an estate agent books every viewing on it. Only this paragraph is
# new: the trams, the slime and the buffet car are exactly as they were.
#
#   tclsh timetable.tcl                   print the whole timetable board
#   tclsh timetable.tcl FROM TO [WHEN]    plan a journey ("Wed 14:00")
#   tclsh timetable.tcl --stations        list the stops and their lines
#
# Plain Tcl 8.6 (it also runs on 9), no Tk, no packages. The board, the
# planner and the tests all work from the one table of stops below, so they
# can never disagree. Times are minutes after Monday 00:00, week one.

package require Tcl 8.6-

namespace eval tram {
    variable DAY 1440
    variable WEEK [expr {7 * 1440}]
    variable DAYS {Mon Tue Wed Thu Fri Sat Sun}
    variable CHANGE 30
    variable START 360
    variable LINE_ORDER {garden drainpipe}

    # Each stop is: name, minutes of crawling from the stop before it (as
    # written, top to bottom), minutes the tram waits there, and its kind.
    # A lettuce stop waits long enough for everyone to have lunch.
    variable LINES [dict create]
    dict set LINES garden {
        title "Garden Line"
        headway 180
        first 360
        stops {
            {"Compost Heap"     0    0   terminus}
            {"Lettuce Patch"    1260 240 lettuce}
            {"Old Boot"         1440 30  plain}
            {"Watering Can"     1800 60  plain}
            {"Rhubarb Junction" 1620 120 junction}
            {"Greenhouse Steps" 2400 30  plain}
            {"Hosta Halt"       1500 240 lettuce}
            {"Birdbath"         960  0   terminus}
        }
    }
    dict set LINES drainpipe {
        title "Drainpipe Branch"
        headway 300
        first 420
        stops {
            {"Rhubarb Junction" 0    0   junction}
            {"Mossy Wall"       1080 60  plain}
            {"Under the Shed"   1320 240 lettuce}
            {"The Drainpipe"    900  0   terminus}
        }
    }

    # The one joke on the menu. The tests count it.
    variable JOKE {
        "Buffet car: soup is served piping hot at the Compost Heap"
        "and reaches your seat as gazpacho."
    }
}

proc tram::line {key field} {
    variable LINES
    return [dict get $LINES $key $field]
}

proc tram::names {key} {
    return [lmap s [line $key stops] {lindex $s 0}]
}

# The stops in the order a tram meets them. "down" runs as written, "up"
# runs backwards; going up, the crawl into a stop is the crawl that, on
# paper, leads out of it.
proc tram::route {key dir} {
    set stops [line $key stops]
    if {$dir eq "down"} {
        return $stops
    }
    set rev [lreverse $stops]
    set out {}
    set count [llength $rev]
    for {set k 0} {$k < $count} {incr k} {
        lassign [lindex $rev $k] name run dwell kind
        if {$k == 0} {
            set run 0
        } else {
            set run [lindex $rev [expr {$k - 1}] 1]
        }
        lappend out [list $name $run $dwell $kind]
    }
    return $out
}

proc tram::terminus {key dir} {
    return [lindex [route $key $dir] end 0]
}

# Slime on the line. It is a nuisance, but a punctual one: the same tram is
# always held up at the same stop by the same amount, so the board and the
# tests agree. Returns {stopIndex minutes}; minutes can be 0, a dry run.
proc tram::slime {key dir n} {
    set count [llength [line $key stops]]
    set salt [expr {$dir eq "up" ? 2 : 0}]
    set minutes [expr {(($n * 37 + $salt) % 4) * 15}]
    set at [expr {1 + $n % ($count - 1)}]
    return [list $at $minutes]
}

# Tram number n+1 of a line in one direction. Returns a list of stops, each
# {name arrive depart kind late}, in minutes after Monday 00:00.
proc tram::trip {key dir n} {
    set t [expr {[line $key first] + $n * [line $key headway]}]
    lassign [slime $key $dir $n] slimeAt slimeMins
    set route [route $key $dir]
    set last [expr {[llength $route] - 1}]
    set out {}
    set k 0
    foreach stop $route {
        lassign $stop name run dwell kind
        incr t $run
        set late 0
        if {$k == $slimeAt && $slimeMins > 0} {
            incr t $slimeMins
            set late $slimeMins
        }
        set arrive $t
        if {$k > 0 && $k < $last} {
            incr t $dwell
        }
        lappend out [list $name $arrive $t $kind $late]
        incr k
    }
    return $out
}

# --- clocks ----------------------------------------------------------------

proc tram::fmt {m} {
    variable DAY
    variable WEEK
    variable DAYS
    set week [expr {$m / $WEEK}]
    set rest [expr {$m % $WEEK}]
    set day [lindex $DAYS [expr {$rest / $DAY}]]
    set clock [format "%s %02d:%02d" $day [expr {($rest % $DAY) / 60}] [expr {$rest % 60}]]
    if {$week == 0} {
        return $clock
    } elseif {$week == 1} {
        return "next $clock"
    }
    return "wk[expr {$week + 1}] $clock"
}

proc tram::duration {m} {
    set d [expr {$m / 1440}]
    set h [expr {($m % 1440) / 60}]
    set mm [expr {$m % 60}]
    if {$d > 0} {
        return [format "%dd %dh %02dm" $d $h $mm]
    }
    return [format "%dh %02dm" $h $mm]
}

# "14:00" (Monday), "Wed 14:00", "wednesday 14:00", "next Mon 06:00".
proc tram::parse_time {text} {
    variable DAYS
    variable WEEK
    set re {^\s*(next\s+)?(?:([a-z]{3})[a-z]*\s+)?([0-9]{1,2}):([0-9]{2})\s*$}
    if {![regexp -nocase -- $re $text -> next day hh mm]} {
        error "I can't read the time \"$text\" (try \"Wed 14:00\" or \"next Mon 06:00\")"
    }
    # scan, not expr: "08" would otherwise be taken for a bad octal number.
    scan $hh %d h
    scan $mm %d m
    if {$h > 23 || $m > 59} {
        error "\"$text\" is not a time on any clock in the garden"
    }
    set d 0
    if {$day ne ""} {
        set d [lsearch -exact $DAYS [string totitle [string tolower $day]]]
        if {$d < 0} {
            error "\"$day\" is not a day the tram knows"
        }
    }
    set w [expr {$next ne "" ? 1 : 0}]
    return [expr {$w * $WEEK + $d * 1440 + $h * 60 + $m}]
}

# --- stops -------------------------------------------------------------------

proc tram::squash {text} {
    return [regsub -all {[^a-z]} [string tolower $text] ""]
}

proc tram::all_stations {} {
    variable LINE_ORDER
    set seen {}
    foreach key $LINE_ORDER {
        foreach name [names $key] {
            if {$name ni $seen} {
                lappend seen $name
            }
        }
    }
    return $seen
}

proc tram::lines_at {name} {
    variable LINE_ORDER
    set out {}
    foreach key $LINE_ORDER {
        if {$name in [names $key]} {
            lappend out $key
        }
    }
    return $out
}

# Case, spaces and punctuation don't matter, and any unique piece of the
# name will do: "compost", "THE DRAINPIPE", "pipe".
proc tram::find_station {text} {
    set want [squash $text]
    if {$want eq ""} {
        error "a stop needs a name"
    }
    set hits {}
    foreach name [all_stations] {
        set have [squash $name]
        if {$have eq $want} {
            return $name
        }
        if {[string first $want $have] >= 0} {
            lappend hits $name
        }
    }
    if {[llength $hits] == 1} {
        return [lindex $hits 0]
    }
    if {[llength $hits] > 1} {
        error "\"$text\" could be [join $hits { or }]; which one?"
    }
    error "there is no stop called \"$text\" (the stops are: [join [all_stations] {, }])"
}

# --- planning ----------------------------------------------------------------

# The first tram on line $key that leaves $from no earlier than $after,
# heading towards $to. Returns a dict describing the ride.
proc tram::leg {key from to after} {
    set order [names $key]
    set i [lsearch -exact $order $from]
    set j [lsearch -exact $order $to]
    set dir [expr {$i < $j ? "down" : "up"}]
    for {set n 0} {$n < 10000} {incr n} {
        set ride [trip $key $dir $n]
        set seq [lmap s $ride {lindex $s 0}]
        set a [lsearch -exact $seq $from]
        set b [lsearch -exact $seq $to]
        set depart [lindex $ride $a 2]
        if {$depart < $after} {
            continue
        }
        set lettuce {}
        set slime {}
        for {set k [expr {$a + 1}]} {$k <= $b} {incr k} {
            lassign [lindex $ride $k] name arrive leave kind late
            if {$late > 0} {
                lappend slime [list $name $late]
            }
            if {$k < $b && $kind eq "lettuce"} {
                lappend lettuce [list $name [expr {$leave - $arrive}]]
            }
        }
        return [dict create line $key dir $dir trip [expr {$n + 1}] \
                    from $from to $to towards [terminus $key $dir] \
                    depart $depart arrive [lindex $ride $b 1] \
                    lettuce $lettuce slime $slime]
    }
    error "no tram found (the garden has closed for the season)"
}

# A list of legs (one, or two with a change), or {} if you are already there.
proc tram::plan {fromText toText {after ""}} {
    variable CHANGE
    variable START
    if {$after eq ""} {
        set after $START
    }
    set from [find_station $fromText]
    set to [find_station $toText]
    if {$from eq $to} {
        return {}
    }
    foreach key [lines_at $from] {
        if {$key in [lines_at $to]} {
            return [list [leg $key $from $to $after]]
        }
    }
    foreach a [lines_at $from] {
        foreach b [lines_at $to] {
            foreach x [names $a] {
                if {$x ne $from && $x ne $to && $x in [names $b]} {
                    set first [leg $a $from $x $after]
                    set second [leg $b $x $to [expr {[dict get $first arrive] + $CHANGE}]]
                    return [list $first $second]
                }
            }
        }
    }
    error "no tram goes from $from to $to"
}

proc tram::journey_text {fromText toText {after ""}} {
    variable CHANGE
    variable START
    if {$after eq ""} {
        set after $START
    }
    set legs [plan $fromText $toText $after]
    set from [find_station $fromText]
    set to [find_station $toText]
    set out {}
    lappend out "The Garden Line snail tram: journey planner"
    lappend out "From $from to $to, leaving after [fmt $after]"
    lappend out ""
    if {[llength $legs] == 0} {
        lappend out "You are already at $from. No tram required; the snail approves."
        return [join $out \n]
    }
    set k 0
    foreach leg $legs {
        incr k
        set title [line [dict get $leg line] title]
        lappend out "  $k. $title, tram [dict get $leg trip], towards [dict get $leg towards]"
        lappend out [format "       board at %-18s %s" [dict get $leg from] [fmt [dict get $leg depart]]]
        foreach l [dict get $leg lettuce] {
            lassign $l name mins
            lappend out "       lettuce stop at $name ([duration $mins] for lunch)"
        }
        foreach s [dict get $leg slime] {
            lassign $s name mins
            lappend out "       slime on the line before $name: $mins min late"
        }
        lappend out [format "       alight at %-17s %s" [dict get $leg to] [fmt [dict get $leg arrive]]]
        if {$k < [llength $legs]} {
            lappend out "       change here; allow $CHANGE minutes to change trams, slowly"
        }
    }
    set total [expr {[dict get [lindex $legs end] arrive] - [dict get [lindex $legs 0] depart]}]
    lappend out ""
    lappend out "Arrive at $to [fmt [dict get [lindex $legs end] arrive]]. Time on board: [duration $total]."
    if {$total >= 7 * 1440} {
        lappend out "Pack a lettuce. Pack two."
    }
    return [join $out \n]
}

# --- the board -----------------------------------------------------------------

proc tram::board_text {{columns 3}} {
    variable LINE_ORDER
    variable JOKE
    set out {}
    lappend out [string repeat = 77]
    lappend out "  GARDEN LINE SNAIL TRAMWAYS: THE TIMETABLE BOARD"
    lappend out "  Trams leave every few hours. They arrive. Usually next Tuesday."
    lappend out [string repeat = 77]
    foreach key $LINE_ORDER {
        foreach dir {down up} {
            set route [route $key $dir]
            set last [expr {[llength $route] - 1}]
            lappend out ""
            lappend out "[line $key title]: [lindex $route 0 0] to [lindex $route end 0], a tram every [duration [line $key headway]]"
            set head [format "%-20s" "stop"]
            set rides {}
            for {set n 0} {$n < $columns} {incr n} {
                append head [format " %-18s" "tram [expr {$n + 1}]"]
                lappend rides [trip $key $dir $n]
            }
            lappend out [string trimright $head]
            lappend out [string repeat - 77]
            for {set k 0} {$k <= $last} {incr k} {
                set kind [lindex $route $k 3]
                set mark [dict get {terminus "" plain "" lettuce " *" junction " ="} $kind]
                set row [format "%-20s" "[lindex $route $k 0]$mark"]
                foreach ride $rides {
                    lassign [lindex $ride $k] name arrive depart kind late
                    set t [expr {$k == $last ? $arrive : $depart}]
                    set flag [expr {$late > 0 ? "~" : " "}]
                    append row [format "%s%-18s" $flag [fmt $t]]
                }
                lappend out [string trimright $row]
            }
        }
    }
    lappend out ""
    lappend out [string repeat = 77]
    lappend out "  Times are departures; the last stop shows the arrival."
    lappend out "  *  lettuce stop: the tram waits while everyone has lunch"
    lappend out "  =  Rhubarb Junction: change for the Drainpipe Branch"
    lappend out "  ~  slime on the line: running late, but bravely"
    lappend out "  Rhubarb leaves are not for eating. Keep your eyestalks inside the tram."
    foreach l $JOKE {
        lappend out "  $l"
    }
    lappend out [string repeat = 77]
    return [join $out \n]
}

proc tram::usage {} {
    return [join {
        "The Garden Line snail tram."
        "  tclsh timetable.tcl                   the whole timetable board"
        "  tclsh timetable.tcl FROM TO [WHEN]    plan a journey, e.g."
        "      tclsh timetable.tcl compost drainpipe \"Wed 14:00\""
        "  tclsh timetable.tcl --stations        the stops and their lines"
    } \n]
}

proc tram::main {argv} {
    set first [lindex $argv 0]
    if {[llength $argv] == 0 || $first in {--board board}} {
        puts [board_text]
        return 0
    }
    if {$first in {-h --help help}} {
        puts [usage]
        return 0
    }
    if {$first eq "--stations"} {
        foreach name [all_stations] {
            set titles [lmap k [lines_at $name] {line $k title}]
            puts [format "%-18s %s" $name [join $titles ", "]]
        }
        return 0
    }
    if {[llength $argv] < 2 || [llength $argv] > 3} {
        puts stderr [usage]
        return 2
    }
    lassign $argv from to when
    if {[catch {
        set after [expr {$when eq "" ? "" : [parse_time $when]}]
        puts [journey_text $from $to $after]
    } msg]} {
        puts stderr "The Garden Line regrets: $msg"
        return 1
    }
    return 0
}

if {[info exists ::argv0] && [file normalize $::argv0] eq [file normalize [info script]]} {
    exit [tram::main $::argv]
}
