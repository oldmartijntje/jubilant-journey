# lib.jq: the Lamp Inspectorate's house style and all of its arithmetic.
# Every program in this folder does `include "lib";` and is run with `jq -L <this folder>`.
# Input to every top-level function is the whole log (inspections.json).

def WIDTH: 64;

# ---- string formatting -------------------------------------------------
def rpad($n): tostring | . + (" " * ([$n - length, 0] | max));
def lpad($n): tostring | (" " * ([$n - length, 0] | max)) + .;
def center($n): tostring | (($n - length) / 2 | floor) as $l
  | (" " * ([$l, 0] | max)) + .;
def rule($ch): $ch * WIDTH;
def rule: rule("-");
def heading($t): "", rule("="), ($t | ascii_upcase | center(WIDTH)), rule("=");
def subheading($t): "", $t, ("~" * ($t | length));
def repeat_str($s; $n): if $n <= 0 then "" else $s * $n end;

# one decimal place, sign-aware: 7.666 -> "7.7", -2 -> "-2.0"
def fmt1: (. * 10 | round) as $t | ($t | if . < 0 then -. else . end) as $a
  | (if $t < 0 then "-" else "" end) + "\($a / 10 | floor).\($a % 10)";
def signed: if . > 0 then "+\(.)" else tostring end;
def plural($word): if . == 1 then "\(.) \($word)" else "\(.) \($word)s" end;

# cosiness 0-10 drawn as five lamps, half-lamps rounded up
def bulbs: (. / 2 | ceil) as $n | repeat_str("*"; $n) + repeat_str("."; 5 - $n);

# wrap text at $w columns, indenting continuation lines by $ind spaces
def wrap($w; $ind):
  reduce (split(" ")[]) as $word ({lines: [], cur: ""};
    if .cur == "" then .cur = $word
    elif (.cur | length) + 1 + ($word | length) > $w then .lines += [.cur] | .cur = $word
    else .cur += " " + $word end)
  | (.lines + [.cur]) as $ls
  | [$ls[0]] + [$ls[1:][] | (" " * $ind) + .] | .[];

# ---- lookups -----------------------------------------------------------
def MONTHS: ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
def lamp_index: .lamps | INDEX(.id);
def inspector_index: .inspectors | INDEX(.name);
def month_of: .date | strptime("%Y-%m-%d") | .[1];       # 0-based month
def weekday_of: .date | strptime("%Y-%m-%d") | mktime | strftime("%A");
def honks: [.complaints[] | select(test("^honk$"; "i"))] | length;

# ---- per-lamp statistics (the heart of the report) ---------------------
def lamp_stats:
  lamp_index as $L
  | .inspections | group_by(.lamp)
  | map($L[.[0].lamp] as $lamp | {
      id: .[0].lamp,
      name: $L[.[0].lamp].name,
      location: $L[.[0].lamp].location,
      rated: $L[.[0].lamp].rated_watts,
      visits: length,
      cosiness: (map(.cosiness) | add / length),
      bonks: (map(.bonks) | add),
      complaints: (map(.complaints | length) | add),
      flickers: (map(select(.flicker)) | length),
      drift: (map(.watts - $lamp.rated_watts | if . < 0 then -. else . end) | max)
    })
  | sort_by(-.cosiness, .bonks, .name);

def inspector_stats:
  inspector_index as $I
  | .inspections | group_by(.inspector)
  | map({
      name: .[0].inspector,
      title: $I[.[0].inspector].title,
      species: $I[.[0].inspector].species,
      visits: length,
      bonks: (map(.bonks) | add),
      generosity: (map(.cosiness) | add / length),
      honks: (map(honks) | add)
    });

# ---- sections ----------------------------------------------------------
def title_page:
  rule("="),
  ("THE LAMP INSPECTORATE" | center(WIDTH)),
  ("Annual Report for the Year \(.year)" | center(WIDTH)),
  (.inspectorate | wrap(WIDTH - 8; 0) | center(WIDTH)),
  rule("="),
  "",
  ("\(.inspections | length) inspections of \(.lamps | length) lamps by \(.inspectors | length) inspectors."
   | center(WIDTH)),
  ("\(.inspections | map(.bonks) | add) bonks were recorded. \(.inspections | map(.complaints | length) | add) complaints were filed."
   | center(WIDTH));

def league_table:
  heading("I. The League Table"),
  ("Pos" | rpad(4)) + ("Lamp" | rpad(24)) + ("Cosy" | lpad(5)) + "  " + ("Rating" | rpad(7))
    + ("Bonks" | lpad(6)) + ("Moans" | lpad(6)) + ("Flick" | lpad(6)),
  rule,
  (lamp_stats | to_entries[] |
    ("\(.key + 1)." | rpad(4)) + (.value.name | rpad(24))
    + (.value.cosiness | fmt1 | lpad(5)) + "  " + (.value.cosiness | bulbs | rpad(7))
    + (.value.bonks | lpad(6)) + (.value.complaints | lpad(6))
    + ("\(.value.flickers)/\(.value.visits)" | lpad(6))),
  rule,
  "Cosy: mean out of 10.  Moans: complaints.  Flick: flickering.";

