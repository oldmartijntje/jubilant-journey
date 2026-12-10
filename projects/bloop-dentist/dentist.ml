(* The Royal Dental Surgery: Patient B. Loop.
   Gallery CLXXIV, by Sir Bartholomew Wigglesworth III.

   Bloop, the museum's gremlin, eats semicolons and never kale. OCaml is
   full of semicolons. Bloop has been reading OCaml. This is the result.

   Standard library only. Every decision in the Surgery is a pattern match,
   and the build makes a missing case an error (-warn-error +8), so no tooth
   can ever be left unexamined. *)

(* ------------------------------------------------------------------ *)
(* The mouth                                                           *)
(* ------------------------------------------------------------------ *)

type jaw = Upper | Lower

type state =
  | Sound
  | Chipped of string        (* what it was chipped on *)
  | Missing
  | Semicolon_shaped         (* what happens if you eat enough of them *)

(* [lodged] is how many semicolons are wedged in the gap after the tooth *)
type tooth = { jaw : jaw; place : int; state : state; lodged : int }

let mk jaw place state lodged = { jaw; place; state; lodged }

(* Patient B. Loop, as found at ten past teatime *)
let bloop =
  [ mk Upper 1 Sound 0;
    mk Upper 2 (Chipped "a walnut") 2;
    mk Upper 3 Sound 0;
    mk Upper 4 Missing 4;
    mk Upper 5 Semicolon_shaped 1;
    mk Upper 6 Sound 0;
    mk Lower 1 Sound 3;
    mk Lower 2 Sound 0;
    mk Lower 3 (Chipped "the Basement railings") 0;
    mk Lower 4 Semicolon_shaped 2;
    mk Lower 5 Missing 0;
    mk Lower 6 Sound 1 ]

let place_names =
  [| "Front Biter"; "Second Biter"; "Fang (Ceremonial)";
     "Fang (Practical)"; "Grinder"; "Back Grinder" |]

let jaw_name = function Upper -> "Upper" | Lower -> "Lower"

let tooth_name t =
  if t.place >= 1 && t.place <= Array.length place_names then
    jaw_name t.jaw ^ " " ^ place_names.(t.place - 1)
  else Printf.sprintf "%s No. %d" (jaw_name t.jaw) t.place

let total_lodged teeth = List.fold_left (fun acc t -> acc + t.lodged) 0 teeth

(* ------------------------------------------------------------------ *)
(* Little helpers (also used by the tests)                             *)
(* ------------------------------------------------------------------ *)

let occurrences s sub =
  let n = String.length s and m = String.length sub in
  let rec go i acc =
    if m = 0 || i + m > n then acc
    else if String.sub s i m = sub then go (i + 1) (acc + 1)
    else go (i + 1) acc
  in
  go 0 0

let contains s sub = occurrences s sub > 0

(* (single semicolons, double semicolons). A ";;" is a toffee: sticky. *)
let count_semicolons s =
  let n = String.length s in
  let rec go i singles doubles =
    if i >= n then (singles, doubles)
    else if s.[i] = ';' then
      if i + 1 < n && s.[i + 1] = ';' then go (i + 2) singles (doubles + 1)
      else go (i + 1) (singles + 1) doubles
    else go (i + 1) singles doubles
  in
  go 0 0 0

let box lines =
  let width = List.fold_left (fun w l -> max w (String.length l)) 0 lines in
  let edge = "+" ^ String.make (width + 2) '-' ^ "+" in
  let row l = "| " ^ l ^ String.make (width - String.length l) ' ' ^ " |" in
  [ edge ] @ List.map row lines @ [ edge ]

(* ------------------------------------------------------------------ *)
(* The waiting room                                                    *)
(* ------------------------------------------------------------------ *)

let notice =
  box
    [ "THE ROYAL DENTAL SURGERY";
      "Waiting Room";
      "";
      "Patients are seen in order of arrival.";
      "Please do not eat the magazines, the floss,";
      "or the little sign asking you not to eat things.";
      "";
      "GEESE ARE SEEN BY APPOINTMENT ONLY,";
      "AFTER THE INCIDENT.";
      "(Baron Gerald: this means you. Put the drill down.)" ]

let card =
  [ "APPOINTMENT CARD";
    "  Patient:  B. Loop (gremlin; eats semicolons, never kale)";
    "  Time:     ten past teatime";
    "  Reason:   \"it goes crunch when I smile\"" ]

(* ------------------------------------------------------------------ *)
(* The chart                                                           *)
(* ------------------------------------------------------------------ *)

