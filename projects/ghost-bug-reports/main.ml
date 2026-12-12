(* The front door of the museum issue tracker (Gallery CLXXXIII).
   By Flutter. Standard library only. *)

let print_lines = List.iter print_endline

let usage = [
  "usage: ghost                 every report, softly";
  "       ghost list            one line each";
  "       ghost N               report number N";
  "       ghost --slowly        every report, with a pause between them";
  "       ghost --whisper TEXT  say TEXT, but quietly";
]

(* the same words as the plain tracker, only unhurried: a short pause
   after each blank line, and nothing else changes *)
let slowly lines =
  List.iter
    (fun l ->
       print_endline l;
       flush stdout;
       if l = "" then ignore (Sys.command "sleep 0.3"))
    lines

let () =
  match List.tl (Array.to_list Sys.argv) with
  | [] -> print_lines (Ghost.tracker Ghost.reports)
  | [ ("--help" | "-h") ] -> print_lines usage
  | [ "list" ] -> print_lines (Ghost.index Ghost.reports)
  | [ "--slowly" ] -> slowly (Ghost.tracker Ghost.reports)
  | [ "--whisper"; text ] -> print_endline (Ghost.whisper text)
  | [ arg ] ->
    (match int_of_string_opt arg with
     | Some n ->
       (match Ghost.find n with
        | Some r -> print_lines (Ghost.one r)
        | None ->
          prerr_endline (Printf.sprintf "there is no report #%d. sorry." n);
          exit 1)
     | None ->
       List.iter prerr_endline usage;
       exit 2)
  | _ ->
    List.iter prerr_endline usage;
    exit 2
