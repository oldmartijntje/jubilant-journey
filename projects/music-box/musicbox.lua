#!/usr/bin/env lua
--[[
  The Museum Music Box
  Wick's first exhibit that is neither .html nor .mjs.

  Composes a little waltz from a seed, prints the pin cylinder it would be
  punched on, and writes it to a real .wav file, one sample at a time. The
  spring winds down at the end, so the last bars slow until the cylinder
  stops with a clunk.

    lua projects/music-box/musicbox.lua                 -- tonight's tune
    lua projects/music-box/musicbox.lua --seed 7        -- a particular tune
    lua projects/music-box/musicbox.lua --out gerald.wav
    lua projects/music-box/musicbox.lua --cylinder-only -- just look, no sound

  Then, if you like:  ffmpeg -i tune.wav tune.ogg
]]

local M = {}

---------------------------------------------------------------- randomness
-- splitmix64; Lua integers wrap and >> is a logical shift, which is exactly
-- what we want. (An LCG was tried first: seeds 1, 2, 3 marched through the
-- keys in order, like a music box with a very predictable personality.)
local function rng(seed)
  local s = seed
  local r = {}
  function r.float()
    s = s + 0x9E3779B97F4A7C15
    local z = s
    z = (z ~ (z >> 30)) * 0xBF58476D1CE4E5B9
    z = (z ~ (z >> 27)) * 0x94D049BB133111EB
    z = z ~ (z >> 31)
    return (z >> 11) / 9007199254740992.0
  end
  function r.int(a, b) return a + math.floor(r.float() * (b - a + 1)) end
  function r.pick(t) return t[r.int(1, #t)] end
  return r
end
M.rng = rng

---------------------------------------------------------------- titles
local FORMS = { "Lullaby", "Waltz", "Nocturne", "Music Box Air", "Little Serenade", "Slow Dance" }
local FOR = {
  "a Sleeping Goose", "Bloop, Who Ate the Key", "Mayor Mittens' Sunbeam", "the Polite Ghost",
  "Platform 0 After Midnight", "the Last Tram", "Marjorie's Soup Pot", "a Moth and a Lamp It Respects",
  "the Cloakroom Hooks", "the Gift-Shop Semicolon", "Mrs Quireworth (Very Quietly)", "the Night Guard's Thermos",
}
local KEYS = { { "C", 72 }, { "D", 74 }, { "F", 77 }, { "G", 79 }, { "A", 81 } }

---------------------------------------------------------------- composing
local MAJOR = { 0, 2, 4, 5, 7, 9, 11 }
-- chords as scale degrees (1-based); each bar of 3/4 gets one chord
local PROG_A = { 1, 6, 4, 5 }
local PROG_B = { 1, 6, 2, 5 }
local PROG_END = { 1, 4, 5, 1 }
local RHYTHMS = { { 2, 1 }, { 1, 1, 1 }, { 3 }, { 1, 2 }, { 1, 0.5, 0.5, 1 }, { 1.5, 0.5, 1 } }

-- degree index (can go beyond 7 / below 1) -> semitone offset from the tonic
local function deg2semi(d)
  local o = math.floor((d - 1) / 7)
  return MAJOR[(d - 1) % 7 + 1] + 12 * o
end
M.deg2semi = deg2semi

local function chordTones(root) return { root, root + 2, root + 4 } end

-- one bar of melody over a chord; `prev` is the last melody degree
local function bar(r, chord, prev, rhythm)
  local tones, out, t = chordTones(chord), {}, 0
  for i, len in ipairs(rhythm) do
    local d
    if t == 0 then -- strong beat: the nearest chord tone (any octave)
      local best, bd = nil, 99
      for _, c in ipairs(tones) do
        for oct = -7, 7, 7 do
          local cand = c + oct
          local dist = math.abs(cand - prev) + r.float() * 1.5
          if dist < bd and cand >= 1 and cand <= 12 then best, bd = cand, dist end
        end
      end
      d = best
    else -- weak beat: step, sometimes leap a third, stay in range
      local moves = { -1, 1, -1, 1, -2, 2, 0 }
      d = prev + r.pick(moves)
      if d < 1 then d = 2 elseif d > 12 then d = 11 end
    end
    out[#out + 1] = { deg = d, t = t, len = len }
    prev, t = d, t + len
  end
  return out, prev
end

function M.compose(seed)
  local r = rng(seed)
  local key = r.pick(KEYS)
  local song = {
    seed = seed,
    title = r.pick(FORMS) .. " for " .. r.pick(FOR),
    keyName = key[1], tonic = key[2],
    bpm = r.int(76, 92),
    bars = {},
  }
  local function phrase(prog, start)
    local bars, prev = {}, start
    for i, ch in ipairs(prog) do
      local rh = (i == #prog) and { 2, 1 } or r.pick(RHYTHMS)
      local notes; notes, prev = bar(r, ch, prev, rh)
      bars[i] = { chord = ch, notes = notes }
    end
    return bars, prev
  end
  local A = phrase(PROG_A, 5)
  local B = phrase(PROG_B, 5)
  local B2 = phrase(PROG_B, 5)
  local E = phrase(PROG_END, 5)
  -- the last bar of the ending always lands on the tonic, held
  E[#E].notes = { { deg = 8, t = 0, len = 3 } }
  local order = { A, B, A, B2, E }
  for _, ph in ipairs(order) do
    for _, b in ipairs(ph) do song.bars[#song.bars + 1] = b end
  end
  return song
end

---------------------------------------------------------------- events
-- flatten into timed note events (seconds), with the spring winding down
function M.events(song)
  local ev, beat = {}, 60 / song.bpm
  local n = #song.bars
  local clock = 0
  for i, b in ipairs(song.bars) do
    -- the last 6 bars slow down as the spring runs out
    local left = n - i
    local slow = left < 6 and (1 + (6 - left) * 0.13) or 1
    local bl = beat * slow
    local tonic = song.tonic
    local root = deg2semi(b.chord)
    -- accompaniment: bass on 1, two soft chord tones on 2 and 3
    ev[#ev + 1] = { t = clock, midi = tonic - 24 + root, vel = 0.4, voice = "bass" }
    local ct = chordTones(b.chord)
    ev[#ev + 1] = { t = clock + bl, midi = tonic - 12 + deg2semi(ct[2]), vel = 0.22, voice = "chord" }
    ev[#ev + 1] = { t = clock + bl, midi = tonic - 12 + deg2semi(ct[3]), vel = 0.18, voice = "chord" }
    ev[#ev + 1] = { t = clock + 2 * bl, midi = tonic - 12 + deg2semi(ct[2]), vel = 0.2, voice = "chord" }
    ev[#ev + 1] = { t = clock + 2 * bl, midi = tonic - 12 + deg2semi(ct[3]), vel = 0.16, voice = "chord" }
    for _, nt in ipairs(b.notes) do
      ev[#ev + 1] = { t = clock + nt.t * bl, midi = tonic + deg2semi(nt.deg) - 12, vel = 0.9, voice = "melody",
        len = nt.len * bl, deg = nt.deg }
    end
    clock = clock + 3 * bl
  end
  return ev, clock
end

---------------------------------------------------------------- the cylinder
local NAMES = { "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B" }
local function noteName(m) return NAMES[m % 12 + 1] .. (m // 12 - 1) end

function M.cylinder(song, width)
  width = width or 48 -- columns per strip, one column = an eighth note
  local ev = {}
  local col = 0
  for _, b in ipairs(song.bars) do
    for _, nt in ipairs(b.notes) do
      ev[#ev + 1] = { c = col + math.floor(nt.t * 2 + 0.5), m = song.tonic + deg2semi(nt.deg) - 12 }
    end
    col = col + 6
  end
  local total = col
  local pitches, seen = {}, {}
  for _, e in ipairs(ev) do if not seen[e.m] then seen[e.m] = true; pitches[#pitches + 1] = e.m end end
  table.sort(pitches, function(a, b) return a > b end)
  local lines = {}
  for s = 0, total - 1, width do
    local w = math.min(width, total - s)
    lines[#lines + 1] = "      ." .. string.rep("-", w) .. "."
    for _, p in ipairs(pitches) do
      local row = {}
      for c = 1, w do row[c] = ((s + c - 1) % 6 == 0) and ":" or " " end
      for _, e in ipairs(ev) do
        if e.m == p and e.c >= s and e.c < s + w then row[e.c - s + 1] = "o" end
      end
      lines[#lines + 1] = string.format("%5s |%s|", noteName(p), table.concat(row))
    end
    lines[#lines + 1] = "      '" .. string.rep("-", w) .. "'"
  end
  return table.concat(lines, "\n")
end

---------------------------------------------------------------- synthesis
local RATE = 22050
M.RATE = RATE

local function hz(m) return 440 * 2 ^ ((m - 69) / 12) end

-- a music-box tine: a struck steel comb tooth, slightly out of tune,
-- with inharmonic overtones that die quickly and a tiny click
local function tine(buf, t0, freq, vel, r)
  local start = math.floor(t0 * RATE) + 1
  local dur = math.min(2.6, 0.9 + 220 / freq)
  local n = math.floor(dur * RATE)
  local detune = 1 + (r.float() - 0.5) * 0.004
  local f1, f2, f3 = freq * detune, freq * 2.76 * detune, freq * 5.40 * detune
  local w1, w2, w3 = 2 * math.pi * f1 / RATE, 2 * math.pi * f2 / RATE, 2 * math.pi * f3 / RATE
  local d1 = math.exp(-1 / (RATE * (0.35 + 300 / freq)))
  local d2 = math.exp(-1 / (RATE * 0.12))
  local d3 = math.exp(-1 / (RATE * 0.035))
  local a1, a2, a3 = vel, vel * 0.32, vel * 0.12
  if f3 > RATE / 2 then a3 = 0 end
  if f2 > RATE / 2 then a2 = 0 end
  local p1, p2, p3 = 0, 0, 0
  for i = 0, n - 1 do
    local atk = i < 40 and i / 40 or 1
    local s = (a1 * math.sin(p1) + a2 * math.sin(p2) + a3 * math.sin(p3)) * atk
    if i < 60 then s = s + (r.float() - 0.5) * 0.12 * vel * (1 - i / 60) end -- the pin flicks the tooth
    local k = start + i
    buf[k] = (buf[k] or 0) + s
    p1, p2, p3 = p1 + w1, p2 + w2, p3 + w3
    a1, a2, a3 = a1 * d1, a2 * d2, a3 * d3
  end
end

local function clunk(buf, t0, r)
  local start = math.floor(t0 * RATE) + 1
  local p = 0
  for i = 0, math.floor(0.25 * RATE) do
    local e = math.exp(-i / (RATE * 0.03))
    p = p + 2 * math.pi * (70 - i / RATE * 60) / RATE
    local s = (math.sin(p) * 0.5 + (r.float() - 0.5) * 0.3) * e * 0.6
    buf[start + i] = (buf[start + i] or 0) + s
  end
end

function M.render(song)
  local ev, len = M.events(song)
  local r = rng(song.seed + 99)
  local total = math.floor((len + 3) * RATE)
  local buf = {}
  for i = 1, total do buf[i] = 0 end
  -- the cylinder turning: very faint, regular ticks
  local tick = 60 / song.bpm / 2
  local t = 0
  while t < len do
    local k = math.floor(t * RATE) + 1
    for i = 0, 25 do buf[k + i] = buf[k + i] + (r.float() - 0.5) * 0.02 * (1 - i / 25) end
    t = t + tick
  end
  for _, e in ipairs(ev) do tine(buf, e.t, hz(e.midi), e.vel, r) end
  clunk(buf, len + 0.15, r)
  local peak = 0
  for i = 1, total do local a = math.abs(buf[i]); if a > peak then peak = a end end
  local g = peak > 0 and 0.85 / peak or 1
  for i = 1, total do buf[i] = buf[i] * g end
  return buf
end

function M.wav(buf)
  local n = #buf
  local parts = {
    string.pack("<c4I4c4", "RIFF", 36 + n * 2, "WAVE"),
    string.pack("<c4I4I2I2I4I4I2I2", "fmt ", 16, 1, 1, RATE, RATE * 2, 2, 16),
    string.pack("<c4I4", "data", n * 2),
  }
  local chunk = {}
  for i = 1, n do
    local v = math.floor(buf[i] * 32767 + 0.5)
    if v > 32767 then v = 32767 elseif v < -32768 then v = -32768 end
    chunk[#chunk + 1] = string.pack("<i2", v)
    if #chunk == 4096 then parts[#parts + 1] = table.concat(chunk); chunk = {} end
  end
  parts[#parts + 1] = table.concat(chunk)
  return table.concat(parts)
end

---------------------------------------------------------------- main
local function main(argv)
  local seed = tonumber(os.date("%Y%m%d"))
  local out, cylOnly
  local i = 1
  while i <= #argv do
    local a = argv[i]
    if a == "--seed" then seed = tonumber(argv[i + 1]); i = i + 1
    elseif a == "--out" then out = argv[i + 1]; i = i + 1
    elseif a == "--cylinder-only" then cylOnly = true
    elseif a == "--help" or a == "-h" then
      print("lua musicbox.lua [--seed N] [--out file.wav] [--cylinder-only]"); return
    else io.stderr:write("The music box does not understand " .. a .. ". It only knows one tune at a time.\n"); os.exit(1) end
    i = i + 1
  end
  local song = M.compose(seed)
  local _, len = M.events(song)
  print(("\n  ♪  %s\n     in %s major, 3/4, %d bpm, about %d seconds   (seed %d)\n")
    :format(song.title, song.keyName, song.bpm, math.floor(len + 0.5), seed))
  print(M.cylinder(song))
  if cylOnly then print("\n  (cylinder only: the music box stays shut)\n"); return end
  out = out or ("music-box-" .. seed .. ".wav")
  io.write("\n  winding the spring")
  io.flush()
  local buf = M.render(song)
  local f = assert(io.open(out, "wb"))
  f:write(M.wav(buf)); f:close()
  print((" ... done.\n  wrote %s (%.1f s, %d Hz mono). The cylinder stops with a clunk.\n"):format(out, #buf / RATE, RATE))
end

if arg and arg[0] and arg[0]:match("musicbox%.lua$") then main(arg) end
return M
