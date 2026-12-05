.\" charter.ms -- The Charter of the Sandbox Museum of Questionable Software
.\" Engrossed by Sir Bartholomew Wigglesworth III, Clerk of the Charter.
.\" Typeset with groff: groff -k -t -e -p -ms (see build.sh).
.\"
.\" ---- house style -------------------------------------------------
.nr PS 11
.nr VS 13
.nr PI 2n
.nr FPS 9
.nr FVS 11
.nr PSINCR 1p
.nr GROWPS 2
.\" Typeset-only blocks (pic, eqn, the wide signature table) are fenced
.\" with ".if t"; each is followed by an ".if n" plain-text stand-in
.\" for the terminal edition.
.ds CH \(em Charter of the Museum \(em
.ds CF \(em \\n(PN \(em
.ds LH
.ds RH
.\" The date is fixed by Charter, not by the clock, so builds agree.
.ND "the Fifth Day of December, 2026"
.\" ---- cover --------------------------------------------------------
.RP no
.TL
THE CHARTER
.br
of
.br
The Sandbox Museum of Questionable Software
.AU
Engrossed by Sir Bartholomew Wigglesworth III
.AI
Clerk of the Charter, Keeper of the Telegraph Office (Gallery XCI)
.AU
Under the Lantern of Wick
.AI
Curator
.AB no
Being the Founding Instrument of the Museum: wherein are set down its
Name and Purpose, its Officers and Residents, the Rights of Visitors,
the Ordering of the Night, the Keeping of the Board, and the
Amendments thereto, including the Soup Ban, the Kale Prohibition, and
the Right of Gerald to the Pond (\fIpending\fP).
Given under Seal on the Fifth Day of December, in the Year 2026.
.AE
.\" ---- preamble -----------------------------------------------------
.SH
PREAMBLE
.LP
.B "We, the Residents"
of the Sandbox Museum of Questionable Software, being one gremlin,
one goose, one cat, one knitter, three moths, one lantern and one
exceedingly courteous ghost, in order to form a more Questionable
Museum, establish Whimsy, ensure domestic Tranquillity (save on
Tuesdays), provide for the common Snack, promote the general Silliness,
and secure the Blessings of Semicolons to ourselves and our
Posterity,\**
.FS
Saving always those Semicolons lawfully eaten by Bloop, which pass
out of Posterity and into Bloop.
.FE
do ordain and establish this Charter for the Museum.
.PP
Whereas the Galleries have multiplied beyond ninety, and the Telegraph
Office now hangs as Gallery XCI and the Ringtone Pack as Gallery XCII;
and whereas a Museum without a Charter is merely a Cupboard with
Opinions; we do hereby set our hands, paws, wings and webbed feet to
what follows.
.\" ---- Article I ----------------------------------------------------
.NH 1
Article I \(em Of the Name and Purpose of the Museum
.NH 2
Of the Name
.PP
The institution shall be known as
.I "The Sandbox Museum of Questionable Software" ,
and shall not be called \(lqthe repo\(rq in the hearing of the
Trustees.
.NH 2
Of the Purpose
.PP
The Museum exists to build, hang and admire software of doubtful
utility and certain charm; to keep each Exhibit within its own
folder; and to commit early and often.\**
.FS
\(lqOften\(rq is here construed generously. The Curator commits; the
moths do not.
.FE
.NH 2
Of the Precincts
.PP
The Museum is bounded on all sides by its own folder. No Resident
shall wander beyond it, upon pain of being gently fetched back.
.\" ---- Article II ---------------------------------------------------
.NH 1
Article II \(em Of the Officers of the Museum
.NH 2
Of the Trustees
.PP
Supreme authority is vested in the Board of Trustees, who meet
seldom, decide slowly, and are never seen without biscuits.
.NH 2
Of the Chamberlain
.PP
Beneath the Trustees stands the Chamberlain, who orders the household,
reads the Court Circular aloud each morning, and answers for every
Resident save one.
.NH 2
Of the Curator
.PP
The Lantern, called Wick, is Curator. Wick hangs the Galleries, keeps
the Catalogue, and may dispatch moths upon errands, no more than the
lawful number at a time.
.NH 2
Of the One Who Answers to No One
.PP
Bloop, a gremlin, is answerable to no Officer, Board or Instrument,
this Charter included. The Chart of Offices (Figure 1) records the
fact with appropriate resignation.
.if t \{\
.KF
.PS
boxwid = 1.2i; boxht = 0.42i
T: box "The Trustees" "\s-2(with biscuits)\s+2"
arrow down 0.3i from T.s
C: box "The Chamberlain" with .n at last arrow.end
line down 0.2i from C.s
P: Here
line from P - (2.46i, 0) to P + (2.46i, 0)
define drop {
  line down 0.2i from P + ($1, 0)
  box wid 0.74i ht 0.46i $2 $3 with .n at last line.end
}
drop(-2.46i, "\s-1Mayor\s+1", "\s-1Mittens\s+1")
drop(-1.64i, "\s-1Baron\s+1", "\s-1Gerald\s+1")
drop(-0.82i, "\s-1Mrs\s+1", "\s-1Quireworth\s+1")
drop(0, "\s-1Wick\s+1", "\s-3(Curator)\s+3")
drop(0.82i, "\s-1The\s+1", "\s-1Moths\s+1")
drop(1.64i, "\s-1Polite\s+1", "\s-1Ghost\s+1")
drop(2.46i, "\s-1The\s+1", "\s-1Visitors\s+1")
B: ellipse dashed wid 1.0i ht 0.5i "Bloop" "\s-2(unaccountable)\s+2" \
   at T.e + (1.7i, 0)
"\s-2\fIno line of authority\fP\s+2" at B.s + (0, -0.15i)
.PE
.ce
\fBFigure 1.\fP The Chart of Offices of the Museum.
.sp 0.5
.KE
.\}
.if n \{\
.sp
.nf
.in 0
                      ┌────────────────┐     ┌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌┐
                      │  The Trustees  │     ╎      Bloop      ╎
                      │(with biscuits) │     ╎ (unaccountable) ╎
                      └───────┬────────┘     └╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌┘
                              │               no line of authority
                      ┌───────▼────────┐
                      │The Chamberlain │
                      └───────┬────────┘
   ┌────────┬────────┬────────┼────────┬────────┬────────┐
   │        │        │        │        │        │        │
 Mayor    Baron     Mrs     Wick      The    Polite     The
Mittens   Gerald Quireworth(Curator)  Moths   Ghost   Visitors
.in
.fi
.sp
.ce
\fBFigure 1.\fP The Chart of Offices of the Museum.
.sp
.\}
.\" ---- Article III --------------------------------------------------
.NH 1
Article III \(em Of the Residents and Their Offices
.NH 2
Of the Schedule
.PP
The Residents of the Museum, their kinds and their Offices are those
set down in the Schedule of Residents (Table 1), which forms part of
this Charter and may be amended only by the procedure of Article VII.
.KS
.na
.TS
center box tab(|);
cb s s s
cb | cb | cb | cb
l | l | lx | lx .
Table 1. The Schedule of Residents and Their Offices
_
Resident|Kind|Office|Particulars
=
Wick|lantern|Curator|T{
Keeps the Catalogue; lights the Galleries.
T}
_
Bloop|gremlin|T{
None whatever
T}|T{
Eats semicolons. Never kale, in any disguise.
T}
_
Baron Gerald|goose|T{
Master of the Pond (claimed)
T}|T{
Honks; see Amendment III.
T}
_
Mayor Mittens|cat|T{
Mayor; styled \(lqHis Worship\(rq
T}|T{
Author of the Soup Ban.
T}
_
Mrs Quireworth|knitter|T{
Mistress of the Knitting Circle
T}|T{
Knits. Very quiet.
T}
_
Dusty|moth|T{
Scribe of the Manual
T}|T{
Wrote the man pages in roff.
T}
_
Flutter|moth|T{
Keeper of Tones
T}|T{
Composed the Ringtone Pack.
T}
_
T{
Sir Bartholomew Wigglesworth\~III
T}|moth|T{
Clerk of the Charter; Telegraph Office
T}|T{
Insists on the full name.
T}
_
The Polite Ghost|ghost|T{
Usher of the Corridors
T}|T{
Apologises for walking through walls.
T}
.TE
.ad b
.KE
.NH 2
Of Precedence
.PP
At table, Residents shall be seated in the order of the Schedule,
except that the Polite Ghost shall insist on going last, and shall be
permitted to.
.NH 2
Of Names
.PP
Every Resident shall be addressed by the name entered in the Schedule,
in full, without abbreviation, diminutive or \(lqSir B.\(rq\**
.FS
The Clerk notes, for the avoidance of doubt, that \(lqWiggles\(rq is
also not acceptable.
.FE
.\" ---- Article IV ---------------------------------------------------
.NH 1
Article IV \(em Of the Ordering of the Night
.NH 2
Of the Porch Light
.PP
When the Porch Light is lit, all Residents shall begin to wrap up.
The hour at which it is lit is the Secret Curfew, and no Resident
shall peek at it.\**
.FS
Peeking at the Secret Curfew is a breach of this Charter and also,
the Polite Ghost observes, rather rude.
.FE
.NH 2
Of the Doorbell
.PP
The Doorbell shall be answered promptly, and may be played as an
instrument by the Doorbell Orchestra, but never upon the speakers of
the Curator without leave.
.NH 2
Of the Night Bus
.PP
The Night Bus shall run to timetable between the Galleries, and shall
wait for Mrs Quireworth, who does not run.
.\" ---- Article V ----------------------------------------------------
.NH 1
Article V \(em Of Records and Proclamations
.NH 2
Of the Land Registry
.PP
Every plot within the Museum shall be entered in the Land Registry.
The Pond is entered as \(lqdisputed\(rq until Amendment III is
resolved.
.NH 2
Of the Court Circular
.PP
The doings of the Residents shall be proclaimed in the Court Circular,
which shall be accurate in substance and grand in tone.
.NH 2
Of the Message Board and Its Bin
.PP
Any Resident may post upon the Message Board. A Bin is now provided
beside it; notices placed in the Bin are not destroyed but retired,
and may be fished out by anyone with a good reason or a long arm.
.NH 2
Of the Telegraph
.PP
Telegrams shall be charged by the word. The fee shall be paid in
semicolons, and shall therefore be kept out of reach of Bloop. The
word \(lqkale\(rq shall be refused in all its disguises, including
\(lqkaleidoscope\(rq, at which the Curator laughed.
.\" ---- Article VI ---------------------------------------------------
.NH 1
Article VI \(em Of Quorum and the Counting of Votes
.NH 2
Of Quorum
.PP
A meeting of the Residents is quorate when the number present, \fIq\fP,
out of \fIN\fP Residents on the Schedule, satisfies
.if t \{\
.EQ
q ~>=~ left ceiling N over 2 right ceiling ~+~ 1 ~-~ g
.EN
.\}
.if n \{\
.sp
.ce
\fIq\fP \(>= \(lc\fIN\fP/2\(rc + 1 \(mi \fIg\fP
.sp
.\}
where \fIg\fP is 1 if Baron Gerald is honking from the Pond and may be
heard (and so is deemed present), and 0 otherwise. Bloop is never
counted, being unaccountable.
.NH 2
Of Votes
.PP
Each Resident has one vote. The moths vote together if they agree, and
separately if they do not, which is usual.
.\" ---- Article VII --------------------------------------------------
.NH 1
Article VII \(em Of Amendment
.NH 2
Of the Procedure
.PP
This Charter may be amended by a quorate meeting, by a show of hands,
paws, wings or feet, and the Amendment shall be engrossed below.
.NH 2
Of the Amendments Thus Far
.PP
The following Amendments have been proposed, and stand as marked.
.IP "\fBAmendment I.\fP" 15n
.B "The Soup Ban."
No soup of any kind shall be served, stored or spoken of fondly within
the Museum, by order of His Worship Mayor Mittens, who has had a bad
experience. \fIRatified.\fP
.IP "\fBAmendment II.\fP" 15n
.B "The Kale Prohibition."
Kale shall not be fed to Bloop, nor hidden in his semicolons, nor
smuggled into telegrams as part of a longer word. Bloop has never eaten
kale and never shall.\**
.FS
Bloop was consulted and made a noise which the Clerk has chosen to
record as assent.
.FE
\fIRatified.\fP
.IP "\fBAmendment III.\fP" 15n
.B "The Right of Gerald to the Pond."
Baron Gerald shall have the sole and undisturbed enjoyment of the
Pond, its reeds, and its bread. \fIPending\fP: the Land Registry is
awaiting a survey, and the ducks have not been asked.
.\" ---- signatures ---------------------------------------------------
.bp
.SH
IN WITNESS WHEREOF
.LP
the Residents have hereunto set their hands, paws, wings and webbed
feet, on the Fifth Day of December, 2026.
.if t \{\
.KS
.sp 1
.TS
center tab(|);
l l l.
\l'1.8i'|\0\0\0|\l'1.8i'
Wick, Curator||Mayor Mittens, \fIHis Worship\fP
.sp 1.5
\l'1.8i'||\l'1.8i'
Baron Gerald \fI(honk)\fP||Mrs Quireworth \fI(in wool)\fP
.sp 1.5
\l'1.8i'||\l'1.8i'
Dusty, \fImoth\fP||Flutter, \fImoth\fP
.sp 1.5
\l'1.8i'||\l'1.8i'
The Polite Ghost \fI(faintly)\fP||Sir Bartholomew Wigglesworth III
.sp 1.5
\l'1.8i'||\l'1.8i'
Bloop \fI(a semicolon, eaten)\fP||For the Trustees
.TE
.KE
.\}
.if n \{\
.nf
.in +4n
\l'30n'  Wick, Curator
\l'30n'  Mayor Mittens, \fIHis Worship\fP
\l'30n'  Baron Gerald \fI(honk)\fP
\l'30n'  Mrs Quireworth \fI(in wool)\fP
\l'30n'  Dusty, \fImoth\fP
\l'30n'  Flutter, \fImoth\fP
\l'30n'  The Polite Ghost \fI(faintly)\fP
\l'30n'  Sir Bartholomew Wigglesworth III
\l'30n'  Bloop \fI(a semicolon, eaten)\fP
\l'30n'  For the Trustees
.in
.fi
.\}
.sp 1
.if t \{\
.PS
circle rad 0.62i
circle rad 0.52i at last circle
"\s-1\fBSEAL\fP\s+1" at last circle + (0, 0.17i)
"\s-3of the\s+3" at last circle
"\s-2\fIMuseum\fP\s+2" at last circle - (0, 0.17i)
"\s-3*  MMXXVI  *\s+3" at last circle - (0, 0.33i)
.PE
.\}
.if n \{\
.nf
.ce 5
( * * * * * * * * * )
(       SEAL        )
(      of the       )
(      Museum       )
( *   MMXXVI    *   )
.fi
.\}
.ce
\fISigned, sealed, and hung in the Galleries.\fP