let glyph = function
  | Sound -> "[ ]"
  | Chipped _ -> "[/]"
  | Missing -> " x "
  | Semicolon_shaped -> "[;]"

let jaw_row jaw teeth =
  teeth
  |> List.filter (fun t -> t.jaw = jaw)
  |> List.map (fun t -> glyph t.state ^ String.make t.lodged ';')
  |> String.concat " "

let chart teeth =
  [ "THE DENTAL CHART  (patient: B. Loop, gremlin, age unknown)";
    "";
    "  UPPER  " ^ jaw_row Upper teeth;
    "  LOWER  " ^ jaw_row Lower teeth;
    "";
    "  key: [ ] sound  [/] chipped  x missing  [;] semicolon-shaped";
    "       ; a semicolon lodged in the gap after a tooth" ]

(* ------------------------------------------------------------------ *)
(* The examination                                                     *)
(* ------------------------------------------------------------------ *)

let diagnose t =
  match t.state, t.lodged with
  | Sound, 0 -> "Sound. Nothing to report. Suspicious."
  | Sound, 1 -> "Sound, with one semicolon tucked by it for later."
  | Sound, n -> Printf.sprintf "Sound, but %d semicolons are wedged by it." n
  | Chipped why, 0 -> Printf.sprintf "Chipped on %s." why
  | Chipped why, n -> Printf.sprintf "Chipped on %s. %d semicolons nearby." why n
  | Missing, 0 -> "Missing. Bloop says it is on holiday."
  | Missing, n -> Printf.sprintf "Missing. The gap now stores %d semicolons." n
  | Semicolon_shaped, 0 -> "Semicolon-shaped. This is what OCaml does."
  | Semicolon_shaped, 1 -> "Semicolon-shaped, and keeping one friend."
  | Semicolon_shaped, n -> Printf.sprintf "Semicolon-shaped, and keeping %d friends." n

let verdict_on_total = function
  | 0 -> "  A clean mouth. The Surgery suspects a decoy."
  | n when n < 10 -> "  A light snacker. Floss more."
  | 13 -> "  Thirteen. The dentist puts the mirror down and sits for a moment."
  | _ -> "  A great many. Bloop has been eating source code again."

let row label text = Printf.sprintf "  %-24s %s" label text

let examination teeth =
  let total = total_lodged teeth in
  [ "EXAMINATION  (Dr P. Molar, BDS, Dental Surgeon to the Museum)"; "" ]
  @ List.map (fun t -> row (tooth_name t) (diagnose t)) teeth
  @ [ "";
      Printf.sprintf "  Semicolons lodged between the teeth: %d." total;
      verdict_on_total total ]

(* ------------------------------------------------------------------ *)
(* The treatment plan                                                  *)
(* ------------------------------------------------------------------ *)

type procedure =
  | Polish
  | Floss of int
  | Filling
  | Reshape
  | Evict of int
  | Kale

let treat t =
  let base =
    match t.state with
    | Sound -> [ Polish ]
    | Chipped _ -> [ Filling ]
    | Missing -> []
    | Semicolon_shaped -> [ Reshape ]
  in
  let gap =
    match t.state, t.lodged with
    | _, 0 -> []
    | Missing, n -> [ Evict n ]
    | _, n -> [ Floss n ]
  in
  base @ gap

(* the whole plan: every tooth, and then the advice nobody wants *)
let plan teeth = List.concat (List.map treat teeth) @ [ Kale ]

let kind = function
  | Polish -> "Polishing"
  | Floss _ -> "Flossing"
  | Filling -> "Fillings"
  | Reshape -> "Reshaping"
  | Evict _ -> "Evictions"
  | Kale -> "Kale"

let describe = function
  | Polish -> "polish"
  | Floss 1 -> "floss out one semicolon"
  | Floss n -> Printf.sprintf "floss out %d semicolons" n
  | Filling -> "a filling (not semicolon-flavoured)"
  | Reshape -> "reshape it back into a tooth"
  | Evict 1 -> "evict the semicolon living in the gap"
  | Evict n -> Printf.sprintf "evict the %d semicolons living in the gap" n
  | Kale -> "a fortnight of kale"

let reaction = function
  | Polish -> "Bloop admires itself in the little mirror."
  | Floss _ -> "Bloop eats the floss, then the semicolons."
  | Filling -> "Bloop asks for semicolon flavour. Denied."
  | Reshape -> "Bloop asks to keep the old shape in a jar."
  | Evict _ -> "The semicolons leave quietly. Bloop waves."
  | Kale -> "REFUSED. Bloop has shut its mouth and is humming."

