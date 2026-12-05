//! The weather, the snow, the smoke and the goose.
//!
//! Falling flakes are little floating-point particles. The moment one
//! bumps into a roof, a wall or other snow, it turns into a settled cell
//! on a grid, and from then on it follows a sand-pile rule:
//!
//! * if the cell below is empty, fall into it;
//! * otherwise, if a diagonal cell below (and the cell beside it) is
//!   empty, slide into it, preferring the downwind side.
//!
//! That one rule makes snow heap into soft 45-degree piles on flat roofs
//! and slide straight off anything steeper. Strong gusts lift the top
//! layer sideways, and a gentle thaw stops drifts growing forever.

use crate::rng::Rng;
use crate::skyline::{self, Kind, Skyline};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum WindMode {
    Calm,
    Breezy,
    Blizzard,
}

impl WindMode {
    pub fn parse(s: &str) -> Option<WindMode> {
        match s.to_ascii_lowercase().as_str() {
            "calm" => Some(WindMode::Calm),
            "breezy" => Some(WindMode::Breezy),
            "blizzard" => Some(WindMode::Blizzard),
            _ => None,
        }
    }

    /// The wind between gusts.
    fn base(self) -> f32 {
        match self {
            WindMode::Calm => 0.0,
            WindMode::Breezy => 0.25,
            WindMode::Blizzard => 0.75,
        }
    }

    /// How much a gust adds on top.
    fn gust(self) -> f32 {
        match self {
            WindMode::Calm => 0.35,
            WindMode::Breezy => 0.95,
            WindMode::Blizzard => 1.6,
        }
    }

    /// New flakes per column per frame.
    fn density(self) -> f32 {
        match self {
            WindMode::Calm => 0.035,
            WindMode::Breezy => 0.05,
            WindMode::Blizzard => 0.16,
        }
    }

    fn fall(self) -> f32 {
        match self {
            WindMode::Calm => 1.0,
            WindMode::Breezy => 1.1,
            WindMode::Blizzard => 1.4,
        }
    }
}

pub const NONE: u8 = 0;
pub const SNOW: u8 = 1;
/// Settled snow with a goose footprint pressed into it.
pub const PRINT: u8 = 2;

/// Wind strength above which the top layer of snow starts to drift.
const DRIFT_WIND: f32 = 0.7;

#[derive(Clone, Debug)]
pub struct Flake {
    pub x: f32,
    pub y: f32,
    pub vy: f32,
    /// 0 = ·, 1 = *, 2 = ❄
    pub size: u8,
    phase: f32,
}

#[derive(Clone, Debug)]
pub struct Puff {
    pub x: f32,
    pub y: f32,
    pub age: u32,
    /// A "z" from Bloop, napping by the stove.
    pub dream: bool,
}

#[derive(Clone, Debug)]
pub struct Goose {
    pub x: f32,
    pub dir: i32,
    pub step: u32,
    pub honk: u32,
    pub word: usize,
}

pub const HONKS: [&str; 5] = ["honk", "honk!", "HONK", "hjonk", "honk?"];

pub struct World {
    pub w: usize,
    pub h: usize,
    pub sky: Skyline,
    pub snow: Vec<u8>,
    pub flakes: Vec<Flake>,
    pub smoke: Vec<Puff>,
    pub goose: Option<Goose>,
    pub wind: f32,
    pub mode: WindMode,
    pub night: bool,
    /// Lit windows (night only), one flag per cell.
    pub lit: Vec<bool>,
    /// (x, y, kind) for the night sky.
    pub stars: Vec<(usize, usize, u8)>,
    pub frame: u64,
    pub ground_cap: usize,
    pub roof_cap: usize,
    wind_target: f32,
    gust_timer: u32,
    gusting: bool,
    prevail: f32,
    next_goose: u64,
    rng: Rng,
}