# monthly bonk chart, drawn as a vertical column chart, $h rows tall
def bonk_chart($h; $ch):
  (reduce .inspections[] as $i ([range(12) | 0]; .[$i | month_of] += $i.bonks)) as $m
  | ($m | max) as $top
  | heading("II. Monthly Bonk Chart"),
    "",
    (range($h; 0; -1) as $row
     | ($top * $row / $h) as $level
     | (if $row == $h or $row == ($h / 2 | ceil) then ($level | ceil | lpad(4)) + " |" else "     |" end)
       + ([$m[] | if . >= $level - ($top / $h / 2) then " \($ch)\($ch) " else "    " end] | join(""))),
    "     +" + ("-" * 48),
    "      " + ([MONTHS[] | " " + . ] | join("")),
    "      " + ([$m[] | lpad(3) + " "] | join("")),
    "",
    ("Busiest month: \(MONTHS[$m | index($top)]) (\($top) bonks).  "
     + "Quietest: \(MONTHS[$m | index($m | min)]) (\($m | min | plural("bonk"))).");

def bonk_chart: bonk_chart(10; "#");

def bonkers_by_inspector($ch):
  subheading("Bonks by inspector"),
  inspector_stats as $s
  | ($s | map(.bonks) | max) as $top
  | ($s | sort_by(-.bonks, .name)[] |
      (.name | rpad(34)) + (.bonks | lpad(3)) + " "
      + if .bonks == 0 then "(declines to bonk)"
        else repeat_str($ch; .bonks * 24 / $top | ceil) end);

def awards:
  lamp_stats as $lamps
  | inspector_stats as $insp
  | .inspections as $all
  | heading("III. The Annual Awards"),
    (
      ["Cosiest Lamp", ($lamps | max_by(.cosiness)),
        "mean cosiness \(($lamps | max_by(.cosiness)).cosiness | fmt1)"],
      ["Most Bonked", ($lamps | max_by(.bonks)),
        "\(($lamps | max_by(.bonks)).bonks) bonks; the moths cannot help themselves"],
      ["Most Complained About", ($lamps | max_by(.complaints)),
        "\(($lamps | max_by(.complaints)).complaints) complaints"],
      ["Least Cosy (Booby Prize)", ($lamps | min_by(.cosiness)),
        "mean cosiness \(($lamps | min_by(.cosiness)).cosiness | fmt1); please bring sunglasses"],
      ["Steadiest Wattage", ($lamps | min_by(.drift)),
        "never more than \(($lamps | min_by(.drift)).drift)W off its rating"]
    | "",
      "  * \(.[0])",
      "      \(.[1].name), \(.[1].location)",
      "      (\(.[2]))"
    ),
    (
      ["Bonker of the Year", ($insp | max_by(.bonks)),
        "\(($insp | max_by(.bonks)).bonks) bonks in \(($insp | max_by(.bonks)).visits) visits"],
      ["Most Generous Marker", ($insp | max_by(.generosity)),
        "gave an average of \(($insp | max_by(.generosity)).generosity | fmt1) out of 10"],
      ["Golden Honk", ($insp | max_by(.honks)),
        "\(($insp | max_by(.honks)).honks) complaints consisting solely of the word HONK"]
    | "",
      "  * \(.[0])",
      "      \(.[1].name), \(.[1].title)",
      "      (\(.[2]))"
    ),
    "",
    "  * Single Most Bonked Visit",
    ($all | max_by(.bonks) | "      \(.bonks) bonks, \(.inspector), \(.date) (\(weekday_of))"),
    "",
    "  * Favourite Complaint",
    ($all | [.[].complaints[]] | group_by(ascii_downcase) | max_by(length)
      | "      \"\(.[0])\", filed \(length) times");

def remarks($who):
  inspector_index as $I
  | heading("IV. The Inspectors' Remarks"),
    (.inspections
     | map(select($who == "" or .inspector == $who))
     | if length == 0 then "", "  No remarks on file for \"\($who)\". Perhaps they were bonking."
       else group_by(.inspector) | sort_by(-length, .[0].inspector)[]
         | subheading("\(.[0].inspector), \($I[.[0].inspector].title) (\($I[.[0].inspector].species))"),
           (sort_by(.date)[] | "  \(.date[5:])  " + (.remark | [wrap(52; 9)] | join("\n")))
       end);

def lamp_card($id):
  lamp_index as $L
  | if $L[$id] == null then
      "No such lamp: \"\($id)\". Known lamps: \(.lamps | map(.id) | join(", ")).\n" | halt_error(1)
    else
      ([lamp_stats[] | select(.id == $id)][0]) as $s
      | (.inspections | map(select(.lamp == $id))) as $v
      | heading("Lamp Record: \($s.name)"),
        "  Location:     \($s.location)",
        "  Installed:    \($L[$id].installed)",
        "  Rated:        \($s.rated)W (largest drift \($s.drift)W)",
        "  Visits:       \($s.visits)",
        "  Cosiness:     \($s.cosiness | fmt1) / 10  \($s.cosiness | bulbs)",
        "  Bonks:        \($s.bonks)",
        "  Flickering:   \($s.flickers) of \($s.visits) visits",
        subheading("Visit log"),
        ($v[] | "  \(.date)  " + (.inspector | rpad(34)) + "cosy \(.cosiness | lpad(2))  bonks \(.bonks | lpad(2))"),
        subheading("Complaints received"),
        ([$v[].complaints[]] | if length == 0 then "  None. A model lamp." else
          (group_by(.) | sort_by(-length, .[0])[] | "  \(length)x  \(.[0])") end)
    end;

def sign_off:
  "", rule("="),
  ("Respectfully submitted, \(.chief_inspector), Chief Inspector." | center(WIDTH)),
  ("No lamps were harmed. Several moths were mildly dazed." | center(WIDTH)),
  rule("=");

def full_report:
  title_page, league_table, bonk_chart, bonkers_by_inspector("#"), awards, remarks(""), sign_off;
