// Bloop Bowl scoring. The page (index.html) carries an identical inline copy
// between the SCORE-BEGIN / SCORE-END markers so it works opened as a file;
// score.test.mjs checks both copies agree.
// SCORE-BEGIN
/**
 * frames: array of up to 10 arrays of pin counts, e.g. [[10],[7,3],[9,0],...].
 * Frame 10 may hold up to 3 rolls.
 * Returns { cum: [cumulative score per frame or null if not yet known], total }.
 */
function scoreFrames(frames) {
  const rolls = [];
  const starts = [];
  frames.forEach((f, i) => { starts[i] = rolls.length; rolls.push(...f); });
  const cum = [];
  let total = 0;
  for (let i = 0; i < frames.length && i < 10; i++) {
    const f = frames[i];
    const s = starts[i];
    let v = null;
    if (i === 9) {
      const strikeOrSpare = f[0] === 10 || (f.length >= 2 && f[0] + f[1] === 10);
      const need = strikeOrSpare ? 3 : 2;
      if (f.length >= need) v = f.slice(0, need).reduce((a, b) => a + b, 0);
    } else if (f[0] === 10) {
      if (rolls.length >= s + 3) v = 10 + rolls[s + 1] + rolls[s + 2];
    } else if (f.length >= 2 && f[0] + f[1] === 10) {
      if (rolls.length >= s + 3) v = 10 + rolls[s + 2];
    } else if (f.length >= 2) {
      v = f[0] + f[1];
    }
    if (v === null) { for (let j = i; j < frames.length && j < 10; j++) cum.push(null); break; }
    total += v;
    cum.push(total);
  }
  return { cum, total };
}

/** Is frame i (0-based) complete given its rolls? */
function frameComplete(i, f) {
  if (i < 9) return f[0] === 10 || f.length >= 2;
  if (f.length < 2) return false;
  if (f[0] === 10 || f[0] + f[1] === 10) return f.length >= 3;
  return true;
}

/** Scoreboard marks for one frame: X, /, -, digits. */
function frameMarks(i, f) {
  const d = (n) => (n === 0 ? '-' : String(n));
  if (i < 9) {
    if (f[0] === 10) return ['', 'X'];
    return [f[0] === undefined ? '' : d(f[0]), f[1] === undefined ? '' : (f[0] + f[1] === 10 ? '/' : d(f[1]))];
  }
  const m = [];
  for (let k = 0; k < 3; k++) {
    const r = f[k];
    if (r === undefined) { m.push(''); continue; }
    const prevFresh = k === 0 || (k === 1 && f[0] === 10) || (k === 2 && (m[1] === 'X' || m[1] === '/'));
    if (r === 10 && prevFresh) m.push('X');
    else if (!prevFresh && f[k - 1] + r === 10) m.push('/');
    else m.push(d(r));
  }
  return m;
}
// SCORE-END

export { scoreFrames, frameComplete, frameMarks };
