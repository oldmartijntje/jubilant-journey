#!/usr/bin/env lua5.4
-- The Lamp-Post Drum Machine (Gallery CXLIV), by Flutter.
-- A 16-step sequencer in the terminal, where the kick drum is a moth bonking a lamp.
-- It never plays a sound. --wav writes one to a file, and that is as loud as it gets.

local here = (arg and arg[0] or ""):match("^(.*)/[^/]*$") or "."
package.path = here .. "/?.lua;" .. package.path
local L = require("lamppost")

local USAGE = [[
The Lamp-Post Drum Machine (Gallery CXLIV): a silent 16-step sequencer.

  lua5.4 drum.lua --play [PATTERN] [--calm]   the live sequencer (raw terminal; q or Ctrl-C to leave)
  lua5.4 drum.lua --print [PATTERN]           print the grid and the score, then exit
  lua5.4 drum.lua --wav [FILE] [PATTERN]      write two bars to a WAV file (never played).
                                              No FILE: scratch/drum-machine/<preset>.wav
  lua5.4 drum.lua --list                      the presets

  PATTERN is a preset number (1-7), a preset name (or the start of one), a pattern file, or
  an inline pattern:  "bonk: x...x...x...x... / chomp: ....x.......x... / bpm: 128"
  Players: bonk (kick), chomp (snare), honk (hi-hat), clap, mew (tom).

  --bpm N     tempo for --print, --wav and --play (40-240)
  --bars N    bars in the WAV (1-16, default 2)
  --calm      in --play: no flashing words and no lamp, just a playhead that moves
  --no-color  no colour (NO_COLOR=1 does the same)
]]

local function die(msg)
  io.stderr:write("drum-machine: " .. msg .. "\n")
  os.exit(2)
end

local function readfile(path)
  local f = io.open(path, "rb")
  if not f then return nil end
  local t = f:read("a")
  f:close()
  return t
end

