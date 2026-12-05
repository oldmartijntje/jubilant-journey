//! The museum rooftops, laid out to fit whatever terminal we are given.
//!
//! Every building is a little piece of ASCII art. Solid buildings are
//! filled between the first and last character of each row, so snow
//! cannot fall inside the walls. Hollow ones (the tram shelter, the
//! lamps) are solid only where there is ink, so snow can blow in under
//! the shelter roof and settle on the bench.

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind {
    Sky,
    Outline,
    Window,
    Sign,
    Awning,
    Lamp,
    Ground,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Cell {
    pub ch: char,
    pub solid: bool,
    pub kind: Kind,
    pub building: u8,
}

impl Cell {
    pub const SKY: Cell = Cell {
        ch: ' ',
        solid: false,
        kind: Kind::Sky,
        building: 0,
    };
}

pub const GROUND_ID: u8 = 0;
pub const MUSEUM_ID: u8 = 1;
pub const GIFT_ID: u8 = 2;
pub const CAFE_ID: u8 = 3;
pub const TRAM_ID: u8 = 4;
pub const LAMP_ID: u8 = 5;

pub struct Template {
    pub name: &'static str,
    pub id: u8,
    pub art: &'static [&'static str],
    pub hollow: bool,
    /// Column (within the art) whose top puffs smoke.
    pub chimney: Option<usize>,
    /// Lower numbers are kept longer when the terminal is narrow.
    pub keep: u8,
}

impl Template {
    pub fn width(&self) -> usize {
        self.art
            .iter()
            .map(|l| l.trim_end().chars().count())
            .max()
            .unwrap_or(0)
    }

    pub fn height(&self) -> usize {
        self.art.len()
    }
}

pub const MUSEUM: Template = Template {
    name: "museum",
    id: MUSEUM_ID,
    hollow: false,
    chimney: None,
    keep: 0,
    art: &[
        r"       _|_",
        r"    .-'   '-.",
        r"  .'         '.",
        r" /_____________\",
        r" |   MUSEUM    |",
        r"_|_____________|_",
        r"| W   W | W   W |",
        r"| W   W | W   W |",
    ],
};

pub const GIFT: Template = Template {
    name: "gift shop",
    id: GIFT_ID,
    hollow: false,
    chimney: None,
    keep: 2,
    art: &[
        r"  ____________",
        r"  |GIFT  SHOP|",
        r"  | W  W  W  |",
        r" /~~~~~~~~~~~~\",
        r"/~~~~~~~~~~~~~~\",
        r"  |  ||  W   |",
        r"  |  ||      |",
    ],
};

pub const CAFE: Template = Template {
    name: "cafe",
    id: CAFE_ID,
    hollow: false,
    chimney: Some(8),
    keep: 1,
    art: &[
        r"        _",
        r"       | |",
        r"   ____| |____",
        r"  /           \",
        r" /_____________\",
        r"  | CAFE   W  |",
        r"  |  W  __    |",
        r"  |    |  |   |",
    ],
};

pub const TRAM: Template = Template {
    name: "tram shelter",
    id: TRAM_ID,
    hollow: true,
    chimney: None,
    keep: 3,
    art: &[
        r" ___________",
        r"|___TRAM____|",
        r" |         |",
        r" |  [___]  |",
        r" |  |   |  |",
    ],
};

pub const LAMP: Template = Template {
    name: "lamp",
    id: LAMP_ID,
    hollow: true,
    chimney: None,
    keep: 9,
    art: &[r"(*)", r" |", r" |", r" |"],
};

/// Left-to-right street order.
pub const STREET: [&Template; 4] = [&GIFT, &MUSEUM, &CAFE, &TRAM];

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Placed {
    pub name: &'static str,
    pub x: usize,
    pub top: usize,
    pub width: usize,
}

pub struct Skyline {
    pub w: usize,
    pub h: usize,
    pub cells: Vec<Cell>,
    /// Where the café chimney puffs from, if the café made it onto the street.
    pub chimney: Option<(usize, usize)>,
    pub placed: Vec<Placed>,
}

