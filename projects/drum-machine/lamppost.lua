-- lamppost.lua: the brain of the Lamp-Post Drum Machine (Gallery CXLIV).
-- Instruments, presets, the pattern parser, the --print grid and score, and a
-- sample-by-sample WAV synthesizer. Pure Lua 5.4, standard library only.
-- Nothing in here ever touches a speaker. Sound only ever becomes bytes in a file.

local M = {}

M.STEPS = 16
M.RATE = 22050
M.MIN_BPM, M.MAX_BPM = 40, 240

-- The band. `word` is what you see when the playhead hits; `role` is the drum it stands in for.
M.INSTRUMENTS = {
  { key = "bonk",  word = "BONK",  role = "kick",  colour = 33, who = "a moth bonks the lamp",
    aliases = { "kick", "bd", "moth", "lamp" } },
  { key = "chomp", word = "CHOMP", role = "snare", colour = 32, who = "Bloop chomps a semicolon",
    aliases = { "snare", "sd", "bloop" } },
  { key = "honk",  word = "HONK",  role = "hat",   colour = 37, who = "Gerald honks, briefly",
    aliases = { "hat", "hihat", "hi-hat", "hh", "gerald", "goose" } },
  { key = "clap",  word = "CLAP",  role = "clap",  colour = 35, who = "Sir Bartholomew applauds politely",
    aliases = { "applause", "cp", "bartholomew", "sir" } },
  { key = "mew",   word = "MEW",   role = "tom",   colour = 36, who = "Mayor Mittens objects",
    aliases = { "meow", "tom", "mittens", "mayor", "cat" } },
}

local by_name = {}
for i, inst in ipairs(M.INSTRUMENTS) do
  inst.index = i
  by_name[inst.key] = inst
  by_name[inst.word:lower()] = inst
  for _, a in ipairs(inst.aliases) do by_name[a] = inst end
end
M.by_name = by_name

-- Presets: number keys 1-7 in --play; names (or their first letters) for --print and --wav.
M.PRESETS = {
  { slug = "four-on-the-lamp", name = "Four on the Lamp", bpm = 120,
    blurb = "One moth, one lamp, one bonk per beat. The classic.",
    rows = { bonk = "x...x...x...x...", chomp = "....x.......x...", honk = "..x...x...x...x." } },
  { slug = "bloops-breakfast-breakbeat", name = "Bloop's Breakfast Breakbeat", bpm = 96,
    blurb = "Bloop eats breakfast on the off-beats. Mostly semicolons.",
    rows = { bonk = "x.....x...x.....", chomp = "....x..x.x..x..x", honk = "x.x.x.x.x.x.x.x." } },
  { slug = "gerald-goose-step", name = "Gerald's Goose Step", bpm = 132,
    blurb = "Gerald honks every sixteenth. Nobody asked him to.",
    rows = { bonk = "x.......x.......", honk = "xxxxxxxxxxxxxxxx", clap = "....x.......x..." } },
  { slug = "standing-ovation", name = "Sir Bartholomew's Standing Ovation", bpm = 110,
    blurb = "He applauds on two and four, and then once more, for courtesy.",
    rows = { bonk = "x...x...x...x...", clap = "....x.......x..x", honk = "..x...x...x...x." } },
  { slug = "mittens-requests-silence", name = "Mayor Mittens Requests Silence", bpm = 60,
    blurb = "Silence, by order. One objection is permitted.",
    rows = { mew = "............x..." } },
  { slug = "moth-disco", name = "Moth Disco (Lamp On)", bpm = 124,
    blurb = "All three moths, one lamp, no plan.",
    rows = { bonk = "x...x...x...x...", chomp = "....x.......x...", honk = "..x...x...x...xx",
             clap = "....x.......x...", mew = "x..............." } },
  { slug = "bonk-bonk-bossa", name = "Bonk Bonk Bossa", bpm = 104,
    blurb = "A gentle bossa, as bonked by a moth who has never been to Brazil.",
    rows = { bonk = "x..x..x.x..x..x.", chomp = "..x..x....x..x..", honk = "x.x.x.x.x.x.x.x.", mew = "...............x" } },
}

