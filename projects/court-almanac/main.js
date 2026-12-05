/* The Court Almanac of Many Tongues: the Herald at work.
 * All formatting lives in almanac.js; this file only builds the page. Every piece of text from
 * the browser, the visitor or the phrasebook goes in by textContent, never as HTML. */
(function () {
  'use strict';
  const A = window.Almanac;
  const $ = s => document.querySelector(s);

  function el(tag, attrs = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else n.setAttribute(k, v);
    }
    for (const k of kids) n.append(k instanceof Node ? k : document.createTextNode(String(k)));
    return n;
  }
  // A fragment the browser formatted, marked with its language and direction so screen readers and bidi behave.
  const tongue = (text, locale) => el('span', {class: 'tongue', lang: locale, dir: A.direction(locale)}, text);
  const fill = (node, ...kids) => { node.replaceChildren(...kids); return node; };
  const li = (...kids) => el('li', {}, ...kids);
  const via = text => el('span', {class: 'via'}, ` (${text})`);
  const englishName = tag => A.localeNames(tag, 'en').there;

  /* --------------------------------------------------------- the picker */
  const select = $('#locale-select');
  const input = $('#locale-input');
  const browserTag = A.canonicalLocale(navigator.language || '') ;
  const choices = [...A.LOCALES];
  if (browserTag && !choices.includes(browserTag)) choices.unshift(browserTag);

  function labelOptions(current) {
    fill(select, ...choices.map(tag => {
      const {self, there} = A.localeNames(tag, current);
      const mine = tag === browserTag ? ' (your browser)' : '';
      return el('option', {value: tag, lang: tag}, self === there ? `${self}${mine}` : `${self} · ${there}${mine}`);
    }));
  }

  function resolvedOf(tag) {
    try { return new Intl.NumberFormat(tag).resolvedOptions().locale; } catch { return tag; }
  }

  function choose(raw, {fromHash = false} = {}) {
    const out = $('#picker-out');
    const tag = A.canonicalLocale(raw);
    if (!tag) {
      fill(out, el('span', {class: 'refusal'}, 'The Herald regrets that ', el('code', {}, String(raw)),
        ' is not a tongue he recognises (it is not a well-formed BCP 47 tag). He continues in the previous one.'));
      return false;
    }
    if (!choices.includes(tag)) choices.push(tag);
    labelOptions(tag);
    select.value = tag;
    const resolved = resolvedOf(tag);
    const sameLang = resolved.split('-')[0] === tag.split('-')[0];
    fill(out, sameLang
      ? el('span', {}, 'The Herald now speaks ', tongue(A.localeNames(tag).self, tag), ` (${englishName(tag)}).`)
      : el('span', {class: 'refusal'}, `This browser carries no data for ${englishName(tag)} (${tag}); it falls back to `,
          el('code', {}, resolved), ', and so, regretfully, must the Herald.'));
    if (!fromHash) history.replaceState(null, '', `#locale=${encodeURIComponent(tag)}`);
    announce(tag);
    return true;
  }

  select.addEventListener('change', () => { input.value = ''; choose(select.value); });
  $('#picker').addEventListener('submit', e => { e.preventDefault(); choose(input.value || select.value); });
  window.addEventListener('hashchange', () => choose(hashLocale() ?? 'en-GB', {fromHash: true}));
  function hashLocale() {
    const m = location.hash.match(/locale=([^&]+)/);
    if (!m) return null;
    try { return decodeURIComponent(m[1]); } catch { return null; }
  }

  /* --------------------------------------------------------- the announcement */
  function announce(locale) {
    const P = A.proclaim(locale);
    const T = s => tongue(s, locale);

    const d = A.localeDossier(locale);
    const rows = [['Tag', d.tag], ['Maximised', d.maximized], ['Script', d.scriptName && `${d.scriptName} (${d.script})`],
      ['Region', d.regionName && `${d.regionName} (${d.region})`], ['Writing direction', d.direction === 'rtl' ? 'right to left' : 'left to right'],
      ['Week begins on', d.firstDay && ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][d.firstDay]],
      ['Hour cycles', d.hourCycles?.join(', ')]].filter(r => r[1]);
    fill($('#dossier'), ...rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)]));

    fill($('#news'),
      li('Present at court today: ', T(P.moths), '.'),
      li('Refreshments will be ', T(P.refreshments), ', but the Herald will not say which.'),
      li('The Semicolon Office reports ', T(P.one.text), ', then ', T(P.two.text), ', then ', T(P.five.text), '.',
        via(`plural categories: ${P.one.category}, ${P.two.category}, ${P.five.category}${P.one.phrasebook ? '' : '; the phrasebook lacks this tongue, so the nouns are English'}`)),
      li('This was the ', T(P.bonk.text), ' bonk of the lamp this week.',
        via(`ordinal category: ${P.bonk.category}${P.bonk.phrasebook ? '' : '; the phrasebook has no ordinal suffix for this tongue'}`)),
      li('The lamp was bonked ', T(P.bonked), '.'),
      li('The museum was founded ', T(P.founded), '.'),
      li('The Royal Banquet lasted ', T(P.banquet.text), '.', via(P.banquet.via)),
    );
    fill($('#compare'), ...['en-US', 'en-GB', 'nl-NL'].map(l =>
      li(el('span', {class: 'via'}, `${l}: `), tongue(A.heraldList(l, A.MOTHS), l))));

    // Plurals: the three many-formed tongues, English, and the chosen one if it is not already there.
    const cols = A.PLURAL_SHOWCASE.some(l => l === locale.split('-')[0]) ? A.PLURAL_SHOWCASE : [...A.PLURAL_SHOWCASE, locale];
    fill($('#categories'), `${englishName(locale)} has cardinal forms `,
      el('strong', {}, A.pluralCategories(locale).join(', ')), ' and ordinal forms ',
      el('strong', {}, A.pluralCategories(locale, 'ordinal').join(', ')), '.');
    for (const type of ['cardinal', 'ordinal']) {
      const table = A.pluralTable(cols, A.PLURAL_SAMPLES, type);
      fill($(`#${type}`),
        el('thead', {}, el('tr', {}, el('th', {scope: 'col'}, 'Number'), ...cols.map(l => el('th', {scope: 'col'}, englishName(l))))),
        el('tbody', {}, ...table.map(r => el('tr', {'data-n': r.n}, el('th', {scope: 'row'}, String(r.n)),
          ...r.categories.map(c => el('td', {}, el('span', {class: `cat cat-${c}`}, c)))))));
    }

    fill($('#speeds'), ...P.speeds.map(s => li(`${s.name} flies at `, T(s.text), `, ${s.note}.`)));
    fill($('#census'),
      li('Semicolons in the museum: ', T(P.census.compact), ' (or ', T(P.census.long), ', or exactly ', T(P.census.full), ').'),
      li('The Royal Treasury holds ', T(P.treasury), '.',
        via("ISO 4217 code XXX, reserved for when no currency is involved. Nothing here is a price; the Herald has no purse")));

    const temporal = A.hasTemporal();
    fill($('#calendars'),
      el('thead', {}, el('tr', {}, el('th', {scope: 'col'}, 'Calendar'), el('th', {scope: 'col'}, 'Intl.DateTimeFormat says'),
        el('th', {scope: 'col'}, 'Temporal says'))),
      el('tbody', {}, ...P.calendars.map(c => {
        const t = A.temporalFounding(c.calendar);
        const tText = !temporal ? 'Temporal is regrettably absent'
          : !t ? 'Temporal does not keep this calendar'
          : `${t.era ? `era ${t.era}, ` : ''}year ${t.eraYear ?? t.year}, month ${t.monthCode}, day ${t.day}; a year of ${t.daysInYear} days${t.inLeapYear ? ' (leap)' : ''}`;
        return el('tr', {'data-calendar': c.calendar}, el('th', {scope: 'row'}, c.name),
          el('td', {}, T(c.text), c.honoured ? '' : via('this browser does not keep this calendar')),
          el('td', {class: 'via'}, tText));
      })));

    const b = P.birthday;
    const birthdayDate = new Intl.DateTimeFormat(locale, {dateStyle: 'long', timeZone: 'UTC'}).format(Date.parse(b.iso));
    const ordinalWord = b.number === 1 ? 'first' : `${A.ordinal('en', b.number).text}`;
    fill($('#birthday'), b.isToday ? 'Today is the museum\'s birthday! The Herald is too busy with cake to count. ' : '',
      `The museum's ${ordinalWord} birthday falls on `, T(birthdayDate), ', which is ', T(b.inDays),
      ': ', T(A.duration(locale, {months: b.months, days: b.restDays}).text), ' from now.',
      b.ageDays >= 0 ? '' : ' (The museum has not yet been founded. The Herald is suspicious of your clock.)');
    fill($('#birthday-via'), `counted with ${b.via}; ${b.days} days in all`);

    const sv = A.peerageRoll('sv'), de = A.peerageRoll('de'), mine = A.peerageRoll(locale);
    const roll = (title, list, l) => el('div', {}, el('h3', {}, title),
      el('ol', {lang: l}, ...list.map((name, i) => el('li', {class: sv.indexOf(name) !== de.indexOf(name) ? 'moved' : undefined}, name))));
    fill($('#rolls'), roll('Swedish (sv)', sv, 'sv'), roll('German (de)', de, 'de'), roll(`${englishName(locale)} (${locale})`, mine, locale));

    document.documentElement.dataset.locale = locale;
    document.documentElement.dataset.ready = 'yes';
  }

  /* --------------------------------------------------------- the audit, then the first announcement */
  fill($('#audit'), el('tbody', {}, ...A.audit().map(([name, ok, use]) =>
    el('tr', {'data-ok': String(ok)}, el('td', {}, name), el('td', {class: 'note'}, use),
      el('td', {class: ok ? 'ok' : 'absent'}, ok ? 'Present' : 'Regrettably absent')))));

  if (!choose(hashLocale() ?? 'en-GB', {fromHash: true})) choose('en-GB', {fromHash: true});
})();
