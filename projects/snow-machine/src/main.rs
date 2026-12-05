//! The Museum Snow Machine. Run it, watch it snow, press q.

use snow_machine::render;
use snow_machine::term::{self, Term};
use snow_machine::world::{WindMode, World};
use std::io::{Read, Write};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const USAGE: &str = "\
The Museum Snow Machine: snowfall over the rooftops of the
Sandbox Museum of Questionable Software.

usage: snow-machine [flags]

  --seed N          the same seed makes the same snowstorm
  --wind MODE       calm | breezy | blizzard   (default: breezy)
  --night           night mode: stars, lamps and lit windows
  --frames N        render N frames, then stop
  --snapshot N      run N steps quietly, print one plain-text frame, exit
  --size WxH        pretend the terminal is W columns by H rows
  --fps N           frames per second (default 15)
  -h, --help        this

Press q, Esc or Ctrl+C to stop.
";

struct Opts {
    seed: u64,
    wind: WindMode,
    night: bool,
    frames: Option<u64>,
    snapshot: Option<u64>,
    size: Option<(usize, usize)>,
    fps: u64,
}

fn number(value: Option<String>, flag: &str) -> Result<u64, String> {
    let v = value.ok_or_else(|| format!("{} needs a number", flag))?;
    v.parse::<u64>()
        .map_err(|_| format!("{} needs a number, not '{}'", flag, v))
}

fn parse_size(value: Option<String>) -> Result<(usize, usize), String> {
    let v = value.ok_or_else(|| "--size needs WxH, like 100x30".to_string())?;
    let bad = || format!("--size needs WxH, like 100x30, not '{}'", v);
    let (a, b) = v
        .split_once(|c: char| c == 'x' || c == 'X')
        .ok_or_else(|| bad())?;
    let w = a.trim().parse::<usize>().map_err(|_| bad())?;
    let h = b.trim().parse::<usize>().map_err(|_| bad())?;
    if w == 0 || h == 0 {
        return Err(bad());
    }
    Ok((w, h))
}

fn parse_args() -> Result<Opts, String> {
    let seed = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(2026);
    let mut o = Opts {
        seed,
        wind: WindMode::Breezy,
        night: false,
        frames: None,
        snapshot: None,
        size: None,
        fps: 15,
    };
    let mut args = std::env::args().skip(1);
    while let Some(a) = args.next() {
        match a.as_str() {
            "--seed" => o.seed = number(args.next(), "--seed")?,
            "--wind" => {
                let v = args
                    .next()
                    .ok_or_else(|| "--wind needs calm, breezy or blizzard".to_string())?;
                o.wind = WindMode::parse(&v)
                    .ok_or_else(|| format!("--wind is calm, breezy or blizzard, not '{}'", v))?;
            }
            "--night" => o.night = true,
            "--frames" => o.frames = Some(number(args.next(), "--frames")?),
            "--snapshot" => o.snapshot = Some(number(args.next(), "--snapshot")?),
            "--size" => o.size = Some(parse_size(args.next())?),
            "--fps" => o.fps = number(args.next(), "--fps")?.clamp(1, 60),
            "-h" | "--help" => {
                print!("{}", USAGE);
                std::process::exit(0);
            }
            other => return Err(format!("I don't know the flag '{}'", other)),
        }
    }
    Ok(o)
}

fn main() {
    let opts = match parse_args() {
        Ok(o) => o,
        Err(e) => {
            eprintln!("snow-machine: {}\n\n{}", e, USAGE);
            std::process::exit(2);
        }
    };
    match opts.snapshot {
        Some(steps) => snapshot(&opts, steps),
        None => run(&opts),
    }
}

/// Run quietly for a while, then print one frame as plain text.
fn snapshot(opts: &Opts, steps: u64) {
    let (w, h) = opts.size.unwrap_or_else(term::size);
    let mut world = World::new(w, h, opts.seed, opts.wind, opts.night);
    for _ in 0..steps {
        world.step();
    }
    let g = render::compose(&world);
    println!("{}", render::to_plain(&g, world.w, world.h));
}

fn run(opts: &Opts) {
    let guard = Term::enter();
    let mut size = opts.size.unwrap_or_else(term::size);
    let mut world = World::new(size.0, size.1, opts.seed, opts.wind, opts.night);
    let frame_time = Duration::from_millis(1000 / opts.fps);
    let mut stdin = std::io::stdin();
    let mut keys = [0u8; 64];
    let mut out = std::io::stdout().lock();
    let mut shown: u64 = 0;
    loop {
        if let Some(n) = opts.frames {
            if shown >= n {
                break;
            }
        }
        if guard.interactive() {
            if let Ok(n) = stdin.read(&mut keys) {
                // q, Q, Ctrl+C (3) or Esc (27).
                if keys[..n].iter().any(|&k| matches!(k, b'q' | b'Q' | 3 | 27)) {
                    break;
                }
            }
        }
        // Somebody resized the window: rebuild the street to fit.
        if opts.size.is_none() && shown % 20 == 19 {
            let now = term::size();
            if now != size {
                size = now;
                world = World::new(size.0, size.1, opts.seed.wrapping_add(shown), opts.wind, opts.night);
                let _ = out.write_all(b"\x1b[0m\x1b[2J");
            }
        }
        let started = Instant::now();
        world.step();
        let frame = render::to_ansi(&render::compose(&world), world.w, world.h);
        if out.write_all(frame.as_bytes()).is_err() || out.flush().is_err() {
            break;
        }
        shown += 1;
        let spent = started.elapsed();
        if spent < frame_time {
            std::thread::sleep(frame_time - spent);
        }
    }
    drop(out);
    drop(guard);
}
