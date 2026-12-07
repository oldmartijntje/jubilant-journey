# frozen_string_literal: true

# ruby -w test/test_glee_club.rb
require 'minitest/autorun'
require 'tmpdir'
require_relative '../glee_club'

ROOT = File.expand_path('..', __dir__)

module Fixtures
  def self.book
    @book ||= GleeClub::Songbook.load(File.join(ROOT, 'songs.rb'))
  end

  # Each song rendered and mixed once: { title => [left, right, peak] }.
  def self.mixes
    @mixes ||= book.songs.to_h { |s| [s.title, GleeClub::Synth.mix(*GleeClub::Synth.render(s))] }
  end

  def self.little_song(&block)
    GleeClub::Songbook.new.song('Test Pattern', tempo: 120, by: 'Flutter', &block)
  end
end

class TestNotes < Minitest::Test
  def test_note_names_become_midi_numbers
    assert_equal 60, GleeClub.midi(:c4)
    assert_equal 69, GleeClub.midi(:a4)
    assert_equal 73, GleeClub.midi(:cs5)
    assert_equal 58, GleeClub.midi(:bf3)
    assert_equal 24, GleeClub.midi('c1')
    assert_in_delta 440.0, GleeClub.frequency(69), 1e-9
    assert_in_delta 261.6256, GleeClub.frequency(60), 1e-4
  end

  def test_nonsense_is_not_a_note
    %i[h4 c c44 cx4 rest].each do |bad|
      refute GleeClub.note?(bad), bad.inspect
      assert_raises(ArgumentError) { GleeClub.midi(bad) }
    end
  end
end

class TestDsl < Minitest::Test
  def test_honk_rest_and_chord_move_the_cursor
    song = Fixtures.little_song do
      voice :gerald, wave: :square do
        honk :c5, :e5; rest; honk :g5, beats: 2
        chord :c4, :e4, :g4, beats: 0.5
      end
    end
    v = song.voices.first
    assert_equal [[0, 1, 72], [1, 1, 76], [3, 2, 79], [5, 0.5, 60], [5, 0.5, 64], [5, 0.5, 67]],
                 v.events.map { |e| [e.start, e.beats, e.pitch] }
    assert_in_delta 5.5, v.length
    assert_in_delta 5.5 * 0.5 + GleeClub::TAIL, song.duration
  end

  def test_crunch_takes_a_count_or_an_enumerator
    song = Fixtures.little_song do
      voice :bloop, wave: :noise do
        crunch 8.times
        crunch 2, beats: 0.25
        crunch
      end
    end
    events = song.voices.first.events
    assert_equal 11, events.size
    assert(events.all? { |e| e.pitch == :noise })
    assert_in_delta 4.0 + 0.5 + 0.5, song.beats
  end

  def test_bare_note_names_are_honks_via_method_missing
    v = nil
    Fixtures.little_song do
      v = voice(:moth, wave: :sine) do
        c5; fs4 2; bf3 0.5
      end
    end
    assert_equal [[0, 1, 72], [1, 2, 66], [3, 0.5, 58]], v.events.map { |e| [e.start, e.beats, e.pitch] }
    assert_respond_to v, :e5
    refute_respond_to v, :wibble
    assert_raises(NoMethodError) { v.wibble }
    assert_raises(ArgumentError) { v.c5(1, 2) }
  end

  def test_repeat_and_ruby_itself_work_inside_blocks
    song = Fixtures.little_song do
      voice :dusty, wave: :triangle do
        repeat 3 do
          honk :c5, :g5, beats: 0.5
        end
        %i[e5 d5].each { |n| honk n }
      end
    end
    assert_equal [72, 79] * 3 + [76, 74], song.voices.first.events.map(&:pitch)
    assert_in_delta 5.0, song.beats
  end

  def test_the_dsl_says_no_politely
    assert_raises(ArgumentError) { Fixtures.little_song { voice(:x, wave: :kazoo) { rest } } }
    assert_raises(ArgumentError) { Fixtures.little_song { voice(:x, volume: 2) { rest } } }
    assert_raises(ArgumentError) { Fixtures.little_song { voice(:x, pan: -3) { rest } } }
    assert_raises(ArgumentError) { Fixtures.little_song { voice(:x) { honk :c5, beats: 0 } } }
    assert_raises(ArgumentError) { Fixtures.little_song { voice(:x) { rest(-1) } } }
    assert_raises(ArgumentError) { Fixtures.little_song { voice(:x) { honk } } }
    assert_raises(ArgumentError) { Fixtures.little_song { voice(:x) } }
    assert_raises(ArgumentError) { Fixtures.little_song { voice(:x) { rest }; voice(:x) { rest } } }
    assert_raises(ArgumentError) { GleeClub::Songbook.new.song('Too Fast', tempo: 9000, by: 'Bloop') { nil } }
  end
end

class TestSongbook < Minitest::Test
  def test_the_club_has_short_songs_for_every_member
    songs = Fixtures.book.songs
    assert_includes 3..4, songs.size
    songs.each do |s|
      assert_operator s.duration, :<, 20, s.title
      assert_operator s.voices.size, :>=, 2, s.title
    end
    names = songs.flat_map { |s| s.voices.map(&:name) }
    %i[gerald bloop mayor_mittens].each { |n| assert_includes names, n }
    assert(names.any? { |n| n.to_s.include?('moth') }, 'the moths sing too')
    assert_equal songs.size, songs.map(&:slug).uniq.size
    assert_equal 'bloops-crunchy-lullaby', songs[1].slug
  end

  # The node understudy (translate.mjs) wrote score.js from the same
  # songs.rb; evaluating the real Ruby must give exactly the same score.
  def test_score_js_matches_the_ruby_evaluation
    text = File.read(File.join(ROOT, 'score.js'))
    json = text[/GLEE_SCORE = (.*);\s*\z/m, 1]
    refute_nil json, 'score.js should assign globalThis.GLEE_SCORE'
    expected = JSON.parse(json)
    assert_equal 'songs.rb', expected.delete('generatedFrom')
    expected['songs'].each { |s| s.delete('source') }
    assert_equal expected, Fixtures.book.to_score
  end