impl World {
    pub fn new(w: usize, h: usize, seed: u64, mode: WindMode, night: bool) -> World {
        let w = w.max(4);
        let h = h.max(4);
        World::with_skyline(skyline::build(w, h), seed, mode, night)
    }

    pub fn with_skyline(sky: Skyline, seed: u64, mode: WindMode, night: bool) -> World {
        let (w, h) = (sky.w, sky.h);
        let mut rng = Rng::new(seed);
        let mut lit = vec![false; w * h];
        let mut stars = Vec::new();
        if night {
            for (i, c) in sky.cells.iter().enumerate() {
                if c.kind == Kind::Window {
                    // The café is always lit: Bloop is asleep by the stove.
                    lit[i] = c.building == skyline::CAFE_ID || rng.chance(0.4);
                }
            }
            let sky_rows = (h / 2).max(1);
            for _ in 0..(w * h / 45) {
                let x = rng.below(w);
                let y = rng.below(sky_rows);
                if !sky.cells[y * w + x].solid {
                    stars.push((x, y, rng.below(3) as u8));
                }
            }
        }
        let prevail = if rng.chance(0.5) { 1.0 } else { -1.0 };
        let next_goose = 40 + rng.below(160) as u64;
        World {
            w,
            h,
            snow: vec![NONE; w * h],
            flakes: Vec::new(),
            smoke: Vec::new(),
            goose: None,
            wind: mode.base() * prevail,
            mode,
            night,
            lit,
            stars,
            frame: 0,
            ground_cap: (h / 8).clamp(2, 5),
            roof_cap: 2,
            wind_target: mode.base() * prevail,
            gust_timer: 60,
            gusting: false,
            prevail,
            next_goose,
            rng,
            sky,
        }
    }

    /// One tick of the whole snow globe.
    pub fn step(&mut self) {
        self.frame += 1;
        self.wind_step();
        self.flake_step();
        if self.frame % 2 == 0 {
            self.thaw_step();
        }
        self.settle_step();
        self.drift_step();
        self.smoke_step();
        self.goose_step();
        self.window_step();
    }

    fn idx(&self, x: isize, y: isize) -> usize {
        y as usize * self.w + x as usize
    }

    /// Is there something in this cell that snow can rest on?
    /// Off the sides and the bottom counts as blocked; above the top does not.
    pub fn blocked(&self, x: isize, y: isize) -> bool {
        if x < 0 || x >= self.w as isize || y >= self.h as isize {
            return true;
        }
        if y < 0 {
            return false;
        }
        let i = self.idx(x, y);
        self.sky.cells[i].solid || self.snow[i] != NONE
    }

    pub fn snow_at(&self, x: usize, y: usize) -> u8 {
        self.snow[y * self.w + x]
    }

    /// Drop a settled snow cell somewhere (ignored inside walls).
    pub fn put_snow(&mut self, x: usize, y: usize) {
        let i = y * self.w + x;
        if !self.sky.cells[i].solid {
            self.snow[i] = SNOW;
        }
    }

    pub fn snow_count(&self) -> usize {
        self.snow.iter().filter(|&&s| s != NONE).count()
    }

    fn move_snow(&mut self, x: isize, y: isize, nx: isize, ny: isize) {
        let a = self.idx(x, y);
        let b = self.idx(nx, ny);
        self.snow[a] = NONE;
        self.snow[b] = SNOW;
    }

    // ---------------------------------------------------------------- wind

    fn wind_step(&mut self) {
        if self.gust_timer == 0 {
            if self.gusting {
                self.gusting = false;
                self.gust_timer = 80 + self.rng.below(220) as u32;
                self.wind_target = self.mode.base() * self.prevail + self.rng.range(-0.1, 0.1);
            } else {
                self.gusting = true;
                self.gust_timer = 30 + self.rng.below(100) as u32;
                // Now and then a gust comes from the other way.
                let dir = if self.rng.chance(0.2) { -self.prevail } else { self.prevail };
                let strength = self.mode.base() + self.mode.gust() * self.rng.range(0.5, 1.0);
                self.wind_target = strength * dir;
            }
        } else {
            self.gust_timer -= 1;
        }
        self.wind += (self.wind_target - self.wind) * 0.03;
    }

