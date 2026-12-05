#!/usr/bin/awk -f
# The Museum Almanac, in awk (POSIX awk; tested with gawk).
#
# Reads git history, one commit per line, as   YYYY-MM-DD HH|subject
# and prints a sky chart of the hours the museum was built in, the busiest
# days, which wings got the most work, a census of residents mentioned in
# commit messages, and some records.
#
#   sh projects/almanac/almanac.sh
#   git log --pretty=format:'%ad|%s' --date=format:'%Y-%m-%d %H' | awk -f projects/almanac/almanac.awk
#
# Options (awk -v):  width=60   plain=1 (no colour)

BEGIN {
  FS = "|"
  if (width == "") width = 60
  if (plain == "") plain = 0
  split("gerald bloop semicolon soup honk kale moth lamp tram mittens ghost spoon", WORDS, " ")
  nwords = 12
  split("Gerald Bloop semicolon soup honk kale moth lamp tram Mittens ghost spoon", LABEL, " ")
}

{
  if ($0 == "") next
  date = substr($1, 1, 10); hour = substr($1, 12, 2) + 0
  subj = $0; sub(/^[^|]*\|/, "", subj)
  n++
  hours[hour]++
  if (!(date in days)) { order[++ndays] = date }
  days[date]++
  # the wing: the "prefix:" of the subject
  wing = subj
  if (match(wing, /^[a-z0-9-]+:/)) { wing = substr(wing, 1, RLENGTH - 1); wings[wing]++ } else wings["(no wing)"]++
  low = tolower(subj)
  for (i = 1; i <= nwords; i++) {
    s = low; hits = 0
    while ((p = index(s, WORDS[i])) > 0) { hits++; s = substr(s, p + length(WORDS[i])) }
    mentions[i] += hits
  }
  L = length(subj)
  if (L > longest) { longest = L; longsubj = subj; longdate = date }
  if (shortest == "" || L < shortest) { shortest = L; shortsubj = subj }
  if (first == "") first = date
  last = date
}

function col(code, s) { return plain ? s : "\033[" code "m" s "\033[0m" }
function rep(ch, k,   out) { out = ""; while (k-- > 0) out = out ch; return out }
function clip(s, k) { return length(s) > k ? substr(s, 1, k - 1) "…" : s }
function pad(s, k) { return s rep(" ", k - length(s)) }
function plural(k, word) { return k " " word (k == 1 ? "" : "s") }

END {
  if (n == 0) { print "  The almanac is blank. The museum has not been built yet. (Or this is not a git repo.)"; exit 1 }

  print ""
  print col("1;33", "  ☾  THE MUSEUM ALMANAC")
  printf "     %d commits, %s to %s, over %d days of building\n\n", n, first, last, ndays

  # ------------------------------------------------------------ the sky
  print col("1", "  THE SKY OVER THE MUSEUM") col("2", "   (each column is an hour; the brighter the star, the busier the hour)")
  max = 0; busiest = 0; quiet = -1
  for (h = 0; h < 24; h++) {
    if (hours[h] > max) { max = hours[h]; busiest = h }
    if (quiet < 0 || hours[h] < hours[quiet]) quiet = h
  }
  rows = 6
  for (r = rows; r >= 1; r--) {
    line = "    "
    for (h = 0; h < 24; h++) {
      k = hours[h] ? int((hours[h] * rows + max - 1) / max) : 0
      if (k >= r) {
        if (h == busiest && k == r) ch = col("1;33", "☾ ")
        else if (k == r) ch = col("1;37", "★ ")
        else ch = col("2;37", "· ")
      } else ch = "  "
      line = line ch
    }
    print line
  }
  print "    " col("2", rep("‾", 48))
  print "    " col("2", "0     3     6     9     12    15    18    21    ")
  printf "    The moon stands over %02d:00 (%d commits). The quietest hour is %02d:00 (%d).\n", busiest, max, quiet, hours[quiet]
  night = 0; for (h = 0; h < 6; h++) night += hours[h]; for (h = 22; h < 24; h++) night += hours[h]
  printf "    %d%% of the museum was built after 22:00 or before 06:00. %s\n\n", int(night * 100 / n + 0.5), \
    (night * 2 > n ? "The moths approve." : "Mostly daylight work. The moths are suspicious.")

  # ------------------------------------------------------------ days
  print col("1", "  THE DAYS")
  dmax = 0; for (i = 1; i <= ndays; i++) if (days[order[i]] > dmax) { dmax = days[order[i]]; dbig = order[i] }
  bw = width - 24; if (bw < 10) bw = 10
  for (i = 1; i <= ndays; i++) {
    d = order[i]; k = int(days[d] * bw / dmax + 0.5); if (k < 1) k = 1
    printf "    %s  %s %s\n", d, col(d == dbig ? "33" : "36", rep("▇", k)), days[d]
  }
  printf "    The busiest day was %s, with %d commits.\n\n", dbig, dmax

  # ------------------------------------------------------------ wings
  print col("1", "  THE BUSIEST WINGS") col("2", "   (the word before the colon)")
  for (shown = 0; shown < 8; shown++) {
    best = ""; bv = 0
    for (w in wings) if (wings[w] > bv || (wings[w] == bv && w < best)) { bv = wings[w]; best = w }
    if (best == "") break
    printf "    %s %s %d\n", pad(clip(best, 18), 18), col("35", rep("■", int(bv * 24 / (shown == 0 ? (top = bv) : top) + 0.5))), bv
    delete wings[best]
  }
  print ""

  # ------------------------------------------------------------ residents
  print col("1", "  RESIDENTS IN THE COMMIT MESSAGES")
  line = "    "; cnt = 0
  for (i = 1; i <= nwords; i++) {
    line = line pad(LABEL[i], 10) sprintf("%4d", mentions[i]) "    "
    if (++cnt % 3 == 0) { print line; line = "    " }
  }
  if (line != "    ") print line
  gw = 0; for (i = 1; i <= nwords; i++) if (mentions[i] > mentions[gw ? gw : 1]) gw = i; if (!gw) gw = 1
  ki = 0; for (i = 1; i <= nwords; i++) if (WORDS[i] == "kale") ki = i
  printf "    Most mentioned: %s. Kale is mentioned %s, always disapprovingly.\n\n", LABEL[gw], plural(mentions[ki], "time")

  # ------------------------------------------------------------ records
  print col("1", "  RECORDS")
  printf "    The longest commit message is %d characters (%s):\n      \"%s\"\n", longest, longdate, clip(longsubj, width + 6)
  printf "    The shortest is %d: \"%s\"\n", shortest, shortsubj
  printf "    Average: %.1f commits a day. At this rate, the museum reaches Gallery C in about %s.\n\n", n / ndays, \
    plural(int((100 - 76) / (n / ndays / 3) + 1), "day")
}
