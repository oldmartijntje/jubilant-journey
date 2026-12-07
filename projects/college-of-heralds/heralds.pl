/*  The College of Heralds                                  Gallery CXXXVIII

    The College settles questions of rank, lineage and arms in the
    Sandbox Museum of Questionable Software by pure logic, as is only
    proper. Set down in SWI-Prolog by Sir Bartholomew Wigglesworth III,
    Garter King of Arms (acting).

    Run:    swipl -g main -t halt heralds.pl
    Tests:  swipl -g run_tests -t halt tests.pl

    The facts are written one to a line: reference.py, the College's
    Python clerk, reads them straight out of this file to check the Roll.
*/

:- use_module(library(lists)).
:- use_module(library(apply)).
:- use_module(library(pairs)).
:- use_module(library(aggregate)).

/* ------------------------------------------------------------------
   I.  The household: resident(Id, Name, Description)
   ------------------------------------------------------------------ */

resident(mom, 'Mom', 'the Patron, fount of all honour').
resident(gerald, 'Gerald', 'a goose, exempt from rank').
resident(porch_lamp, 'the Porch Lamp', 'a lamp, holder of the oldest patent in the museum').
resident(mayor_mittens, 'Mayor Mittens', 'a cat, who banned soup').
resident(wick, 'Wick', 'a moth, the Curator').
resident(bloop, 'Bloop', 'a gremlin, who eats semicolons').
resident(sir_bartholomew, 'Sir Bartholomew Wigglesworth III', 'a moth of considerable dignity').
resident(flutter, 'Flutter', 'a moth, who rides lamps').
resident(dusty, 'Dusty', 'a moth, who keeps the kettle').
resident(bucking_lamp, 'the Bucking Lamp', 'a lamp, that bucks').
resident(kettle, 'the Staff Kettle', 'a kettle, suspected of soup').

moth(wick).
moth(sir_bartholomew).
moth(flutter).
moth(dusty).

lamp(porch_lamp).
lamp(bucking_lamp).

%  The Exemption of the Pond: no one outranks Gerald, and Gerald
%  outranks no one. He leads every procession anyway.
exempt(gerald).

called(Id, Name) :- resident(Id, Name, _).

/* ------------------------------------------------------------------
   II.  Letters patent: granted(Granter, Grantee, Honour, Date)
   ------------------------------------------------------------------ */

granted(mom, porch_lamp, 'Lamp Ordinary to the Porch', date(1975, 6, 21)).
granted(mom, mayor_mittens, 'Mayoralty of the Sandbox', date(2019, 4, 1)).
granted(mayor_mittens, gerald, 'Freedom of the Pond', date(2021, 9, 29)).
granted(mayor_mittens, bloop, 'Licence to Eat Semicolons', date(2024, 2, 29)).
granted(mom, wick, 'Curatorship of the Museum', date(2026, 12, 3)).
granted(wick, sir_bartholomew, 'Knighthood of the Lampshade', date(2026, 12, 3)).
granted(wick, dusty, 'Clerkship of the Staff Kitchen', date(2026, 12, 4)).
granted(wick, flutter, 'Mastership of the Lamp Rodeo', date(2026, 12, 4)).
granted(sir_bartholomew, dusty, 'Companionship of the Exchequer', date(2026, 12, 5)).
granted(flutter, bucking_lamp, 'Championship of the Rodeo', date(2026, 12, 6)).
granted(dusty, kettle, 'Kettleship in Ordinary', date(2026, 12, 6)).

month_name(1, 'January').
month_name(2, 'February').
month_name(3, 'March').
month_name(4, 'April').
month_name(5, 'May').
month_name(6, 'June').
month_name(7, 'July').
month_name(8, 'August').
month_name(9, 'September').
month_name(10, 'October').
month_name(11, 'November').
month_name(12, 'December').

date_text(date(Y, M, D), Text) :-
    month_name(M, Month),
    format(atom(Text), '~d ~w ~d', [D, Month, Y]).

