# tests.tcl -- Dusty inspects the Garden Line. Run: tclsh tests.tcl
package require Tcl 8.6-
package require tcltest 2
namespace import ::tcltest::*

set here [file dirname [file normalize [info script]]]
set script [file join $here timetable.tcl]
source $script

proc lines_of {text} { split $text \n }

# --- clocks ------------------------------------------------------------------

test fmt-1 {Monday morning, week one} -body {
    tram::fmt 360
} -result {Mon 06:00}

test fmt-2 {next Tuesday} -body {
    tram::fmt [expr {8 * 1440 + 540}]
} -result {next Tue 09:00}

test fmt-3 {the week after next} -body {
    tram::fmt [expr {14 * 1440 + 5}]
} -result {wk3 Mon 00:05}

test duration-1 {days, hours, minutes} -body {
    list [tram::duration 11700] [tram::duration 90]
} -result {{8d 3h 00m} {1h 30m}}

test parse-1 {a day and a time} -body {
    tram::parse_time "Wed 14:05"
} -result [expr {2 * 1440 + 14 * 60 + 5}]

test parse-2 {08:09 is not a bad octal number} -body {
    tram::parse_time "08:09"
} -result 489

test parse-3 {next week, long day name, any case} -body {
    tram::parse_time "Next MONDAY 06:00"
} -result [expr {7 * 1440 + 360}]

