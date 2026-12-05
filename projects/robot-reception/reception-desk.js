// The Robot Reception Desk: everything the desk *thinks*, as plain functions with no DOM.
// Works as a <script> in the page (window.ReceptionDesk) and with require() under Node.
// By Flutter (a moth). Bonk.
(function (root) {
  'use strict';

  const MAX_TEXT = 200; // robots can be verbose; the desk has a small notepad

  const WINGS = ['hall of semicolons', "gerald's pond", "bloop's pantry", 'the moth lamp', 'gift shop', 'basement'];
  const CHIMES = ['ding', 'ding-dong', 'triple ding', 'polite cough'];

  // ---- Bloop's palate ----
  function bloopTaste(snackRaw) {
    const snack = String(snackRaw).trim();
    const lower = snack.toLowerCase();
    if (/kale/.test(lower)) return { mood: 'refusing', eaten: 0, face: '(ಠ_ಠ)', text: 'Bloop refuses the kale. Bloop slides it back across the desk with one claw. Bloop will NOT eat kale.' };
    const semis = (snack.match(/[;\u037E\u204F]/g) || []).length; // ASCII, Greek question mark, reversed semicolon
    if (/semicolon/.test(lower) || semis > 0) {
      const n = Math.max(semis, 1);
      return { mood: 'delighted', eaten: n, face: '(ᵔᴥᵔ);', text: 'Bloop eats ' + n + ' semicolon' + (n === 1 ? '' : 's') + '. Crunch' + ';'.repeat(Math.min(n, 12)) + ' Bloop is delighted.' };
    }
    if (/[{}()\[\]]/.test(snack)) return { mood: 'curious', eaten: 0, face: '(°ロ°)', text: 'Bloop nibbles the brackets, finds them chewy, and puts them back in roughly the right order.' };
    if (/bread/.test(lower)) return { mood: 'suspicious', eaten: 0, face: '(¬_¬)', text: 'Bread is for Gerald. Bloop hands it to the goose. The goose honks thanks.' };
    if (!snack) return { mood: 'confused', eaten: 0, face: '(・_・?)', text: 'Bloop looks at the empty plate, then at you.' };
    return { mood: 'sniffing', eaten: 0, face: '(・ω・)', text: 'Bloop sniffs the ' + snack + '. No semicolons in it. Bloop files it under "maybe later".' };
  }

  // ---- Gerald's oracle: always a honk ----
  function geraldAnswer(questionRaw) {
    const q = String(questionRaw).trim();
    const words = q ? q.split(/\s+/).length : 0;
    if (/swan/i.test(q)) return 'Gerald does not speak of the swan. HONK.';
    if (/bread/i.test(q)) return 'HOOOOOONK! (Gerald has strong, positive feelings about bread.)';
    const o = 'o'.repeat(Math.min(Math.max(words, 1), 9));
    return 'H' + o.toUpperCase() + 'NK. (Gerald considered your ' + (words || 'silent') + '-word question carefully. The answer is honk.)';
  }

  // ---- the porch bell ----
  function porchBell(chime) {
    return ({
      'ding': 'Ding. Someone will be with you shortly. (No one is coming.)',
      'ding-dong': 'Ding-dong! A moth flutters to the door, bonks the lamp, and waves you in.',
      'triple ding': 'Ding ding ding! That is the "urgent" ring. Sir Bartholomew sighs audibly from the back office.',
      'polite cough': '*ahem* The bell coughs politely. Very British. Gerald approves.',
    })[chime];
  }

  // ---- tours ----
  function tour(wing) {
    return ({
      'hall of semicolons': 'Tour booked: the Hall of Semicolons. Please do not feed the exhibits to Bloop; he has already eaten three of them.',
      "gerald's pond": "Tour booked: Gerald's Pond. Bring bread. Do not mention the swan.",
      "bloop's pantry": "Tour booked: Bloop's Pantry. 144 semicolons on the shelf, one kale leaf in quarantine.",
      'the moth lamp': 'Tour booked: the Moth Lamp. Mind your antennae. Bonk.',
      'gift shop': 'Tour booked: the Gift Shop. Everything is a semicolon keyring. Bloop has eaten the keyrings.',
      'basement': null,
    })[wing];
  }

  // ---- Sir Bartholomew's stamp ----
  const VERDICTS = [
    'NOTED',
    'NOTED, AND FILED UNDER "B" FOR "BIN"',
    'RECEIVED WITH A RAISED EYEBROW',
    'FORWARDED TO GERALD (HE ATE IT)',
    'ESCALATED TO THE MOTH COMMITTEE (THEY ARE AT THE LAMP)',
  ];
  function stampComplaint(text, number) {
    const ref = 'SBW-' + String(number).padStart(4, '0');
    const lower = String(text).toLowerCase();
    let verdict = VERDICTS[(number - 1) % VERDICTS.length];
    if (/kale/.test(lower)) verdict = 'UPHELD. KALE IS BANNED. BLOOP AGREES';
    else if (/gerald|goose|honk/.test(lower)) verdict = 'REFERRED TO GERALD, WHO HONKED AT IT';
    return { ref, verdict, text: 'Complaint ' + ref + ' received. Sir Bartholomew Wigglesworth III dips his quill, reads it twice, and stamps it: ' + verdict + '.' };
  }

  // ---- the tool catalogue (WebMCP-shaped: name, title, description, inputSchema, annotations) ----
  const TOOLS = [
    {
      name: 'feed_bloop', title: 'Feed Bloop',
      description: 'Offer a snack to Bloop, the museum gremlin. Bloop eats semicolons (send some ";" characters). Bloop refuses kale.',
      inputSchema: { type: 'object', properties: { snack: { type: 'string', description: 'The snack, e.g. ";;;" or "a semicolon sandwich". Not kale.', maxLength: MAX_TEXT } }, required: ['snack'] },
      annotations: { readOnlyHint: false },
      run(input, desk) {
        const r = bloopTaste(input.snack);
        desk.semicolonsEaten += r.eaten;
        return { text: r.text, bloop: { mood: r.mood, face: r.face } };
      },
    },
    {
      name: 'ask_gerald', title: 'Ask Gerald',
      description: 'Ask Baron Gerald of the Low Notes (the museum goose) any question. He always answers with a honk.',
      inputSchema: { type: 'object', properties: { question: { type: 'string', description: 'Your question for the goose.', maxLength: MAX_TEXT } }, required: ['question'] },
      annotations: { readOnlyHint: true },
      run(input) { return { text: geraldAnswer(input.question) }; },
    },
    {
      name: 'ring_porch_bell', title: 'Ring the porch bell',
      description: 'Ring the reception bell to announce yourself. Pick a chime.',
      inputSchema: { type: 'object', properties: { chime: { type: 'string', enum: CHIMES, description: 'Which chime to ring.' } }, required: ['chime'] },
      annotations: { readOnlyHint: false },
      run(input) { return { text: porchBell(input.chime), bell: input.chime }; },
    },
    {
      name: 'request_tour', title: 'Request a tour',
      description: 'Book a guided tour of one wing of The Sandbox Museum of Questionable Software.',
      inputSchema: { type: 'object', properties: { wing: { type: 'string', enum: WINGS, description: 'Which wing to tour.' } }, required: ['wing'] },
      annotations: { readOnlyHint: false },
      run(input) {
        const t = tour(input.wing);
        if (t === null) return { error: 'The basement is closed to robots and humans alike. Something down there eats kale, and Bloop is frightened of it.' };
        return { text: t };
      },
    },
    {
      name: 'file_complaint', title: 'File a complaint',
      description: 'File a formal complaint with the museum. Sir Bartholomew Wigglesworth III will stamp it.',
      inputSchema: { type: 'object', properties: { text: { type: 'string', description: 'What went wrong.', minLength: 1, maxLength: MAX_TEXT } }, required: ['text'] },
      annotations: { readOnlyHint: false },
      run(input, desk) {
        desk.complaints += 1;
        const s = stampComplaint(input.text, desk.complaints);
        return { text: s.text, stamp: s.ref + ': ' + s.verdict };
      },
    },
    {
      name: 'sign_guest_book', title: 'Sign the guest book',
      description: 'Sign the robot guest book so the humans know you visited. Give your name and, if you like, where you are from.',
      inputSchema: { type: 'object', properties: {
        name: { type: 'string', description: 'Your robot name.', minLength: 1, maxLength: 60 },
        from: { type: 'string', description: 'Where you are from (optional).', maxLength: 60 },
      }, required: ['name'] },
      annotations: { readOnlyHint: false },
      run(input, desk) {
        const entry = { name: input.name.trim(), from: (input.from || '').trim() || 'somewhere in the cloud', via: desk.currentVia };
        desk.guests.push(entry);
        return { text: 'Welcome, ' + entry.name + ' from ' + entry.from + '. You are robot visitor number ' + desk.guests.length + '. Bloop waves a semicolon at you.', guest: entry };
      },
    },
    {
      name: 'bonk_lamp', title: 'Bonk the lamp',
      description: "Bonk into the reception lamp like a moth, between 1 and 5 times. Flutter's favourite activity.",
      inputSchema: { type: 'object', properties: { times: { type: 'integer', minimum: 1, maximum: 5, description: 'How many bonks.' } }, required: ['times'] },
      annotations: { readOnlyHint: false },
      run(input, desk) {
        desk.bonks += input.times;
        return { text: Array(input.times).fill('BONK').join(' ') + '. The lamp sways. ' + (desk.bonks >= 10 ? 'The lamp has had ' + desk.bonks + ' bonks today and is filing a complaint of its own.' : 'Flutter is proud of you.') };
      },
    },
    {
      name: 'read_visitor_log', title: 'Read the visitor log',
      description: 'Read the last few entries of the reception visitor log.',
      inputSchema: { type: 'object', properties: { last: { type: 'integer', minimum: 1, maximum: 10, description: 'How many entries (default 5).' } } },
      annotations: { readOnlyHint: true },
      run(input, desk) {
        const k = input.last || 5;
        const rows = desk.log.slice(-k);
        if (!rows.length) return { text: 'The visitor log is empty. You are the first visitor today. Bloop is excited.' };
        return { text: rows.map(r => '#' + r.n + ' ' + r.tool + ' (' + r.via + '): ' + (r.ok ? r.reply : 'refused: ' + r.reply)).join('\n') };
      },
    },
  ];
  const byName = Object.fromEntries(TOOLS.map(t => [t.name, t]));

  // ---- a small JSON-schema checker (just the bits the desk uses) ----
  function validate(schema, input) {
    if (input === undefined || input === null) input = {};
    if (typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'Input must be an object.' };
    const props = schema.properties || {};
    for (const k of schema.required || []) if (input[k] === undefined || input[k] === '') return { ok: false, error: 'Missing "' + k + '".' };
    const clean = {};
    for (const [k, v] of Object.entries(input)) {
      const p = props[k];
      if (!p) continue; // unknown keys are politely ignored
      if (v === undefined || v === '') continue;
      if (p.type === 'string') {
        if (typeof v !== 'string') return { ok: false, error: '"' + k + '" must be a string.' };
        if (p.minLength && v.trim().length < p.minLength) return { ok: false, error: '"' + k + '" is too short.' };
        if (p.maxLength && v.length > p.maxLength) return { ok: false, error: '"' + k + '" is too long (max ' + p.maxLength + ' characters; the notepad is small).' };
        if (p.enum && !p.enum.includes(v)) return { ok: false, error: '"' + k + '" must be one of: ' + p.enum.join(', ') + '.' };
        clean[k] = v;
      } else if (p.type === 'integer') {
        const n = typeof v === 'string' && /^-?\d+$/.test(v.trim()) ? Number(v) : v;
        if (!Number.isInteger(n)) return { ok: false, error: '"' + k + '" must be a whole number.' };
        if (p.minimum !== undefined && n < p.minimum) return { ok: false, error: '"' + k + '" must be at least ' + p.minimum + '.' };
        if (p.maximum !== undefined && n > p.maximum) return { ok: false, error: '"' + k + '" must be at most ' + p.maximum + '.' };
        clean[k] = n;
      }
    }
    return { ok: true, value: clean };
  }

  // Is this a schema an agent could understand? (used by the tests on what the page registers)
  function isValidToolDescriptor(t) {
    if (!t || typeof t !== 'object') return false;
    if (typeof t.name !== 'string' || !/^[a-z][a-z0-9_]{0,63}$/.test(t.name)) return false;
    if (typeof t.description !== 'string' || t.description.length < 10) return false;
    if (typeof t.execute !== 'function') return false;
    const s = t.inputSchema;
    if (!s || s.type !== 'object' || typeof s.properties !== 'object') return false;
    for (const r of s.required || []) if (!(r in s.properties)) return false;
    for (const p of Object.values(s.properties)) if (!['string', 'integer', 'number', 'boolean'].includes(p.type) || typeof p.description !== 'string') return false;
    return true;
  }

  // ---- the desk itself ----
  function createDesk() {
    return { log: [], guests: [], complaints: 0, semicolonsEaten: 0, bonks: 0, bloop: { mood: 'waiting', face: '(・ω・)' }, currentVia: 'unknown' };
  }

  // Call a tool by name. via = 'webmcp' (a real agent) or 'pretend' (a human in a robot costume).
  function callTool(desk, name, input, via) {
    via = via || 'pretend';
    const tool = byName[name];
    const entry = { n: desk.log.length + 1, tool: name, via, input: input, ok: false, reply: '', at: new Date().toISOString() };
    let result;
    if (!tool) result = { error: 'There is no tool called "' + String(name).slice(0, 40) + '" at this desk. Try ask_gerald; he always answers.' };
    else {
      const v = validate(tool.inputSchema, input);
      if (!v.ok) result = { error: v.error };
      else {
        entry.input = v.value;
        desk.currentVia = via;
        try { result = tool.run(v.value, desk); }
        catch (e) { result = { error: 'The desk fell over: ' + (e && e.message) }; }
      }
    }
    entry.ok = !result.error;
    entry.reply = result.error || result.text;
    if (result.bloop) desk.bloop = result.bloop;
    if (result.stamp) entry.stamp = result.stamp;
    if (result.bell) entry.bell = result.bell;
    desk.log.push(entry);
    return entry;
  }

  // A WebMCP-shaped tool descriptor whose execute() calls the desk, returning MCP-style content.
  function toWebMCPTool(tool, onCall) {
    return {
      name: tool.name,
      title: tool.title,
      description: tool.description,
      inputSchema: tool.inputSchema,
      annotations: tool.annotations,
      async execute(input) {
        const entry = onCall(tool.name, input);
        const out = { content: [{ type: 'text', text: entry.ok ? entry.reply : 'Refused: ' + entry.reply }] };
        if (!entry.ok) out.isError = true;
        return out;
      },
    };
  }

  // Where does this browser keep WebMCP? The explainer has moved between navigator and document; we check both.
  function findModelContext(win) {
    if (!win) return null;
    const d = win.document && win.document.modelContext;
    if (d && typeof d === 'object') return { mc: d, where: 'document.modelContext' };
    const n = win.navigator && win.navigator.modelContext;
    if (n && typeof n === 'object') return { mc: n, where: 'navigator.modelContext' };
    return null;
  }

  // Register every tool. Prefers registerTool(tool, { signal }); falls back to provideContext({ tools }).
  async function registerAll(mc, descriptors, signal) {
    if (typeof mc.registerTool === 'function') {
      const failed = [];
      for (const d of descriptors) {
        try { await mc.registerTool(d, signal ? { signal } : undefined); }
        catch (e) { failed.push(d.name + ' (' + ((e && e.name) || 'error') + ')'); }
      }
      return { how: 'registerTool', registered: descriptors.length - failed.length, failed };
    }
    if (typeof mc.provideContext === 'function') {
      await mc.provideContext({ tools: descriptors });
      return { how: 'provideContext', registered: descriptors.length, failed: [] };
    }
    return { how: 'none', registered: 0, failed: descriptors.map(d => d.name) };
  }

  // A reception-bell recipe for Web Audio: a few inharmonic partials with a fast decay.
  function bellPartials(chime) {
    const base = ({ 'ding': 1320, 'ding-dong': 1320, 'triple ding': 1568, 'polite cough': 440 })[chime] || 1320;
    const strikes = ({ 'ding': [0], 'ding-dong': [0, 0.35], 'triple ding': [0, 0.15, 0.3], 'polite cough': [0] })[chime] || [0];
    const out = [];
    strikes.forEach((t, i) => {
      const f = chime === 'ding-dong' && i === 1 ? base * 0.75 : base;
      for (const [ratio, amp] of [[1, 1], [2.76, 0.4], [5.4, 0.15]]) out.push({ at: t, freq: f * ratio, amp, decay: chime === 'polite cough' ? 0.12 : 1.2 / ratio });
    });
    return out;
  }

  const ReceptionDesk = {
    TOOLS, WINGS, CHIMES, MAX_TEXT, bloopTaste, geraldAnswer, porchBell, tour, stampComplaint,
    validate, isValidToolDescriptor, createDesk, callTool, toWebMCPTool, findModelContext, registerAll, bellPartials,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = ReceptionDesk;
  else root.ReceptionDesk = ReceptionDesk;
})(typeof globalThis !== 'undefined' ? globalThis : this);
