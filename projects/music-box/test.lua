-- lua projects/music-box/test.lua
-- The music box's inspection certificate. No speakers needed.
local here = arg[0]:match("(.*/)") or "./"
package.path = here .. "?.lua;" .. package.path
local M = require("musicbox")

local pass, fail = 0, 0
local function check(name, ok)
  if ok then pass = pass + 1; print("  ✓ " .. name)
  else fail = fail + 1; print("  ✗ " .. name) end
end

-- the scale
check("degree 1 is the tonic", M.deg2semi(1) == 0)
check("degree 8 is an octave up", M.deg2semi(8) == 12)
check("degree 0 is the leading tone below", M.deg2semi(0) == -1)

-- the same seed always plays the same tune
local a, b = M.compose(42), M.compose(42)
local same = a.title == b.title and #a.bars == #b.bars
for i, bar in ipairs(a.bars) do
  for j, n in ipairs(bar.notes) do
    local m = b.bars[i].notes[j]
    if not m or m.deg ~= n.deg or m.t ~= n.t then same = false end
  end
end
check("seed 42 is deterministic", same)
check("different seeds give different tunes", M.compose(1).title .. M.cylinder(M.compose(1)) ~= M.compose(2).title .. M.cylinder(M.compose(2)))

-- every bar of 3/4 adds up to three beats, every tune ends on the tonic
local allThree, allEnd, inRange = true, true, true
for seed = 1, 60 do
  local s = M.compose(seed)
  for _, bar in ipairs(s.bars) do
    local sum = 0
    for _, n in ipairs(bar.notes) do
      sum = sum + n.len
      if n.deg < 1 or n.deg > 12 then inRange = false end
    end
    if math.abs(sum - 3) > 1e-9 then allThree = false end
  end
  local last = s.bars[#s.bars].notes
  if #last ~= 1 or last[1].deg ~= 8 then allEnd = false end
end
check("every bar is three beats long (60 tunes)", allThree)
check("every tune ends on the tonic (60 tunes)", allEnd)
check("melodies stay on the comb (60 tunes)", inRange)

-- the spring winds down: the last bars are slower than the first
local ev, len = M.events(M.compose(7))
local firstBass, bassT = nil, {}
for _, e in ipairs(ev) do if e.voice == "bass" then bassT[#bassT + 1] = e.t end end
local early = bassT[2] - bassT[1]
local late = bassT[#bassT] - bassT[#bassT - 1]
check("the spring winds down (last bar " .. string.format("%.2f", late / early) .. "x slower)", late > early * 1.4)

-- a real WAV comes out
local buf = M.render(M.compose(3))
local wav = M.wav(buf)
local riff, size, wave = string.unpack("<c4I4c4", wav)
check("RIFF/WAVE header", riff == "RIFF" and wave == "WAVE" and size == #wav - 8)
local fmt, _, pcm, ch, rate, _, _, bits = string.unpack("<c4I4I2I2I4I4I2I2", wav, 13)
check("16-bit mono PCM at " .. rate .. " Hz", fmt == "fmt " and pcm == 1 and ch == 1 and bits == 16 and rate == M.RATE)
local peak = 0
for i = 1, #buf do local x = math.abs(buf[i]); if x > peak then peak = x end end
check("no clipping (peak " .. string.format("%.2f", peak) .. ")", peak <= 0.86 and peak > 0.5)
local tail = 0
for i = #buf - 2000, #buf do tail = math.max(tail, math.abs(buf[i])) end
check("silence after the clunk", tail < 0.01)

print(("\n  %d passed, %d failed. %s\n"):format(pass, fail,
  fail == 0 and "Certified: plays one tune, beautifully, then stops." or "The comb is out of tune."))
os.exit(fail == 0 and 0 or 1)
