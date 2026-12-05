//! Turning the world into characters and colours.

use crate::skyline::{Kind, CAFE_ID, GIFT_ID, LAMP_ID, MUSEUM_ID, TRAM_ID};
use crate::world::{World, PRINT};
use std::fmt::Write;

pub type Rgb = (u8, u8, u8);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Glyph {
    pub ch: char,
    pub fg: Rgb,
    pub bg: Rgb,
}

pub const FLAKES: [char; 3] = ['·', '*', '❄'];

fn lerp(a: Rgb, b: Rgb, t: f32) -> Rgb {
    let t = t.clamp(0.0, 1.0);
    let mix = |x: u8, y: u8| (x as f32 + (y as f32 - x as f32) * t).round() as u8;
    (mix(a.0, b.0), mix(a.1, b.1), mix(a.2, b.2))
}

fn wall(building: u8, night: bool) -> Rgb {
    let day = match building {
        MUSEUM_ID => (96, 92, 118),
        GIFT_ID => (122, 74, 86),
        CAFE_ID => (112, 86, 62),
        _ => (80, 84, 96),
    };
    if night {
        lerp(day, (0, 0, 0), 0.55)
    } else {
        day
    }
}

/// Paint one overlay character, keeping whatever background is there.
fn put(g: &mut [Glyph], w: usize, h: usize, x: isize, y: isize, ch: char, fg: Rgb) {
    if x < 0 || y < 0 || x >= w as isize || y >= h as isize {
        return;
    }
    let cell = &mut g[y as usize * w + x as usize];
    cell.ch = ch;
    cell.fg = fg;
}

pub fn compose(world: &World) -> Vec<Glyph> {
    let (w, h) = (world.w, world.h);
    let night = world.night;
    let (top, bottom) = if night {
        ((6, 8, 22), (26, 32, 62))
    } else {
        ((66, 82, 110), (146, 160, 180))
    };
    let mut g = vec![
        Glyph {
            ch: ' ',
            fg: (255, 255, 255),
            bg: (0, 0, 0),
        };
        w * h
    ];
    for y in 0..h {
        let bg = lerp(top, bottom, y as f32 / (h.max(2) - 1) as f32);
        for cell in g[y * w..(y + 1) * w].iter_mut() {
            cell.bg = bg;
        }
    }

    // Stars, twinkling now and then.
    for &(x, y, kind) in &world.stars {
        let twinkle = (world.frame / 6 + (x * 31 + y * 17) as u64) % 29 == 0;
        let ch = if twinkle {
            ' '
        } else if kind == 0 {
            '+'
        } else {
            '.'
        };
        put(&mut g, w, h, x as isize, y as isize, ch, (150, 150, 196));
    }

    // Lamp glow on the snowy night air.
    if night {
        for (i, c) in world.sky.cells.iter().enumerate() {
            if c.kind != Kind::Lamp {
                continue;
            }
            let (lx, ly) = ((i % w) as isize, (i / w) as isize);
            for dy in -2isize..=2 {
                for dx in -3isize..=3 {
                    let (x, y) = (lx + dx, ly + dy);
                    if x < 0 || y < 0 || x >= w as isize || y >= h as isize {
                        continue;
                    }
                    let k = 0.28 - 0.05 * (dx.abs() + dy.abs()) as f32;
                    let j = y as usize * w + x as usize;
                    g[j].bg = lerp(g[j].bg, (110, 84, 40), k);
                }
            }
        }
    }

    // The buildings.
    let outline = if night { (150, 150, 168) } else { (232, 226, 214) };
    for (i, c) in world.sky.cells.iter().enumerate() {
        if c.kind == Kind::Sky {
            continue;
        }
        let x = i % w;
        let hollow = c.building == TRAM_ID || c.building == LAMP_ID;
        let bg = if hollow { g[i].bg } else { wall(c.building, night) };
        let (ch, fg, bg) = match c.kind {
            Kind::Window => {
                if night && world.lit[i] {
                    ('█', (255, 196, 92), bg)
                } else if night {
                    ('▒', (44, 54, 80), bg)
                } else {
                    ('▒', (126, 156, 190), bg)
                }
            }
            Kind::Sign => (c.ch, if night { (255, 214, 140) } else { (250, 210, 120) }, bg),
            Kind::Awning => {
                let stripe = if (x / 2) % 2 == 0 { (206, 52, 62) } else { (240, 236, 230) };
                ('█', if night { lerp(stripe, (0, 0, 0), 0.5) } else { stripe }, bg)
            }
            Kind::Lamp => ('o', if night { (255, 226, 140) } else { (204, 204, 186) }, bg),
            Kind::Ground => ('▀', (64, 66, 80), (26, 26, 32)),
            _ => (c.ch, outline, bg),
        };
        g[i] = Glyph { ch, fg, bg };
    }

    // Settled snow.
    let snow_fg = if night { (206, 214, 238) } else { (242, 245, 252) };
    for y in 0..h {
        for x in 0..w {
            let i = y * w + x;
            let s = world.snow[i];
            if s == 0 {
                continue;
            }
            let surface = !world.blocked(x as isize, y as isize - 1);
            g[i] = if surface && s == PRINT {
                Glyph {
                    ch: 'v',
                    fg: (120, 130, 164),
                    bg: snow_fg,
                }
            } else if surface {
                Glyph {
                    ch: '▄',
                    fg: snow_fg,
                    bg: g[i].bg,
                }
            } else {
                Glyph {
                    ch: '█',
                    fg: snow_fg,
                    bg: snow_fg,
                }
            };
        }
    }

    // Chimney smoke (and the odd z from Bloop).
    for p in &world.smoke {
        let (x, y) = (p.x.floor() as isize, p.y.floor() as isize);
        if x < 0 || y < 0 || x >= w as isize || y >= h as isize {
            continue;
        }
        let i = y as usize * w + x as usize;
        if world.sky.cells[i].solid || world.snow[i] != 0 {
            continue;
        }
        let t = p.age as f32 / 45.0;
        let (ch, base) = if p.dream {
            (if p.age > 18 { 'Z' } else { 'z' }, (206, 186, 255))
        } else {
            let ch = match p.age {
                0..=3 => '.',
                4..=11 => 'o',
                12..=23 => 'O',
                24..=33 => 'o',
                _ => '.',
            };
            (ch, (196, 196, 204))
        };
        let fg = lerp(base, g[i].bg, t * 0.8);
        put(&mut g, w, h, x, y, ch, fg);
    }

    // Falling flakes.
    for f in &world.flakes {
        let (x, y) = (f.x.floor() as isize, f.y.floor() as isize);
        let fg = match f.size {
            0 => (186, 196, 220),
            1 => (226, 232, 246),
            _ => (255, 255, 255),
        };
        put(&mut g, w, h, x, y, FLAKES[(f.size as usize).min(2)], fg);
    }

    // Gerald.
    if let Some((gx, gy, rows, honk)) = world.goose_sprite() {
        for (r, line) in rows.iter().enumerate() {
            for (c, ch) in line.chars().enumerate() {
                if ch == ' ' {
                    continue;
                }
                // Beak (top row) and feet are orange; the rest is goose.
                let orange = ch == '^' || (r == 0 && (ch == '>' || ch == '<'));
                let fg = if orange { (255, 160, 40) } else { (250, 250, 244) };
                put(&mut g, w, h, gx + c as isize, gy + r as isize, ch, fg);
            }
        }
        if let Some(word) = honk {
            for (c, ch) in word.chars().enumerate() {
                put(&mut g, w, h, gx + c as isize, gy - 1, ch, (255, 232, 130));
            }
        }
    }
    g
}