end

class TestNoise < Minitest::Test
  # The same numbers are asserted in test/glee.test.mjs for the browser.
  def test_seed_and_lcg_match_the_browser
    assert_equal 2_166_136_261, GleeClub.seed('')
    assert_equal 3_826_002_220, GleeClub.seed('a')
    seed = GleeClub.seed('Ode to the Semicolon/bloop')
    assert_equal 4_241_389_407, seed
    rng = GleeClub::Lcg.new(seed)
    [0.995145630557, 0.016771013150, 0.006731462665].each { |x| assert_in_delta x, rng.next_float, 1e-11 }
  end
end

class TestMixing < Minitest::Test
  def test_no_song_clips_and_none_is_silent
    Fixtures.mixes.each do |title, (left, right, peak)|
      assert_operator peak, :<=, GleeClub::HEADROOM + 1e-9, title
      assert_operator peak, :>, 0.1, title
      loudest = (left + right).map { |x| GleeClub::Wav.to_i16(x).abs }.max
      assert_operator loudest, :<, 32_767, "#{title} clips"
    end
  end

  def test_mix_turns_loud_input_down_and_leaves_quiet_input_alone
    left, right, peak = GleeClub::Synth.mix([0.0, 3.0, -1.5], [-6.0, 0.0, 0.0])
    assert_in_delta GleeClub::HEADROOM, peak
    assert_in_delta(-GleeClub::HEADROOM, right[0])
    assert_in_delta GleeClub::HEADROOM / 2, left[1]
    quiet = GleeClub::Synth.mix([0.1, -0.2], [0.05, 0.0])
    assert_equal [[0.1, -0.2], [0.05, 0.0], 0.2], quiet
  end

  def test_panning_puts_voices_where_they_were_asked_to_stand
    song = Fixtures.little_song do
      voice(:left_moth, wave: :sine, pan: -1) { a4 }
    end
    left, right = GleeClub::Synth.render(song)
    assert_operator left.map(&:abs).max, :>, 0.2
    assert_operator right.map(&:abs).max, :<, 1e-12
  end

  def test_wav_samples_are_clamped
    assert_equal 32_767, GleeClub::Wav.to_i16(5.0)
    assert_equal(-32_768, GleeClub::Wav.to_i16(-5.0))
    assert_equal 0, GleeClub::Wav.to_i16(0.0)
  end
end

class TestWav < Minitest::Test
  def test_header_says_16_bit_stereo_pcm
    left = [0.0, 0.5, -0.5]
    right = [1.0, -1.0, 0.25]
    bytes = GleeClub::Wav.encode(left, right)
    assert_equal 44 + 3 * 4, bytes.bytesize
    assert_equal Encoding::BINARY, bytes.encoding
    wav = GleeClub::Wav.parse(bytes)
    assert_equal %w[RIFF WAVE fmt\  data], [wav[:riff], wav[:wave], wav[:fmt], wav[:data_tag]]
    assert_equal bytes.bytesize - 8, wav[:riff_size]
    assert_equal [16, 1, 2, 22_050, 22_050 * 4, 4, 16, 12],
                 wav.values_at(:fmt_size, :format, :channels, :rate, :byte_rate, :align, :bits, :data_size)
    assert_equal [0, 32_767, 16_384, -32_767, -16_384, 8192], wav[:samples]
  end

  def test_render_all_writes_wavs_and_a_songbook
    Dir.mktmpdir('glee') do |dir|
      book = GleeClub::Songbook.new
      book.song('Tiny Honk', tempo: 240, by: 'Gerald') { voice(:gerald) { c5 } }
      book.song('Tiny Crunch', tempo: 240, by: 'Bloop') { voice(:bloop, wave: :noise) { crunch 2.times } }
      result = GleeClub.render_all(book, dir)
      written = JSON.parse(File.read(File.join(dir, 'songbook.json')))
      assert_equal result, written
      assert_equal %w[tiny-honk.wav tiny-crunch.wav], written['songs'].map { |s| s['file'] }
      written['songs'].each do |s|
        bytes = File.binread(File.join(dir, s['file']))
        assert_equal s['bytes'], bytes.bytesize
        assert_equal s['frames'] * 4 + 44, bytes.bytesize
        assert_equal Digest::SHA256.hexdigest(bytes), s['sha256']
        assert_equal s['frames'], (s['duration_s'] * 22_050).ceil
      end
      assert_equal [{ 'name' => 'bloop', 'wave' => 'noise', 'notes' => 2 }], written['songs'][1]['voices']
    end
  end
end

class TestDeterminism < Minitest::Test
  def test_the_same_song_gives_the_same_bytes_every_time
    song = Fixtures.book.songs[1] # Bloop's Crunchy Lullaby: noise and all
    first = GleeClub::Wav.encode(*Fixtures.mixes.fetch(song.title).first(2))
    again = GleeClub::Wav.encode(*GleeClub::Synth.mix(*GleeClub::Synth.render(song)).first(2))
    assert_equal Digest::SHA256.hexdigest(first), Digest::SHA256.hexdigest(again)
    reloaded = GleeClub::Songbook.load(File.join(ROOT, 'songs.rb')).songs[1]
    assert_equal song.to_score, reloaded.to_score
  end
end
