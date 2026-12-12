//! The Moth Driving Test.
//!
//! Three moths sit their practical test at the Porch test centre. Each one
//! drives six manoeuvres, each manoeuvre is marked by the examiner, and the
//! marks decide the result, the way a real driving test does it: up to
//! fifteen minor faults is a pass, one serious or dangerous fault is a fail.
//!
//! Standard library only. Written without a compiler in the room, so it is
//! kept short and plain, and the cloud reads it before anyone runs it.

/// How bad a fault is. The order matters: Minor < Serious < Dangerous.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Severity {
    Minor,
    Serious,
    Dangerous,
}

impl Severity {
    pub fn label(self) -> &'static str {
        match self {
            Severity::Minor => "minor",
            Severity::Serious => "SERIOUS",
            Severity::Dangerous => "DANGEROUS",
        }
    }
}

/// One mark on the examiner's clipboard.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Fault {
    pub severity: Severity,
    pub note: &'static str,
}

fn minor(note: &'static str) -> Fault {
    Fault { severity: Severity::Minor, note }
}

fn serious(note: &'static str) -> Fault {
    Fault { severity: Severity::Serious, note }
}

fn dangerous(note: &'static str) -> Fault {
    Fault { severity: Severity::Dangerous, note }
}

/// The six parts of the test, with what the candidate actually did.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Manoeuvre {
    /// Number plates read by moonlight, out of three.
    Eyesight { plates_read: u8 },
    /// Questions from the Highway Code for Moths answered right, out of five.
    Theory { correct: u8 },
    /// Parallel parking on a lampshade.
    LampshadeParking { shuffles: u8, touched_bulb: bool },
    /// The lamp on Garden Path. It is not a roundabout.
    GardenPathLamp { laps: u8 },
    /// The emergency stop: a goose steps out.
    EmergencyStop { wingbeats: u32 },
    /// The porch light, at the end of the route.
    PorchLight { glances: u8, flew_toward: bool },
}

/// Marks one manoeuvre. Every rule of the test lives in this one function.
pub fn assess(m: Manoeuvre) -> Vec<Fault> {
    let mut faults = Vec::new();
    match m {
        Manoeuvre::Eyesight { plates_read } => {
            if plates_read < 2 {
                faults.push(serious("could not read a number plate by moonlight"));
            } else if plates_read == 2 {
                faults.push(minor("squinted at the third number plate"));
            }
        }
        Manoeuvre::Theory { correct } => {
            for _ in correct..5 {
                faults.push(minor("one wrong answer in the theory"));
            }
            if correct < 3 {
                faults.push(serious("does not know the Highway Code for Moths"));
            }
        }
        Manoeuvre::LampshadeParking { shuffles, touched_bulb } => {
            if shuffles > 5 {
                faults.push(serious("took more shuffles than a lampshade has sides"));
            } else {
                for _ in 2..shuffles {
                    faults.push(minor("one shuffle too many on the lampshade"));
                }
            }
            if touched_bulb {
                faults.push(dangerous("touched the bulb (it is hot, that is the point of it)"));
            }
        }
        Manoeuvre::GardenPathLamp { laps } => match laps {
            0 => {}
            1 => faults.push(minor("did one lap of a lamp and signalled it as a roundabout")),
            2..=6 => faults.push(serious("went round and round a lamp")),
            _ => faults.push(dangerous("entered a stable orbit around a lamp")),
        },
        Manoeuvre::EmergencyStop { wingbeats } => match wingbeats {
            0..=3 => {}
            4..=6 => faults.push(minor("emergency stop a little slow")),
            7..=12 => faults.push(serious("emergency stop far too slow")),
            _ => faults.push(dangerous("did not stop before reaching the goose")),
        },
        Manoeuvre::PorchLight { glances, flew_toward } => {
            for _ in 3..glances {
                faults.push(minor("looked at the porch light again"));
            }
            if flew_toward {
                faults.push(dangerous("flew toward the porch light"));
            }
        }
    }
    faults
}

/// The worst fault in a list, if there is one.
pub fn worst(faults: &[Fault]) -> Option<Severity> {
    faults.iter().map(|f| f.severity).max()
}

/// The examiner's sums.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Verdict {
    pub minors: usize,
    pub serious: usize,
    pub dangerous: usize,
    pub passed: bool,
}

pub const MAX_MINORS: usize = 15;