    // -------------------------------------------------------------- flakes

    fn flake_step(&mut self) {
        let rate = self.mode.density() * self.w as f32;
        let mut n = rate as usize;
        if self.rng.chance(rate.fract()) {
            n += 1;
        }
        for _ in 0..n {
            let roll = self.rng.f32();
            let size = if roll < 0.55 {
                0
            } else if roll < 0.88 {
                1
            } else {
                2
            };
            let vy = (0.22 + 0.13 * size as f32 + self.rng.range(0.0, 0.1)) * self.mode.fall();
            let flake = Flake {
                x: self.rng.range(0.0, self.w as f32),
                y: 0.0,
                vy,
                size,
                phase: self.rng.range(0.0, std::f32::consts::TAU),
            };
            self.flakes.push(flake);
        }
        let mut flakes = std::mem::take(&mut self.flakes);
        flakes.retain_mut(|f| self.advance_flake(f));
        self.flakes = flakes;
    }

    /// Move one flake. Returns false once it has landed or left the screen.
    fn advance_flake(&mut self, f: &mut Flake) -> bool {
        f.phase += 0.15;
        let dx = self.wind * (0.5 + 0.25 * f.size as f32) + f.phase.sin() * 0.12;
        let dy = f.vy;
        // Small sub-steps so a blizzard cannot blow flakes through thin walls.
        let steps = ((dx.abs().max(dy) / 0.5).ceil() as usize).max(1);
        let sx = dx / steps as f32;
        let sy = dy / steps as f32;
        let wf = self.w as f32;
        for _ in 0..steps {
            let cx = f.x.floor() as isize;
            let cy = f.y.floor() as isize;
            let mut nx = (f.x + sx).rem_euclid(wf);
            if nx >= wf {
                nx = 0.0;
            }
            let ny = f.y + sy;
            let tx = nx.floor() as isize;
            let ty = ny.floor() as isize;
            if ty >= self.h as isize {
                return false;
            }
            if self.blocked(tx, ty) {
                if cy >= 0 && !self.blocked(cx, cy) {
                    let i = self.idx(cx, cy);
                    self.snow[i] = SNOW;
                }
                return false;
            }
            f.x = nx;
            f.y = ny;
        }
        true
    }

    // ---------------------------------------------------------- pile rules

    /// One pass of the sand-pile rule over every settled cell.
    pub fn settle_step(&mut self) {
        let w = self.w as isize;
        let h = self.h as isize;
        let left_first = self.frame % 2 == 0;
        for y in (0..h - 1).rev() {
            for i in 0..w {
                let x = if left_first { i } else { w - 1 - i };
                if self.snow[self.idx(x, y)] == NONE {
                    continue;
                }
                if !self.blocked(x, y + 1) {
                    self.move_snow(x, y, x, y + 1);
                    continue;
                }
                let pref: isize = if self.wind > 0.15 {
                    1
                } else if self.wind < -0.15 {
                    -1
                } else if self.rng.chance(0.5) {
                    1
                } else {
                    -1
                };
                for d in [pref, -pref] {
                    if !self.blocked(x + d, y) && !self.blocked(x + d, y + 1) {
                        self.move_snow(x, y, x + d, y + 1);
                        break;
                    }
                }
            }
        }
    }

    /// Strong wind lifts the top layer of snow one cell downwind.
    pub fn drift_step(&mut self) {
        let strength = self.wind.abs();
        if strength < DRIFT_WIND {
            return;
        }
        let d: isize = if self.wind > 0.0 { 1 } else { -1 };
        let p = ((strength - DRIFT_WIND) * 0.08).min(0.12);
        let w = self.w as isize;
        let h = self.h as isize;
        for y in 0..h - 1 {
            for i in 0..w {
                // Walk against the wind so nothing gets carried twice.
                let x = if d > 0 { w - 1 - i } else { i };
                if self.snow[self.idx(x, y)] == NONE || self.blocked(x, y - 1) {
                    continue;
                }
                if !self.blocked(x + d, y) && self.rng.chance(p) {
                    self.move_snow(x, y, x + d, y);
                }
            }
        }
    }

