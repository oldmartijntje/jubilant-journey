# The Gremlin Glee Club songbook (Gallery CXL).
#
# Ruby reads this with instance_eval (see glee_club.rb). So does a small
# node understudy (translate.mjs), which turns it into score.js for the
# WebAudio songbook page, so the songs keep to a plain subset: one
# statement per line or separated by semicolons, blocks open with "do" at
# the end of a line, and comments start with #.

song "Ode to the Semicolon", tempo: 112, by: "Gerald" do
  voice :gerald, wave: :square, volume: 0.35 do
    honk :c5, :e5, :g5; rest; honk :c6, beats: 2
    honk :b5, :a5, :g5, beats: 0.5; rest 0.5; e5 2
    honk :f5, :a5, :c6; rest
    honk :g5, :e5, :d5, beats: 0.5; rest 0.5; c5 4   # the semicolon itself
  end
  voice :bloop, wave: :noise, volume: 0.5, pan: 0.4 do
    repeat 5 do
      crunch 8.times
    end
  end
  voice :moths, wave: :triangle, volume: 0.22, pan: -0.4 do
    chord :c4, :e4, :g4, beats: 4
    chord :g3, :b3, :d4, beats: 4
    chord :f3, :a3, :c4, beats: 4
    chord :g3, :b3, :f4, beats: 4
    chord :c4, :e4, :g4, :c5, beats: 4
  end
end

song "Bloop's Crunchy Lullaby", tempo: 84, by: "Bloop" do
  voice :humming_moths, wave: :sine, volume: 0.4 do
    g4 2; e4; g4; a4 2; g4 2
    e4 2; d4; c4; d4 4
  end
  voice :bloop_bass, wave: :saw, volume: 0.18, pan: -0.3 do
    repeat 2 do
      c3 2; g2 2; a2 2; g2 2
    end
  end
  voice :bloop, wave: :noise, volume: 0.45, pan: 0.5 do
    repeat 7 do
      crunch 2.times, beats: 0.25; rest 1.5   # tucking in the crumbs
    end
    crunch 8.times, beats: 0.25
  end
end

song "Mayor Mittens Requests Silence", tempo: 76, by: "Mayor Mittens" do
  voice :mayor_mittens, wave: :purr, volume: 0.5 do
    rest 4; chord :c3, :g3, beats: 4
    rest 2; f3; e3; rest 3; c3 6   # a long, dignified purr
  end
  voice :gerald, wave: :square, volume: 0.25, pan: 0.5 do
    rest 6; a5 0.5; rest 5.5
    honk :a5, :as5, beats: 0.25; rest 3.5; bf5 0.25   # he cannot help it
  end
  voice :bloop, wave: :noise, volume: 0.5, pan: -0.5 do
    rest 9; crunch 1; rest 6; crunch 3.times, beats: 0.25
  end
end

song "Moth to a Flame (Bonk Remix)", tempo: 144, by: "Dusty, Flutter & Sir Bartholomew" do
  voice :dusty, wave: :triangle, volume: 0.35, pan: -0.6 do
    repeat 4 do
      honk :c5, :e5, :g5, :c6, :g5, :e5, beats: 0.5
    end
    repeat 4 do
      honk :a4, :c5, :e5, :a5, :e5, :c5, beats: 0.5
    end
    chord :c5, :e5, :g5, beats: 4
  end
  voice :flutter, wave: :noise, volume: 0.55, pan: 0.6 do
    repeat 7 do
      rest 3; crunch 1, beats: 1   # BONK
    end
  end
  voice :sir_bartholomew, wave: :saw, volume: 0.2 do
    repeat 2 do
      c3 3; g2 3; a2 3; e2 3
    end
    c3 4
  end
end