pub fn verdict(faults: &[Fault]) -> Verdict {
    let count = |s: Severity| faults.iter().filter(|f| f.severity == s).count();
    let minors = count(Severity::Minor);
    let serious = count(Severity::Serious);
    let dangerous = count(Severity::Dangerous);
    Verdict {
        minors,
        serious,
        dangerous,
        passed: minors <= MAX_MINORS && serious == 0 && dangerous == 0,
    }
}

/// A moth who has booked a test.
#[derive(Debug, Clone, Copy)]
pub struct Candidate {
    pub name: &'static str,
    pub drive: [Manoeuvre; 6],
    pub remark: &'static str,
}

pub fn candidates() -> [Candidate; 3] {
    [
        Candidate {
            name: "Dusty",
            drive: [
                Manoeuvre::Eyesight { plates_read: 3 },
                Manoeuvre::Theory { correct: 5 },
                Manoeuvre::LampshadeParking { shuffles: 3, touched_bulb: false },
                Manoeuvre::GardenPathLamp { laps: 0 },
                Manoeuvre::EmergencyStop { wingbeats: 3 },
                Manoeuvre::PorchLight { glances: 4, flew_toward: false },
            ],
            remark: "Sensible. Checked her mirrors, which are two dewdrops. \
                     Looked at the porch light once more than strictly necessary, and then drove on, \
                     which is the whole test really.",
        },
        Candidate {
            name: "Flutter",
            drive: [
                Manoeuvre::Eyesight { plates_read: 3 },
                Manoeuvre::Theory { correct: 4 },
                Manoeuvre::LampshadeParking { shuffles: 2, touched_bulb: false },
                Manoeuvre::GardenPathLamp { laps: 1 },
                Manoeuvre::EmergencyStop { wingbeats: 5 },
                Manoeuvre::PorchLight { glances: 9, flew_toward: true },
            ],
            remark: "Lovely parking. Then the porch light came into view and the candidate said \
                     \"oh, it's so BRIGHT\" and went straight for it, with the examiner still on board. \
                     Rebook in a fortnight. Bring sunglasses.",
        },
        Candidate {
            name: "Sir Bartholomew Wigglesworth III",
            drive: [
                Manoeuvre::Eyesight { plates_read: 3 },
                Manoeuvre::Theory { correct: 5 },
                Manoeuvre::LampshadeParking { shuffles: 0, touched_bulb: false },
                Manoeuvre::GardenPathLamp { laps: 0 },
                Manoeuvre::EmergencyStop { wingbeats: 2 },
                Manoeuvre::PorchLight { glances: 0, flew_toward: false },
            ],
            remark: "A clean sheet, the first since records began. Parked on the lampshade in one \
                     motion and then filed a form about it. Has asked for the pass certificate in \
                     triplicate, countersigned, with a wax seal.",
        },
    ]
}

/// Finds a candidate by the start of their name, ignoring case.
pub fn find_candidate(name: &str) -> Option<Candidate> {
    let wanted = name.trim().to_lowercase();
    if wanted.is_empty() {
        return None;
    }
    candidates()
        .into_iter()
        .find(|c| c.name.to_lowercase().starts_with(&wanted))
}

fn plural(n: u32, one: &str, many: &str) -> String {
    if n == 1 {
        format!("{} {}", n, one)
    } else {
        format!("{} {}", n, many)
    }
}

/// What the examiner saw, in words.
pub fn describe(m: Manoeuvre) -> String {
    match m {
        Manoeuvre::Eyesight { plates_read } => format!(
            "Eyesight. Read three number plates by moonlight: {} of 3.",
            plates_read
        ),
        Manoeuvre::Theory { correct } => format!(
            "Theory. Five questions from the Highway Code for Moths: {} of 5 right.",
            correct
        ),
        Manoeuvre::LampshadeParking { shuffles, touched_bulb } => {
            let how = if shuffles == 0 {
                String::from("in one go")
            } else {
                plural(u32::from(shuffles), "shuffle", "shuffles")
            };
            let bulb = if touched_bulb { ", and touched the bulb" } else { "" };
            format!("Parallel parking on a lampshade: {}{}.", how, bulb)
        }
        Manoeuvre::GardenPathLamp { laps } => {
            if laps == 0 {
                String::from("The lamp on Garden Path: went straight past. (Lamps are not roundabouts.)")
            } else {
                format!(
                    "The lamp on Garden Path: went round it {}.",
                    plural(u32::from(laps), "time", "times")
                )
            }
        }
        Manoeuvre::EmergencyStop { wingbeats } => format!(
            "Emergency stop. A goose steps out from behind the flowerpot. Stopped in {}.",
            plural(wingbeats, "wingbeat", "wingbeats")
        ),
        Manoeuvre::PorchLight { glances, flew_toward } => {
            let after = if flew_toward { "then flew toward it" } else { "and drove on" };
            format!(
                "The porch light. Glanced at it {}, {}.",
                plural(u32::from(glances), "time", "times"),
                after
            )
        }
    }
}

