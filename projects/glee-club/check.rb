#!/usr/bin/env ruby
# frozen_string_literal: true

# Checks the rendered WAVs against songbook.json, then prints a Markdown
# programme (for $GITHUB_STEP_SUMMARY) on stdout. Exits 1 on any squawk.
#   ruby check.rb [out-dir]

require_relative 'glee_club'

dir = ARGV[0] || File.join(__dir__, 'out')
songbook = JSON.parse(File.read(File.join(dir, 'songbook.json')))
squawks = []
rows = []

songbook.fetch('songs').each do |s|
  path = File.join(dir, s.fetch('file'))
  bytes = File.binread(path)
  wav = GleeClub::Wav.parse(bytes)
  say = ->(msg) { squawks << "#{s['file']}: #{msg}" }
  say.call('not a RIFF/WAVE file') unless wav[:riff] == 'RIFF' && wav[:wave] == 'WAVE' && wav[:fmt] == 'fmt ' && wav[:data_tag] == 'data'
  say.call('not 16-bit stereo PCM at 22050 Hz') unless [wav[:format], wav[:channels], wav[:rate], wav[:bits]] == [1, 2, 22_050, 16]
  say.call('RIFF size is wrong') unless wav[:riff_size] == bytes.bytesize - 8
  say.call('data size is wrong') unless wav[:data_size] == bytes.bytesize - 44 && wav[:data_size] == s['frames'] * 4
  say.call('sha256 does not match songbook.json') unless Digest::SHA256.hexdigest(bytes) == s['sha256']
  seconds = wav[:samples].size / 2.0 / wav[:rate]
  say.call("lasts #{seconds} s, songbook says #{s['duration_s']}") unless (seconds - s['duration_s']).abs < 0.01
  say.call('longer than 20 s') unless seconds < 20
  peak = wav[:samples].map(&:abs).max
  say.call("clips (peak #{peak})") if peak >= 32_767
  say.call("too quiet (peak #{peak})") if peak < 3_000
  dbfs = 20 * Math.log10(peak / 32_767.0)
  voices = s['voices'].map { |v| "#{v['name']} (#{v['wave']}, #{v['notes']})" }.join(', ')
  rows << "| #{s['title']} | #{s['by']} | #{voices} | #{s['tempo']} | #{format('%.2f', seconds)} s | " \
          "#{format('%.1f', dbfs)} dBFS | `#{s['file']}` (#{(bytes.bytesize / 1024.0).round} KiB) |"
end

puts '| Song | By | Voices (wave, notes) | Tempo | Length | Peak | File |'
puts '|---|---|---|---:|---:|---:|---|'
puts rows
puts
if squawks.empty?
  puts "#{rows.size} songs, 0 squawks. The WAVs are in the **glee-club-songs** artifact; the museum page plays the same score in WebAudio."
else
  warn squawks
  puts "**#{squawks.size} squawks:** #{squawks.join('; ')}"
  exit 1
end