/* ------------------------------------------------------------------
   III.  Rank. The hand that grants outranks the hand that receives,
         and so on up the line (tabled, so the closure is computed once
         and left recursion is no trouble). Gerald's exemption clause:
         a grant to an exempt resident confers no rank on anybody.
   ------------------------------------------------------------------ */

ennobles(X, Y) :-
    granted(X, Y, _, _),
    \+ exempt(Y).

:- table outranks/2.

outranks(X, Y) :-
    ennobles(X, Y).
outranks(X, Z) :-
    outranks(X, Y),
    ennobles(Y, Z).

%  One line of patents from X down to Y, the first one found.
chain(X, Y, [X, Y]) :-
    ennobles(X, Y).
chain(X, Z, [X|Rest]) :-
    ennobles(X, Y),
    chain(Y, Z, Rest).

%  The longest line of patents above a resident.
rank_depth(X, Depth) :-
    findall(D1, ( ennobles(G, X), rank_depth(G, D0), D1 is D0 + 1 ), Ds),
    max_list([0|Ds], Depth).

first_honour(X, First) :-
    findall(D, granted(_, X, _, D), Ds),
    (   Ds == []
    ->  First = date(0, 0, 0)
    ;   min_member(First, Ds)
    ).

/* ------------------------------------------------------------------
   IV.  Precedence. The exempt lead; then by depth of patent, then by
        seniority of first patent, then alphabetically, which is how
        every College settles a tie it cannot otherwise settle.
   ------------------------------------------------------------------ */

precedence_key(X, key(Depth, First, X)) :-
    rank_depth(X, Depth),
    first_honour(X, First).

precedes(X, Y) :-
    resident(X, _, _),
    resident(Y, _, _),
    X \== Y,
    (   exempt(X)
    ->  \+ exempt(Y)
    ;   exempt(Y)
    ->  fail
    ;   precedence_key(X, KX),
        precedence_key(Y, KY),
        KX @< KY
    ).

procession(Order) :-
    findall(G, ( resident(G, _, _), exempt(G) ), Leaders),
    setof(K-X, ranked_guest(X, K), Pairs),
    pairs_values(Pairs, Rest),
    append(Leaders, Rest, Order).

%  A helper, so setof/3 has no stray variables to group by. (Written inline as
%  resident(X, _, _), each guest's name and description became a free variable,
%  and setof/3 kindly offered eleven processions of one guest each. Wick, 2026-12-07.)
ranked_guest(X, K) :-
    resident(X, _, _),
    \+ exempt(X),
    precedence_key(X, K).

/* ------------------------------------------------------------------
   V.  Seating.
   ------------------------------------------------------------------ */

never_beside(gerald, mayor_mittens, 'the Mayor banned soup, and Gerald has not forgiven her').
never_beside(bloop, sir_bartholomew, 'Sir Bartholomew punctuates his conversation with semicolons, and Bloop eats them').
never_beside(kettle, mayor_mittens, 'the Kettle is suspected of soup').

apart(X, Y, Why) :-
    never_beside(X, Y, Why).
apart(X, Y, Why) :-
    never_beside(Y, X, Why).
apart(X, Y, 'two lamps at one table outshine each other, and the moths are torn') :-
    lamp(X),
    lamp(Y),
    X \== Y.

may_sit_beside(X, Y) :-
    resident(X, _, _),
    resident(Y, _, _),
    X \== Y,
    \+ apart(X, Y, _).

never_pair(X, Y) :-
    resident(X, _, _),
    resident(Y, _, _),
    X @< Y,
    \+ may_sit_beside(X, Y).

%  Seat the guests one at a time, backtracking past every quarrel; the
%  table is round, so the last guest must also suit the first.
seat([], _, []).
seat(Remaining, Previous, [Next|Seats]) :-
    select(Next, Remaining, Left),
    may_sit_beside(Previous, Next),
    seat(Left, Next, Seats).