/// Every fault a candidate earned, in route order.
pub fn examine(c: &Candidate) -> Vec<Fault> {
    c.drive.iter().flat_map(|m| assess(*m)).collect()
}

/// One candidate's marking sheet.
pub fn report(c: &Candidate) -> String {
    let mut out = String::new();
    out.push_str(&format!("CANDIDATE: {}\n", c.name));
    for (i, m) in c.drive.iter().enumerate() {
        out.push_str(&format!("  {}. {}\n", i + 1, describe(*m)));
        let faults = assess(*m);
        if faults.is_empty() {
            out.push_str("       no faults\n");
        }
        for f in &faults {
            out.push_str(&format!("       {}: {}\n", f.severity.label(), f.note));
        }
    }
    let v = verdict(&examine(c));
    let result = if v.passed { "PASS" } else { "FAIL" };
    out.push_str(&format!(
        "  RESULT: {} ({} minor, {} serious, {} dangerous)\n",
        result, v.minors, v.serious, v.dangerous
    ));
    out.push_str(&format!("  Examiner's remark: {}\n", c.remark));
    out
}

/// Read out at the start of the day, once.
pub fn briefing() -> String {
    String::from(
        "THE MOTH DRIVING TEST\n\
         Test centre: the Porch, by the third flowerpot. Night shift.\n\
         Examiner: Mrs Ottoline Dimmer, who has been flown into a porch light twice and has the badge.\n\
         Route: eyesight, theory, a lampshade, the lamp on Garden Path, an emergency stop, the porch light.\n\
         WARNING: a goose is at large near the test route. His name is Baron Gerald. \
         The emergency stop is not a drill. Do not honk back.\n",
    )
}

/// The whole night: briefing, three candidates, and the day's sums.
pub fn test_day() -> String {
    let mut out = briefing();
    let mut passes = 0;
    let all = candidates();
    for c in &all {
        out.push('\n');
        out.push_str(&report(c));
        if verdict(&examine(c)).passed {
            passes += 1;
        }
    }
    out.push_str(&format!(
        "\nEnd of the night. {} of {} candidates passed.\n",
        passes,
        all.len()
    ));
    out.push_str(
        "Bloop was not examined. It ate the semicolons out of the examiner's copy of the \
         Highway Code (try --code --bloop) and is not a moth.\n",
    );
    out
}

pub const HIGHWAY_CODE: [&str; 8] = [
    "Lamps are not roundabouts; go straight past.",
    "The porch light is not the moon; the moon is the moon.",
    "Lampshades are for parking, not for living in; leave a wing's width each side.",
    "Give way to cardigans; they may have moths in them already.",
    "Do not eat the cardigans; they belong to someone.",
    "A goose has right of way at all times; a goose takes it anyway.",
    "Signal with your antennae before turning; one antenna for left, the other for right.",
    "Learners wear their L-plate on the back of the thorax; it must be visible by moonlight.",
];

