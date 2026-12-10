(* The Surgery's own inspection (Gallery CLXXIV).
   A plain test executable: it prints ok/FAIL per check and exits 1 if any
   check fails. Standard library only. *)

open Dentist

let checks = ref 0
let failures = ref 0

let check name cond =
  incr checks;
  if cond then Printf.printf "ok    %s\n" name
  else begin
    incr failures;
    Printf.printf "FAIL  %s\n" name
  end

let whole = String.concat "\n" (visit bloop)
let procs = plan bloop

let tooth_of state lodged = mk Upper 1 state lodged

let () =
  (* semicolon counting, the core skill of the Surgery *)
  check "an empty lunch has no semicolons" (count_semicolons "" = (0, 0));
  check "a; b;; c;;; is two singles and two toffees"
    (count_semicolons "a; b;; c;;;" = (2, 2));
  check "a ;;;; is two toffees" (count_semicolons ";;;;" = (0, 2));

  (* the chart *)
  check "Bloop has twelve teeth on file" (List.length bloop = 12);
  check "thirteen semicolons are lodged" (total_lodged bloop = 13);
  check "the upper row is drawn as expected"
    (List.nth (chart bloop) 2 = "  UPPER  [ ] [/];; [ ]  x ;;;; [;]; [ ]");
  check "the lower row is drawn as expected"
    (List.nth (chart bloop) 3 = "  LOWER  [ ];;; [ ] [/] [;];;  x  [ ];");

  (* diagnosis, by pattern *)
  check "a clean sound tooth is suspicious"
    (contains (diagnose (tooth_of Sound 0)) "Suspicious");
  check "a missing tooth's gap stores semicolons"
    (contains (diagnose (tooth_of Missing 4)) "stores 4 semicolons");
  check "one semicolon is a friend, not friends"
    (diagnose (tooth_of Semicolon_shaped 1)
     = "Semicolon-shaped, and keeping one friend.");
  check "thirteen gets the mirror put down"
    (contains (verdict_on_total 13) "mirror down");

  (* treatment *)
  check "a sound clean tooth is polished" (treat (tooth_of Sound 0) = [ Polish ]);
  check "a chipped tooth with company gets a filling and floss"
    (treat (tooth_of (Chipped "a walnut") 2) = [ Filling; Floss 2 ]);
  check "squatters in a gap are evicted" (treat (tooth_of Missing 3) = [ Evict 3 ]);
  check "an empty gap is left alone" (treat (tooth_of Missing 0) = []);
  check "the plan ends in kale" (List.nth procs (List.length procs - 1) = Kale);
  check "kale is refused" (not (accepted Kale));
  check "everything else is accepted"
    (List.for_all accepted (List.filter (fun p -> p <> Kale) procs));
  check "every lodged semicolon is taken out" (extracted procs = 13);

  (* the bill *)
  check "the bill comes to 87 crumbs" (bill_total procs = 87);
  check "kale costs nothing" (price Kale = 0);
  check "the mirror is on the bill"
    (List.mem_assoc "One dental mirror (eaten)" (bill_items procs));

  (* the visit as a whole *)
  check "the patient is B. Loop" (contains whole "B. Loop");
  check "Baron Gerald is warned exactly once" (occurrences whole "Gerald" = 1);
  check "Gerald is on the waiting-room notice"
    (contains (String.concat "\n" notice) "Gerald");
  let absent lines = not (contains (String.concat "\n" lines) "Gerald") in
  check "Gerald is not on the appointment card" (absent card);
  check "Gerald is not on the chart" (absent (chart bloop));
  check "Gerald is not in the examination" (absent (examination bloop));
  check "Gerald is not in the treatment plan" (absent (plan_lines bloop));
  check "Gerald is not on the bill" (absent (bill_lines procs));
  check "geese are seen by appointment only"
    (contains whole "GEESE ARE SEEN BY APPOINTMENT ONLY");
  check "Bloop refuses the kale out loud" (contains whole "REFUSED");
  check "nothing is wider than 78 columns"
    (List.for_all (fun l -> String.length l <= 78) (visit bloop));
  check "every room can be found"
    (List.for_all
       (fun r -> section r <> None)
       [ "notice"; "card"; "chart"; "exam"; "plan"; "bill" ]);
  check "there is no room for geese" (section "geese" = None);

  (* lunch *)
  check "a toplevel lunch is mostly toffees"
    (contains (lunch_verdict (1, 5)) "toffees");
  check "a clean lunch disappoints" (contains (lunch_verdict (0, 0)) "disappointed");

  Printf.printf "\n%d checks, %d failed.\n" !checks !failures;
  if !failures > 0 then exit 1