test parse-4 {teatime is not a time} -body {
    tram::parse_time "teatime"
} -returnCodes error -match glob -result {*can't read*}

test parse-5 {25 o'clock} -body {
    tram::parse_time "25:00"
} -returnCodes error -match glob -result {*not a time*}

test parse-6 {Blursday} -body {
    tram::parse_time "Blu 10:00"
} -returnCodes error -match glob -result {*not a day*}

# --- the trams -------------------------------------------------------------------

test trip-1 {the first tram leaves Monday and arrives next Tuesday} -body {
    set ride [tram::trip garden down 0]
    list [tram::fmt [lindex $ride 0 2]] [tram::fmt [lindex $ride end 1]]
} -result {{Mon 06:00} {next Tue 09:00}}

test trip-2 {a tram every three hours} -body {
    lmap n {0 1 2 3} { lindex [tram::trip garden down $n] 0 2 }
} -result {360 540 720 900}

test trip-3 {up the line is as long as down the line, on paper} -body {
    set sums {}
    foreach key {garden drainpipe} {
        foreach dir {down up} {
            set s 0
            set route [tram::route $key $dir]
            set last [expr {[llength $route] - 1}]
            set k 0
            foreach stop $route {
                incr s [lindex $stop 1]
                if {$k > 0 && $k < $last} { incr s [lindex $stop 2] }
                incr k
            }
            lappend sums $s
        }
    }
    set sums
} -result {11700 11700 3600 3600}

test trip-4 {time only goes forwards, even in slime} -body {
    set ok 1
    foreach key {garden drainpipe} {
        foreach dir {down up} {
            for {set n 0} {$n < 30} {incr n} {
                set prev -1
                foreach stop [tram::trip $key $dir $n] {
                    lassign $stop name arrive depart kind late
                    if {$arrive < $prev || $depart < $arrive || $late < 0} { set ok 0 }
                    set prev $depart
                }
            }
        }
    }
    set ok
} -result 1

test trip-5 {slime is punctual: tram 2 is always 15 minutes late at Old Boot} -body {
    lindex [tram::trip garden down 1] 2 4
} -result 15

test trip-6 {lettuce stops wait four hours for lunch} -body {
    lassign [lindex [tram::trip garden down 0] 1] name arrive depart
    list $name [expr {$depart - $arrive}]
} -result {{Lettuce Patch} 240}

# --- stops -----------------------------------------------------------------------

test station-1 {a piece of a name will do} -body {
    tram::find_station compost
} -result {Compost Heap}

test station-2 {case and spaces do not matter} -body {
    tram::find_station "THE   DRAINPIPE"
} -result {The Drainpipe}

test station-3 {from the middle, too} -body {
    tram::find_station pipe
} -result {The Drainpipe}

test station-4 {ambiguous stops ask which one} -body {
    tram::find_station wa
} -returnCodes error -match glob -result {*Watering Can or Mossy Wall*}

test station-5 {there is no tram to Paris} -body {
    tram::find_station Paris
} -returnCodes error -match glob -result {*no stop called "Paris"*}

test station-6 {eleven stops, the junction counted once} -body {
    llength [tram::all_stations]
} -result 11

# --- planning ----------------------------------------------------------------------

test plan-1 {straight down the Garden Line} -body {
    set legs [tram::plan compost birdbath]
    set leg [lindex $legs 0]
    list [llength $legs] [dict get $leg dir] [tram::fmt [dict get $leg arrive]]
} -result {1 down {next Tue 09:00}}

test plan-2 {to the Drainpipe, changing at Rhubarb Junction} -body {
    lassign [tram::plan compost drainpipe] one two
    list [dict get $one to] [dict get $two line] \
         [expr {[dict get $two depart] >= [dict get $one arrive] + 30}] \
         [tram::fmt [dict get $two arrive]]
} -result {{Rhubarb Junction} drainpipe 1 {next Mon 09:30}}

test plan-3 {going home is up the line} -body {
    dict get [lindex [tram::plan birdbath compost] 0] dir
} -result up

test plan-4 {already there} -body {
    tram::plan "old boot" "OLD BOOT"
} -result {}

test plan-5 {one minute late, so the next tram} -body {
    set leg [lindex [tram::plan compost birdbath 361] 0]
    list [dict get $leg trip] [tram::fmt [dict get $leg depart]] [dict get $leg slime]
} -result {2 {Mon 09:00} {{{Old Boot} 15}}}

test plan-6 {from the junction you need no change} -body {
    llength [tram::plan "rhubarb" "mossy"]
} -result 1

test plan-7 {the journey matches the hand-checked copy} -body {
    set fh [open [file join $here expected-journey.txt]]
    set want [string trimright [read $fh] \n]
    close $fh
    expr {[tram::journey_text compost drainpipe] eq $want}
} -result 1

# --- the board ------------------------------------------------------------------------

test board-1 {the board serves exactly one soup} -body {
    regexp -all -nocase {soup} [tram::board_text]
} -result 1

test board-2 {and so does the source: exactly one joke about soup} -body {
    set fh [open $script]
    set text [read $fh]
    close $fh
    regexp -all -nocase {soup} $text
} -result 1

test board-3 {it fits an 80-column terminal} -body {
    set widest 0
    foreach l [lines_of [tram::board_text]] {
        if {[string length $l] > $widest} { set widest [string length $l] }
    }
    expr {$widest <= 80}
} -result 1

test board-4 {every stop is on the board} -body {
    set board [tram::board_text]
    set missing {}
    foreach name [tram::all_stations] {
        if {[string first $name $board] < 0} { lappend missing $name }
    }
    set missing
} -result {}

test board-5 {the board matches the hand-checked copy} -body {
    set fh [open [file join $here expected-board.txt]]
    set want [string trimright [read $fh] \n]
    close $fh
    expr {[tram::board_text] eq $want}
} -result 1

# --- as a script ----------------------------------------------------------------------

test main-1 {runs from the command line} -body {
    exec [info nameofexecutable] $script compost birdbath
} -match glob -result {*Arrive at Birdbath next Tue 09:00.*}

test main-2 {an unknown stop exits 1, politely} -body {
    set code [catch {exec [info nameofexecutable] $script paris birdbath} msg opts]
    list $code [lindex [dict get $opts -errorcode] 0] [lindex [dict get $opts -errorcode] 2] \
         [string match {*Garden Line regrets*} $msg]
} -result {1 CHILDSTATUS 1 1}

test main-3 {a time can be given} -body {
    exec [info nameofexecutable] $script "old boot" mossy "Wed 14:00"
} -match glob -result {*board at Old Boot           Wed 16:30*}

test main-4 {sourcing the file does not print the board} -body {
    set code [catch {exec [info nameofexecutable] << "source {$script}; puts quiet"} out]
    list $code $out
} -result {0 quiet}

set failed $::tcltest::numTests(Failed)
cleanupTests
if {$failed > 0} {
    exit 1
}
