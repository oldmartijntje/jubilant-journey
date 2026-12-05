// gerald-brain.js : everything Gerald thinks, as plain functions.
// No DOM, no microphone, no speakers. Works as a classic <script> in the
// browser (window.GeraldBrain) and under Node (module.exports or vm).
// By Flutter, a moth who has been honked at more than once.
(function (root) {
  'use strict';

  // ---------- words and graphemes (Intl.Segmenter) ----------

  const hasSegmenter = () => typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function';

  // Split text into words, in any language. Falls back to whitespace if the
  // browser has no Segmenter (Gerald is unimpressed, but still counts).
  function segmentWords(text, locale, opts) {
    text = String(text || '');
    const useSeg = hasSegmenter() && !(opts && opts.noSegmenter);
    if (!useSeg) {
      return text.split(/[\s.,!?;:"()\[\]{}]+/u).filter(Boolean);
    }
    let seg;
    try { seg = new Intl.Segmenter(locale || undefined, { granularity: 'word' }); }
    catch (e) { seg = new Intl.Segmenter(undefined, { granularity: 'word' }); }
    const out = [];
    for (const s of seg.segment(text)) {
      if (s.isWordLike) out.push(s.segment);
      else if (isEmojiish(s.segment)) out.push(s.segment); // an emoji is a word to a goose
    }
    return out;
  }

  // Graphemes: what a human calls "a character". 👩‍👩‍👧 is one, not five.
  function graphemes(text, opts) {
    text = String(text || '');
    if (hasSegmenter() && !(opts && opts.noSegmenter)) {
      return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map(s => s.segment);
    }
    return Array.from(text); // code points: wrong for families, right enough for geese
  }

  function isEmojiish(s) {
    return /\p{Extended_Pictographic}/u.test(s);
  }

  // ---------- the goose dictionary ----------

  // The only word Gerald truly understands. Honk in many tongues is still honk.
  const HONK_RE = /^(h+o+n+k+s?|h+o+o*nk+|toe+t|tö+t|tuu+t|hupe|klaxon|クラクション|ホンク|嘎+|га+)$/iu;
  const isHonk = w => HONK_RE.test(String(w).normalize('NFC'));

  // Words Gerald has opinions about. Everything else gets goose-translated.
  const OPINIONS = {
    bread: ['delighted', 'BREAD. Gerald approaches. Gerald is your friend now (for four seconds).'],
    brood: ['delighted', 'Brood! Gerald forgives the Dutch for everything.'],
    pain: ['delighted', 'Pain? In France that is bread. Gerald is bilingual when it suits him.'],
    kale: ['disgusted', 'Kale. Gerald hisses. The museum has a policy about kale.'],
    bloop: ['suspicious', 'Bloop. Gerald checks his semicolons are still there.'],
    swan: ['offended', 'Gerald does not speak of the swan.'],
    duck: ['offended', 'Gerald is NOT a duck. He has a title.'],
    please: ['ignored', 'Manners. Gerald ignores manners.'],
    quiet: ['offended', 'Gerald will not be quiet. Gerald has never been quiet.'],
    shh: ['offended', 'Shh? SHH? Gerald honks louder out of principle.'],
    gerald: ['pleased', 'His name! Gerald turns one eye toward you. Only one.'],
    baron: ['pleased', 'Correct form of address. Gerald approves.'],
    pond: ['pleased', 'The pond. Gerald won that pond fair and square (on a recount).'],
    moth: ['suspicious', 'Moth. Gerald has seen what you do to lamps.'],
    '🍞': ['delighted', '🍞 Gerald would cross a motorway for this.'],
    '🥖': ['delighted', 'A baguette. Gerald holds it like a sword.'],
    '🦢': ['offended', 'Gerald does not speak of the swan.'],
    '🦆': ['offended', 'That is a duck. Gerald is not a duck.'],
    '🪿': ['pleased', 'A goose emoji. Gerald looks into a mirror and likes what he sees.'],
    '🥬': ['disgusted', 'Leafy green. Probably kale. Gerald hisses.'],
  };

  function opinionOf(word) {
    const key = String(word).toLowerCase();
    return OPINIONS[key] || null;
  }

  // A honk of the same length as the word: h, hm, hnk, honk, hoonk, hooonk...
  // (same rule as the Gerald Translation Service, Gallery C.) Length counts
  // graphemes, so 鳴 becomes "h" and 👩‍👩‍👧 also becomes "h".
  function gooseWord(word) {
    const n = graphemes(word).length;
    let g;
    if (n <= 1) g = 'h';
    else if (n === 2) g = 'hm';
    else if (n === 3) g = 'hnk';
    else g = 'h' + 'o'.repeat(n - 3) + 'nk';
    const shouting = /\p{Lu}/u.test(word) && word === word.toUpperCase() && word.length > 1;
    if (shouting) return g.toUpperCase();
    if (/^\p{Lu}/u.test(word)) return g[0].toUpperCase() + g.slice(1);
    return g;
  }

  function classify(word) {
    if (isHonk(word)) return { word, kind: 'honk', goose: 'HONK', note: 'Understood perfectly.' };
    const op = opinionOf(word);
    if (op) return { word, kind: op[0], goose: gooseWord(word), note: op[1] };
    if (isEmojiish(word)) return { word, kind: 'ignored', goose: 'h', note: 'A tiny picture. Gerald pecks it.' };
    return { word, kind: 'translated', goose: gooseWord(word), note: '' };
  }

  // ---------- the verdict ----------

  const MOODS = [
    // [test, mood, line]
    [s => s.words === 0, 'bored', 'You said nothing. Gerald honks 0 times and walks away, unbothered.'],
    [s => s.kinds.disgusted > 0, 'furious', 'You mentioned kale. Gerald files a complaint with the Ministry of Goose Affairs.'],
    [s => s.honks === s.words, 'ecstatic', 'Fluent Goose! Gerald accepts you into the gaggle. Do not get comfortable.'],
    [s => s.kinds.delighted > 0, 'peckish', 'Gerald heard a food word and nothing else. He is now following you.'],
    [s => s.kinds.offended > 0, 'offended', 'Gerald is offended. He will remember this at the next election.'],
    [s => s.honks > 0, 'intrigued', 'You honked a bit. Gerald tilts his head. Pronunciation: needs work.'],
    [s => s.shouting, 'impressed', 'You SHOUTED. Gerald respects volume, if not content.'],
    [() => true, 'unimpressed', 'Not a single honk. Gerald understood none of it and judged all of it.'],
  ];

  function judge(text, locale, opts) {
    const words = segmentWords(text, locale, opts);
    const judged = words.map(classify);
    const kinds = { honk: 0, translated: 0, delighted: 0, disgusted: 0, suspicious: 0, offended: 0, ignored: 0, pleased: 0 };
    for (const j of judged) kinds[j.kind] = (kinds[j.kind] || 0) + 1;
    const stats = {
      words: words.length,
      graphemes: graphemes(String(text || '').trim(), opts).length,
      honks: kinds.honk,
      kinds,
      shouting: /\p{Lu}{3,}/u.test(String(text || '')) && String(text) === String(text).toUpperCase(),
    };
    const [, mood, line] = MOODS.find(([t]) => t(stats));
    const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
    const count = 'You said ' + plural(stats.words, 'word', 'words') + ', so Gerald honks ' + plural(stats.words, 'time', 'times') + '.';
    return {
      text: String(text || ''),
      locale: locale || '',
      words, judged, stats, mood, line, count,
      translation: judged.map(j => j.goose).join(' '),
      notes: [...new Set(judged.map(j => j.note).filter(Boolean))],
      // one honk per word; long words get long honks, honks get big honks
      pattern: honkPattern(judged),
    };
  }

  // Durations (seconds) and pitch for each honk. Pure numbers, so Node can test them.
  function honkPattern(judged) {
    return judged.map((j, i) => {
      const n = graphemes(j.word).length;
      return {
        at: +(i * 0.32).toFixed(2),
        dur: +Math.min(0.28, 0.1 + n * 0.02).toFixed(2),
        freq: j.kind === 'honk' ? 330 : j.kind === 'disgusted' ? 180 : 260 - (i % 3) * 20,
      };
    });
  }

  function shareText(v) {
    const lines = [
      'Gerald\'s verdict: ' + v.mood.toUpperCase(),
      '"' + v.text.trim().slice(0, 140) + '"',
      'Goose: ' + v.translation,
      v.count + ' ' + v.line,
      '(Shout at Gerald, the Sandbox Museum of Questionable Software)',
    ];
    return lines.join('\n');
  }

  // ---------- the passport office (Intl.Locale) ----------

  function english(type, code) {
    try { return new Intl.DisplayNames(['en'], { type }).of(code) || code; } catch (e) { return code; }
  }

  function calendarsOf(loc, tag) {
    if (loc.calendar) return [loc.calendar];
    try {
      if (typeof loc.getCalendars === 'function') return loc.getCalendars();
      if (Array.isArray(loc.calendars)) return loc.calendars; // older Chromium spelling
    } catch (e) { /* fall through */ }
    try { return [new Intl.DateTimeFormat(tag).resolvedOptions().calendar]; } catch (e) { return ['gregory']; }
  }

  const REFUSALS = [
    'Photo shows a human. Applicant is required to be a goose.',
    'Passport smells faintly of kale.',
    'Applicant failed to honk at the counter.',
    'Bloop has eaten the full stop in the expiry date.',
    'Gerald does not recognise this calendar. Gerald recognises only Breadday.',
    'Region has no pond.',
    'Form was filled in with a pen. Gerald only accepts beak.',
    'Application received during nap (the nap lasted all day).',
  ];

  function hash(s) { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; }

  function passport(tag) {
    if (typeof Intl === 'undefined' || typeof Intl.Locale !== 'function') {
      return { ok: false, tag, error: 'This browser has no Intl.Locale. Gerald is unimpressed.', stamp: 'NO OFFICE' };
    }
    let loc;
    try { loc = new Intl.Locale(String(tag).trim()); }
    catch (e) {
      return { ok: false, tag, error: '"' + tag + '" is not a locale. Gerald eats the form.', stamp: 'FORM EATEN' };
    }
    const max = loc.maximize();
    const cals = calendarsOf(max, max.toString());
    const p = {
      ok: true,
      tag: loc.toString(),
      maximized: max.toString(),
      minimized: loc.minimize().toString(),
      language: { code: max.language, name: english('language', max.language) },
      script: { code: max.script || '?', name: max.script ? english('script', max.script) : 'unknown' },
      region: { code: max.region || '?', name: max.region ? english('region', max.region) : 'nowhere' },
      calendar: { code: cals[0], all: cals, name: english('calendar', cals[0]) },
      stamp: 'REFUSED',
    };
    p.reason = REFUSALS[hash(p.maximized) % REFUSALS.length];
    if (p.calendar.code !== 'gregory' && hash(p.maximized) % 2) {
      p.reason = 'Calendar "' + p.calendar.name + '" accepted. Passport refused anyway.';
    }
    return p;
  }

  // ---------- feature detection and sharing ----------

  // env is window-ish (or a fake in tests). Returns {name: {ok, note}}.
  function detect(env) {
    env = env || {};
    const nav = env.navigator || {};
    const I = env.Intl || {};
    const meh = what => 'This browser can\'t do ' + what + '. Gerald is unimpressed.';
    const f = {
      speech: !!(env.SpeechRecognition || env.webkitSpeechRecognition),
      segmenter: typeof I.Segmenter === 'function',
      locale: typeof I.Locale === 'function',
      share: typeof nav.share === 'function',
      clipboard: !!(nav.clipboard && typeof nav.clipboard.writeText === 'function'),
      audio: !!(env.AudioContext || env.webkitAudioContext),
    };
    return {
      speech: { ok: f.speech, note: f.speech ? 'Gerald is listening (once you press the button).' : meh('speech recognition') + ' Type at him instead.' },
      segmenter: { ok: f.segmenter, note: f.segmenter ? 'Words are split properly, in any language.' : meh('Intl.Segmenter') + ' Splitting on spaces like a peasant.' },
      locale: { ok: f.locale, note: f.locale ? 'The Passport Office is open.' : meh('Intl.Locale') + ' The Passport Office is shut.' },
      share: { ok: f.share, note: f.share ? 'Verdicts can be shared.' : meh('Web Share') + (f.clipboard ? ' The verdict goes to your clipboard instead.' : ' Copy the verdict by hand.') },
      clipboard: { ok: f.clipboard, note: f.clipboard ? 'Clipboard available.' : meh('the clipboard') },
      audio: { ok: f.audio, note: f.audio ? 'Gerald can honk out loud (quietly, if you allow it).' : meh('Web Audio') + ' He mimes the honks.' },
    };
  }

  // Share, or copy, or give up gracefully. Resolves to 'shared' | 'copied' | 'cancelled' | 'manual'.
  async function shareVerdict(nav, v) {
    const text = shareText(v);
    const data = { title: 'Gerald\'s verdict', text };
    if (nav && typeof nav.share === 'function' && (typeof nav.canShare !== 'function' || nav.canShare(data))) {
      try { await nav.share(data); return 'shared'; }
      catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; /* else try clipboard */ }
    }
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      try { await nav.clipboard.writeText(text); return 'copied'; } catch (e) { /* fall through */ }
    }
    return 'manual';
  }

  // Friendly words for SpeechRecognition errors.
  function speechErrorNote(code) {
    return ({
      'not-allowed': 'The microphone was refused. Gerald respects a closed door. Type at him instead.',
      'service-not-allowed': 'This browser won\'t let Gerald listen. Type at him instead.',
      'no-speech': 'Gerald heard nothing. Not even a small honk.',
      'audio-capture': 'No microphone found. Gerald suspects a moth ate it. Type at him instead.',
      'network': 'The speech service could not be reached (common on Linux builds). Gerald is unimpressed. Type at him instead.',
      'aborted': 'Listening stopped.',
      'language-not-supported': 'Gerald cannot listen in that language. He barely listens in English.',
    })[code] || ('Speech recognition failed (' + code + '). Gerald is unimpressed. Type at him instead.');
  }

  const GeraldBrain = {
    segmentWords, graphemes, isHonk, gooseWord, classify, judge, honkPattern,
    shareText, passport, detect, shareVerdict, speechErrorNote, REFUSALS,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = GeraldBrain;
  else root.GeraldBrain = GeraldBrain;
})(typeof globalThis !== 'undefined' ? globalThis : this);