round_table([Head|Others], [Head|Rest]) :-
    seat(Others, Head, Rest),
    last([Head|Rest], Last),
    may_sit_beside(Last, Head),
    !.

/* ------------------------------------------------------------------
   VI.  The lamp cousinage.
   ------------------------------------------------------------------ */

cousin_of(wick, porch_lamp).
cousin_of(sir_bartholomew, porch_lamp).
cousin_of(kettle, porch_lamp).
cousin_of(flutter, bucking_lamp).
cousin_of(dusty, bucking_lamp).

kin(X, Y, Lamp) :-
    cousin_of(X, Lamp),
    cousin_of(Y, Lamp),
    X @< Y.

/* ------------------------------------------------------------------
   VII.  Arms: arms(Id, arms(Field, Principal, Flanking))
         Field is a tincture or per_pale(T1, T2); a charge is
         charge(Count, Noun, Tincture); Flanking may be none.
   ------------------------------------------------------------------ */

arms(mom, arms(per_pale(purpure, or), charge(1, heart, gules), charge(3, key, argent))).
arms(gerald, arms(or, charge(1, goose, argent), none)).
arms(porch_lamp, arms(sable, charge(1, lamp, or), charge(2, moth, argent))).
arms(mayor_mittens, arms(argent, charge(1, bowl, sable), charge(3, mitten, gules))).
arms(wick, arms(azure, charge(1, lamp, or), charge(3, moth, argent))).
arms(bloop, arms(azure, charge(1, inkpot, or), charge(3, semicolon, sable))).
arms(sir_bartholomew, arms(sable, charge(1, telescope, or), charge(3, mullet, argent))).
arms(flutter, arms(gules, charge(1, lamp, or), charge(4, horseshoe, argent))).
arms(dusty, arms(vert, charge(1, kettle, argent), charge(2, teacup, or))).
arms(bucking_lamp, arms(purpure, charge(1, lamp, argent), charge(2, spur, or))).
arms(kettle, arms(gules, charge(1, kettle, argent), none)).

tincture_class(or, metal).
tincture_class(argent, metal).
tincture_class(azure, colour).
tincture_class(gules, colour).
tincture_class(vert, colour).
tincture_class(sable, colour).
tincture_class(purpure, colour).

noun(heart, hearts).
noun(key, keys).
noun(goose, geese).
noun(lamp, lamps).
noun(moth, moths).
noun(bowl, bowls).
noun(mitten, mittens).
noun(inkpot, inkpots).
noun(semicolon, semicolons).
noun(telescope, telescopes).
noun(mullet, mullets).
noun(horseshoe, horseshoes).
noun(kettle, kettles).
noun(teacup, teacups).
noun(spur, spurs).

quantity(1, a).
quantity(1, an).
quantity(2, two).
quantity(3, three).
quantity(4, four).

/* The grammar of blazon, as a DCG over words. It runs both ways: given
   arms it writes the blazon, given the words it reads the arms back. */

shield(arms(Field, Principal, Flanking)) -->
    field(Field), [','], charge_phrase(Principal), flanking(Flanking).

field(per_pale(A, B)) --> [per, pale], tincture(A), [and], tincture(B).
field(T) --> tincture(T).

flanking(none) --> [].
flanking(C) --> [between], charge_phrase(C).

charge_phrase(charge(N, Charge, T)) -->
    [Q], { quantity(N, Q) },
    [Noun], { charge_noun(Charge, N, Noun), agrees(Q, Noun) },
    tincture(T).

tincture(T) --> [T], { tincture_class(T, _) }.

charge_noun(C, 1, C) :-
    noun(C, _).
charge_noun(C, N, Plural) :-
    noun(C, Plural),
    N > 1.

agrees(a, Noun) :- \+ vowel_initial(Noun).
agrees(an, Noun) :- vowel_initial(Noun).
agrees(Q, _) :- Q \== a, Q \== an.