impl Skyline {
    /// Just sky and a ground row. Handy for tests and very small terminals.
    pub fn blank(w: usize, h: usize) -> Skyline {
        let mut cells = vec![Cell::SKY; w * h];
        if h > 0 {
            for c in cells[(h - 1) * w..].iter_mut() {
                *c = Cell {
                    ch: '▀',
                    solid: true,
                    kind: Kind::Ground,
                    building: GROUND_ID,
                };
            }
        }
        Skyline {
            w,
            h,
            cells,
            chimney: None,
            placed: Vec::new(),
        }
    }

    pub fn cell(&self, x: usize, y: usize) -> Cell {
        self.cells[y * self.w + x]
    }

    /// Make one cell solid (used by tests to build little roofs and slopes).
    pub fn set_solid(&mut self, x: usize, y: usize) {
        let i = y * self.w + x;
        self.cells[i] = Cell {
            ch: '#',
            solid: true,
            kind: Kind::Outline,
            building: MUSEUM_ID,
        };
    }

    /// Stamp a template with its left edge at `x0`, standing on the row
    /// just above the ground. Returns the top row.
    fn stamp(&mut self, t: &Template, x0: usize) -> usize {
        let top = self.h - 1 - t.height();
        for (r, line) in t.art.iter().enumerate() {
            let chars: Vec<char> = line.chars().collect();
            let first = chars.iter().position(|&c| c != ' ');
            let last = chars.iter().rposition(|&c| c != ' ');
            let (first, last) = match (first, last) {
                (Some(f), Some(l)) => (f, l),
                _ => continue,
            };
            let y = top + r;
            for (c, &ch) in chars.iter().enumerate() {
                let inside = c >= first && c <= last;
                let solid = if t.hollow { ch != ' ' } else { inside };
                let x = x0 + c;
                if !solid || x >= self.w {
                    continue;
                }
                let kind = match ch {
                    'W' => Kind::Window,
                    '~' => Kind::Awning,
                    '*' => Kind::Lamp,
                    c if c.is_ascii_uppercase() => Kind::Sign,
                    _ => Kind::Outline,
                };
                self.cells[y * self.w + x] = Cell {
                    ch,
                    solid: true,
                    kind,
                    building: t.id,
                };
            }
        }
        if let Some(col) = t.chimney {
            if top >= 1 && x0 + col < self.w {
                self.chimney = Some((x0 + col, top - 1));
            }
        }
        self.placed.push(Placed {
            name: t.name,
            x: x0,
            top,
            width: t.width(),
        });
        top
    }
}

/// Build the street for a terminal of `w` columns and `h` rows.
/// Buildings that do not fit are left out (the tram shelter goes first,
/// the museum last). Lamps go in any gap wide enough for one.
pub fn build(w: usize, h: usize) -> Skyline {
    let mut sky = Skyline::blank(w, h);
    // Keep at least two rows of sky above the tallest roof, plus the ground.
    let room = h.saturating_sub(3);
    let mut chosen: Vec<&Template> = STREET
        .iter()
        .copied()
        .filter(|t| t.height() <= room)
        .collect();
    loop {
        if chosen.is_empty() {
            break;
        }
        let need: usize = chosen.iter().map(|t| t.width()).sum::<usize>() + 2 * (chosen.len() + 1);
        if need <= w {
            break;
        }
        let mut worst = 0;
        for (i, t) in chosen.iter().enumerate() {
            if t.keep > chosen[worst].keep {
                worst = i;
            }
        }
        chosen.remove(worst);
    }
    if chosen.is_empty() {
        return sky;
    }

    let total: usize = chosen.iter().map(|t| t.width()).sum();
    let gaps = chosen.len() + 1;
    let spare = w - total;
    let base_gap = spare / gaps;
    let extra = spare % gaps;
    let gap = |i: usize| base_gap + usize::from(i < extra);

    let lamps_fit = LAMP.height() <= room;
    let mut x = gap(0);
    let mut prev_end: Option<usize> = None;
    for (i, t) in chosen.iter().enumerate() {
        // A lamp in the gap before this building, if it is roomy enough.
        if lamps_fit {
            let gap_start = prev_end.unwrap_or(0);
            let gap_len = x - gap_start;
            if gap_len >= LAMP.width() + 4 {
                let lx = gap_start + (gap_len - LAMP.width()) / 2;
                sky.stamp(&LAMP, lx);
            }
        }
        sky.stamp(t, x);
        prev_end = Some(x + t.width());
        x += t.width() + gap(i + 1);
    }
    if lamps_fit {
        if let Some(end) = prev_end {
            let gap_len = w - end;
            if gap_len >= LAMP.width() + 4 {
                sky.stamp(&LAMP, end + (gap_len - LAMP.width()) / 2);
            }
        }
    }
    sky
}

