//! Just enough terminal plumbing, with no crates: `stty` does the raw-mode
//! work, ANSI codes do the rest, and everything is put back on the way out
//! (even if something panics).

use std::io::Write;
use std::process::{Command, Stdio};

/// Run `stty` against our own terminal (it acts on its stdin).
fn stty(args: &[&str]) -> Option<String> {
    let out = Command::new("stty")
        .args(args)
        .stdin(Stdio::inherit())
        .stderr(Stdio::null())
        .output()
        .ok()?;
    if out.status.success() {
        Some(String::from_utf8_lossy(&out.stdout).trim().to_string())
    } else {
        None
    }
}

/// Terminal size as (columns, rows). Asks `stty size`, then $COLUMNS and
/// $LINES, then shrugs and says 80x24.
pub fn size() -> (usize, usize) {
    if let Some(s) = stty(&["size"]) {
        let mut it = s.split_whitespace();
        if let (Some(r), Some(c)) = (it.next(), it.next()) {
            if let (Ok(r), Ok(c)) = (r.parse::<usize>(), c.parse::<usize>()) {
                if r > 0 && c > 0 {
                    return (c, r);
                }
            }
        }
    }
    let env = |k: &str| {
        std::env::var(k)
            .ok()
            .and_then(|v| v.parse::<usize>().ok())
            .filter(|&n| n > 0)
    };
    match (env("COLUMNS"), env("LINES")) {
        (Some(c), Some(r)) => (c, r),
        _ => (80, 24),
    }
}

fn restore(saved: &Option<String>) {
    let mut out = std::io::stdout();
    let _ = out.write_all(b"\x1b[0m\x1b[2J\x1b[?25h\x1b[?1049l");
    let _ = out.flush();
    if let Some(s) = saved {
        let _ = stty(&[s.as_str()]);
    }
}

/// While one of these is alive the terminal is on the alternate screen,
/// the cursor is hidden and keys arrive one at a time without echo.
/// Dropping it puts everything back.
pub struct Term {
    saved: Option<String>,
}

impl Term {
    pub fn enter() -> Term {
        let saved = stty(&["-g"]).filter(|s| !s.is_empty());
        if saved.is_some() {
            // -isig: Ctrl+C arrives as a byte (3) so we can tidy up first.
            let _ = stty(&["-icanon", "-echo", "-isig", "min", "0", "time", "0"]);
        }
        let for_hook = saved.clone();
        let previous = std::panic::take_hook();
        std::panic::set_hook(Box::new(move |info| {
            restore(&for_hook);
            previous(info);
        }));
        let mut out = std::io::stdout();
        let _ = out.write_all(b"\x1b[?1049h\x1b[?25l\x1b[2J");
        let _ = out.flush();
        Term { saved }
    }

    /// True when we have a real terminal to read keys from.
    pub fn interactive(&self) -> bool {
        self.saved.is_some()
    }
}

impl Drop for Term {
    fn drop(&mut self) {
        restore(&self.saved);
    }
}