vowel_initial(Word) :-
    sub_atom(Word, 0, 1, _, V),
    memberchk(V, [a, e, i, o, u]).

blazon(Id, Text) :-
    arms(Id, Arms),
    arms_text(Arms, Text).

arms_text(Arms, Text) :-
    phrase(shield(Arms), Words),
    !,
    words_text(Words, Text).

parse_blazon(Text, Arms) :-
    text_words(Text, Words),
    phrase(shield(Arms), Words),
    !.

words_text([First|Rest], Text) :-
    capitalise(First, F),
    render_rest(Rest, Parts),
    atomic_list_concat([F|Parts], Text).

render_rest([], []).
render_rest([W|Ws], Parts) :-
    (   W == ','
    ->  Parts = [','|Ps]
    ;   render_word(W, R),
        Parts = [' ', R|Ps]
    ),
    render_rest(Ws, Ps).

render_word(W, R) :-
    (   tincture_class(W, _)
    ->  capitalise(W, R)
    ;   R = W
    ).

text_words(Text, Words) :-
    atomic_list_concat(Pieces, ',', Text),
    atomic_list_concat(Pieces, ' , ', Spaced),
    split_string(Spaced, ' ', ' ', Strings),
    exclude(empty_string, Strings, Nonempty),
    maplist(word_atom, Nonempty, Words).

empty_string(S) :- string_length(S, 0).

word_atom(S, W) :-
    string_lower(S, L),
    atom_string(W, L).

capitalise(A, C) :-
    sub_atom(A, 0, 1, _, F),
    sub_atom(A, 1, _, 0, Rest),
    upcase_atom(F, U),
    atom_concat(U, Rest, C).

/*  The rule of tincture: no metal upon metal, no colour upon colour.
    Party fields are left alone (the College has enough to do). */

tincture_fault(arms(Field, P, B), fault(Charge, Field, Class)) :-
    atom(Field),
    tincture_class(Field, Class),
    member(Charge, [P, B]),
    Charge = charge(_, _, CT),
    tincture_class(CT, Class).

class_upon(metal, 'metal upon metal').
class_upon(colour, 'colour upon colour').

fault_text(fault(charge(N, C, CT), Field, Class), Text) :-
    charge_noun(C, N, Noun),
    (   N =:= 1
    ->  Verb = lies
    ;   Verb = lie
    ),
    capitalise(CT, CTc),
    capitalise(Field, Fc),
    class_upon(Class, Upon),
    format(atom(Text), 'the ~w ~w ~w ~w (~w)', [Noun, CTc, Verb, Upon, Fc]).

/* ------------------------------------------------------------------
   VIII.  Disputes. Every claim gets exactly one judgment.
   ------------------------------------------------------------------ */

claim(1, dusty, precedes(dusty, sir_bartholomew)).
claim(2, mayor_mittens, outranks(mayor_mittens, gerald)).
claim(3, sir_bartholomew, outranks(sir_bartholomew, flutter)).
claim(4, bloop, lawful_arms(bloop)).
claim(5, gerald, lawful_arms(gerald)).
claim(6, flutter, beside(porch_lamp, bucking_lamp)).
claim(7, wick, outranks(wick, kettle)).
claim(8, gerald, precedes(gerald, mom)).

roman(1, 'I').
roman(2, 'II').
roman(3, 'III').
roman(4, 'IV').
roman(5, 'V').
roman(6, 'VI').
roman(7, 'VII').
roman(8, 'VIII').

verdict_word(allowed, 'ALLOWED').
verdict_word(disallowed, 'DISALLOWED').
verdict_word(not_proven, 'NOT PROVEN').

dispute(precedes(X, Y), judgment(V, Why)) :-
    (   exempt(X)
    ->  V = allowed, exemption_leads(X, Y, Why)
    ;   exempt(Y)
    ->  V = disallowed, exemption_leads(Y, X, Why)
    ;   outranks(X, Y)
    ->  V = allowed, by_patent(X, Y, Why)
    ;   outranks(Y, X)
    ->  V = disallowed, by_patent(Y, X, Why)
    ;   precedes(X, Y)
    ->  V = allowed, by_seniority(X, Y, Why)
    ;   V = disallowed, by_seniority(Y, X, Why)
    ).
