/*  The College of Heralds: the College examines its own logic (plunit).

    swipl -g run_tests -t halt tests.pl
*/

:- use_module(library(plunit)).
:- ensure_loaded(heralds).

:- begin_tests(rank).

test(mom_outranks_the_kettle) :-
    outranks(mom, kettle).
test(nobody_outranks_gerald, [fail]) :-
    outranks(_, gerald).
test(gerald_outranks_nobody, [fail]) :-
    outranks(gerald, _).
test(irreflexive, [fail]) :-
    outranks(X, X).
test(asymmetric, [fail]) :-
    outranks(X, Y),
    outranks(Y, X).
test(transitive) :-
    forall(( outranks(X, Y), outranks(Y, Z) ), outranks(X, Z)).
test(mom_outranks_nine, [true(N == 9)]) :-
    aggregate_all(count, outranks(mom, _), N).
test(kettle_outranked_by_four, [true(N == 4)]) :-
    aggregate_all(count, outranks(_, kettle), N).
test(knight_and_rider_unrelated, [fail]) :-
    ( outranks(sir_bartholomew, flutter) ; outranks(flutter, sir_bartholomew) ).
test(chain_from_wick_to_kettle, [true(C == [wick, sir_bartholomew, dusty, kettle])]) :-
    once(chain(wick, kettle, C)).
test(longest_line_of_the_kettle, [true(D == 4)]) :-
    rank_depth(kettle, D).

:- end_tests(rank).

:- begin_tests(precedence).

test(gerald_then_mom) :-
    procession([gerald, mom|_]).
test(everyone_in_the_procession_once) :-
    procession(P),
    length(P, 11),
    msort(P, S),
    findall(X, resident(X, _, _), Xs),
    msort(Xs, S).
test(procession_follows_precedes) :-
    procession(P),
    forall(( nth1(I, P, X), nth1(J, P, Y), I < J ), precedes(X, Y)).
test(precedes_is_total_and_strict) :-
    forall(( resident(X, _, _), resident(Y, _, _), X \== Y ),
           (   precedes(X, Y) -> \+ precedes(Y, X) ; precedes(Y, X) )).
test(rank_implies_precedence) :-
    forall(outranks(X, Y), precedes(X, Y)).

:- end_tests(precedence).

:- begin_tests(seating).

test(gerald_and_the_mayor_never, [fail]) :-
    may_sit_beside(gerald, mayor_mittens).
test(the_mayor_and_gerald_never, [fail]) :-
    may_sit_beside(mayor_mittens, gerald).
test(lamps_apart, [fail]) :-
    may_sit_beside(porch_lamp, bucking_lamp).
test(nobody_beside_themselves, [fail]) :-
    may_sit_beside(wick, wick).
test(symmetric) :-
    forall(may_sit_beside(X, Y), may_sit_beside(Y, X)).
test(round_table_is_peaceful) :-
    procession(Guests),
    round_table(Guests, Table),
    msort(Guests, S), msort(Table, S),
    append(Table, [First], Ring),
    Table = [First|_],
    forall(nextto(A, B, Ring), may_sit_beside(A, B)).
test(four_quarrels, [true(Ps == [bloop-sir_bartholomew, bucking_lamp-porch_lamp,
                                 gerald-mayor_mittens, kettle-mayor_mittens])]) :-
    setof(X-Y, never_pair(X, Y), Ps).

:- end_tests(seating).

:- begin_tests(cousinage).

test(lamp_cousins_are_moths_or_the_kettle) :-
    forall(cousin_of(C, L), ( lamp(L), ( moth(C) ; C == kettle ) )).
test(dusty_and_flutter_kin) :-
    kin(dusty, flutter, bucking_lamp).

:- end_tests(cousinage).

:- begin_tests(blazon).

test(wick, [true(T == 'Azure, a lamp Or between three moths Argent')]) :-
    blazon(wick, T).
test(an_inkpot, [true(T == 'Azure, an inkpot Or between three semicolons Sable')]) :-
    blazon(bloop, T).
test(per_pale, [true(T == 'Per pale Purpure and Or, a heart Gules between three keys Argent')]) :-
    blazon(mom, T).
test(geese, [true(T == 'Vert, three geese Argent')]) :-
    arms_text(arms(vert, charge(3, goose, argent), none), T).
test(parse_the_example,
     [true(A == arms(azure, charge(1, lamp, or), charge(3, semicolon, sable)))]) :-
    parse_blazon('Azure, a lamp Or between three semicolons Sable', A).
test(parse_ignores_case_and_spacing, [true(A == arms(or, charge(1, goose, argent), none))]) :-
    parse_blazon('or ,   A GOOSE argent', A).
test(round_trip_every_shield) :-
    forall(arms(Id, A), ( blazon(Id, T), parse_blazon(T, A2), A2 == A )).
test(an_lamp_is_bad_grammar, [fail]) :-
    parse_blazon('Azure, an lamp Or', _).
test(a_inkpot_is_bad_grammar, [fail]) :-
    parse_blazon('Azure, a inkpot Or', _).
test(missing_tincture, [fail]) :-
    parse_blazon('Azure, a lamp', _).
test(soup_is_not_a_charge, [fail]) :-
    parse_blazon('Gules, a soup Or', _).
test(only_gerald_and_bloop_break_the_rule, [true(L == [bloop, gerald])]) :-
    setof(Id, A^F^( arms(Id, A), tincture_fault(A, F) ), L).
test(party_fields_exempt, [fail]) :-
    tincture_fault(arms(per_pale(azure, or), charge(1, lamp, or), none), _).

:- end_tests(blazon).

:- begin_tests(disputes).

test(dusty_walks_behind_the_knight) :-
    dispute(precedes(dusty, sir_bartholomew), judgment(disallowed, _)).
test(the_mayor_does_not_outrank_gerald) :-
    dispute(outranks(mayor_mittens, gerald), judgment(disallowed, _)).
test(knight_over_rider_not_proven) :-
    dispute(outranks(sir_bartholomew, flutter), judgment(not_proven, _)).
test(bloops_arms_refused) :-
    dispute(lawful_arms(bloop), judgment(disallowed, _)).
test(geralds_arms_tolerated) :-
    dispute(lawful_arms(gerald), judgment(allowed, _)).
test(wicks_arms_lawful) :-
    dispute(lawful_arms(wick), judgment(allowed, 'The arms keep the rule of tincture.')).
test(lamps_kept_apart) :-
    dispute(beside(porch_lamp, bucking_lamp), judgment(disallowed, _)).
test(wick_outranks_the_kettle) :-
    dispute(outranks(wick, kettle), judgment(allowed, _)).
test(gerald_leads) :-
    dispute(precedes(gerald, mom), judgment(allowed, _)).
test(one_judgment_per_claim) :-
    forall(claim(_, _, M), aggregate_all(count, dispute(M, _), 1)).
test(every_claim_has_words) :-
    forall(claim(_, C, M), ( claim_text(C, M, T), atom(T) )).

:- end_tests(disputes).