    /// Snow deeper than the cap slowly settles and melts from the bottom,
    /// so roofs keep a cosy layer and drifts never swallow the street.
    pub fn thaw_step(&mut self) {
        let (w, h) = (self.w, self.h);
        for x in 0..w {
            let mut run = 0usize;
            for y in 0..h {
                let i = y * w + x;
                if self.snow[i] != NONE {
                    // Old footprints slowly fill back in.
                    if self.snow[i] == PRINT && self.rng.chance(0.004) {
                        self.snow[i] = SNOW;
                    }
                    run += 1;
                    continue;
                }
                if run > 0 && self.sky.cells[i].solid {
                    let cap = if y == h - 1 { self.ground_cap } else { self.roof_cap };
                    if run > cap {
                        self.snow[i - w] = NONE;
                    }
                }
                run = 0;
            }
        }
    }

    // --------------------------------------------------------------- smoke

    fn smoke_step(&mut self) {
        if let Some((cx, cy)) = self.sky.chimney {
            if self.rng.chance(0.35) {
                let dream = self.rng.chance(0.06);
                self.smoke.push(Puff {
                    x: cx as f32 + 0.5,
                    y: cy as f32 + 0.5,
                    age: 0,
                    dream,
                });
            }
        }
        let wind = self.wind;
        for p in self.smoke.iter_mut() {
            p.age += 1;
            p.y -= 0.2;
            p.x += wind * 0.35 + 0.03 + self.rng.range(-0.12, 0.12);
        }
        let wf = self.w as f32;
        self.smoke
            .retain(|p| p.age < 45 && p.y >= 0.0 && p.x >= 0.0 && p.x < wf);
    }

    // --------------------------------------------------------------- goose

    /// The row Gerald's feet are on at column x: just above any drift on
    /// the street. In front of a building he walks on the pavement.
    pub fn feet_row(&self, x: isize) -> usize {
        let mut y = self.h - 2;
        if x < 0 || x >= self.w as isize {
            return y;
        }
        let x = x as usize;
        while y > 0 && self.snow[y * self.w + x] != NONE {
            y -= 1;
        }
        y
    }

