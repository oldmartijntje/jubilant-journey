#!/usr/bin/env ruby
# frozen_string_literal: true

# Renders the Gremlin Glee Club's songbook to 16-bit stereo WAV files.
#   ruby render.rb [out-dir]      (default: out/)

require_relative 'glee_club'

dir = ARGV[0] || File.join(__dir__, 'out')
book = GleeClub::Songbook.load(File.join(__dir__, 'songs.rb'))
started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
songbook = GleeClub.render_all(book, dir)
elapsed = Process.clock_gettime(Process::CLOCK_MONOTONIC) - started

songbook['songs'].each do |s|
  puts "#{s['title'].ljust(34)} #{format('%6.2f', s['duration_s'])} s  peak #{format('%.3f', s['peak'])}  #{s['file']}"
end
puts "The club sang #{songbook['songs'].size} songs into #{dir} in #{format('%.1f', elapsed)} s of pure Ruby."
