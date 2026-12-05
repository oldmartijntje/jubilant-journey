/* The Court Almanac of Many Tongues: the Royal Herald's rulebook.
 * Plain functions with no DOM, so Node (which carries full ICU) can examine them too.
 * Loaded as a classic script (so the page still opens by file://); in Node, require() it.
 *
 * Every function reads Intl and Temporal off globalThis at the moment it is called, so a test
 * may confiscate Temporal or Intl.DurationFormat and watch the Herald fall back with dignity.
 * Nothing here formats a price, takes a payment or goes near PaymentRequest. The Herald has no purse. */
(function (root) {
  'use strict';

  const FOUNDED = '2026-12-03';                       // the museum opened its doors
  const FOUNDED_UTC = Date.UTC(2026, 11, 3);
  const MOTHS = ['Dusty', 'Flutter', 'Sir Bartholomew'];
  // Refreshments are nouns too, so they travel in the phrasebook; unknown tongues are offered English tea.
  const REFRESHMENTS = {en: ['tea', 'biscuits'], nl: ['thee', 'koekjes'], fr: ['thé', 'biscuits'], de: ['Tee', 'Kekse'],
    sv: ['te', 'kex'], pl: ['herbata', 'herbatniki'], cy: ['te', 'bisgedi'], ar: ['شاي', 'بسكويت'], he: ['תה', 'ביסקוויטים'],
    ja: ['紅茶', 'ビスケット'], zh: ['茶', '饼干'], th: ['ชา', 'บิสกิต'], hi: ['चाय', 'बिस्कुट']};
  const MOTH_SPEEDS = [                               // km/h, measured with a ruler and great seriousness
    {name: 'Dusty', speed: 7.2, note: 'cheerfully'},
    {name: 'Flutter', speed: 12.5, note: 'in a blur of enthusiasm'},
    {name: 'Sir Bartholomew Wigglesworth III', speed: 3.1, note: 'stately, as is proper'},
  ];
  const SEMICOLONS = 49152;                           // the Semicolon Census, last taken on a Tuesday
  const BANQUET = {hours: 2, minutes: 15};
  const BONKED_DAYS_AGO = 3;
  const CALENDARS = ['gregory', 'hebrew', 'islamic-umalqura', 'japanese', 'buddhist', 'persian', 'chinese'];
  const CALENDAR_NAMES = {gregory: 'Gregorian', hebrew: 'Hebrew', 'islamic-umalqura': 'Islamic (Umm al-Qura)',
    japanese: 'Japanese imperial', buddhist: 'Buddhist', persian: 'Persian (Solar Hijri)', chinese: 'Chinese'};
  const PLURAL_SAMPLES = [0, 1, 2, 3, 4, 5, 6, 11, 12, 13, 21, 22, 25, 100, 101, 102, 111, 1.5];
  const PLURAL_SHOWCASE = ['en', 'ar', 'pl', 'cy'];   // English for scale; three tongues with many forms
  // The peerage roll: surnames chosen for their å, ä and ö, which Sweden files after z and Germany does not.
  const PEERAGE = ['Öberg', 'Åkesson', 'Ärlig', 'Andersson', 'Zetterlund', 'Oxenstierna', 'Ångström',
                   'Ekdahl', 'Wigglesworth', 'Ahlqvist', 'Östlund', 'Olofsson'];
  const LOCALES = ['en-GB', 'en-US', 'nl-NL', 'fr-FR', 'de-DE', 'sv-SE', 'pl-PL', 'cy-GB', 'ar-EG', 'he-IL',
                   'ja-JP', 'th-TH', 'hi-IN', 'zh-Hans-CN'];
  const RTL_LANGS = ['ar', 'he', 'fa', 'ur', 'yi', 'ps', 'sd', 'dv', 'ug', 'ckb'];

  // Intl knows which plural CATEGORY a number belongs to; it does not know the word "semicolon".
  // So the Herald carries a small phrasebook of nouns, one form per category.
  const SEMICOLON_NOUN = {
    en: {one: 'semicolon', other: 'semicolons'},
    nl: {one: 'puntkomma', other: 'puntkomma’s'},
    de: {one: 'Semikolon', other: 'Semikolons'},
    fr: {one: 'point-virgule', other: 'points-virgules'},
    sv: {one: 'semikolon', other: 'semikolon'},
    pl: {one: 'średnik', few: 'średniki', many: 'średników', other: 'średnika'},
    cy: {zero: 'hanner colon', one: 'hanner colon', two: 'hanner colon', few: 'hanner colon', many: 'hanner colon', other: 'hanner colon'},
    ar: {zero: 'فاصلة منقوطة', one: 'فاصلة منقوطة', two: 'فاصلتان منقوطتان', few: 'فواصل منقوطة', many: 'فاصلة منقوطة', other: 'فاصلة منقوطة'},
    he: {one: 'נקודה-פסיק', two: 'נקודה-פסיק', other: 'נקודה-פסיק'},
    ja: {other: 'セミコロン'},
    zh: {other: '个分号'},
  };
  // Ordinal suffixes, keyed by the PluralRules ordinal category.
  const ORDINAL_SUFFIX = {
    en: {one: 'st', two: 'nd', few: 'rd', other: 'th'},
    sv: {one: ':a', other: ':e'},
    fr: {one: 'er', other: 'e'},
    nl: {other: 'e'},
    de: {other: '.'},
    pl: {other: '.'},
  };

  const lang = locale => String(locale).split(/[-_]/)[0].toLowerCase();
  const pick = (table, locale) => table[lang(locale)];

  /* ------------------------------------------------------------ locales */
  // Returns the canonical tag, or null if the tag is not well-formed BCP 47. Never throws.
  function canonicalLocale(tag) {
    if (typeof tag !== 'string' || !tag.trim()) return null;
    try { return Intl.getCanonicalLocales(tag.trim())[0] ?? null; } catch { return null; }
  }

  function direction(locale) {
    try {
      const l = new Intl.Locale(locale);
      const info = typeof l.getTextInfo === 'function' ? l.getTextInfo() : l.textInfo;
      if (info?.direction) return info.direction;
    } catch { /* fall through to the Herald's own memory */ }
    return RTL_LANGS.includes(lang(locale)) ? 'rtl' : 'ltr';
  }

  // The locale's own name for itself, and its name in the language of `inLocale`.
  function localeNames(locale, inLocale = locale) {
    const name = (where) => {
      try { return new Intl.DisplayNames([where], {type: 'language'}).of(locale) ?? locale; } catch { return locale; }
    };
    return {self: name(locale), there: name(inLocale)};
  }

  function localeDossier(locale) {
    const out = {tag: locale, direction: direction(locale)};
    try {
      const l = new Intl.Locale(locale);
      const max = l.maximize();
      out.maximized = max.toString();
      out.language = max.language; out.script = max.script; out.region = max.region;
      const dn = (type, code) => { try { return new Intl.DisplayNames(['en'], {type}).of(code); } catch { return code; } };
      out.scriptName = max.script ? dn('script', max.script) : undefined;
      out.regionName = max.region ? dn('region', max.region) : undefined;
      const week = typeof l.getWeekInfo === 'function' ? l.getWeekInfo() : l.weekInfo;
      if (week) out.firstDay = week.firstDay;
      const hc = typeof l.getHourCycles === 'function' ? l.getHourCycles() : l.hourCycles;
      if (hc) out.hourCycles = hc;
    } catch { /* an old browser without Intl.Locale: the dossier stays short */ }
    return out;
  }

  /* ------------------------------------------------------------ lists */
  function heraldList(locale, items, type = 'conjunction', style = 'long') {
    if (typeof Intl.ListFormat === 'function') return new Intl.ListFormat(locale, {type, style}).format(items);
    // A dignified fallback for browsers that predate the list: commas, and an English joining word.
    const word = type === 'disjunction' ? 'or' : type === 'unit' ? '' : 'and';
    if (items.length < 2) return items.join('');
    return items.slice(0, -1).join(', ') + (word ? ` ${word} ` : ', ') + items.at(-1);
  }

  /* ------------------------------------------------------------ plurals */
  function pluralCategories(locale, type = 'cardinal') {
    return new Intl.PluralRules(locale, {type}).resolvedOptions().pluralCategories;
  }
  function pluralTable(locales = PLURAL_SHOWCASE, numbers = PLURAL_SAMPLES, type = 'cardinal') {
    const rules = locales.map(l => new Intl.PluralRules(l, {type}));
    return numbers.map(n => ({n, categories: rules.map(r => r.select(n))}));
  }
  // "1 semicolon", "2 semicolons", "5 średników". Falls back to English nouns when the phrasebook is silent.
  function countSemicolons(locale, n) {
    const cat = new Intl.PluralRules(locale).select(n);
    const nouns = pick(SEMICOLON_NOUN, locale);
    const noun = nouns ? (nouns[cat] ?? nouns.other) : (n === 1 ? 'semicolon' : 'semicolons');
    const num = new Intl.NumberFormat(locale).format(n);
    return {text: lang(locale) === 'zh' ? `${num}${noun}` : `${num} ${noun}`, category: cat, phrasebook: !!nouns};
  }
  // "3rd", "1:a", "1er", "3."; or, when the phrasebook has nothing, the number and its category.
  function ordinal(locale, n) {
    const cat = new Intl.PluralRules(locale, {type: 'ordinal'}).select(n);
    const suffixes = pick(ORDINAL_SUFFIX, locale);
    const num = new Intl.NumberFormat(locale).format(n);
    return {text: suffixes ? num + (suffixes[cat] ?? suffixes.other) : num, category: cat, phrasebook: !!suffixes};
  }

  /* ------------------------------------------------------------ relative time */
  function relative(locale, value, unit, numeric = 'always') {
    if (typeof Intl.RelativeTimeFormat === 'function') return new Intl.RelativeTimeFormat(locale, {numeric}).format(value, unit);
    return value < 0 ? `${-value} ${unit}(s) ago` : `in ${value} ${unit}(s)`;
  }

  /* ------------------------------------------------------------ durations */
  // Intl.DurationFormat if the browser has it; otherwise the same sentence assembled from
  // NumberFormat units and a 'unit' ListFormat, which is what DurationFormat does inside anyway.
  function duration(locale, d = BANQUET) {
    if (typeof Intl.DurationFormat === 'function') {
      return {text: new Intl.DurationFormat(locale, {style: 'long'}).format(d), via: 'Intl.DurationFormat'};
    }
    const units = [['years', 'year'], ['months', 'month'], ['weeks', 'week'], ['days', 'day'],
                   ['hours', 'hour'], ['minutes', 'minute'], ['seconds', 'second']];
    const parts = units.filter(([k]) => d[k]).map(([k, unit]) =>
      new Intl.NumberFormat(locale, {style: 'unit', unit, unitDisplay: 'long'}).format(d[k]));
    return {text: heraldList(locale, parts, 'unit', 'long'), via: 'NumberFormat units + ListFormat (fallback)'};
  }

  /* ------------------------------------------------------------ numbers */
  function mothSpeed(locale, kmh) {
    return new Intl.NumberFormat(locale, {style: 'unit', unit: 'kilometer-per-hour', unitDisplay: 'long', maximumFractionDigits: 1}).format(kmh);
  }
  function compactCount(locale, n, display = 'short') {
    return new Intl.NumberFormat(locale, {notation: 'compact', compactDisplay: display}).format(n);
  }
  function fullCount(locale, n) { return new Intl.NumberFormat(locale).format(n); }
  // A non-existent currency, for dignity: XXX is ISO 4217's code for "no currency is involved".
  // This formats a number of nothings. It is not a price and nothing can be bought with it.
  function noCurrency(locale, n) {
    return new Intl.NumberFormat(locale, {style: 'currency', currency: 'XXX', currencyDisplay: 'name'}).format(n);
  }

  /* ------------------------------------------------------------ calendars */
  function calendarSupported(cal) {
    try { return new Intl.DateTimeFormat('en', {calendar: cal}).resolvedOptions().calendar === cal; } catch { return false; }
  }
  function foundingIn(locale, calendar) {
    const f = new Intl.DateTimeFormat(locale, {dateStyle: 'full', timeZone: 'UTC', calendar});
    return {calendar, name: CALENDAR_NAMES[calendar] ?? calendar, text: f.format(FOUNDED_UTC),
            honoured: f.resolvedOptions().calendar === calendar};
  }
  function foundingAll(locale) { return CALENDARS.map(c => foundingIn(locale, c)); }

  /* ------------------------------------------------------------ Temporal, or a dignified stand-in */
  const hasTemporal = () => typeof globalThis.Temporal === 'object' && globalThis.Temporal !== null &&
                            typeof globalThis.Temporal.PlainDate === 'function';
  const isoParts = iso => iso.split('-').map(Number);
  const utcOf = iso => { const [y, m, d] = isoParts(iso); return Date.UTC(y, m - 1, d); };
  const isoOf = ms => new Date(ms).toISOString().slice(0, 10);

  function todayISO() {
    if (hasTemporal()) return globalThis.Temporal.Now.plainDateISO().toString();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // The next 3 December strictly after `today` (on the day itself, the Herald is busy celebrating).
  function nextBirthday(today) {
    const [y, m, d] = isoParts(today);
    const thisYear = `${y}-12-03`;
    const year = (m < 12 || (m === 12 && d < 3)) ? y : y + 1;
    return {iso: `${year}-12-03`, number: year - 2026, isToday: today === thisYear && y > 2026};
  }

  function birthdayCountdown(today) {
    const next = nextBirthday(today);
    if (hasTemporal()) {
      const T = globalThis.Temporal;
      const a = T.PlainDate.from(today), b = T.PlainDate.from(next.iso);
      const days = a.until(b, {largestUnit: 'day'}).days;
      const span = a.until(b, {largestUnit: 'month'});
      const age = T.PlainDate.from(FOUNDED).until(a, {largestUnit: 'day'}).days;
      return {...next, days, months: span.months, restDays: span.days, ageDays: age, via: 'Temporal'};
    }
    const days = Math.round((utcOf(next.iso) - utcOf(today)) / 86400000);
    const age = Math.round((utcOf(today) - FOUNDED_UTC) / 86400000);
    // Months and leftover days the long way round, as the Herald's grandfather did it.
    const [ty, tm, td] = isoParts(today), [ny, nm, nd] = isoParts(next.iso);
    let months = (ny - ty) * 12 + (nm - tm), rest = nd - td;
    if (rest < 0) {
      months--;
      // Add the months to today, clamping the day to the month's length (31 Jan + 1 month = 28 Feb), as Temporal does.
      const m0 = tm - 1 + months, monthLength = new Date(Date.UTC(ty, m0 + 1, 0)).getUTCDate();
      rest = Math.round((utcOf(next.iso) - Date.UTC(ty, m0, Math.min(td, monthLength))) / 86400000);
    }
    return {...next, days, months, restDays: rest, ageDays: age, via: 'Date arithmetic (fallback)'};
  }

  // The founding as Temporal sees it in another calendar: era, year, month code, day, leap year.
  function temporalFounding(calendar) {
    if (!hasTemporal()) return null;
    try {
      const d = globalThis.Temporal.PlainDate.from(FOUNDED).withCalendar(calendar);
      return {calendar, era: d.era, eraYear: d.eraYear, year: d.year, monthCode: d.monthCode, day: d.day,
              inLeapYear: d.inLeapYear, daysInYear: d.daysInYear, monthsInYear: d.monthsInYear};
    } catch { return null; }
  }

  /* ------------------------------------------------------------ collation */
  function peerageRoll(locale, names = PEERAGE) {
    return [...names].sort(new Intl.Collator(locale).compare);
  }

  /* ------------------------------------------------------------ the whole proclamation */
  function proclaim(locale, today = todayISO()) {
    const bday = birthdayCountdown(today);
    return {
      locale, direction: direction(locale), names: localeNames(locale),
      moths: heraldList(locale, MOTHS, 'conjunction'),
      mothsShort: heraldList(locale, MOTHS, 'conjunction', 'short'),
      refreshments: heraldList(locale, pick(REFRESHMENTS, locale) ?? REFRESHMENTS.en, 'disjunction'),
      one: countSemicolons(locale, 1), two: countSemicolons(locale, 2), five: countSemicolons(locale, 5),
      bonk: ordinal(locale, 3),
      bonked: relative(locale, -BONKED_DAYS_AGO, 'day'),
      founded: relative(locale, -bday.ageDays, 'day', 'auto'),
      banquet: duration(locale),
      speeds: MOTH_SPEEDS.map(m => ({...m, text: mothSpeed(locale, m.speed)})),
      census: {compact: compactCount(locale, SEMICOLONS), long: compactCount(locale, SEMICOLONS, 'long'), full: fullCount(locale, SEMICOLONS)},
      treasury: noCurrency(locale, 0),
      calendars: foundingAll(locale),
      birthday: {...bday, inDays: relative(locale, bday.days, 'day', 'auto')},
      roll: peerageRoll(locale),
    };
  }

  /* ------------------------------------------------------------ the Herald's Audit */
  function audit() {
    const I = globalThis.Intl ?? {};
    const tryIt = f => { try { return !!f(); } catch { return false; } };
    return [
      ['Intl.ListFormat', typeof I.ListFormat === 'function', 'lists of moths, and of refreshments'],
      ['Intl.PluralRules', typeof I.PluralRules === 'function', 'one semicolon, two semicolons'],
      ['Ordinal plural rules', tryIt(() => new I.PluralRules('en', {type: 'ordinal'}).select(3) === 'few'), 'the 3rd bonk'],
      ['Intl.RelativeTimeFormat', typeof I.RelativeTimeFormat === 'function', '3 days ago, il y a 3 jours'],
      ['Intl.DurationFormat', typeof I.DurationFormat === 'function', 'the length of the Royal Banquet'],
      ['NumberFormat units', tryIt(() => new I.NumberFormat('en', {style: 'unit', unit: 'kilometer-per-hour'}).format(1)), 'moth speeds'],
      ['NumberFormat compact notation', tryIt(() => new I.NumberFormat('en', {notation: 'compact'}).format(49000) === '49K'), 'the Semicolon Census'],
      ['Non-Gregorian calendars', ['hebrew', 'islamic-umalqura', 'japanese', 'buddhist'].every(calendarSupported), 'the founding, four more ways'],
      ['Temporal', hasTemporal(), 'counting the days to the first birthday'],
      ['Intl.Collator', typeof I.Collator === 'function', 'the peerage roll'],
      ['Intl.DisplayNames', typeof I.DisplayNames === 'function', 'the names of the tongues'],
      ['Intl.Locale', typeof I.Locale === 'function', 'the locale dossier'],
    ];
  }

  const api = {FOUNDED, MOTHS, REFRESHMENTS, MOTH_SPEEDS, SEMICOLONS, BANQUET, BONKED_DAYS_AGO, CALENDARS, CALENDAR_NAMES,
    PLURAL_SAMPLES, PLURAL_SHOWCASE, PEERAGE, LOCALES, SEMICOLON_NOUN, ORDINAL_SUFFIX,
    canonicalLocale, direction, localeNames, localeDossier, heraldList, pluralCategories, pluralTable, countSemicolons,
    ordinal, relative, duration, mothSpeed, compactCount, fullCount, noCurrency, calendarSupported, foundingIn, foundingAll,
    hasTemporal, todayISO, nextBirthday, birthdayCountdown, temporalFounding, peerageRoll, proclaim, audit};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Almanac = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
