(* The tracker's own quiet inspection (Gallery CLXXXIII).
   A plain test executable: it prints ok/FAIL per check and exits 1 if any
   check fails. Standard library only. (It prints in lowercase too.) *)

open Ghost

let checks = ref 0
let failures = ref 0

let check name cond =
  incr checks;
  if cond then Printf.printf "ok    %s\n" name
  else begin
    incr failures;
    Printf.printf "FAIL  %s\n" name
  end

let lines = tracker reports
let whole = String.concat "\n" lines

let report n =
  match find n with
  | Some r -> r
  | None -> failwith (Printf.sprintf "no report #%d" n)

let text_of r = String.concat "\n" (one r)

let blank l = l = ""

let ends_in_space l =
  let n = String.length l in
  n > 0 && (l.[n - 1] = ' ' || l.[n - 1] = '\t')

let rec calm = function
  | a :: (b :: _ as rest) -> abs (a - b) <= 1 && calm rest
  | [ _ ] | [] -> true

let () =
  (* the voice *)
  check "whisper lowers capitals" (whisper "HELLO Ghost" = "hello ghost");
  check "whisper lays an exclamation mark down" (whisper "boo!" = "boo.");
  check "whisper turns the bell into a space" (whisper "a\007b" = "a b");
  check "a shouted bug report is whispered"
    (whisper "THE BUILD IS ON FIRE!!!" = "the build is on fire...");
  check "loudness counts capitals, bangs and bells" (loudness "A!\007a." = 3);
  check "contains finds a word" (contains "a cold spot" "cold");
  check "contains does not invent one" (not (contains "a cold spot" "warm"));

  (* the reports *)
  check "seven reports on file" (List.length reports = 7);
  check "reports are numbered one to seven, in order"
    (List.map (fun r -> r.id) reports = [ 1; 2; 3; 4; 5; 6; 7 ]);
  check "every report has steps to reproduce"
    (List.for_all (fun r -> r.steps <> []) reports);
  check "the stair cannot be reproduced, for want of a body"
    (status_line (report 1).status = "closed: cannot reproduce (no body)");
  check "bloop ate the semicolon, and it won't be fixed"
    ((report 2).status = Wont_fix "bloop was hungry");
  check "the goose report is the only one still open"
    (List.filter (fun r -> is_open r.status) reports = [ report 3 ]);
  check "the goose report names baron gerald" (contains (text_of (report 3)) "gerald");
  check "the goose is the coldest spot" ((report 3).severity = Cold_spot);
  check "the worst severity on file is a cold spot" (worst reports = Cold_spot);
  check "severities run from a draught to a cold spot"
    (List.map severity_rank [ Faint_draught; Flicker; Chill; Cold_spot ]
     = [ 1; 2; 3; 4 ]);
  check "every duplicate points at a real, earlier report"
    (List.for_all
       (fun r ->
          match r.status with
          | Duplicate n -> n < r.id && find n <> None
          | Open | Cannot_reproduce _ | Wont_fix _ | Fixed_by_itself -> true)
       reports);
  check "every report ends in an apology"
    (List.for_all
       (fun r ->
          let l = List.rev (one r) in
          match l with
          | last :: _ -> Array.exists (fun a -> contains last a) apologies
          | [] -> false)
       reports);
  check "there is no report #99" (find 99 = None);

  (* the twist: quiet *)
  check "no capitals, bangs or bells anywhere in the tracker" (loudness whole = 0);
  check "the list is quiet too" (loudness (String.concat "\n" (index reports)) = 0);
  check "no line is wider than 72 columns"
    (List.for_all (fun l -> String.length l <= 72) lines);
  check "no line ends in a stray space" (not (List.exists ends_in_space lines));
  check "at least a third of the tracker is white space"
    (3 * List.length (List.filter blank lines) >= List.length lines);
  check "the drift is calm: never more than one column at a time"
    (calm (Array.to_list drift @ [ drift.(0) ]));
  check "each report sits where the drift says"
    (List.for_all
       (fun r ->
          let first = List.hd (drifting r.id (render r)) in
          String.sub first 0 (drift_at r.id) = String.make (drift_at r.id) ' '
          && first.[drift_at r.id] = '#')
       reports);
  check "nobody was startled" (contains whole "nobody was startled.");
  check "the summary counts one open and six closed"
    (contains whole "7 reports. 1 open. 6 closed.");
  check "the ghost keeps its voice down" (contains whole "(i will keep my voice down.)");

  Printf.printf "\n%d checks, %d failed.\n" !checks !failures;
  if !failures > 0 then exit 1
  else print_endline "all quiet."