dispute(outranks(X, Y), judgment(V, Why)) :-
    (   exempt(Y)
    ->  V = disallowed, exempt_from(X, Y, Why)
    ;   exempt(X)
    ->  V = disallowed, called(X, XN),
        format(atom(Why), 'By the Exemption of the Pond, ~w is beyond rank, and outranks nobody.', [XN])
    ;   outranks(X, Y)
    ->  V = allowed, by_patent(X, Y, Why)
    ;   outranks(Y, X)
    ->  V = disallowed, by_patent(Y, X, Why)
    ;   V = not_proven, not_proven(X, Y, Why)
    ).
dispute(lawful_arms(X), judgment(V, Why)) :-
    arms(X, Arms),
    findall(F, tincture_fault(Arms, F), Faults),
    (   Faults == []
    ->  V = allowed, Why = 'The arms keep the rule of tincture.'
    ;   maplist(fault_text, Faults, FTs),
        atomic_list_concat(FTs, '; ', FT),
        capitalise(FT, FTc),
        (   exempt(X)
        ->  V = allowed,
            format(atom(Why), '~w, which the rule of tincture forbids; but the Exemption of the Pond covers arms as well as rank, and the College looks the other way.', [FTc])
        ;   V = disallowed,
            remedy(X, Arms, Faults, Remedy),
            format(atom(Why), '~w, which the rule of tincture forbids. ~w', [FTc, Remedy])
        )
    ).
dispute(beside(X, Y), judgment(V, Why)) :-
    (   may_sit_beside(X, Y)
    ->  V = allowed, Why = 'Nothing in the Rolls forbids it.'
    ;   once(apart(X, Y, W0))
    ->  V = disallowed, capitalise(W0, W1), atom_concat(W1, '.', Why)
    ;   V = disallowed, Why = 'No one may sit beside themselves.'
    ).

exemption_leads(Leader, Other, Why) :-
    called(Leader, LN),
    called(Other, ON),
    format(atom(Why), 'By the Exemption of the Pond, ~w leads every procession; ~w walks behind, as everyone does.', [LN, ON]).

exempt_from(X, Y, Why) :-
    called(Y, YN),
    (   granted(X, Y, H, D)
    ->  called(X, XN),
        date_text(D, DT),
        format(atom(Why), 'No one outranks ~w, by the Exemption of the Pond: not even ~w, who granted ~w the ~w on ~w.', [YN, XN, YN, H, DT])
    ;   format(atom(Why), 'No one outranks ~w, by the Exemption of the Pond.', [YN])
    ).

by_patent(X, Y, Why) :-
    once(chain(X, Y, Chain)),
    (   Chain = [X, Y]
    ->  once(granted(X, Y, H, D)),
        called(X, XN), called(Y, YN), capitalise(XN, XC),
        date_text(D, DT),
        format(atom(Why), '~w granted ~w the ~w on ~w, and the hand that grants outranks the hand that receives.', [XC, YN, H, DT])
    ;   maplist(called, Chain, Names),
        atomic_list_concat(Names, ' > ', Line),
        called(X, XN), called(Y, YN), capitalise(XN, XC),
        format(atom(Why), '~w outranks ~w by a line of patents: ~w.', [XC, YN, Line])
    ).

by_seniority(First, Second, Why) :-
    called(First, FN), called(Second, SN), capitalise(FN, FC),
    format(atom(Why), 'Neither holds rank from the other''s line; by seniority of patent, ~w walks before ~w.', [FC, SN]).

not_proven(X, Y, Why) :-
    (   precedes(X, Y)
    ->  First = X
    ;   First = Y
    ),
    called(First, FN), capitalise(FN, FC),
    format(atom(Why), 'Neither holds rank from the other''s line. ~w walks first in procession, by seniority of patent, but precedence is not rank.', [FC]).

