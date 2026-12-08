#!/usr/bin/env lua5.4
-- Tests for the Lamp-Post Drum Machine. Run from anywhere:  lua5.4 projects/drum-machine/test.lua
-- They never play a sound: the WAVs are checked as bytes and the one written to scratch/ is removed.

local here = (arg and arg[0] or ""):match("^(.*)/[^/]*$") or "."
package.path = here .. "/?.lua;" .. package.path
local L = require("lamppost")

local passed, failed = 0, 0
local function check(name, ok, detail)
  if ok then passed = passed + 1; print("  ok    " .. name)
  else failed = failed + 1; print("  FAIL  " .. name .. (detail and ("  (" .. tostring(detail) .. ")") or "")) end
end

local function q(s) return "'" .. s:gsub("'", "'\\''") .. "'" end
local DRUM = q(here .. "/drum.lua")
local function run(args, env)
  local h = io.popen((env or "") .. " lua5.4 " .. DRUM .. " " .. args .. " 2>&1")
  local out = h:read("a")
  local ok, _, code = h:close()
  return out, ok and 0 or code
end
local function row(p, name) return p.rows[L.by_name[name].index] end
local function steps(cells) local t = {} for s = 1, 16 do t[s] = cells[s] and "x" or "." end return table.concat(t) end

print("pattern parsing")
local p, err = L.parse("bonk: x...x...x...x... / chomp: ....x.......x... ; bpm: 128")
check("an inline pattern parses", p ~= nil, err)
check("bonk row is right", p and steps(row(p, "bonk")) == "x...x...x...x...")
check("chomp row is right", p and steps(row(p, "chomp")) == "....x.......x...")
check("bpm is read", p and p.bpm == 128)
check("rows not given are silent", p and steps(row(p, "mew")) == "................")
p = L.parse("kick x.\nhihat: x . | . .\n# a comment\nMITTENS: ........ ...x....")
check("aliases, short rows repeat, | and spaces ignored", p and steps(row(p, "bonk")) == "x.x.x.x.x.x.x.x."
  and steps(row(p, "honk")) == "x...x...x...x..." and steps(row(p, "mew")) == "...........x....", p and steps(row(p, "honk")))
local _, e1 = L.parse("bnok: x...")
check("unknown player gets a 'did you mean'", e1 and e1:find("Did you mean bonk%?"), e1)
local _, e2 = L.parse("bonk: x...x")
check("5 steps is refused", e2 and e2:find("5 steps"), e2)
local _, e3 = L.parse("bonk: x?..")
check("a strange step character is refused", e3 and e3:find("'%?' is not a step"), e3)
local _, e4 = L.parse("bonk: x / chomp: x / kick: .")
check("two rows for one player are refused, with the row number", e4 and e4:find("row 3") and e4:find("BONK has two rows"), e4)
local _, e5 = L.parse("bpm: 900 / bonk: x")
check("silly tempos are refused", e5 and e5:find("bpm must be"), e5)
check("an empty pattern is refused", L.parse("# nothing\n") == nil)

