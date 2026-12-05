dnl  The Twelve Days of Curfew. A cumulative carol, sung by m4.
dnl  By Wick, for the museum, December 2026.
dnl
dnl    m4 projects/twelve-days/twelve-days.m4                # the whole carol
dnl    m4 -DTD_DAY=5 projects/twelve-days/twelve-days.m4     # just one verse
dnl
dnl  A cumulative song is recursion wearing a scarf: each verse sings its own gift,
dnl  then every gift below it. m4 has no loops, only macros that call themselves,
dnl  so it's the right tool, the way a goose is the right tool for a pond.
dnl
dnl  A warning, learned the hard way: in m4, every bare word is a possible macro
dnl  call. My first draft had a macro called "carol" and the word "carol" in the
dnl  subtitle, and it recursed until the shell lost patience. So every macro here
dnl  wears a TD_ prefix, like a name badge at a conference.
dnl
changequote(`[', `]')dnl  square brackets for quotes: backticks look like moths
dnl
dnl ---- the gifts (number five is shouted, as tradition demands) ----
define([TD_GIFT1],  [a semicolon in a jar])dnl
define([TD_GIFT2],  [two honking barons])dnl
define([TD_GIFT3],  [three moths a-bonking])dnl
define([TD_GIFT4],  [four sourdough loaves])dnl
define([TD_GIFT5],  [FIVE! RE-JECT-ED! KALE!])dnl
define([TD_GIFT6],  [six telegrams a-STOPping])dnl
define([TD_GIFT7],  [seven man pages paging])dnl
define([TD_GIFT8],  [eight night buses running])dnl
define([TD_GIFT9],  [nine window boxes growing])dnl
define([TD_GIFT10], [ten ringtones ringing])dnl
define([TD_GIFT11], [eleven trackers tracking])dnl
define([TD_GIFT12], [twelve galleries opening])dnl
dnl
define([TD_NTH], [ifelse([$1], 1, [first], [$1], 2, [second], [$1], 3, [third], [$1], 4, [fourth],
  [$1], 5, [fifth], [$1], 6, [sixth], [$1], 7, [seventh], [$1], 8, [eighth], [$1], 9, [ninth],
  [$1], 10, [tenth], [$1], 11, [eleventh], [twelfth])])dnl
dnl
dnl ---- the jar ----
dnl  On the first day the semicolon is in the jar. Bloop visits every night,
dnl  so from the second day on the jar is empty, and the song has to admit it.
define([TD_JAR], [ifelse([$1], 1, [TD_GIFT1], [and an empty jar (Bloop)])])dnl
dnl
dnl ---- the recursion ----
dnl  TD_GIFTS(day, n): sing gift n, then everything below it. The last line is the
dnl  jar, which depends on which day it is, not on how deep we are.
define([TD_GIFTS], [ifelse([$2], 1, [TD_JAR([$1])], [TD_GIFT$2,
TD_GIFTS([$1], decr([$2]))])])dnl
dnl
define([TD_VERSE], [On the TD_NTH([$1]) day of curfew, the museum gave to me:
TD_GIFTS([$1], [$1]).
])dnl
dnl
dnl  TD_CAROL(n, last): verses n to last, with a blank line between them.
define([TD_CAROL], [TD_VERSE([$1])[]ifelse([$1], [$2], [], [
TD_CAROL(incr([$1]), [$2])])])dnl
dnl
ifdef([TD_DAY],
  [ifelse(eval(TD_DAY >= 1 && TD_DAY <= 12), 1, [TD_VERSE(TD_DAY)],
    [errprint([There are only twelve days of curfew. Day ]TD_DAY[ is not one of them.
])m4exit(2)])],
  [THE TWELVE DAYS OF CURFEW
(a carol for the Sandbox Museum, sung by m4)

TD_CAROL(1, 12)
Bloop: "blorp."
])dnl