let accepted = function
  | Kale -> false
  | Polish | Floss _ | Filling | Reshape | Evict _ -> true

let extracted procs =
  List.fold_left
    (fun acc p ->
      match p with
      | Floss n | Evict n -> acc + n
      | Polish | Filling | Reshape | Kale -> acc)
    0 procs

let plan_lines teeth =
  let procs = plan teeth in
  let per_tooth t =
    match treat t with
    | [] -> [ row (tooth_name t) "nothing to be done; it has gone." ]
    | ps ->
      List.mapi
        (fun i p -> row (if i = 0 then tooth_name t else "") (describe p))
        ps
  in
  let samples = [ Polish; Floss 0; Filling; Reshape; Evict 0; Kale ] in
  let present p = List.exists (fun q -> kind q = kind p) procs in
  [ "TREATMENT PLAN"; "" ]
  @ List.concat (List.map per_tooth teeth)
  @ [ row "General" (describe Kale);
      "";
      "  The patient's replies, as taken down by the nurse:" ]
  @ List.map
      (fun p -> Printf.sprintf "    %-11s %s" (kind p) (reaction p))
      (List.filter present samples)

(* ------------------------------------------------------------------ *)
(* The bill                                                            *)
(* ------------------------------------------------------------------ *)

let price = function
  | Polish -> 2
  | Floss n -> 1 + n
  | Filling -> 8
  | Reshape -> 12
  | Evict n -> 3 * n
  | Kale -> 0

let consultation = 5
let mirror = 4

let bill_items procs =
  let taken = List.filter accepted procs in
  let grouped =
    List.filter_map
      (fun k ->
        let mine = List.filter (fun p -> kind p = k) taken in
        match mine with
        | [] -> None
        | _ ->
          let crumbs = List.fold_left (fun a p -> a + price p) 0 mine in
          Some (Printf.sprintf "%s (%d)" k (List.length mine), crumbs))
      [ "Polishing"; "Flossing"; "Fillings"; "Reshaping"; "Evictions" ]
  in
  [ ("Consultation", consultation) ]
  @ grouped
  @ [ ("One dental mirror (eaten)", mirror) ]

let bill_total procs =
  List.fold_left (fun a (_, c) -> a + c) 0 (bill_items procs)

let money label n = Printf.sprintf "  %-34s %4d" label n

let bill_lines procs =
  let total = bill_total procs in
  let eaten = extracted procs in
  [ "THE BILL  (payable in crumbs)"; "" ]
  @ List.map (fun (what, c) -> money what c) (bill_items procs)
  @ [ Printf.sprintf "  %-34s %4s" "" "----";
      money "TOTAL" total;
      "";
      "  Kale: not charged, as it was not eaten.";
      Printf.sprintf "  Bloop offers to pay in semicolons: the %d taken out" eaten;
      "  today. It is eating them while the receptionist counts.";
      Printf.sprintf "  Received: 0 crumbs. Outstanding: %d crumbs." total;
      "";
      "  Next appointment: when the semicolons come back.";
      "  They always come back." ]

(* ------------------------------------------------------------------ *)
(* Lunch (what Bloop ate before it came in)                            *)
(* ------------------------------------------------------------------ *)

let lunch_verdict (s, d) =
  match s, d with
  | 0, 0 -> "A clean lunch. Bloop is disappointed in you."
  | _, 0 -> "Plain semicolons only. Brush twice and floss."
  | _, d when d > s -> "More toffees than semicolons. The Surgery shuts early."
  | _, _ -> "A mixed bag. Floss, and stop eating the toplevel."

let lunch_lines name text =
  let s, d = count_semicolons text in
  [ Printf.sprintf "LUNCH  (Bloop ate %s before the appointment)" name;
    Printf.sprintf "  semicolons: %d   double semicolons (toffees): %d" s d;
    "  " ^ lunch_verdict (s, d) ]

(* ------------------------------------------------------------------ *)
(* The whole visit, and its rooms                                      *)
(* ------------------------------------------------------------------ *)

let visit teeth =
  List.concat
    [ notice; [ "" ]; card; [ "" ]; chart teeth; [ "" ];
      examination teeth; [ "" ]; plan_lines teeth; [ "" ];
      bill_lines (plan teeth) ]

let section name =
  match name with
  | "notice" -> Some notice
  | "card" -> Some card
  | "chart" -> Some (chart bloop)
  | "exam" -> Some (examination bloop)
  | "plan" -> Some (plan_lines bloop)
  | "bill" -> Some (bill_lines (plan bloop))
  | _ -> None