remedy(X, arms(F, P, B), Faults, Remedy) :-
    (   \+ member(fault(P, _, _), Faults),
        B = charge(N, C, CT)
    ->  charge_noun(C, N, Noun),
        capitalise(CT, CTc),
        arms_text(arms(F, P, none), New),
        (   X == bloop, C == semicolon
        ->  Extra = ' Bloop has offered to eat them.'
        ;   Extra = ''
        ),
        format(atom(Remedy), 'Strike out the ~w ~w, and the arms may be entered as "~w".~w', [Noun, CTc, New, Extra])
    ;   Remedy = 'The arms must be drawn again.'
    ).

claim_text(C, precedes(C, Y), T) :- !,
    called(C, CN), called(Y, YN), capitalise(CN, CC),
    format(atom(T), '~w claims to walk before ~w.', [CC, YN]).
claim_text(C, outranks(C, Y), T) :- !,
    called(C, CN), called(Y, YN), capitalise(CN, CC),
    format(atom(T), '~w claims to outrank ~w.', [CC, YN]).
claim_text(C, lawful_arms(C), T) :- !,
    called(C, CN), capitalise(CN, CC), blazon(C, B),
    format(atom(T), '~w asks that the arms "~w" be entered as lawful.', [CC, B]).
claim_text(C, beside(X, Y), T) :-
    called(C, CN), called(X, XN), called(Y, YN), capitalise(CN, CC),
    format(atom(T), '~w asks that ~w and ~w sit side by side.', [CC, XN, YN]).

/* ------------------------------------------------------------------
   IX.  The Roll, printed.
   ------------------------------------------------------------------ */

num2(N, A) :-
    (   N < 10
    ->  format(atom(A), ' ~d', [N])
    ;   format(atom(A), '~d', [N])
    ).

join_and([X], X) :- !.
join_and([X, Y], A) :- !,
    format(atom(A), '~w and ~w', [X, Y]).
join_and([X|Xs], A) :-
    join_and(Xs, R),
    format(atom(A), '~w, ~w', [X, R]).

main :-
    banner,
    roll_of_arms,
    procession_section,
    seating_section,
    apart_section,
    cousinage_section,
    readback_section,
    rulings_section,
    colophon.

banner :-
    format('THE COLLEGE OF HERALDS~n'),
    format('The Roll of Arms of the Sandbox Museum of Questionable Software~n'),
    format('settled by pure logic, in SWI-Prolog, by Sir Bartholomew Wigglesworth III~n'),
    format('==========================================================================~n').

roll_of_arms :-
    format('~nTHE ROLL OF ARMS, in order of precedence~n'),
    procession(Order),
    forall(nth1(I, Order, X), roll_entry(I, X)).

roll_entry(I, X) :-
    resident(X, Name, Desc),
    num2(I, N),
    capitalise(Name, NameC),
    format('~n~w. ~w, ~w~n', [N, NameC, Desc]),
    blazon(X, Blazon),
    format('      Arms:     ~w~n', [Blazon]),
    honours_lines(X),
    rank_line(X),
    fault_lines(X).

honours_lines(X) :-
    (   setof(D-H-G, granted(G, X, H, D), Hs)
    ->  forall(nth1(K, Hs, D-H-G), honour_line(K, D, H, G))
    ;   format('      Honours:  none received; the fount of honour~n')
    ).

honour_line(K, D, H, G) :-
    (   K =:= 1
    ->  Label = 'Honours:  '
    ;   Label = '          '
    ),
    called(G, GN),
    date_text(D, DT),
    format('      ~w~w, from ~w, ~w~n', [Label, H, GN, DT]).

rank_line(X) :-
    (   exempt(X)
    ->  format('      Rank:     beyond rank, by the Exemption of the Pond~n')
    ;   aggregate_all(count, outranks(X, _), Up),
        aggregate_all(count, outranks(_, X), Down),
        format('      Rank:     outranks ~d, outranked by ~d~n', [Up, Down])
    ).

