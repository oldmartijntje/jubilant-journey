# frozen_string_literal: true

# The Gremlin Glee Club (Gallery CXL), conducted by Flutter.
#
# A little song DSL, a pure-Ruby synthesizer, and a 16-bit PCM WAV encoder.
# No gems: only the standard library (json, digest).
#
#   song "Ode to the Semicolon", tempo: 112, by: "Gerald" do
#     voice :gerald, wave: :square do
#       honk :c5, :e5, :g5; rest; honk :c6, beats: 2
#     end
#     voice :bloop, wave: :noise do
#       crunch 8.times
#     end
#   end
#
# Inside a voice: honk (notes one after another), chord (notes together),
# rest, crunch (noise bursts), repeat n do ... end, and any note name on
# its own (c5, fs4 2, bf3 0.5) thanks to method_missing.

require 'json'
require 'digest'

module GleeClub
  SAMPLE_RATE = 22050
  WAVES = %i[square triangle saw sine noise purr].freeze
  NOTE = /\A([a-g])(s|f)?(\d)\z/
  STEPS = { 'c' => 0, 'd' => 2, 'e' => 4, 'f' => 5, 'g' => 7, 'a' => 9, 'b' => 11 }.freeze
  HEADROOM = 0.89 # loudest sample after mixing, about -1 dBFS
  TAIL = 0.25 # seconds of silence after the last beat

  Event = if defined?(Data) && Data.respond_to?(:define)
            Data.define(:start, :beats, :pitch)
          else
            Struct.new(:start, :beats, :pitch, keyword_init: true)
          end

  def self.midi(name)
    m = NOTE.match(name.to_s)
    raise ArgumentError, "Not a note: #{name.inspect} (try :c4, :fs5, :bf3)" unless m

    12 * (m[3].to_i + 1) + STEPS.fetch(m[1]) + { 's' => 1, 'f' => -1 }.fetch(m[2], 0)
  end

  def self.note?(name)
    NOTE.match?(name.to_s)
  end

  def self.frequency(midi)
    440.0 * 2**((midi - 69) / 12.0)
  end

  # Whole floats print as integers in the songbook (4.0 -> 4).
  def self.tidy(number)
    number == number.to_i ? number.to_i : number.to_f
  end

  # FNV-1a over the UTF-8 bytes: the same seed in Ruby and in the browser.
  def self.seed(text)
    text.to_s.unpack('C*').reduce(2_166_136_261) { |h, b| ((h ^ b) * 16_777_619) & 0xffffffff }
  end

  # A tiny LCG (Numerical Recipes constants), so Bloop's crunches are reproducible.
  class Lcg
    def initialize(seed)
      @state = seed & 0xffffffff
    end

    def next_float
      @state = (@state * 1_664_525 + 1_013_904_223) & 0xffffffff
      @state / 4_294_967_296.0
    end
  end

  # One singer. Every method moves the cursor along the score, in beats.
  class Voice
    attr_reader :name, :wave, :volume, :pan, :events, :length

    def initialize(name, wave: :square, volume: 0.3, pan: 0.0)
      raise ArgumentError, "Unknown wave #{wave.inspect} (try #{WAVES.join(', ')})" unless WAVES.include?(wave)
      raise ArgumentError, "volume must be in 0..1, not #{volume.inspect}" unless volume.is_a?(Numeric) && volume.between?(0, 1)
      raise ArgumentError, "pan must be in -1..1, not #{pan.inspect}" unless pan.is_a?(Numeric) && pan.between?(-1, 1)

      @name = name
      @wave = wave
      @volume = volume.to_f
      @pan = pan.to_f
      @events = []
      @length = 0.0
    end

    def honk(*notes, beats: 1)
      raise ArgumentError, 'honk needs at least one note' if notes.empty?

      notes.each { |n| play([GleeClub.midi(n)], beats) }
      self
    end

    def chord(*notes, beats: 1)
      raise ArgumentError, 'chord needs at least one note' if notes.empty?

      play(notes.map { |n| GleeClub.midi(n) }, beats)
    end

    def rest(beats = 1)
      check_beats(beats)
      @length += beats
      self
    end

    # crunch 8 or crunch 8.times (any Enumerable works: its count is used).
    def crunch(times = 1, beats: 0.5)
      count = times.is_a?(Integer) ? times : times.count
      raise ArgumentError, "crunch needs a positive count, not #{times.inspect}" unless count.positive?

      count.times { play([:noise], beats) }
      self
    end

    def repeat(times, &block)
      raise ArgumentError, 'repeat needs a block' unless block

      times.times { instance_eval(&block) }
      self
    end

    # c5, fs4 2, bf3 0.5: a bare note name is a honk.
    def method_missing(name, *args)
      return super unless GleeClub.note?(name)
      raise ArgumentError, "#{name} takes at most one argument (beats)" if args.size > 1

      honk(name, beats: args.fetch(0, 1))
    end

    def respond_to_missing?(name, include_private = false)
      GleeClub.note?(name) || super
    end

    def to_score
      {
        'name' => name.to_s, 'wave' => wave.to_s, 'volume' => GleeClub.tidy(volume), 'pan' => GleeClub.tidy(pan),
        'beats' => GleeClub.tidy(length),
        'events' => events.map { |e| [GleeClub.tidy(e.start), GleeClub.tidy(e.beats), e.pitch == :noise ? 'noise' : e.pitch] }
      }
    end

    private

    def check_beats(beats)
      raise ArgumentError, "beats must be a positive number, not #{beats.inspect}" unless beats.is_a?(Numeric) && beats.positive?
    end

    def play(pitches, beats)
      check_beats(beats)
      pitches.each { |p| @events << Event.new(start: @length, beats: beats.to_f, pitch: p) }
      @length += beats
      self
    end
  end

  class Song
    attr_reader :title, :tempo, :by, :voices

    def initialize(title, tempo:, by:)
      raise ArgumentError, "tempo must be in 30..300, not #{tempo.inspect}" unless tempo.is_a?(Numeric) && tempo.between?(30, 300)

      @title = title
      @tempo = tempo
      @by = by
      @voices = []
    end

    def voice(name, **options, &block)
      raise ArgumentError, "voice #{name.inspect} needs a block" unless block
      raise ArgumentError, "two voices called #{name.inspect}" if voices.any? { |v| v.name == name }

      v = Voice.new(name, **options)
      v.instance_eval(&block)
      @voices << v
      v
    end

    def beats
      voices.map(&:length).max || 0
    end

    def seconds_per_beat
      60.0 / tempo
    end

    def duration
      beats * seconds_per_beat + TAIL
    end

    def slug
      title.downcase.delete("'").gsub(/[^a-z0-9]+/, '-').gsub(/\A-|-\z/, '')
    end

    def to_score
      { 'title' => title, 'by' => by, 'tempo' => tempo, 'voices' => voices.map(&:to_score) }
    end
  end

  class Songbook
    attr_reader :songs

    def self.load(path)
      book = new
      book.instance_eval(File.read(path), path)
      book
    end

    def initialize
      @songs = []
    end

    def song(title, tempo:, by:, &block)
      raise ArgumentError, "song #{title.inspect} needs a block" unless block

      s = Song.new(title, tempo: tempo, by: by)
      s.instance_eval(&block)
      @songs << s
      s
    end

    def to_score
      { 'songs' => songs.map(&:to_score) }
    end
  end

  module Synth
    ATTACK = 0.005
    RELEASE = 0.02
    GATE = 0.92
    NOISE_DECAY = 0.06
    PURR_HZ = 25.0
    WAVE_GAIN = { square: 0.5, saw: 0.6, triangle: 1.0, sine: 1.0, purr: 1.0, noise: 0.7 }.freeze

    module_function

    def oscillate(wave, phase)
      case wave
      when :square then phase < 0.5 ? 1.0 : -1.0
      when :saw then 2.0 * phase - 1.0
      when :sine then Math.sin(2 * Math::PI * phase)
      else 1.0 - 4.0 * (phase - 0.5).abs # triangle, purr (and noise voices asked to honk)
      end
    end

    def envelope(t, len)
      attack = t < ATTACK ? t / ATTACK : 1.0
      release = len - t < RELEASE ? (len - t) / RELEASE : 1.0
      [attack, release].min.clamp(0.0, 1.0)
    end

    # Returns [left, right], arrays of floats, before mixing.
    def render(song, rate: SAMPLE_RATE)
      n = (song.duration * rate).ceil
      left = Array.new(n, 0.0)
      right = Array.new(n, 0.0)
      spb = song.seconds_per_beat
      song.voices.each do |voice|
        angle = (voice.pan + 1) * Math::PI / 4
        gl = Math.cos(angle)
        gr = Math.sin(angle)
        gain = voice.volume * WAVE_GAIN.fetch(voice.wave)
        rng = Lcg.new(GleeClub.seed("#{song.title}/#{voice.name}"))
        voice.events.each do |ev|
          len = ev.beats * spb * GATE
          first = (ev.start * spb * rate).round
          count = (len * rate).round
          freq = ev.pitch == :noise ? nil : GleeClub.frequency(ev.pitch)
          phase = 0.0
          count.times do |i|
            idx = first + i
            break if idx >= n

            t = i.fdiv(rate)
            if freq
              s = oscillate(voice.wave, phase)
              s *= 0.6 + 0.4 * Math.sin(2 * Math::PI * PURR_HZ * t) if voice.wave == :purr
              phase = (phase + freq / rate) % 1.0
            else
              s = (rng.next_float * 2 - 1) * Math.exp(-t / NOISE_DECAY)
            end
            amp = s * envelope(t, len) * gain
            left[idx] += amp * gl
            right[idx] += amp * gr
          end
        end
      end
      [left, right]
    end

    # Scales the mix down (never up) so the loudest sample is at most HEADROOM.
    # Returns [left, right, peak_after].
    def mix(left, right)
      peak = [left.map(&:abs).max || 0.0, right.map(&:abs).max || 0.0].max
      gain = peak > HEADROOM ? HEADROOM / peak : 1.0
      [left.map { |x| x * gain }, right.map { |x| x * gain }, peak * gain]
    end
  end

  module Wav
    HEADER = 'a4Va4a4VvvVVvva4V'

    module_function

    def to_i16(x)
      (x * 32_767).round.clamp(-32_768, 32_767)
    end

    def encode(left, right, rate: SAMPLE_RATE)
      raise ArgumentError, 'channels differ in length' unless left.size == right.size

      pcm = Array.new(left.size * 2)
      left.each_index do |i|
        pcm[2 * i] = to_i16(left[i])
        pcm[2 * i + 1] = to_i16(right[i])
      end
      data = pcm.pack('s<*')
      header = ['RIFF', 36 + data.bytesize, 'WAVE', 'fmt ', 16, 1, 2, rate, rate * 4, 4, 16, 'data', data.bytesize].pack(HEADER)
      header + data
    end

    def parse(bytes)
      riff, riff_size, wave, fmt, fmt_size, format, channels, rate, byte_rate, align, bits, data_tag, data_size =
        bytes.unpack(HEADER)
      {
        riff: riff, riff_size: riff_size, wave: wave, fmt: fmt, fmt_size: fmt_size, format: format,
        channels: channels, rate: rate, byte_rate: byte_rate, align: align, bits: bits,
        data_tag: data_tag, data_size: data_size, samples: bytes.byteslice(44, data_size).unpack('s<*')
      }
    end
  end

  # Renders every song into dir and writes songbook.json. Returns the songbook hash.
  def self.render_all(book, dir)
    Dir.mkdir(dir) unless Dir.exist?(dir)
    entries = book.songs.map do |song|
      left, right, peak = Synth.mix(*Synth.render(song))
      bytes = Wav.encode(left, right)
      file = "#{song.slug}.wav"
      File.binwrite(File.join(dir, file), bytes)
      {
        'title' => song.title, 'by' => song.by, 'tempo' => song.tempo, 'file' => file,
        'beats' => tidy(song.beats), 'duration_s' => song.duration.round(3), 'frames' => left.size,
        'bytes' => bytes.bytesize, 'peak' => peak.round(4), 'sha256' => Digest::SHA256.hexdigest(bytes),
        'voices' => song.voices.map { |v| { 'name' => v.name.to_s, 'wave' => v.wave.to_s, 'notes' => v.events.size } }
      }
    end
    songbook = { 'club' => 'The Gremlin Glee Club', 'gallery' => 'CXL', 'sample_rate' => SAMPLE_RATE, 'songs' => entries }
    File.write(File.join(dir, 'songbook.json'), "#{JSON.pretty_generate(songbook)}\n")
    songbook
  end
end