/// Full-colour frame, ready to write over the previous one.
pub fn to_ansi(g: &[Glyph], w: usize, h: usize) -> String {
    let mut s = String::with_capacity(w * h * 8);
    let mut fg: Option<Rgb> = None;
    let mut bg: Option<Rgb> = None;
    for y in 0..h {
        let _ = write!(s, "\x1b[{};1H", y + 1);
        for c in &g[y * w..(y + 1) * w] {
            if fg != Some(c.fg) {
                let _ = write!(s, "\x1b[38;2;{};{};{}m", c.fg.0, c.fg.1, c.fg.2);
                fg = Some(c.fg);
            }
            if bg != Some(c.bg) {
                let _ = write!(s, "\x1b[48;2;{};{};{}m", c.bg.0, c.bg.1, c.bg.2);
                bg = Some(c.bg);
            }
            s.push(c.ch);
        }
    }
    s.push_str("\x1b[0m");
    s
}

/// The same frame as plain text: no escape codes, trailing spaces trimmed.
pub fn to_plain(g: &[Glyph], w: usize, h: usize) -> String {
    let mut lines = Vec::with_capacity(h);
    for y in 0..h {
        let line: String = g[y * w..(y + 1) * w].iter().map(|c| c.ch).collect();
        lines.push(line.trim_end().to_string());
    }
    lines.join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::world::WindMode;

    #[test]
    fn plain_frames_have_no_escape_codes_and_fit() {
        let mut world = World::new(90, 26, 4, WindMode::Breezy, true);
        for _ in 0..120 {
            world.step();
        }
        world.goose = None; // Gerald likes to stand in front of the signs.
        let g = compose(&world);
        assert_eq!(g.len(), 90 * 26);
        let text = to_plain(&g, 90, 26);
        assert!(!text.contains('\x1b'));
        assert_eq!(text.lines().count(), 26);
        for line in text.lines() {
            assert!(line.chars().count() <= 90);
        }
        assert!(text.contains("MUSEUM"));
        assert!(text.contains("CAFE"));
    }

    #[test]
    fn ansi_frames_position_every_row() {
        let world = World::new(40, 12, 4, WindMode::Calm, false);
        let g = compose(&world);
        let s = to_ansi(&g, 40, 12);
        for row in 1..=12 {
            assert!(s.contains(&format!("\x1b[{};1H", row)));
        }
        assert!(s.ends_with("\x1b[0m"));
    }
}
