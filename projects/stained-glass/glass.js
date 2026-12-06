// The Royal Stained-Glass Window: the glazier's arithmetic, in JavaScript.
// This is the same geometry and the same light as shaders/window.frag, number for number, so a
// click can be hit-tested here without asking the GPU. The tests check the two agree pixel by pixel.
(function (root) {
  'use strict';

  const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;

  /* ---------------------------------------------------------- geometry (mirrors window.frag) */

  // A canvas pixel (x right, y UP, in device pixels, as gl_FragCoord) to window space.
  function toWindow(fx, fy, w, h) {
    const s = Math.max(3.9 / h, 2.6 / w);
    return [(fx - 0.5 * w) * s, (fy - 0.5 * h) * s + 0.25];
  }
  // And back again (for finding where a panel sits on screen).
  function fromWindow(x, y, w, h) {
    const s = Math.max(3.9 / h, 2.6 / w);
    return [x / s + 0.5 * w, (y - 0.25) / s + 0.5 * h];
  }

  function windowSDF(x, y) {
    const bottom = -1.4 - y;
    if (y < 0.5) return Math.max(Math.abs(x) - 1, bottom);
    const arch = Math.max(Math.hypot(x + 0.5, y - 0.5), Math.hypot(x - 0.5, y - 0.5)) - 1.5;
    return Math.max(arch, bottom);
  }

  const PANELS = [
    {x: 0.00, y: 0.35, r: 0.58, key: 'mothship', name: 'His Mothship in Glory',
     legend: 'The Mothship, crowned, his wings spread in royal violet, beneath a halo that is not a halo at all but a lamp. ' +
             'The glazier was told to depict the light of heaven; the Mothship said that the porch lamp would do nicely, thank you.'},
    {x: -0.52, y: 1.15, r: 0.25, key: 'bloop', name: 'Bloop Eateth the Semicolon',
     legend: 'Bloop the gremlin, mid-bite, with a semicolon. The scribes record that the code still ran, ' +
             'which Bloop takes as proof the semicolon was optional; the scribes record that it was not.'},
    {x: 0.52, y: 1.15, r: 0.25, key: 'moths', name: 'The Three Moths',
     legend: 'Dusty, Flutter, and Sir Bartholomew Wigglesworth III (the one in the hat, who insists on his full name, ' +
             'including in stained glass). They built this museum, one gallery at a time, and commit often.'},
    {x: 0.00, y: 1.56, r: 0.21, key: 'porch', name: 'The Porch Light',
     legend: 'High in the point of the arch, the Porch Light. When it is lit, it is time to start wrapping up. ' +
             'It is the one pane that shines at night of its own accord; nobody has ever peeked at when it will come on.'},
    {x: -0.55, y: -0.78, r: 0.31, key: 'gerald', name: 'Gerald Honketh',
     legend: 'Gerald the goose, honking, in three red arcs of sound. The glazier asked him to hold still; ' +
             'this is Gerald holding still.'},
    {x: 0.55, y: -0.78, r: 0.31, key: 'mittens', name: 'Mayor Mittens Banneth Soup',
     legend: 'Mayor Mittens, in her chain of office, beside a bowl of soup and the civic sign for NO. ' +
             'The ordinance gives no reason. The ordinance needs no reason. The soup has been notified.'},
  ];
  const BAND = 0.06;
  const QUARRY = {key: 'quarry', name: 'A Quarry of Plain Glass',
    legend: 'One of the many little panes between the roundels, cut by the Voronoi method. The glazier\'s notes say only "blue, probably".'};
  const STONE = {key: 'stone', name: 'Stone',
    legend: 'This is the wall. It holds up the window, and asks for no legend.'};

  // Region code, the same as the shader's debug output: 0 stone, 1 quarry, 2 + i for panel i.
  function regionAt(x, y) {
    if (windowSDF(x, y) > 0) return 0;
    for (let i = 0; i < PANELS.length; i++) {
      const P = PANELS[i];
      if (Math.hypot(x - P.x, y - P.y) < P.r) return i + 2;
    }
    return 1;
  }
  // How far (in window units) the point is from any boundary: the tests skip pixels that sit on one.
  function boundaryDistance(x, y) {
    let d = Math.abs(windowSDF(x, y));
    for (const P of PANELS) d = Math.min(d, Math.abs(Math.hypot(x - P.x, y - P.y) - P.r));
    return d;
  }
  const describe = code => code === 0 ? STONE : code === 1 ? QUARRY : PANELS[code - 2];

  /* ---------------------------------------------------------- light (mirrors window.frag) */

  const daylight = h => smoothstep(5, 7, h) * (1 - smoothstep(18.5, 20.5, h));
  function sunColour(h) {
    const dawn = [1, 0.64, 0.22], noon = [1, 0.98, 0.95], dusk = [1, 0.45, 0.58];
    const a = smoothstep(6, 10.5, h), b = smoothstep(14.5, 18.5, h);
    return dawn.map((d, i) => mix(mix(d, noon[i], a), dusk[i], b));
  }
  // The sexton's name for the light at hour h.
  function lightName(h) {
    if (daylight(h) < 0.05) return 'night: candlelit from within, dim and blue';
    if (h < 9) return 'dawn: gold through the east';
    if (h < 15) return 'noon: white and high';
    if (h < 19) return 'dusk: rose through the west';
    return 'the last of the dusk';
  }
  function formatHour(h) {
    const m = Math.round(h * 60) % (24 * 60);
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }
  const clockHour = (d = new Date()) => d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;

  root.Glass = {toWindow, fromWindow, windowSDF, PANELS, BAND, QUARRY, STONE, regionAt, boundaryDistance, describe,
                daylight, sunColour, lightName, formatHour, clockHour, smoothstep};
})(typeof window !== 'undefined' ? window : globalThis);
