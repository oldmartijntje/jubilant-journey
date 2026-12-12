(* The Ghost Who Files Bug Reports (Gallery CLXXXIII). By Flutter.

   A ghost haunts the museum's issue tracker. It files its reports at
   three in the morning, in lowercase, and apologises for the bother.

   Standard library only. Quiet on purpose: no bells, no capital letters,
   no exclamation marks, and it drifts rather than moves. *)

(* how bad it is, from a ghost's point of view *)
type severity =
  | Faint_draught
  | Flicker
  | Chill
  | Cold_spot

(* what the museum did about it *)
type status =
  | Open
  | Cannot_reproduce of string
  | Wont_fix of string
  | Fixed_by_itself
  | Duplicate of int

type report = {
  id : int;
  filed : string;
  title : string;
  steps : string list;
  expected : string;
  actual : string;
  severity : severity;
  status : status;
}

let severity_name = function
  | Faint_draught -> "a faint draught"
  | Flicker -> "a flicker"
  | Chill -> "a chill"
  | Cold_spot -> "a cold spot"

let severity_rank = function
  | Faint_draught -> 1
  | Flicker -> 2
  | Chill -> 3
  | Cold_spot -> 4

let status_line = function
  | Open -> "open. no hurry."
  | Cannot_reproduce why -> "closed: cannot reproduce (" ^ why ^ ")"
  | Wont_fix why -> "closed: won't fix (" ^ why ^ ")"
  | Fixed_by_itself -> "closed: fixed itself, in the night"
  | Duplicate n -> Printf.sprintf "closed: duplicate of #%d" n

let is_open = function
  | Open -> true
  | Cannot_reproduce _ | Wont_fix _ | Fixed_by_itself | Duplicate _ -> false

(* the ghost's voice: every letter small, every '!' laid down to a '.',
   and the terminal bell (the only noise a terminal can make) turned
   into a space *)
let whisper s =
  String.map
    (fun c ->
       if c = '!' then '.'
       else if c = '\007' then ' '
       else Char.lowercase_ascii c)
    s

(* how loud a line is: capitals, exclamation marks and bells *)
let loudness s =
  let n = ref 0 in
  String.iter
    (fun c ->
       if (c >= 'A' && c <= 'Z') || c = '!' || c = '\007' then incr n)
    s;
  !n

let contains s sub =
  let n = String.length s and m = String.length sub in
  let rec go i = i + m <= n && (String.sub s i m = sub || go (i + 1)) in
  go 0

let reports = [
  { id = 1; filed = "3:04am";
    title = "the third stair creaks at 3am";
    steps = [ "stand on the third stair of the basement";
              "at 3am";
              "be a ghost (optional, but it helps)" ];
    expected = "silence";
    actual = "a creak, then a smaller creak, as if sorry";
    severity = Faint_draught;
    status = Cannot_reproduce "no body" };
  { id = 2; filed = "3:11am";
    title = "a semicolon is missing from the basement";
    steps = [ "go down to the basement";
              "look for the semicolon i saw there yesterday" ];
    expected = "one semicolon, where i left it";
    actual = "a small bite mark, and bloop, not looking up";
    severity = Flicker;
    status = Wont_fix "bloop was hungry" };
  { id = 3; filed = "3:20am";
    title = "a goose honks at me in the east corridor";
    steps = [ "drift down the east corridor";
              "pass baron gerald (a goose)" ];
    expected = "a goose who cannot see ghosts";
    actual = "a goose who can, and has opinions about it";
    severity = Cold_spot;
    status = Open };
  { id = 4; filed = "3:31am";
    title = "my reflection does not load";
    steps = [ "stand in front of any mirror in the museum" ];
    expected = "a reflection, even a faint one";
    actual = "the wall behind me, in very good resolution";
    severity = Chill;
    status = Wont_fix "working as intended" };
  { id = 5; filed = "3:38am";
    title = "the vending machine rated me 0/10";
    steps = [ "drift through vendetta-9 (gallery clxxvii)";
              "do not insert a coin, as i have no pockets" ];
    expected = "to pass through unnoticed";
    actual = "it said 'zero out of ten. no coin. no body.'";
    severity = Chill;
    status = Cannot_reproduce "it cannot see you either" };
  { id = 6; filed = "3:52am";
    title = "the kettles are very loud";
    steps = [ "visit the kettle philharmonic (gallery clxxvi)";
              "listen" ];
    expected = "one kettle, softly, in another room";
    actual = "five kettles, in a matrix, all at once";
    severity = Flicker;
    status = Duplicate 1 };
  { id = 7; filed = "4:09am";
    title = "the porch light is on, but nobody is coming";
    steps = [ "wait on the porch";
              "keep waiting" ];
    expected = "someone, eventually";
    actual = "moths. three of them. they were very kind";
    severity = Faint_draught;
    status = Fixed_by_itself };
]

let find n = List.find_opt (fun r -> r.id = n) reports

let apologies = [|
  "sorry to bother you.";
  "only if you have a moment.";
  "it is probably nothing.";
  "please do not get up.";
|]

let apology r = apologies.(r.id mod Array.length apologies)

let render r =
  [ Printf.sprintf "#%d   %s" r.id r.title;
    "";
    "     filed       " ^ r.filed;
    "     severity    " ^ severity_name r.severity;
    "";
    "     steps to reproduce" ]
  @ List.mapi (fun i s -> Printf.sprintf "       %d. %s" (i + 1) s) r.steps
  @ [ "";
      "     expected    " ^ r.expected;
      "     actual      " ^ r.actual;
      "";
      "     " ^ status_line r.status;
      "";
      "     " ^ apology r ]

(* calm motion: each report sits a little further along than the last,
   then drifts back, never more than one column at a time *)
let drift = [| 2; 3; 4; 5; 5; 4; 3; 2 |]

let drift_at k = drift.(k mod Array.length drift)

let drifting k lines =
  let pad = String.make (drift_at k) ' ' in
  List.map (fun l -> if l = "" then "" else pad ^ l) lines

let header = [
  "the museum issue tracker";
  "";
  "filed by: the ghost on the third stair";
  "";
  "(i will keep my voice down.)";
]

let count p l = List.length (List.filter p l)

let worst rs =
  List.fold_left
    (fun acc r ->
       if severity_rank r.severity > severity_rank acc then r.severity else acc)
    Faint_draught rs

let summary rs =
  let n = List.length rs in
  let o = count (fun r -> is_open r.status) rs in
  [ Printf.sprintf "%d reports. %d open. %d closed." n o (n - o);
    "the worst of them was " ^ severity_name (worst rs) ^ ".";
    "nobody was startled.";
    "";
    "thank you for reading. i will see myself out,";
    "through the wall, if that is all right." ]

(* plenty of room between reports; a ghost does not crowd you *)
let gap = [ ""; ""; "" ]

let tracker rs =
  let blocks = List.mapi (fun i r -> drifting (i + 1) (render r)) rs in
  List.map whisper
    (drifting 0 header
     @ gap
     @ List.concat (List.map (fun b -> b @ gap) blocks)
     @ drifting 0 (summary rs))

let one r = List.map whisper (drifting 1 (render r))

let index_line r =
  let mark = if is_open r.status then "open  " else "closed" in
  Printf.sprintf "  #%d  %s  %s" r.id mark r.title

let index rs = List.map whisper (List.map index_line rs)