    /// Where to draw Gerald: (left column, top row, his three rows, a honk).
    pub fn goose_sprite(&self) -> Option<(isize, isize, [&'static str; 3], Option<&'static str>)> {
        let g = self.goose.as_ref()?;
        let gx = g.x.floor() as isize;
        let mut feet = self.h - 2;
        for c in gx..gx + 6 {
            feet = feet.min(self.feet_row(c));
        }
        let stride = (g.step / 6) % 2 == 0;
        let rows = if g.dir > 0 {
            ["  (')>", "<___) ", if stride { "  ^ ^ " } else { " ^  ^ " }]
        } else {
            ["<(')  ", " (___>", if stride { " ^ ^  " } else { " ^  ^ " }]
        };
        let honk = if g.honk > 0 { Some(HONKS[g.word % HONKS.len()]) } else { None };
        Some((gx, feet as isize - 2, rows, honk))
    }

    fn goose_step(&mut self) {
        let mut g = match self.goose.take() {
            Some(g) => g,
            None => {
                if self.frame >= self.next_goose && self.w >= 24 && self.h >= 8 {
                    let dir = if self.rng.chance(0.5) { 1 } else { -1 };
                    let x = if dir > 0 { -6.0 } else { self.w as f32 };
                    self.goose = Some(Goose {
                        x,
                        dir,
                        step: 0,
                        honk: 0,
                        word: 0,
                    });
                }
                return;
            }
        };
        g.x += 0.22 * g.dir as f32;
        g.step += 1;
        if g.honk > 0 {
            g.honk -= 1;
        } else if self.rng.chance(1.0 / 90.0) {
            g.honk = 25;
            g.word = self.rng.below(HONKS.len());
        }
        // Press a footprint into the drift every few steps.
        if g.step % 5 == 0 {
            let foot = g.x.floor() as isize + 2 + 2 * ((g.step / 5) % 2) as isize;
            if foot >= 0 && foot < self.w as isize {
                let below = self.feet_row(foot) + 1;
                if below < self.h - 1 {
                    let i = below * self.w + foot as usize;
                    if self.snow[i] == SNOW {
                        self.snow[i] = PRINT;
                    }
                }
            }
        }
        if g.x < -7.0 || g.x > self.w as f32 + 1.0 {
            self.next_goose = self.frame + 300 + self.rng.below(600) as u64;
        } else {
            self.goose = Some(g);
        }
    }

    // ------------------------------------------------------------- windows

    fn window_step(&mut self) {
        // Once in a while somebody in the museum flicks a light on or off.
        if self.night && self.rng.chance(0.004) {
            let i = self.rng.below(self.w * self.h);
            let c = self.sky.cells[i];
            if c.kind == Kind::Window && c.building != skyline::CAFE_ID {
                self.lit[i] = !self.lit[i];
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// An empty yard: sky with a ground row.
    fn yard(w: usize, h: usize) -> World {
        World::with_skyline(Skyline::blank(w, h), 1, WindMode::Calm, false)
    }

    fn settle(world: &mut World) {
        for _ in 0..(world.h * 4) {
            world.settle_step();
        }
    }

    fn column_height(world: &World, x: usize) -> usize {
        (0..world.h - 1).filter(|&y| world.snow_at(x, y) != NONE).count()
    }

    #[test]
    fn snow_falls_to_the_ground() {
        let mut w = yard(5, 6);
        w.put_snow(2, 0);
        settle(&mut w);
        assert_eq!(w.snow_at(2, 4), SNOW);
        assert_eq!(w.snow_count(), 1);
    }

    #[test]
    fn snow_rests_on_a_flat_roof() {
        let mut sky = Skyline::blank(9, 8);
        for x in 2..7 {
            sky.set_solid(x, 4);
        }
        let mut w = World::with_skyline(sky, 3, WindMode::Calm, false);
        w.put_snow(4, 0);
        settle(&mut w);
        assert_eq!(w.snow_at(4, 3), SNOW, "should sit on the roof");
        assert_eq!(w.snow_count(), 1);
    }

    #[test]
    fn a_stacked_flake_slides_off_its_neighbour() {
        let mut w = yard(5, 4);
        w.put_snow(2, 2);
        w.put_snow(2, 1);
        w.settle_step();
        assert_eq!(w.snow_at(2, 2), SNOW);
        assert_eq!(w.snow_at(2, 1), NONE, "top flake should have slid");
        assert!(w.snow_at(1, 2) == SNOW || w.snow_at(3, 2) == SNOW);
    }

    #[test]
    fn piles_never_get_steeper_than_the_angle_of_repose() {
        let mut w = yard(15, 12);
        for _ in 0..25 {
            w.put_snow(7, 0);
            settle(&mut w);
        }
        assert_eq!(w.snow_count(), 25, "no snow should vanish");
        for x in 0..14 {
            let a = column_height(&w, x) as isize;
            let b = column_height(&w, x + 1) as isize;
            assert!((a - b).abs() <= 1, "cliff between columns {} and {}", x, x + 1);
        }
        assert!(column_height(&w, 7) >= 3, "it should be a heap, not a puddle");
    }

    #[test]
    fn snow_slides_down_a_staircase_roof() {
        // A steep staircase going down to the right:
        //   #
        //   ##
        //   ###
        let mut sky = Skyline::blank(8, 8);
        for step in 0..4 {
            for x in 0..=step {
                sky.set_solid(x, 3 + step);
            }
        }
        let mut w = World::with_skyline(sky, 5, WindMode::Calm, false);
        w.put_snow(0, 0);
        settle(&mut w);
        // It should not stay perched on the top step.
        assert_eq!(w.snow_at(0, 2), NONE);
        assert_eq!(w.snow_count(), 1);
        // It ends up at the bottom, on the ground, past the stairs.
        let landed = (0..8).find(|&x| w.snow_at(x, 6) == SNOW);
        assert!(landed.is_some(), "flake got stuck on the stairs");
    }

    #[test]
    fn wind_pushes_slides_downwind() {
        let mut w = yard(5, 4);
        w.wind = 1.0;
        w.put_snow(2, 2);
        w.put_snow(2, 1);
        w.settle_step();
        assert_eq!(w.snow_at(3, 2), SNOW);
    }

    #[test]
    fn strong_wind_drifts_the_top_layer() {
        let mut w = yard(30, 6);
        w.put_snow(5, 4);
        w.wind = 3.0;
        for _ in 0..200 {
            w.drift_step();
        }
        assert_eq!(w.snow_count(), 1);
        assert_eq!(w.snow_at(5, 4), NONE, "the gale should have moved it");
    }

    #[test]
    fn calm_air_leaves_snow_alone() {
        let mut w = yard(30, 6);
        w.put_snow(5, 4);
        w.wind = 0.2;
        for _ in 0..200 {
            w.drift_step();
        }
        assert_eq!(w.snow_at(5, 4), SNOW);
    }

    #[test]
    fn thaw_caps_deep_drifts() {
        let mut w = yard(3, 20);
        for y in 5..19 {
            w.put_snow(1, y);
        }
        for _ in 0..40 {
            w.thaw_step();
            w.settle_step();
        }
        assert!(column_height(&w, 1) <= w.ground_cap + 1);
        assert!(column_height(&w, 1) >= 1, "the thaw should not melt everything");
    }

    #[test]
    fn same_seed_same_snowfall() {
        let mut a = World::new(80, 24, 99, WindMode::Blizzard, true);
        let mut b = World::new(80, 24, 99, WindMode::Blizzard, true);
        for _ in 0..300 {
            a.step();
            b.step();
        }
        assert_eq!(a.snow, b.snow);
        assert_eq!(a.flakes.len(), b.flakes.len());
        assert_eq!(a.wind, b.wind);
    }

    #[test]
    fn different_seeds_different_snowfall() {
        let mut a = World::new(80, 24, 1, WindMode::Breezy, false);
        let mut b = World::new(80, 24, 2, WindMode::Breezy, false);
        for _ in 0..200 {
            a.step();
            b.step();
        }
        assert_ne!(a.snow, b.snow);
    }

    #[test]
    fn snow_never_ends_up_inside_walls() {
        let mut w = World::new(100, 30, 7, WindMode::Blizzard, false);
        for _ in 0..600 {
            w.step();
        }
        for (i, c) in w.sky.cells.iter().enumerate() {
            if c.solid {
                assert_eq!(w.snow[i], NONE, "snow inside a wall at {}", i);
            }
        }
        assert!(w.snow_count() > 0, "it was a blizzard, there should be snow");
    }

    #[test]
    fn gerald_turns_up_eventually() {
        let mut w = World::new(100, 30, 11, WindMode::Calm, false);
        let mut seen = false;
        for _ in 0..400 {
            w.step();
            if w.goose_sprite().is_some() {
                seen = true;
                break;
            }
        }
        assert!(seen, "no goose in 400 frames");
    }

    #[test]
    fn tiny_worlds_do_not_panic() {
        for &(wd, ht) in &[(1, 1), (4, 4), (10, 5), (24, 8), (300, 6)] {
            let mut w = World::new(wd, ht, 3, WindMode::Blizzard, true);
            for _ in 0..200 {
                w.step();
            }
        }
    }
}
