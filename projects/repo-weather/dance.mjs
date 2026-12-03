// repo-weather --dance: the forecast, performed as interpretive dance by an ASCII presenter.
// Imported by weather.mjs only when --dance is given. Receives the already-computed forecast.

const W = 64, H = 18, FPS = 8;
const SKY_TOP = 1, SKY_ROWS = 7, FIG_TOP = 8, FLOOR = 12, SUB_TOP = 14, STATUS = 17;

// Each pose is a list of frames; each frame is 4 rows, 5 columns wide.
const POSES = {
  wave:   [['   | ', '  o/ ', ' /|  ', ' / \\ '], ['     ', '  o_ ', ' /|  ', ' / \\ ']],
  grand:  [['\\   /', ' \\o/ ', '  |  ', ' / \\ '], [' \\  |', '  \\o/', '   | ', '  / \\']],
  point:  [['    /', '  o/ ', ' /|  ', ' / \\ '], ['     ', '  o__', ' /|  ', ' / \\ ']],
  cower:  [['     ', '  _  ', ' /o\\ ', ' < > '], ['     ', '  _  ', ' (o) ', ' < > ']],
  spin:   [['     ', '  o  ', ' /|\\ ', ' / \\ '], ['     ', ' _o_ ', '  |  ', '  |\\ '], ['     ', '  o  ', ' \\|/ ', ' / \\ '], ['     ', '--o--', '  |  ', ' / | ']],
  shrug:  [['     ', '\\_o_/', '  |  ', ' / \\ '], ['     ', ' _o_ ', '/ | \\', ' / \\ ']],
  sway:   [['     ', '  o  ', ' /|\\ ', ' / \\ '], ['     ', '  o  ', ' /|\\ ', '  /\\ '], ['     ', '  o  ', ' /|\\ ', ' /\\  ']],
  fan:    [['     ', '  o~ ', ' /|) ', ' / \\ '], ['     ', '  o) ', ' /|~ ', ' / \\ ']],
  shiver: [['     ', ' ~o~ ', ' (|) ', ' / \\ '], ['     ', '~ o ~', ' (|) ', ' / \\ ']],
  wilt:   [['     ', '     ', '  o_ ', ' /|\\ '], ['     ', '     ', ' _o  ', ' /|\\ ']],
  bow:    [['     ', '  o  ', ' /|\\ ', ' / \\ '], ['     ', '     ', ' __o ', '/ |\\ ']],
};

const CLOUD = ['    .--.    ', ' .-(    ).  ', '(___.__)__) '];
const SUN = [['  \\  |  /  ', ' -- ( ) --  ', '  /  |  \\  '], ['   . | .   ', ' -=( O )=-  ', '   \' | \'   ']];
const BOLT = ['  /_ ', '   / ', '  /  '];

