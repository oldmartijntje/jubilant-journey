/* The Word-by-Word Tea Taster: the pure part (no DOM, no audio).
 * A classic script so the page works from file://; also require()-able from node for the tests.
 * Everything here is deterministic: the same word always gets the same tasting notes and the same slurp. */
(function (root) {
  'use strict';

  /* FNV-1a over code points, with a little salt so 'note' and 'finish' don't always agree. */
  function hash(str, salt) {
    let h = 0x811c9dc5 ^ (salt || 0);
    for (const ch of String(str)) {
      h ^= ch.codePointAt(0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    // a final avalanche so short words spread out nicely
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0;
    h ^= h >>> 12; h = Math.imul(h, 0x297a2d39) >>> 0;
    h ^= h >>> 15;
    return h >>> 0;
  }
  const pick = (list, word, salt) => list[hash(word, salt) % list.length];

  const BODIES = ['brisk', 'malty', 'velvety', 'flinty', 'astringent', 'buttery', 'smoky', 'grassy',
    'muscular', 'shy', 'tannic', 'bright', 'cloudy', 'impertinent', 'round', 'nervous', 'suspiciously sweet', 'damp'];
  const NOTES = ['bergamot', 'wet cardboard', 'a library in autumn', 'honked-at pond water', 'stewed apricot',
    'jasmine', 'old pennies', 'a moth\'s good intentions', 'toasted rice', 'warm radiator', 'lapsang campfire',
    'bread pudding', 'the letter Q', 'distant thunder', 'lemon peel', 'a Tuesday', 'marmalade', 'pencil shavings',
    'a cupboard nobody opens', 'cut grass', 'regret, lightly'];
  const FINISHES = ['a lingering regret', 'a polite cough', 'quite long, like a sermon', 'abrupt, like a slammed door',
    'a whisper of biscuit', 'faintly accusatory', 'it simply leaves', 'warm and forgiving', 'a short honk',
    'an aftertaste of Thursday', 'it apologises on the way out', 'a dignified bow'];
  const VERDICTS = ['A noble steep.', 'Over-brewed, but brave.', 'Weak as dishwater, yet I respect it.',
    'I have tasted worse at the Palace.', 'Pour me another, discreetly.', 'This will be discussed at the Society.',
    'A cup worthy of the good china.', 'Gerald honks in approval.', 'Bitter, like my rivals.'];

  /* Tasting notes for one sip. `graphemes` is how many user-perceived characters the word has. */
  function notesFor(word, graphemes) {
    const g = graphemes == null ? graphemeCount(word) : graphemes;
    const score = 50 + (hash(word, 7) % 51); // 50..100, the Society never scores below 50: it is rude
    return {
      body: pick(BODIES, word, 1),
      note: pick(NOTES, word, 2),
      finish: pick(FINISHES, word, 3),
      score,
      biscuit: hash(word, 4) % 3 === 0, // one sip in three deserves a biscuit
      steep: g === 1 ? 'a single leaf' : `${g} leaves`,
    };
  }

  /* Slurp recipe (pure numbers; app.js turns it into WebAudio). Longer words are longer slurps. */
  function slurpParams(word, graphemes) {
    const g = Math.max(1, graphemes == null ? graphemeCount(word) : graphemes);
    const h = hash(word, 11);
    return {
      duration: Math.min(1.1, 0.22 + 0.07 * g),        // seconds
      startFreq: 500 + (h % 900),                         // bandpass sweep, Hz
      endFreq: 1800 + ((h >>> 10) % 2600),
      q: 2 + ((h >>> 20) % 7),
      bubbles: 1 + ((h >>> 4) % 4),                       // little pops at the end
      bubbleFreq: 600 + ((h >>> 14) % 700),
    };
  }

  /* ----- Intl.Segmenter ----- */
  function graphemes(text, locale) {
    const seg = new Intl.Segmenter(locale, {granularity: 'grapheme'});
    return Array.from(seg.segment(text), s => s.segment);
  }
  function graphemeCount(text, locale) { return graphemes(text, locale).length; }

  const PICTO = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;

  /* Split text into sentences, then each sentence into sips (word-like segments) and crumbs
   * (punctuation and other non-word-like, non-space segments)
   * and garnishes (emoji, which are one grapheme however many code points they are glued from). Whitespace is not tasted. */
  function taste(text, locale) {
    const sentSeg = new Intl.Segmenter(locale, {granularity: 'sentence'});
    const wordSeg = new Intl.Segmenter(locale, {granularity: 'word'});
    const sentences = [];
    for (const s of sentSeg.segment(text)) {
      if (!s.segment.trim()) continue;
      const items = [];
      for (const w of wordSeg.segment(s.segment)) {
        if (!w.segment.trim()) continue;
        const gs = graphemes(w.segment, locale);
        items.push({
          text: w.segment,
          index: s.index + w.index,
          kind: w.isWordLike ? 'sip' : PICTO.test(w.segment) ? 'garnish' : 'crumb',
          graphemes: gs,
          codeUnits: w.segment.length,
          codePoints: Array.from(w.segment).length,
        });
      }
      sentences.push({text: s.segment, index: s.index, items});
    }
    return sentences;
  }

  /* ----- Intl.Locale + Intl.DisplayNames: Gerald's Passport ----- */
  function passport(tag, uiLocale) {
    let canonical;
    try { canonical = Intl.getCanonicalLocales(tag)[0]; } catch (e) { return {ok: false, tag, reason: 'Passport rejected: not a real language tag.'}; }
    if (!canonical) return {ok: false, tag, reason: 'Passport rejected: blank.'};
    const loc = new Intl.Locale(canonical);
    const max = loc.maximize();
    const ui = uiLocale || 'en';
    const name = (type, code, inLoc) => {
      try { return new Intl.DisplayNames([inLoc], {type, fallback: 'none'}).of(code) || null; } catch (e) { return null; }
    };
    const supported = Intl.Segmenter.supportedLocalesOf([canonical]).length > 0;
    return {
      ok: true,
      tag: canonical,
      maximized: max.toString(),
      language: max.language,
      script: max.script,
      region: max.region,
      languageName: name('language', loc.language, ui) || loc.language,
      nativeName: name('language', loc.language, canonical) || loc.language,
      scriptName: name('script', max.script, ui) || max.script,
      regionName: max.region ? (name('region', max.region, ui) || max.region) : null,
      direction: textDirection(max),
      segmenterSupported: supported,
      stampNo: String(hash(max.toString(), 99) % 100000).padStart(5, '0'),
    };
  }
  function textDirection(loc) {
    try {
      const info = loc.getTextInfo ? loc.getTextInfo() : loc.textInfo;
      if (info && info.direction) return info.direction;
    } catch (e) { /* older engines */ }
    return ['Arab', 'Hebr', 'Thaa', 'Syrc', 'Nkoo', 'Adlm'].includes(loc.script) ? 'rtl' : 'ltr';
  }

  /* ----- Intl.PluralRules + Intl.ListFormat: the verdict ----- */
  const WORDS = {sip: ['sip', 'sips'], biscuit: ['biscuit', 'biscuits'], crumb: ['crumb', 'crumbs'], garnish: ['garnish', 'garnishes'], sentence: ['pot', 'pots']};
  function counted(n, key, rules) {
    const [one, other] = WORDS[key];
    return `${n} ${rules.select(n) === 'one' ? one : other}`;
  }
  /* "3 sips, 2 biscuits and 1 crumb" (English, as Gerald insists on English for official documents). */
  function verdictLine(counts) {
    const rules = new Intl.PluralRules('en-GB');
    const parts = [counted(counts.sips, 'sip', rules)];
    if (counts.biscuits) parts.push(counted(counts.biscuits, 'biscuit', rules));
    if (counts.garnishes) parts.push(counted(counts.garnishes, 'garnish', rules));
    if (counts.crumbs) parts.push(counted(counts.crumbs, 'crumb', rules));
    if (counts.sentences > 1) parts.push(counted(counts.sentences, 'sentence', rules));
    return new Intl.ListFormat('en-GB', {style: 'long', type: 'conjunction'}).format(parts);
  }
  /* The favourite words, listed the way the chosen language lists things ("a, b en c", "a、b、c"). */
  function favouritesLine(words, locale) {
    try { return new Intl.ListFormat(locale, {style: 'long', type: 'conjunction'}).format(words); }
    catch (e) { return new Intl.ListFormat('en', {type: 'conjunction'}).format(words); }
  }
  function summarise(sentences, locale) {
    const sips = [], crumbs = [], garnishes = [];
    for (const s of sentences) for (const it of s.items) ({sip: sips, crumb: crumbs, garnish: garnishes})[it.kind].push(it);
    const biscuits = sips.filter(it => notesFor(it.text, it.graphemes.length).biscuit).length;
    const counts = {sips: sips.length, crumbs: crumbs.length, garnishes: garnishes.length, biscuits, sentences: sentences.length};
    const ranked = sips.map(it => ({text: it.text, score: notesFor(it.text, it.graphemes.length).score}))
      .sort((a, b) => b.score - a.score || (a.text < b.text ? -1 : 1));
    const seen = new Set(), fav = [];
    for (const r of ranked) {
      const key = r.text.toLocaleLowerCase(locale);
      if (!seen.has(key) && fav.length < 3) { seen.add(key); fav.push(r.text); }
    }
    const whole = sentences.map(s => s.text).join('');
    return {
      counts,
      line: verdictLine(counts),
      favourites: fav,
      favouritesLine: fav.length ? favouritesLine(fav, locale) : '',
      average: sips.length ? Math.round(ranked.reduce((n, r) => n + r.score, 0) / sips.length) : 0,
      pronouncement: sips.length ? VERDICTS[hash(whole, 5) % VERDICTS.length] : 'I cannot taste an empty cup.',
    };
  }

  const SAMPLES = [
    {id: 'en', label: 'English', locale: 'en-GB', text: 'The tea was brisk and the biscuits were brave. Gerald honked twice, then sat down.'},
    {id: 'nl', label: 'Nederlands', locale: 'nl-NL', text: 'De thee is sterk en de koekjes zijn dapper. Gerald toetert één keer.'},
    {id: 'ja', label: '日本語', locale: 'ja-JP', text: '今日のお茶はとても美味しいです。ガチョウが静かに鳴きました。'},
    {id: 'th', label: 'ไทย', locale: 'th-TH', text: 'ชาร้อนนี้อร่อยมาก ห่านชอบกินขนมปังกับชา'},
    {id: 'emoji', label: 'Emoji 👨‍👩‍👧‍👦', locale: 'en', text: 'Tea for 👨‍👩‍👧‍👦 and 👩🏽‍🚀! The 🏳️‍🌈 flag came too 🫖☕.'},
  ];

  const api = {hash, notesFor, slurpParams, graphemes, graphemeCount, taste, passport, verdictLine, favouritesLine, summarise, SAMPLES};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TeaTaster = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
