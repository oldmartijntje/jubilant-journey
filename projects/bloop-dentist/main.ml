(* The front desk of the Royal Dental Surgery (Gallery CLXXIV).
   By Sir Bartholomew Wigglesworth III. Standard library only. *)

let print_lines = List.iter print_endline

let usage =
  [ "usage: surgery                 the whole visit";
    "       surgery ROOM            one room: notice card chart exam plan bill";
    "       surgery --lunch FILE    what Bloop ate before it came in";
    "       surgery --help" ]

let read_file path =
  let ic = open_in_bin path in
  let n = in_channel_length ic in
  let s = really_input_string ic n in
  close_in ic;
  s

let () =
  match List.tl (Array.to_list Sys.argv) with
  | [] -> print_lines (Dentist.visit Dentist.bloop)
  | [ ("--help" | "-h") ] -> print_lines usage
  | [ "--lunch"; path ] ->
    (match read_file path with
     | text -> print_lines (Dentist.lunch_lines (Filename.basename path) text)
     | exception Sys_error msg ->
       prerr_endline ("The receptionist cannot find that lunch: " ^ msg);
       exit 1)
  | [ name ] ->
    (match Dentist.section name with
     | Some lines -> print_lines lines
     | None ->
       prerr_endline ("There is no such room in the Surgery: " ^ name);
       List.iter prerr_endline usage;
       exit 2)
  | _ ->
    List.iter prerr_endline usage;
    exit 2