-- An empty pattern: rows[i][s] is true when instrument i plays on step s.
function M.empty(bpm)
  local p = { bpm = bpm or 120, rows = {}, name = "Untitled Bonking", slug = "untitled", blurb = "" }
  for i = 1, #M.INSTRUMENTS do
    local r = {}
    for s = 1, M.STEPS do r[s] = false end
    p.rows[i] = r
  end
  return p
end

function M.copy(p)
  local q = M.empty(p.bpm)
  q.name, q.slug, q.blurb = p.name, p.slug, p.blurb
  for i = 1, #M.INSTRUMENTS do
    for s = 1, M.STEPS do q.rows[i][s] = p.rows[i][s] end
  end
  return q
end

local HIT = { x = true, X = true, o = true, O = true, ["*"] = true, ["#"] = true }
local REST = { ["."] = true, ["-"] = true, ["_"] = true, ["0"] = true }

-- Levenshtein, for "did you mean?"
local function distance(a, b)
  local prev = {}
  for j = 0, #b do prev[j] = j end
  for i = 1, #a do
    local cur = { [0] = i }
    for j = 1, #b do
      local cost = a:sub(i, i) == b:sub(j, j) and 0 or 1
      cur[j] = math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
    end
    prev = cur
  end
  return prev[#b]
end

local function suggest(word)
  local best, bestd = nil, 3
  for name in pairs(by_name) do
    local d = distance(word, name)
    if d < bestd or (d == bestd and best and name < best) then best, bestd = name, d end
  end
  return best
end

-- Parse one row of steps ("x...x...", spaces and | ignored). Returns a 16-step table or nil, error.
function M.parse_steps(text)
  local cells = {}
  for ch in text:gmatch(".") do
    if HIT[ch] then cells[#cells + 1] = true
    elseif REST[ch] then cells[#cells + 1] = false
    elseif ch == " " or ch == "|" or ch == "\t" then -- readability only
    else
      return nil, string.format("'%s' is not a step (use x for a hit and . for a rest)", ch)
    end
  end
  local n = #cells
  if n == 0 then return nil, "no steps" end
  if n ~= M.STEPS then
    if M.STEPS % n ~= 0 then
      return nil, string.format("%d steps; a row needs 16 (or 1, 2, 4 or 8, which repeat)", n)
    end
    for s = n + 1, M.STEPS do cells[s] = cells[(s - 1) % n + 1] end
  end
  return cells
end

-- Parse a whole pattern. Rows are separated by newlines, "/" or ";":
--   "bonk: x...x...x...x... / chomp: ....x.......x... / bpm: 128"
-- Lines starting with # are comments; "name: ..." gives the pattern a title.
-- Returns pattern or nil, error (with the row number and a hint).
function M.parse(text)
  local p = M.empty(120)
  p.name, p.slug = "A Pattern of Your Own", "custom"
  local seen, rowno, any = {}, 0, false
  for raw in (text .. "\n"):gmatch("([^\n/;]*)[\n/;]") do
    rowno = rowno + 1
    local line = raw:gsub("^%s+", ""):gsub("%s+$", "")
    if line ~= "" and line:sub(1, 1) ~= "#" then
      local key, rest = line:match("^([%a%-]+)%s*[:=]%s*(.-)$")
      if not key then
        key, rest = line:match("^([%a%-]+)%s+(.-)$")
      end
      if not key then
        return nil, string.format("row %d: '%s' should look like 'bonk: x...x...x...x...'", rowno, line)
      end
      key = key:lower()
      if key == "bpm" or key == "tempo" then
        local n = tonumber(rest)
        if not n or n ~= math.floor(n) or n < M.MIN_BPM or n > M.MAX_BPM then
          return nil, string.format("row %d: bpm must be a whole number from %d to %d", rowno, M.MIN_BPM, M.MAX_BPM)
        end
        p.bpm = n
      elseif key == "name" or key == "title" then
        p.name = rest
      else
        local inst = by_name[key]
        if not inst then
          local hint = suggest(key)
          return nil, string.format("row %d: nobody in the band is called '%s'%s", rowno, key,
            hint and string.format(". Did you mean %s?", hint) or " (try bonk, chomp, honk, clap, mew)")
        end
        if seen[inst.index] then
          return nil, string.format("row %d: %s has two rows; one each, please", rowno, inst.word)
        end
        local cells, err = M.parse_steps(rest)
        if not cells then return nil, string.format("row %d (%s): %s", rowno, inst.word, err) end
        p.rows[inst.index] = cells
        seen[inst.index] = true
        any = true
      end
    end
  end
  if not any then return nil, "the pattern has no rows (try 'bonk: x...x...x...x...')" end
  return p
end

function M.preset(i)
  local def = M.PRESETS[i]
  if not def then return nil end
  local parts = {}
  for _, inst in ipairs(M.INSTRUMENTS) do
    if def.rows[inst.key] then parts[#parts + 1] = inst.key .. ": " .. def.rows[inst.key] end
  end
  local p = assert(M.parse(table.concat(parts, "\n")))
  p.bpm, p.name, p.slug, p.blurb, p.number = def.bpm, def.name, def.slug, def.blurb, i
  return p
end

-- Turn a PATTERN argument into a pattern: a preset number, a preset name (or a unique start of one),
-- an inline pattern ("bonk: x... / chomp: ...."), or a pattern file.
function M.resolve(arg, readfile)
  if not arg or arg == "" then return M.preset(1) end
  local n = tonumber(arg)
  if n then
    local p = M.preset(n)
    if p then return p end
    return nil, string.format("there is no preset %s (there are %d; try --list)", arg, #M.PRESETS)
  end
  local low = arg:lower()
  local hits = {}
  for i, def in ipairs(M.PRESETS) do
    if def.slug == low then return M.preset(i) end
    if def.slug:sub(1, #low) == low then hits[#hits + 1] = i end
  end
  if #hits == 1 then return M.preset(hits[1]) end
  if #hits > 1 then
    local names = {}
    for _, i in ipairs(hits) do names[#names + 1] = M.PRESETS[i].slug end
    return nil, string.format("'%s' could be %s", arg, table.concat(names, " or "))
  end
  if arg:find("[:=]") then return M.parse(arg) end
  local text = readfile and readfile(arg)
  if text then return M.parse(text) end
  return nil, string.format("'%s' is not a preset, a pattern or a file I can read (try --list)", arg)
end

function M.count(p)
  local per, total = {}, 0
  for i = 1, #M.INSTRUMENTS do
    local c = 0
    for s = 1, M.STEPS do if p.rows[i][s] then c = c + 1 end end
    per[i], total = c, total + c
  end
  return per, total
end

-- The --print page: a grid, a score to read aloud, and a verdict. `paint(text, colour)` adds colour.
function M.render_print(p, paint)
  paint = paint or function(s) return s end
  local out = {}
  local function say(s) out[#out + 1] = s end
  say("THE LAMP-POST DRUM MACHINE (Gallery CXLIV)")
  local title = p.number and string.format('Preset %d: "%s"', p.number, p.name) or string.format('"%s"', p.name)
  say(string.format("%s   %d bpm   %d steps", title, p.bpm, M.STEPS))
  if p.blurb and p.blurb ~= "" then say(p.blurb) end
  say("")
  local head = { string.rep(" ", 13) .. "|" }
  for beat = 1, 4 do head[#head + 1] = tostring(beat) .. " . . . |" end
  say(table.concat(head))
  for i, inst in ipairs(M.INSTRUMENTS) do
    local cells = {}
    for s = 1, M.STEPS do
      cells[#cells + 1] = p.rows[i][s] and paint("X", inst.colour) or "."
      cells[#cells + 1] = (s % 4 == 0) and " |" or " "
    end
    say(string.format("%-6s%-7s|%s  %s", inst.word, inst.role, table.concat(cells), inst.who))
  end
  say("")
  say("SCORE (one bar, to be read aloud)")
  for beat = 1, 4 do
    local words = {}
    for s = (beat - 1) * 4 + 1, beat * 4 do
      local hit = {}
      for i, inst in ipairs(M.INSTRUMENTS) do
        if p.rows[i][s] then hit[#hit + 1] = paint(inst.word, inst.colour) end
      end
      words[#words + 1] = #hit > 0 and table.concat(hit, "+") or "-"
    end
    say(string.format("  beat %d:  %s", beat, table.concat(words, "  ")))
  end
  say("")
  local per, total = M.count(p)
  local tally = {}
  for i, inst in ipairs(M.INSTRUMENTS) do
    tally[#tally + 1] = string.format("%s x%d", inst.word, per[i])
  end
  say(string.format("Tally: %s = %d hits a bar", table.concat(tally, ", "), total))
  local bars_per_minute = p.bpm / 4
  say(string.format("The lamp takes %d bonks a minute at %d bpm.", math.floor(per[1] * bars_per_minute + 0.5), p.bpm))
  local verdict
  if total == 0 then verdict = "Mayor Mittens approves. At last, silence."
  elseif total == per[5] then verdict = "Mayor Mittens approves of her own objection, and of nothing else."
  elseif per[1] >= 12 then verdict = "The lamp has filed a formal complaint with the Goose Ministry."
  elseif per[3] >= 12 then verdict = "Gerald has taken over. The goose is the groove now."
  elseif per[1] >= 4 and per[2] >= 2 then verdict = "Four bonks and a chomp: Flutter calls it a banger. The lamp calls it a dent."
  elseif per[4] > per[2] then verdict = "More applause than music. Sir Bartholomew is clapping at his own clapping."
  else verdict = "Bloop says it is crunchy enough to eat." end
  say("Verdict: " .. verdict)
  say("(This page makes no sound. --wav FILE writes the bar to a WAV file instead.)")
  return table.concat(out, "\n") .. "\n"
end

------------------------------------------------------------------------------------------------
-- The synthesizer. Every voice is a little formula of time; the noise is a seeded LCG,
-- so the same pattern always gives exactly the same bytes.

local sin, exp, pi, floor = math.sin, math.exp, math.pi, math.floor

local function lcg(seed)
  local state = seed
  return function()
    state = (state * 1103515245 + 12345) % 2147483648
    return state / 1073741824 - 1 -- -1 .. 1
  end
end

-- Each voice returns a list of samples (floats, about -1..1).
local VOICES = {}

function VOICES.bonk(rate) -- a moth hits a lamp: a falling thump, then the glass rings
  local out, n, phase = {}, floor(0.35 * rate), 0
  for k = 1, n do
    local t = (k - 1) / rate
    local f = 48 + 110 * exp(-t * 28)
    phase = phase + 2 * pi * f / rate
    local thump = sin(phase) * exp(-t * 9)
    local tink = sin(2 * pi * 2350 * t) * exp(-t * 45) * 0.18
    out[k] = 0.9 * thump + tink
  end
  return out
end

function VOICES.chomp(rate) -- Bloop's jaws: a crunchy burst over a low gulp
  local out, n, noise = {}, floor(0.2 * rate), lcg(7)
  for k = 1, n do
    local t = (k - 1) / rate
    local crunch = noise() * exp(-t * 22) * (((k // 180) % 3 == 1) and 0.35 or 1)
    local gulp = sin(2 * pi * (190 - 60 * t) * t) * exp(-t * 18)
    out[k] = 0.5 * crunch + 0.45 * gulp
  end
  return out
end

function VOICES.honk(rate) -- Gerald, as short as Gerald will go: a nasal buzz with a hiss
  local out, n, noise, prev, phase = {}, floor(0.11 * rate), lcg(23), 0, 0
  for k = 1, n do
    local t = (k - 1) / rate
    phase = phase + 2 * pi * (470 - 120 * t) / rate
    local buzz = sin(phase) + 0.5 * sin(2 * phase) + 0.33 * sin(3 * phase) + 0.25 * sin(5 * phase)
    local nz = noise()
    local hiss = nz - prev
    prev = nz
    out[k] = (0.22 * buzz + 0.15 * hiss) * exp(-t * 30)
  end
  return out
end

function VOICES.clap(rate) -- Sir Bartholomew: three polite pats, never too loud
  local out, n, noise = {}, floor(0.16 * rate), lcg(41)
  local pats = { 0, 0.011, 0.023 }
  for k = 1, n do
    local t = (k - 1) / rate
    local v = 0
    for _, start in ipairs(pats) do
      if t >= start then v = v + exp(-(t - start) * 70) end
    end
    v = v + exp(-t * 14) * 0.3
    out[k] = noise() * v * 0.35
  end
  return out
end

function VOICES.mew(rate) -- Mayor Mittens: a rising, falling, deeply unimpressed mew
  local out, n, phase = {}, floor(0.28 * rate), 0
  for k = 1, n do
    local t = (k - 1) / rate
    local f = 560 + 340 * sin(pi * t / 0.28) + 12 * sin(2 * pi * 7 * t)
    phase = phase + 2 * pi * f / rate
    local env = math.min(1, t * 40) * exp(-t * 6)
    out[k] = (sin(phase) + 0.3 * sin(2 * phase)) * env * 0.32
  end
  return out
end

M.VOICES = VOICES

-- Render `bars` bars of a pattern to a list of 16-bit integer samples.
function M.render(p, bars, rate)
  bars, rate = bars or 2, rate or M.RATE
  local step_len = 60 / p.bpm / 4
  local total = floor(bars * M.STEPS * step_len * rate + 0.4 * rate)
  local mix = {}
  for k = 1, total do mix[k] = 0 end
  local cache = {}
  for bar = 0, bars - 1 do
    for s = 1, M.STEPS do
      local start = floor(((bar * M.STEPS) + (s - 1)) * step_len * rate)
      for i, inst in ipairs(M.INSTRUMENTS) do
        if p.rows[i][s] then
          local v = cache[inst.key]
          if not v then v = VOICES[inst.key](rate); cache[inst.key] = v end
          for k = 1, #v do
            local at = start + k
            if at <= total then mix[at] = mix[at] + v[k] end
          end
        end
      end
    end
  end
  local samples = {}
  for k = 1, total do
    local x = mix[k]
    x = x / (1 + math.abs(x) * 0.6) -- a soft lampshade over the peaks
    local s = floor(x * 30000 + 0.5)
    if s > 32767 then s = 32767 elseif s < -32768 then s = -32768 end
    samples[k] = s
  end
  return samples
end

function M.wav_header(nsamples, rate)
  rate = rate or M.RATE
  local datalen = nsamples * 2
  return string.pack("<c4I4c4c4I4I2I2I4I4I2I2c4I4",
    "RIFF", 36 + datalen, "WAVE", "fmt ", 16, 1, 1, rate, rate * 2, 2, 16, "data", datalen)
end

function M.wav_bytes(p, bars, rate)
  rate = rate or M.RATE
  local samples = M.render(p, bars, rate)
  local parts, chunk = { M.wav_header(#samples, rate) }, 256
  local fmt = "<" .. string.rep("i2", chunk)
  local i = 1
  while i <= #samples do
    local j = math.min(i + chunk - 1, #samples)
    local f = (j - i + 1 == chunk) and fmt or ("<" .. string.rep("i2", j - i + 1))
    parts[#parts + 1] = string.pack(f, table.unpack(samples, i, j))
    i = j + 1
  end
  return table.concat(parts), #samples
end

return M