print("presets")
for i, def in ipairs(L.PRESETS) do
  local pp = L.preset(i)
  local good = pp and pp.bpm == def.bpm
  for _, r in ipairs(pp and pp.rows or {}) do good = good and #r == 16 end
  check(("preset %d (%s) has five 16-step rows"):format(i, def.slug), good and #pp.rows == 5)
end
check("resolve by number", L.resolve("3").slug == "gerald-goose-step")
check("resolve by the start of a name", L.resolve("moth").slug == "moth-disco")
local amb, ea = L.resolve("b")
check("an ambiguous start is refused", amb == nil and ea:find("could be"), ea)
check("no preset 99", L.resolve("99") == nil)

print("the WAV")
local bytes, n = L.wav_bytes(L.preset(1), 1)
local riff, size, wave, fmt, fmtlen, pcm, ch, rate, brate, align, bits, data, dlen = string.unpack("<c4I4c4c4I4I2I2I4I4I2I2c4I4", bytes)
check("RIFF / WAVE / fmt / data tags", riff == "RIFF" and wave == "WAVE" and fmt == "fmt " and data == "data")
check("RIFF size is the file length minus 8", size == #bytes - 8, size .. " vs " .. (#bytes - 8))
check("PCM, mono, 22050 Hz, 16-bit", fmtlen == 16 and pcm == 1 and ch == 1 and rate == 22050 and bits == 16)
check("byte rate and block align", brate == 44100 and align == 2)
check("data length is two bytes a sample", dlen == n * 2 and #bytes == 44 + dlen)
local seconds = n / 22050
check("one bar at 120 bpm is 2 s plus a 0.4 s tail", math.abs(seconds - 2.4) < 0.01, seconds)
local peak, sq = 0, 0
for i = 45, #bytes - 1, 2 do local s = string.unpack("<i2", bytes, i); peak = math.max(peak, math.abs(s)); sq = sq + s * s end
check("it is not silent, and not clipped flat", peak > 8000 and peak < 32767, peak)
check("the same pattern always gives the same bytes", L.wav_bytes(L.preset(1), 1) == bytes)
local silent = L.wav_bytes(L.empty(120), 1)
local allzero = not silent:sub(45):find("[^\0]")
check("an empty pattern is pure silence", allzero)
local wavpath = here .. "/../../scratch/drum-machine-test.wav"
os.execute("mkdir -p " .. q(here .. "/../../scratch"))
local out, code = run("--wav " .. q(wavpath) .. " 2 --bars 1")
local f = io.open(wavpath, "rb")
local filebytes = f and f:read("a") or ""
if f then f:close() end
os.remove(wavpath)
check("--wav FILE writes a file and says nothing was played", code == 0 and out:find("Nothing was played"), out)
check("--wav file header is consistent", filebytes:sub(1, 4) == "RIFF" and string.unpack("<I4", filebytes, 5) == #filebytes - 8)

print("--print")
local expected = io.open(here .. "/test/expected-four-on-the-lamp.txt"):read("a")
local t0 = os.time()
local printed, pc = run("--print four-on-the-lamp", "NO_COLOR=1")
check("--print matches test/expected-four-on-the-lamp.txt", pc == 0 and printed == expected)
check("--print by number gives the same page", (run("--print 1", "NO_COLOR=1")) == expected)
check("no escape codes under NO_COLOR", not printed:find("\27"))
local piped = run("--print 6", "")
check("no escape codes when piped, even without NO_COLOR", not piped:find("\27"))
check("no terminal bell anywhere", not printed:find("\7") and not piped:find("\7"))
check("the score reads aloud", printed:find("beat 2:  BONK%+CHOMP  %-  HONK  %-"))
local inline = run("--print 'bonk: x / name: Every Step Bonked'", "NO_COLOR=1")
check("--print takes an inline pattern", inline:find('"Every Step Bonked"') and inline:find("480 bonks a minute") and inline:find("complaint"), inline)
local bad, bc = run("--print 'bnk: x'")
check("a bad pattern exits 2 with a hint", bc == 2 and bad:find("Did you mean bonk"), bad)
local _, playc = run("--play </dev/null", "")
check("--play refuses politely without a terminal", playc == 2)
check("--print and friends ran in well under 10 seconds", os.time() - t0 < 10)

print("silence")
local src = io.open(here .. "/drum.lua"):read("a") .. io.open(here .. "/lamppost.lua"):read("a")
local players = { "aplay", "paplay", "pw%-play", "afplay", "ffplay", "mpv ", "sox ", "speaker%-test", "\\a", "\\7" }
local found
for _, w in ipairs(players) do if src:find(w) then found = w end end
check("no audio player or bell is ever called", not found, found)

print(("%d passed, %d failed"):format(passed, failed))
os.exit(failed == 0 and 0 or 1)