/// The Highway Code for Moths. If Bloop has been at it, the semicolons are gone.
pub fn highway_code(bloop_ate_it: bool) -> String {
    let mut out = String::from("THE HIGHWAY CODE FOR MOTHS\n");
    for (i, rule) in HIGHWAY_CODE.iter().enumerate() {
        out.push_str(&format!("  Rule {}. {}\n", i + 1, rule));
    }
    if bloop_ate_it {
        out = out.replace(';', "");
        out.push_str("  (This copy has been eaten slightly. Signed, Bloop, who is full.)\n");
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn named(name: &str) -> Candidate {
        find_candidate(name).expect("candidate should exist")
    }

    #[test]
    fn dusty_passes_with_two_minors() {
        let v = verdict(&examine(&named("dusty")));
        assert!(v.passed);
        assert_eq!(v.minors, 2);
        assert_eq!(v.serious + v.dangerous, 0);
    }

    #[test]
    fn flutter_fails_for_the_porch_light() {
        let faults = examine(&named("Flutter"));
        assert!(!verdict(&faults).passed);
        assert_eq!(worst(&faults), Some(Severity::Dangerous));
        assert!(faults.iter().any(|f| f.note.contains("porch light") && f.severity == Severity::Dangerous));
    }

    #[test]
    fn sir_bartholomew_has_a_clean_sheet() {
        let c = named("sir");
        assert_eq!(c.name, "Sir Bartholomew Wigglesworth III");
        assert!(examine(&c).is_empty());
        assert!(report(&c).contains("RESULT: PASS (0 minor"));
    }

    #[test]
    fn unknown_or_empty_names_find_nobody() {
        assert!(find_candidate("Baron Gerald").is_none());
        assert!(find_candidate("  ").is_none());
    }

    #[test]
    fn fifteen_minors_pass_and_sixteen_fail() {
        let fifteen = vec![minor("x"); 15];
        let sixteen = vec![minor("x"); 16];
        assert!(verdict(&fifteen).passed);
        assert!(!verdict(&sixteen).passed);
    }

    #[test]
    fn one_serious_fault_is_enough_to_fail() {
        assert!(!verdict(&[serious("x")]).passed);
        assert!(verdict(&[]).passed);
    }

    #[test]
    fn lamps_are_not_roundabouts() {
        assert!(assess(Manoeuvre::GardenPathLamp { laps: 0 }).is_empty());
        assert_eq!(worst(&assess(Manoeuvre::GardenPathLamp { laps: 1 })), Some(Severity::Minor));
        assert_eq!(worst(&assess(Manoeuvre::GardenPathLamp { laps: 3 })), Some(Severity::Serious));
        assert_eq!(worst(&assess(Manoeuvre::GardenPathLamp { laps: 200 })), Some(Severity::Dangerous));
    }

    #[test]
    fn touching_the_bulb_is_dangerous() {
        let faults = assess(Manoeuvre::LampshadeParking { shuffles: 0, touched_bulb: true });
        assert_eq!(worst(&faults), Some(Severity::Dangerous));
    }

    #[test]
    fn slower_stops_are_never_marked_kinder() {
        let mut last: Option<Severity> = None;
        for beats in 0..40 {
            let now = worst(&assess(Manoeuvre::EmergencyStop { wingbeats: beats }));
            assert!(now >= last, "stopping in {} wingbeats was marked kinder", beats);
            last = now;
        }
        assert_eq!(last, Some(Severity::Dangerous));
    }

    #[test]
    fn theory_marks_each_wrong_answer() {
        assert_eq!(assess(Manoeuvre::Theory { correct: 5 }).len(), 0);
        assert_eq!(assess(Manoeuvre::Theory { correct: 3 }).len(), 2);
        let none_right = assess(Manoeuvre::Theory { correct: 0 });
        assert_eq!(worst(&none_right), Some(Severity::Serious));
    }

    #[test]
    fn baron_gerald_is_named_once_as_a_warning() {
        let day = test_day();
        assert_eq!(day.matches("Baron Gerald").count(), 1);
        assert!(briefing().contains("WARNING"));
        assert!(briefing().contains("Baron Gerald"));
    }

    #[test]
    fn the_night_adds_up() {
        let day = test_day();
        assert!(day.contains("2 of 3 candidates passed"));
        assert_eq!(day.matches("CANDIDATE: ").count(), 3);
    }

    #[test]
    fn bloop_eats_every_semicolon_in_the_code() {
        let code = highway_code(false);
        let eaten = highway_code(true);
        assert_eq!(code.matches(';').count(), HIGHWAY_CODE.len());
        assert!(!eaten.contains(';'));
        assert!(eaten.contains("Lamps are not roundabouts go straight past."));
    }

    #[test]
    fn plurals_are_polite() {
        assert_eq!(plural(1, "wingbeat", "wingbeats"), "1 wingbeat");
        assert_eq!(plural(2, "wingbeat", "wingbeats"), "2 wingbeats");
        assert!(describe(Manoeuvre::LampshadeParking { shuffles: 0, touched_bulb: false }).contains("in one go"));
    }
}