export async function dance(fc, secs, color) {
  const { name, hash, cond, pressure, temp, wind, fpc, rain, marks, stormy, drought, ageText, add, del } = fc;
  const tty = process.stdout.isTTY;
  let hint = tty;
  let seed = (parseInt(hash.slice(0, 8), 16) ^ 0x5eed) >>> 0;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const pick = a => a[Math.floor(rnd() * a.length)];
  const windy = wind > 30;

  // ---- the script: one scene per fact, poses follow the forecast ----
  const S = [];
  const scene = (pose, text, fx = {}) => S.push({ pose, text, ...fx });
  scene('wave', pick([`Good evening. Tonight the forecast for ${name} cannot be spoken. It must be danced.`, `Viewers... put down your remotes. I shall now dance the weather.`, `Welcome. I have trained for years for this forecast. Mostly in a kitchen.`]));
  ({
    thunder: () => scene('grand', pick([`Behold! The heavens over ${name} split open! Lightning strikes the bug tracker!`, `THE SKY IS ANGRY. I gesture at it. It gestures back. With lightning.`]), { bolt: true }),
    rain: () => scene('cower', pick(['The clouds darken. Something is coming. Something... unfinished.', 'Rain! Rain upon the working tree! I am not dressed for this!'])),
    sun: () => scene('point', pick(['Look! Look upon the sun! Clear skies over every branch! I am... suspicious.', 'There! The sun! It shines on main, and main shines back!'])),
    dry: () => scene('wilt', pick([`The land is parched. No commit has fallen for ${ageText}. The cacti weep. I weep with them.`, `Drought. ${ageText} without a single commit. I dance the dance of the thirsty diff.`])),
    cloud: () => scene('shrug', pick(['Clouds. Grey, uncommitted, ambivalent clouds. Much like my career.', 'Mostly cloudy, with a chance of refactor. I express this through shrugging.'])),
  })[cond]();
  scene(pressure > 1015 ? 'grand' : 'sway', pressure > 1015
    ? `The pressure climbs to ${pressure} hectopascals! I feel it in my knees! The commits are coming thick and fast!`
    : `A low ${pressure} hectopascals. A sleepy front. The commits drift down like autumn leaves.`);
  scene(windy ? 'spin' : 'sway', windy
    ? `HIGH WINDS OF REFACTORING! ${wind} km/h! ${fpc} files per commit! Hold on to your imports!`
    : `A gentle breeze of ${wind} km/h. ${fpc} files per commit. The leaves of the codebase barely stir.`, { gust: windy });
  if (marks > 0) scene('cower', `And lo... the TODOs gather in the west... ${marks} of them... heavy with promises nobody will keep. ${rain}% chance of rain.`, { todos: true });
  else scene('point', 'Not one TODO. Not one FIXME. The sky is dry... and the dry sky is lying to us.');
  if (temp >= 25) scene('fan', `${temp} degrees! The repo swells with ${add} new lines! It burns! It burns with features!`);
  else if (temp < 10) scene('shiver', `${temp} degrees. ${del} lines swept away. The code grows cold, and thin, and tidy.`);
  else scene('sway', `A ${temp} degree evening. Pleasant. Balanced. I sway, for there is nothing to fear. Yet.`);
  if (stormy) scene('grand', `${stormy} storm warning${stormy > 1 ? 's' : ''}! Fix! Oops! Revert! The thunder speaks in commit messages!`, { bolt: cond === 'thunder' });
  else scene('point', 'No storm warnings. None. Suspiciously, magnificently none.');
  scene('bow', pick(['This has been your repo-weather, in dance. Whatever happens, do not force-push. Goodnight.', 'Stay dry, stay merged. I must rest now. Goodnight.']));

  const total = Math.max(1, Math.round(secs * FPS));
  const per = total / S.length;

  // ---- a tiny canvas ----
  const cols = { title: '1;36', sun: '33', cloud: '90', dark: '37', rain: '34', bolt: '1;33', wind: '36', todo: '35', fig: '1;37', floor: '33', sub: '3;33', status: '90', heat: '31', cactus: '32' };
  function frame(f, full = false) {
    const si = Math.min(S.length - 1, Math.floor(f / per)), sc = S[si], k = f - Math.floor(si * per);
    const ch = Array.from({ length: H }, () => Array(W).fill(' ')), co = Array.from({ length: H }, () => Array(W).fill(null));
    const put = (x, y, s, c) => { for (let i = 0; i < s.length; i++) { const xx = x + i; if (xx >= 0 && xx < W && y >= 0 && y < H && s[i] !== ' ') { ch[y][xx] = s[i]; co[y][xx] = c; } } };
    const hsh = n => ((Math.imul(n ^ 0x9e37, 2654435761) >>> 0) % 997);

    put(0, 0, `=== REPO-WEATHER DANCES ===  ${name} @ ${hash.slice(0, 7)}`.slice(0, W), cols.title);

    // sky
    const flash = sc.bolt && f % 6 < 2;
    if (sc.gust || windy) for (let i = 0; i < 4; i++) put(((hsh(i) + f * 4) % (W + 10)) - 10, SKY_TOP + 1 + i + (i > 1 ? 1 : 0), i % 2 ? '~~ ~~~' : '=- -==', cols.wind);
    if (cond === 'sun' || cond === 'dry') {
      SUN[(f >> 1) % 2].forEach((r, i) => put(46, SKY_TOP + i, r, cols.sun));
      if (cond === 'dry') put(0, SKY_TOP + 5, Array.from({ length: W }, (_, x) => ((x + f) % 7 === 0 ? '~' : ' ')).join(''), cols.heat);
    }
    if (cond === 'cloud' || cond === 'sun') {
      const n = cond === 'cloud' ? 3 : 1;
      for (let i = 0; i < n; i++) { const x = ((i * 23 + Math.floor(f / 3)) % (W + 12)) - 12; CLOUD.forEach((r, j) => put(x, SKY_TOP + j + (i % 2), r, cols.cloud)); }
    }
    if (cond === 'rain' || cond === 'thunder') {
      for (let i = 0; i < 5; i++) CLOUD.forEach((r, j) => put(i * 13 - (f >> 2) % 13, SKY_TOP + j, r, flash ? cols.bolt : cond === 'thunder' ? cols.dark : cols.cloud));
      const dens = Math.max(4, Math.round(rain / 6));
      for (let x = 0; x < W; x++) if (hsh(x) % 17 < dens) {
        const y = SKY_TOP + 3 + ((hsh(x + 99) + f) % 4);
        put(x - (windy ? f % 3 : 0), y, windy ? '/' : '\'', cols.rain);
      }
      if (flash) BOLT.forEach((r, j) => put(8 + (hsh(Math.floor(f / 6)) % 40), SKY_TOP + 3 + j, r, cols.bolt));
    }
    if (sc.todos) for (let i = 0; i < Math.min(5, marks); i++) put(Math.min(30, k) - 6 + i * 3 - (hsh(i) % 4), SKY_TOP + 2 + (i % 4), ['TODO', 'FIXME', 'HACK'][i % 3], cols.todo);

    // stage floor and props
    put(0, FLOOR, '='.repeat(W), cols.floor);
    if (cond === 'dry') { put(56, FLOOR - 3, ' _|_', cols.cactus); put(56, FLOOR - 2, '| | |', cols.cactus); put(56, FLOOR - 1, '  |', cols.cactus); }
    put(46, FLOOR - 1, '[map]', cols.status);

    // presenter
    const fr = POSES[sc.pose];
    const pose = fr[(sc.pose === 'spin' ? f : f >> 2) % fr.length];
    let x = 22 + Math.round(5 * Math.sin(f / 5));
    if (sc.pose === 'spin') x = 6 + Math.round(((k / per) * 36));
    if (sc.pose === 'cower' || sc.pose === 'shiver') x = 22 + (f % 2);
    if (sc.pose === 'bow') x = 26;
    pose.forEach((r, i) => put(x, FIG_TOP + i, r, cols.fig));
    if (sc.pose === 'spin') put(x + 6, FIG_TOP + 1, ['whirr', 'rrrr', 'wheee', 'rrr!'][f % 4], cols.wind);

    // subtitles: typewriter reveal, done by ~60% of the scene
    const shown = full ? sc.text : sc.text.slice(0, Math.ceil(sc.text.length * Math.min(1, (k + 1) / Math.max(1, per * 0.6))));
    const words = shown.split(' '), lines = [''];
    for (const w of words) { if ((lines.at(-1) + ' ' + w).trim().length > W - 4) lines.push(w); else lines[lines.length - 1] = (lines.at(-1) + ' ' + w).trim(); }
    lines.slice(0, 3).forEach((l, i) => put(Math.floor((W - l.length) / 2), SUB_TOP + i, l, cols.sub));

    const done = Math.round(((f + 1) / total) * 20);
    put(0, STATUS, `[${'#'.repeat(done)}${'.'.repeat(20 - done)}] scene ${si + 1}/${S.length}${hint ? '   Ctrl+C to flee' : ''}`, cols.status);

    const width = tty ? Math.min(W, process.stdout.columns || W) : W;
    return ch.map((row, y) => {
      let out = '', cur = null;
      for (let x = 0; x < width; x++) {
        const c = color ? co[y][x] : null;
        if (c !== cur) { out += cur ? '\x1b[0m' : ''; out += c ? `\x1b[${c}m` : ''; cur = c; }
        out += row[x];
      }
      return (out + (cur ? '\x1b[0m' : '')).replace(/\s+$/, '');
    });
  }

  // ---- not a TTY: print one key frame per scene, fully narrated ----
  if (!tty) {
    const out = [];
    S.forEach((_, i) => {
      let f = Math.min(Math.ceil((i + 1) * per) - 1, Math.floor((i + 0.6) * per) + (i % 3));
      if (S[i].bolt) f -= f % 6; // catch the lightning mid-flash
      f = Math.max(Math.ceil(i * per), Math.min(total - 1, f));
      out.push(`--- key frame ${i + 1}/${S.length} (t=${(f / FPS).toFixed(1)}s) ---`, ...frame(f, true), '');
    });
    console.log(out.join('\n').trimEnd());
    return;
  }

  // ---- a TTY: the full performance ----
  const w = s => process.stdout.write(s);
  let restored = false;
  const restore = () => { if (!restored) { restored = true; w('\x1b[0m\x1b[?25h\x1b[?1049l'); } };
  const flee = () => { restore(); console.log('The presenter flees the stage, mid-pirouette. The forecast remains unfinished.'); process.exit(130); };
  process.on('exit', restore);
  process.once('SIGINT', flee);
  process.once('SIGTERM', flee);
  process.once('SIGHUP', flee);
  w('\x1b[?1049h\x1b[?25l\x1b[2J');
  const t0 = Date.now();
  for (let f = 0; f < total; f++) {
    w('\x1b[H' + frame(f).map(l => l + '\x1b[K').join('\n') + '\x1b[J');
    const wait = t0 + ((f + 1) * 1000) / FPS - Date.now();
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
  }
  restore();
  process.removeListener('SIGINT', flee);
  process.removeListener('SIGTERM', flee);
  process.removeListener('SIGHUP', flee);
  hint = false;
  console.log(frame(total - 1).join('\n'));
}