#[cfg(test)]
mod tests {
    use super::*;

    const WIDTHS: [usize; 11] = [1, 8, 15, 20, 30, 40, 60, 80, 100, 160, 300];
    const HEIGHTS: [usize; 7] = [3, 5, 8, 12, 24, 40, 80];

    #[test]
    fn templates_are_tidy() {
        for t in STREET.iter().chain([&LAMP].iter()) {
            assert!(t.width() > 0, "{} has no width", t.name);
            assert!(t.height() > 0, "{} has no height", t.name);
        }
    }

    #[test]
    fn skyline_fits_every_size() {
        for &w in &WIDTHS {
            for &h in &HEIGHTS {
                let sky = build(w, h);
                assert_eq!(sky.cells.len(), w * h, "{}x{}", w, h);
                for x in 0..w {
                    assert!(sky.cell(x, h - 1).solid, "ground missing at {} in {}x{}", x, w, h);
                }
                for p in &sky.placed {
                    assert!(p.x + p.width <= w, "{} overflows {}x{}", p.name, w, h);
                    assert!(p.top >= 2, "{} has no sky above it in {}x{}", p.name, w, h);
                }
                // No two things overlap.
                let mut spans: Vec<(usize, usize)> =
                    sky.placed.iter().map(|p| (p.x, p.x + p.width)).collect();
                spans.sort();
                for pair in spans.windows(2) {
                    assert!(pair[0].1 <= pair[1].0, "overlap {:?} in {}x{}", pair, w, h);
                }
                if let Some((cx, cy)) = sky.chimney {
                    assert!(cx < w && cy < h);
                    assert!(!sky.cell(cx, cy).solid, "smoke would start inside a wall");
                }
                // The top row is always open sky, so flakes have somewhere to start.
                for x in 0..w {
                    if h > 1 {
                        assert!(!sky.cell(x, 0).solid, "roof in the top row at {}x{}", w, h);
                    }
                }
            }
        }
    }

    #[test]
    fn wide_terminals_get_the_whole_street() {
        let sky = build(120, 30);
        let names: Vec<&str> = sky.placed.iter().map(|p| p.name).collect();
        for want in ["museum", "gift shop", "cafe", "tram shelter"] {
            assert!(names.contains(&want), "missing {} in {:?}", want, names);
        }
        assert!(names.contains(&"lamp"));
        assert!(sky.chimney.is_some());
    }

    #[test]
    fn narrow_terminals_keep_the_museum() {
        let sky = build(30, 20);
        let names: Vec<&str> = sky.placed.iter().map(|p| p.name).collect();
        assert!(names.contains(&"museum"), "{:?}", names);
        assert!(!names.contains(&"tram shelter"), "{:?}", names);
    }

    #[test]
    fn tiny_terminals_are_just_ground() {
        let sky = build(8, 4);
        assert!(sky.placed.is_empty());
    }

    #[test]
    fn solid_buildings_are_filled() {
        let sky = build(120, 30);
        let m = sky.placed.iter().find(|p| p.name == "museum").unwrap();
        // The middle of the dome is solid even though it is drawn as a space.
        let mid = m.x + 8;
        assert!(sky.cell(mid, m.top + 2).solid);
        assert_eq!(sky.cell(mid, m.top + 2).ch, ' ');
    }

    #[test]
    fn the_tram_shelter_is_open_underneath() {
        let sky = build(120, 30);
        let t = sky.placed.iter().find(|p| p.name == "tram shelter").unwrap();
        assert!(!sky.cell(t.x + 6, t.top + 2).solid);
    }
}