-- Arguments ---------------------------------------------------------------------------------
local opts = { mode = nil, pattern = nil, wav = nil, calm = false, colour = true }
do
  local i, rest = 1, {}
  while i <= #arg do
    local a = arg[i]
    if a == "--play" or a == "--print" or a == "--list" or a == "--help" or a == "-h" then
      opts.mode = (a == "-h") and "--help" or a
    elseif a == "--wav" then
      opts.mode = "--wav"
      local nxt = arg[i + 1]
      if nxt and nxt:sub(1, 2) ~= "--" and nxt:lower():match("%.wav$") then
        opts.wav = nxt
        i = i + 1
      end
    elseif a == "--calm" then opts.calm = true
    elseif a == "--no-color" or a == "--no-colour" then opts.colour = false
    elseif a == "--bpm" or a == "--bars" then
      local n = tonumber(arg[i + 1] or "")
      if not n then die(a .. " needs a number") end
      opts[a:sub(3)] = n
      i = i + 1
    elseif a:sub(1, 2) == "--" then
      die("I don't know " .. a .. " (try --help)")
    else
      rest[#rest + 1] = a
    end
    i = i + 1
  end
  if #rest > 1 then die("one PATTERN at a time, please (quote inline patterns)") end
  opts.pattern = rest[1]
end

if os.getenv("NO_COLOR") and os.getenv("NO_COLOR") ~= "" then opts.colour = false end
if os.getenv("TERM") == "dumb" then opts.colour = false end

if not opts.mode or opts.mode == "--help" then
  io.write(USAGE)
  os.exit(opts.mode and 0 or 2)
end

if opts.mode == "--list" then
  for i, def in ipairs(L.PRESETS) do
    io.write(string.format("  %d  %-28s %3d bpm  %s\n", i, def.slug, def.bpm, def.name))
  end
  os.exit(0)
end

local pattern, err = L.resolve(opts.pattern, readfile)
if not pattern then die(err) end
if opts.bpm then
  if opts.bpm ~= math.floor(opts.bpm) or opts.bpm < L.MIN_BPM or opts.bpm > L.MAX_BPM then
    die(string.format("--bpm must be a whole number from %d to %d", L.MIN_BPM, L.MAX_BPM))
  end
  pattern.bpm = opts.bpm
end

local function is_tty(fd) return os.execute("test -t " .. fd) == true end

-- --print ------------------------------------------------------------------------------------
if opts.mode == "--print" then
  local paint
  if opts.colour and is_tty(1) then
    paint = function(s, c) return string.format("\27[1;%dm%s\27[0m", c, s) end
  end
  io.write(L.render_print(pattern, paint))
  os.exit(0)
end

-- --wav --------------------------------------------------------------------------------------
local function scratch_dir()
  local root = here:match("^(.-)/?projects/drum%-machine/?$")
  if root == "" then root = "." end
  local d = (root or (here .. "/../..")) .. "/scratch/drum-machine"
  if d:sub(1, 2) == "./" then d = d:sub(3) end
  os.execute("mkdir -p '" .. d:gsub("'", "'\\''") .. "'")
  return d
end

local function write_wav(p, path, bars)
  local bytes, n = L.wav_bytes(p, bars)
  local f, e = io.open(path, "wb")
  if not f then return nil, e end
  f:write(bytes)
  f:close()
  return n
end

if opts.mode == "--wav" then
  local bars = opts.bars or 2
  if bars ~= math.floor(bars) or bars < 1 or bars > 16 then die("--bars must be 1 to 16") end
  local path = opts.wav or (scratch_dir() .. "/" .. pattern.slug .. ".wav")
  local n, e = write_wav(pattern, path, bars)
  if not n then die("could not write " .. path .. ": " .. tostring(e)) end
  io.write(string.format("Wrote %s: %d bars of \"%s\" at %d bpm, %.2f seconds, %d Hz mono 16-bit.\n",
    path, bars, pattern.name, pattern.bpm, n / L.RATE, L.RATE))
  io.write("Nothing was played. Open it yourself, at a volume the lamp would approve of.\n")
  os.exit(0)
end

-- --play -------------------------------------------------------------------------------------
if not is_tty(0) or not is_tty(1) then
  die("--play needs a real terminal (try --print for a plain page)")
end
if os.execute("command -v bash >/dev/null 2>&1") ~= true then
  die("--play needs bash for its metronome (try --print)")
end

local saved = io.popen("stty -g 2>/dev/null"):read("l") or ""
if not saved:match("^[%w:]+$") then die("could not read the terminal settings (stty -g)") end

-- The metronome: a little bash loop that writes "\0<time>\n" every 15 ms, merged with your
-- keystrokes (cat reads the tty) into one pipe, so a single blocking read sees both.
local METRONOME = [[exec bash -c 'exec 9<> <(:); ]] ..
  [[while printf "\0%s\n" "$EPOCHREALTIME"; do read -t 0.015 -u 9; done & echo "$$ $!"; exec cat']]
local pipe, pids

local function restore()
  if pids then os.execute("kill " .. pids .. " 2>/dev/null") pids = nil end
  if pipe then pcall(pipe.close, pipe) pipe = nil end
  os.execute("stty " .. saved .. " 2>/dev/null")
  io.write("\27[0m\27[?25h\27[?1049l")
  io.flush()
end

os.execute("stty raw -echo -isig min 1 time 0")
io.write("\27[?1049h\27[?25l\27[2J")
pipe = io.popen(METRONOME, "r")
local first = pipe:read("l") or ""
local a, b = first:match("^(%d+) (%d+)$")
if not a then restore() die("the metronome would not start") end
pids = a .. " " .. b

local colour = opts.colour
local function paint(s, c, bold)
  if not colour then return s end
  return string.format("\27[%s%dm%s\27[0m", bold and "1;" or "", c, s)
end

local state = {
  p = L.copy(pattern), row = 1, col = 1, step = 1, playing = true,
  last = nil, acc = 0, msg = "space toggles a step; 1-7 load a preset; q leaves",
}

local function draw()
  local p, out = state.p, {}
  local function line(s) out[#out + 1] = s .. "\27[K" end
  line(paint(" THE LAMP-POST DRUM MACHINE", 33, true) .. "  Gallery CXLIV" .. (opts.calm and "  (calm)" or ""))
  line(string.format(" %s   %d bpm   %s", p.number and ("preset " .. p.number .. ": " .. p.name) or p.name,
    p.bpm, state.playing and "playing" or "paused"))
  line("")
  local head = { "                 " }
  for s = 1, L.STEPS do head[#head + 1] = (s % 4 == 1) and string.format(" %d ", (s - 1) // 4 + 1) or " . " end
  line(table.concat(head))
  for i, inst in ipairs(L.INSTRUMENTS) do
    local cells = {}
    for s = 1, L.STEPS do
      local on = p.rows[i][s]
      local mark = on and "x" or "."
      if on then mark = paint("x", inst.colour, true) end
      if i == state.row and s == state.col then
        cells[#cells + 1] = "[" .. mark .. "]"
      else
        cells[#cells + 1] = " " .. mark .. " "
      end
    end
    local word = ""
    if not opts.calm and state.playing and p.rows[i][state.step] then
      word = paint(inst.word .. "!", inst.colour, true)
    end
    line(string.format(" %s %-6s%-7s%s  %s", i == state.row and ">" or " ", inst.word, "(" .. inst.role .. ")",
      table.concat(cells), word))
  end
  line(" " .. string.rep(" ", 16) .. string.rep("   ", state.step - 1) .. " ^ ")
  line("")
  if not opts.calm then
    local bonk = state.playing and p.rows[1][state.step]
    line("        " .. (bonk and paint("\\ | /", 33, true) or "     "))
    line("        " .. (bonk and paint(" (*) ", 33, true) or " (o) ") .. (bonk and "  <- bonk" or ""))
    line("         | |")
  else
    line("") line("") line("")
  end
  line("")
  line(" arrows move   space toggle   +/- tempo   1-7 presets   p pause   c clear   w write WAV   q quit")
  line(" " .. state.msg)
  io.write("\27[H" .. table.concat(out, "\r\n") .. "\27[J")
  io.flush()
end

local function handle(key)
  local p = state.p
  if key == "q" or key == "Q" or key == "\3" or key == "\4" then return false
  elseif key == "up" or key == "k" then state.row = (state.row - 2) % #L.INSTRUMENTS + 1
  elseif key == "down" or key == "j" then state.row = state.row % #L.INSTRUMENTS + 1
  elseif key == "left" or key == "h" then state.col = (state.col - 2) % L.STEPS + 1
  elseif key == "right" or key == "l" then state.col = state.col % L.STEPS + 1
  elseif key == " " or key == "x" or key == "\r" then
    p.rows[state.row][state.col] = not p.rows[state.row][state.col]
    local inst = L.INSTRUMENTS[state.row]
    state.msg = string.format("%s on step %d: %s", inst.word, state.col, p.rows[state.row][state.col] and "on" or "off")
  elseif key == "+" or key == "=" then
    p.bpm = math.min(L.MAX_BPM, p.bpm + 5); state.msg = "faster: the moths flap harder"
  elseif key == "-" or key == "_" then
    p.bpm = math.max(L.MIN_BPM, p.bpm - 5); state.msg = "slower: the moths take a breather"
  elseif key:match("^[1-9]$") and L.PRESETS[tonumber(key)] then
    state.p = L.preset(tonumber(key)); state.msg = "loaded: " .. state.p.blurb
  elseif key == "p" then
    state.playing = not state.playing; state.msg = state.playing and "playing" or "paused (the lamp rests)"
  elseif key == "c" then
    local keep = state.p.bpm
    state.p = L.empty(keep); state.msg = "cleared. Mayor Mittens is delighted"
  elseif key == "w" then
    local path = scratch_dir() .. "/live.wav"
    local n = write_wav(state.p, path, 2)
    state.msg = n and ("wrote " .. path .. " (not played)") or "could not write the WAV"
  end
  return true
end

local function main()
  draw()
  while true do
    local c = pipe:read(1)
    if not c then return end
    if c == "\0" then
      local t = (pipe:read("l") or ""):gsub(",", ".")
      local now = tonumber(t)
      if now and state.last then
        local dt = math.min(now - state.last, 0.5)
        if state.playing then
          state.acc = state.acc + dt
          local step_len = 60 / state.p.bpm / 4
          if state.acc >= step_len then
            state.acc = state.acc - step_len
            if state.acc > step_len then state.acc = 0 end
            state.step = state.step % L.STEPS + 1
            draw()
          end
        end
      end
      state.last = now or state.last
    else
      local key = c
      if c == "\27" then
        -- An arrow arrives as ESC [ A in one go; a lone ESC is followed by a metronome tick.
        local c2 = pipe:read(1)
        if c2 == "\0" then pipe:read("l") end
        if c2 == "[" or c2 == "O" then
          local c3 = pipe:read(1)
          if c3 == "\0" then pipe:read("l") end
          key = ({ A = "up", B = "down", C = "right", D = "left" })[c3] or "?"
        else
          key = "?"
        end
      end
      if not handle(key) then return end
      draw()
    end
  end
end

local ok, e = pcall(main)
restore()
if not ok and not tostring(e):match("interrupted") then
  io.stderr:write("drum-machine: " .. tostring(e) .. "\n")
  os.exit(1)
end
io.write("The lamp is off. Goodnight from the Lamp-Post Drum Machine.\n")
