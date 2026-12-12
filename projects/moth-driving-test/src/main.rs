use std::process;

use moth_driving_test::{find_candidate, highway_code, report, test_day};

const HELP: &str = "\
The Moth Driving Test (Gallery CLXXVIII)

usage:
  moth-driving-test                    the whole night: briefing, three candidates, results
  moth-driving-test --candidate NAME   one marking sheet (Dusty, Flutter, Sir...)
  moth-driving-test --code             the Highway Code for Moths
  moth-driving-test --code --bloop     the copy Bloop has been at
  moth-driving-test --help             this card
";

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let args: Vec<&str> = args.iter().map(|s| s.as_str()).collect();

    match args.as_slice() {
        [] | ["--night"] => print!("{}", test_day()),
        ["--candidate", name] => match find_candidate(name) {
            Some(c) => print!("{}", report(&c)),
            None => {
                eprintln!("No candidate called {:?} is booked tonight. Try Dusty, Flutter or Sir.", name);
                process::exit(1);
            }
        },
        ["--code"] => print!("{}", highway_code(false)),
        ["--code", "--bloop"] | ["--bloop", "--code"] => print!("{}", highway_code(true)),
        ["--help"] | ["-h"] => print!("{}", HELP),
        _ => {
            eprint!("{}", HELP);
            process::exit(2);
        }
    }
}