fault_lines(X) :-
    arms(X, Arms),
    (   exempt(X)
    ->  Standing = 'tolerated by the Exemption'
    ;   Standing = 'contested (see the Rulings)'
    ),
    forall(tincture_fault(Arms, F),
           ( fault_text(F, T),
             format('      Note:     ~w; ~w~n', [T, Standing])
           )).

procession_section :-
    format('~nTHE ORDER OF PROCESSION~n~n'),
    procession(Order),
    forall(nth1(I, Order, X),
           ( called(X, Name),
             num2(I, N),
             procession_note(X, Note),
             format('  ~w. ~w~w~n', [N, Name, Note])
           )).

procession_note(X, ' (leads, by the Exemption, honking)') :-
    exempt(X), !.
procession_note(_, '').

seating_section :-
    format('~nTHE ROUND TABLE~n~n'),
    format('  Seated in order of precedence, the College backtracking past every quarrel:~n~n'),
    procession(Guests),
    round_table(Guests, Table),
    forall(nth1(I, Table, X),
           ( called(X, Name),
             num2(I, N),
             format('  ~w. ~w~n', [N, Name])
           )),
    Table = [First|_],
    last(Table, Last),
    called(First, FN),
    called(Last, LN),
    format('  ...and ~w sits beside ~w again, the table being round.~n', [LN, FN]).

apart_section :-
    format('~nNEVER SIDE BY SIDE~n~n'),
    setof(X-Y, never_pair(X, Y), Pairs),
    forall(member(X-Y, Pairs),
           ( once(apart(X, Y, Why)),
             called(X, XN), called(Y, YN), capitalise(XN, XC),
             format('  ~w and ~w: ~w.~n', [XC, YN, Why])
           )).

cousinage_section :-
    format('~nTHE LAMP COUSINAGE~n~n'),
    forall(setof(C, cousin_of(C, L), Cs),
           ( called(L, LN), capitalise(LN, LC),
             maplist(called, Cs, Names),
             join_and(Names, Who),
             format('  ~w is cousin to ~w.~n', [LC, Who])
           )),
    setof(X-Y-L, kin(X, Y, L), Kin),
    forall(member(X-Y-L, Kin),
           ( called(X, XN), called(Y, YN), called(L, LN), capitalise(XN, XC),
             format('  ~w and ~w are kin through ~w.~n', [XC, YN, LN])
           )).

readback_section :-
    format('~nTHE BLAZONS READ BACK~n~n'),
    aggregate_all(count, arms(_, _), Total),
    aggregate_all(count,
                  ( arms(Id, A), blazon(Id, T), parse_blazon(T, A2), A2 == A ),
                  Good),
    format('  The College''s grammar read ~d of ~d blazons back into the arms they were drawn from.~n', [Good, Total]),
    Post = 'Azure, a lamp Or between three semicolons Sable',
    parse_blazon(Post, Arms),
    format('  A blazon arrived by post: "~w"~n', [Post]),
    format('  It reads as ~w~n', [Arms]),
    forall(tincture_fault(Arms, F),
           ( fault_text(F, FT),
             format('  and ~w. The College suspects Bloop.~n', [FT])
           )).

rulings_section :-
    format('~nRULINGS OF THE COLLEGE~n'),
    forall(claim(N, Claimant, Matter), ruling(N, Claimant, Matter)).

ruling(N, Claimant, Matter) :-
    roman(N, R),
    claim_text(Claimant, Matter, CT),
    dispute(Matter, judgment(V, Why)),
    verdict_word(V, VW),
    format('~n  ~w. ~w~n     ~w. ~w~n', [R, CT, VW, Why]).

colophon :-
    format('~nGiven under our wing and seal at the College of Heralds.~n'),
    format('S.B.W. III, Garter King of Arms (acting)~n').
