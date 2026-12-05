// The Museum Observatory: the sky maths, done by hand.
// Everything between SKY-BEGIN and SKY-END is copied inline into index.html
// (so the page works from file:// too); sky.test.mjs checks the copies match.
// SKY-BEGIN
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const norm360 = (x) => ((x % 360) + 360) % 360;
const sind = (x) => Math.sin(x * D2R), cosd = (x) => Math.cos(x * D2R);

/** Julian Date from a JS Date (or ms). */
function julianDate(date) { return +date / 86400000 + 2440587.5; }

/** Greenwich mean sidereal time in degrees (IAU 1982, Meeus 12.4). */
function gmstDeg(jd) {
  const d = jd - 2451545.0, T = d / 36525;
  return norm360(280.46061837 + 360.98564736629 * d + 0.000387933 * T * T - (T * T * T) / 38710000);
}

/** Local sidereal time in degrees; lon east-positive. */
function lstDeg(jd, lonDeg) { return norm360(gmstDeg(jd) + lonDeg); }

/** RA/Dec (degrees) to altitude/azimuth (degrees, azimuth from north through east). */
function altAz(raDeg, decDeg, latDeg, lst) {
  const H = (lst - raDeg) * D2R, d = decDeg * D2R, p = latDeg * D2R;
  const sinAlt = Math.sin(d) * Math.sin(p) + Math.cos(d) * Math.cos(p) * Math.cos(H);
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));
  const az = Math.atan2(-Math.cos(d) * Math.sin(H), Math.sin(d) * Math.cos(p) - Math.cos(d) * Math.cos(H) * Math.sin(p));
  return { alt: alt * R2D, az: norm360(az * R2D) };
}

function obliquity(jd) { return 23.439291 - 0.0130042 * (jd - 2451545) / 36525; }

/** Ecliptic (lambda, beta) to equatorial (ra, dec), all degrees. */
function eclToEq(lam, bet, eps) {
  const l = lam * D2R, b = bet * D2R, e = eps * D2R;
  const ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
  const dec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
  return { ra: norm360(ra * R2D), dec: dec * R2D };
}

/** The Sun, low precision (~0.01 deg). Returns ecliptic longitude and RA/Dec. */
function sun(jd) {
  const n = jd - 2451545.0;
  const L = norm360(280.460 + 0.9856474 * n), g = norm360(357.528 + 0.9856003 * n);
  const lam = L + 1.915 * sind(g) + 0.020 * sind(2 * g);
  return { lam: norm360(lam), ...eclToEq(lam, 0, obliquity(jd)) };
}

/** The Moon, low precision (Astronomical Almanac, ~0.3 deg geocentric). */
function moon(jd) {
  const T = (jd - 2451545.0) / 36525;
  const lam = 218.32 + 481267.881 * T
    + 6.29 * sind(135.0 + 477198.87 * T) - 1.27 * sind(259.3 - 413335.36 * T)
    + 0.66 * sind(235.7 + 890534.22 * T) + 0.21 * sind(269.9 + 954397.74 * T)
    - 0.19 * sind(357.5 + 35999.05 * T) - 0.11 * sind(186.5 + 966404.03 * T);
  const bet = 5.13 * sind(93.3 + 483202.02 * T) + 0.28 * sind(228.2 + 960400.89 * T)
    - 0.28 * sind(318.3 + 6003.15 * T) - 0.17 * sind(217.6 - 407332.21 * T);
  const s = sun(jd);
  const elong = Math.acos(cosd(bet) * cosd(lam - s.lam)) * R2D; // Sun-Moon angle
  const fraction = (1 - cosd(elong)) / 2;
  const waxing = norm360(lam - s.lam) < 180;
  return { lam: norm360(lam), bet, fraction, waxing, ...eclToEq(lam, bet, obliquity(jd)) };
}

function phaseName(fraction, waxing) {
  if (fraction < 0.03) return 'new moon';
  if (fraction > 0.97) return 'full moon';
  if (Math.abs(fraction - 0.5) < 0.06) return waxing ? 'first quarter' : 'last quarter';
  return (waxing ? 'waxing ' : 'waning ') + (fraction < 0.5 ? 'crescent' : 'gibbous');
}

/** Topocentric parallax correction for the Moon's altitude (about one degree). */
function moonParallax(alt) { return alt - 0.95 * cosd(alt); }

// Keplerian elements, J2000 + rates per century (Standish, JPL "Approximate
// Positions of the Planets", valid 1800-2050): a, e, I, L, long.peri, long.node.
const PLANET_ELEMENTS = {
  Mercury: [[0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081], -0.42, '#d9cbb0'],
  Venus: [[0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255], [0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418], -4.40, '#fff6d8'],
  Earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0], 0, ''],
  Mars: [[1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343], -1.52, '#ff9a6a'],
  Jupiter: [[5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106], -9.40, '#ffe7c0'],
  Saturn: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794], -8.88, '#f2dca0'],
};

function helio(name, T) {
  const [el, rate] = PLANET_ELEMENTS[name];
  const [a, e, I, L, wbar, node] = el.map((v, i) => v + rate[i] * T);
  const w = wbar - node;
  let M = norm360(L - wbar); if (M > 180) M -= 360;
  let E = M + R2D * e * sind(M);
  for (let k = 0; k < 8; k++) E -= (E - R2D * e * sind(E) - M) / (1 - e * cosd(E));
  const xp = a * (cosd(E) - e), yp = a * Math.sqrt(1 - e * e) * sind(E);
  const cw = cosd(w), sw = sind(w), cO = cosd(node), sO = sind(node), cI = cosd(I), sI = sind(I);
  return {
    x: (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
    y: (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
    z: (sw * sI) * xp + (cw * sI) * yp,
  };
}

/** Geocentric RA/Dec and a rough magnitude for the five naked-eye planets. */
function planets(jd) {
  const T = (jd - 2451545.0) / 36525, eps = obliquity(jd), E = helio('Earth', T);
  return ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].map((name) => {
    const P = helio(name, T), x = P.x - E.x, y = P.y - E.y, z = P.z - E.z;
    const dist = Math.hypot(x, y, z), r = Math.hypot(P.x, P.y, P.z), R = Math.hypot(E.x, E.y, E.z);
    const cosI = (r * r + dist * dist - R * R) / (2 * r * dist), i = Math.acos(Math.max(-1, Math.min(1, cosI))) * R2D;
    const lit = (1 + cosI) / 2, q = i / 100; // illuminated fraction; phase angle in hundreds of degrees
    const phaseTerm = { Mercury: 3.80 * q - 2.73 * q * q + 2.00 * q * q * q, Venus: 0.09 * q + 2.39 * q * q - 0.65 * q * q * q,
      Mars: 0.016 * i, Jupiter: 0.005 * i, Saturn: 0 }[name]; // Meeus ch. 41 (1984 Almanac), rings ignored
    const lam = Math.atan2(y, x) * R2D, bet = Math.asin(z / dist) * R2D;
    const [, , H, colour] = PLANET_ELEMENTS[name];
    const mag = H + 5 * Math.log10(r * dist) + phaseTerm;
    return { name, mag, lit, colour, dist, ...eclToEq(lam, bet, eps) };
  });
}

/** Stereographic projection of the upper sky: zenith at the centre, horizon at radius R.
 *  North up, east to the LEFT (as when lying on your back with your head to the north). */
function project(alt, az, R, rotDeg = 0) {
  const r = R * Math.tan((90 - alt) * D2R / 2);
  const a = (az + rotDeg) * D2R;
  return { x: -r * Math.sin(a), y: -r * Math.cos(a), r };
}

/** Galactic plane (b = 0) as RA/Dec points, for a faint Milky Way. */
function galacticPlane(step = 4) {
  const raP = 192.85948, decP = 27.12825, lNCP = 122.93192, out = [];
  for (let l = 0; l <= 360; l += step) {
    const sinDec = cosd(decP) * cosd(lNCP - l);
    const dec = Math.asin(sinDec) * R2D;
    const ra = raP + Math.atan2(sind(lNCP - l), -sind(decP) * cosd(lNCP - l)) * R2D;
    out.push({ ra: norm360(ra), dec, l });
  }
  return out;
}

// Bright stars: [name, RA hours, Dec degrees, V magnitude, spectral class]. J2000, typed from memory,
// good to a few arcminutes for the famous ones and a degree for the rest.
const STARS = [
  ['Sirius', 6.752, -16.716, -1.46, 'A'], ['Canopus', 6.399, -52.696, -0.74, 'F'], ['Rigil Kentaurus', 14.660, -60.834, -0.27, 'G'],
  ['Arcturus', 14.261, 19.182, -0.05, 'K'], ['Vega', 18.616, 38.784, 0.03, 'A'], ['Capella', 5.278, 45.998, 0.08, 'G'],
  ['Rigel', 5.242, -8.202, 0.18, 'B'], ['Procyon', 7.655, 5.225, 0.34, 'F'], ['Achernar', 1.629, -57.237, 0.46, 'B'],
  ['Betelgeuse', 5.919, 7.407, 0.45, 'M'], ['Hadar', 14.064, -60.373, 0.61, 'B'], ['Altair', 19.846, 8.868, 0.77, 'A'],
  ['Acrux', 12.443, -63.099, 0.77, 'B'], ['Aldebaran', 4.599, 16.509, 0.87, 'K'], ['Spica', 13.420, -11.161, 0.97, 'B'],
  ['Antares', 16.490, -26.432, 1.06, 'M'], ['Pollux', 7.755, 28.026, 1.14, 'K'], ['Fomalhaut', 22.961, -29.622, 1.16, 'A'],
  ['Deneb', 20.690, 45.280, 1.25, 'A'], ['Mimosa', 12.795, -59.689, 1.25, 'B'], ['Regulus', 10.139, 11.967, 1.36, 'B'],
  ['Adhara', 6.977, -28.972, 1.50, 'B'], ['Castor', 7.577, 31.888, 1.58, 'A'], ['Shaula', 17.560, -37.104, 1.62, 'B'],
  ['Gacrux', 12.519, -57.113, 1.64, 'M'], ['Bellatrix', 5.419, 6.350, 1.64, 'B'], ['Elnath', 5.438, 28.608, 1.65, 'B'],
  ['Miaplacidus', 9.220, -69.717, 1.67, 'A'], ['Alnilam', 5.604, -1.202, 1.69, 'B'], ['Alnair', 22.137, -46.961, 1.74, 'B'],
  ['Alnitak', 5.679, -1.943, 1.74, 'O'], ['Alioth', 12.900, 55.960, 1.77, 'A'], ['Dubhe', 11.062, 61.751, 1.79, 'K'],
  ['Mirfak', 3.405, 49.861, 1.79, 'F'], ['Wezen', 7.140, -26.393, 1.84, 'F'], ['Kaus Australis', 18.403, -34.385, 1.85, 'B'],
  ['Avior', 8.375, -59.510, 1.86, 'K'], ['Alkaid', 13.792, 49.313, 1.86, 'B'], ['Sargas', 17.622, -42.998, 1.86, 'F'],
  ['Menkalinan', 5.992, 44.948, 1.90, 'A'], ['Atria', 16.811, -69.028, 1.91, 'K'], ['Alhena', 6.629, 16.399, 1.92, 'A'],
  ['Peacock', 20.427, -56.735, 1.94, 'B'], ['Delta Velorum', 8.745, -54.709, 1.96, 'A'], ['Mirzam', 6.378, -17.956, 1.98, 'B'],
  ['Alphard', 9.460, -8.659, 1.98, 'K'], ['Polaris', 2.530, 89.264, 1.98, 'F'], ['Hamal', 2.120, 23.462, 2.00, 'K'],
  ['Algieba', 10.333, 19.842, 2.08, 'K'], ['Diphda', 0.727, -17.987, 2.04, 'K'], ['Nunki', 18.921, -26.297, 2.05, 'B'],
  ['Menkent', 14.111, -36.370, 2.06, 'K'], ['Mirach', 1.162, 35.621, 2.05, 'M'], ['Alpheratz', 0.140, 29.091, 2.06, 'B'],
  ['Rasalhague', 17.582, 12.560, 2.08, 'A'], ['Kochab', 14.845, 74.156, 2.07, 'K'], ['Saiph', 5.796, -9.670, 2.07, 'B'],
  ['Denebola', 11.818, 14.572, 2.14, 'A'], ['Almach', 2.065, 42.330, 2.10, 'K'], ['Algol', 3.136, 40.956, 2.12, 'B'],
  ['Gamma Cassiopeiae', 0.945, 60.717, 2.15, 'B'], ['Muhlifain', 12.692, -48.960, 2.20, 'A'], ['Naos', 8.060, -40.003, 2.21, 'O'],
  ['Suhail', 9.133, -43.433, 2.21, 'K'], ['Aspidiske', 9.285, -59.275, 2.21, 'A'], ['Alphecca', 15.578, 26.715, 2.23, 'A'],
  ['Mizar', 13.399, 54.925, 2.27, 'A'], ['Sadr', 20.370, 40.257, 2.23, 'F'], ['Eltanin', 17.943, 51.489, 2.23, 'K'],
  ['Schedar', 0.675, 56.537, 2.24, 'K'], ['Mintaka', 5.533, -0.299, 2.25, 'O'], ['Caph', 0.153, 59.150, 2.28, 'F'],
  ['Dschubba', 16.006, -22.622, 2.29, 'B'], ['Larawag', 16.836, -34.293, 2.29, 'K'], ['Epsilon Centauri', 13.665, -53.466, 2.30, 'B'],
  ['Eta Centauri', 14.592, -42.158, 2.31, 'B'], ['Merak', 11.031, 56.382, 2.37, 'A'], ['Izar', 14.750, 27.074, 2.37, 'K'],
  ['Enif', 21.736, 9.875, 2.38, 'K'], ['Kappa Scorpii', 17.708, -39.030, 2.39, 'B'], ['Ankaa', 0.438, -42.306, 2.40, 'K'],
  ['Phecda', 11.897, 53.695, 2.44, 'A'], ['Sabik', 17.173, -15.725, 2.43, 'A'], ['Scheat', 23.063, 28.083, 2.42, 'M'],
  ['Alderamin', 21.310, 62.585, 2.45, 'A'], ['Aludra', 7.402, -29.303, 2.45, 'B'], ['Kappa Velorum', 9.368, -55.011, 2.47, 'B'],
  ['Gienah', 20.770, 33.970, 2.48, 'K'], ['Markab', 23.079, 15.205, 2.48, 'B'], ['Menkar', 3.038, 4.090, 2.54, 'M'],
  ['Zeta Ophiuchi', 16.619, -10.567, 2.54, 'O'], ['Zeta Centauri', 13.926, -47.288, 2.55, 'B'], ['Zosma', 11.235, 20.524, 2.56, 'A'],
  ['Arneb', 5.546, -17.822, 2.58, 'F'], ['Gienah Corvi', 12.263, -17.542, 2.59, 'B'], ['Ascella', 19.044, -29.880, 2.60, 'A'],
  ['Zubeneschamali', 15.283, -9.383, 2.61, 'B'], ['Acrab', 16.091, -19.806, 2.62, 'B'], ['Mahasim', 5.995, 37.213, 2.62, 'A'],
  ['Unukalhai', 15.738, 6.426, 2.63, 'K'], ['Sheratan', 1.911, 20.808, 2.64, 'A'], ['Phact', 5.661, -34.074, 2.65, 'B'],
  ['Kraz', 12.573, -23.397, 2.65, 'G'], ['Ruchbah', 1.430, 60.235, 2.66, 'A'], ['Muphrid', 13.911, 18.398, 2.68, 'G'],
  ['Hassaleh', 4.950, 33.166, 2.69, 'K'], ['Lesath', 17.513, -37.296, 2.70, 'B'], ['Kaus Media', 18.350, -29.828, 2.70, 'K'],
  ['Pi Puppis', 7.286, -37.097, 2.70, 'K'], ['Tarazed', 19.771, 10.613, 2.72, 'K'], ['Aldhibah', 16.400, 61.514, 2.73, 'G'],
  ['Yed Prior', 16.239, -3.694, 2.73, 'M'], ['Porrima', 12.694, -1.449, 2.74, 'F'], ['Zubenelgenubi', 14.848, -16.042, 2.75, 'A'],
  ['Kornephoros', 16.504, 21.490, 2.77, 'G'], ['Cebalrai', 17.725, 4.567, 2.77, 'K'], ['Hatysa', 5.590, -5.910, 2.77, 'O'],
  ['Rastaban', 17.507, 52.301, 2.79, 'G'], ['Cursa', 5.131, -5.086, 2.79, 'A'], ['Kaus Borealis', 18.466, -25.422, 2.81, 'K'],
  ['Zeta Herculis', 16.688, 31.603, 2.81, 'G'], ['Tau Scorpii', 16.598, -28.216, 2.82, 'B'], ['Algenib', 0.220, 15.184, 2.83, 'B'],
  ['Nihal', 5.471, -20.759, 2.84, 'G'], ['Vindemiatrix', 13.036, 10.959, 2.85, 'G'], ['Deneb Algedi', 21.784, -16.127, 2.87, 'A'],
  ['Alcyone', 3.791, 24.105, 2.87, 'B'], ['Tejat', 6.383, 22.514, 2.87, 'M'], ['Delta Cygni', 19.750, 45.131, 2.87, 'B'],
  ['Zeta Persei', 3.902, 31.884, 2.85, 'B'], ['Acamar', 2.971, -40.305, 2.88, 'A'], ['Fang', 15.981, -26.114, 2.89, 'B'],
  ['Cor Caroli', 12.934, 38.318, 2.89, 'A'], ['Gomeisa', 7.453, 8.289, 2.89, 'B'], ['Epsilon Persei', 3.964, 40.010, 2.89, 'B'],
  ['Sadalsuud', 21.526, -5.571, 2.90, 'G'], ['Sigma Scorpii', 16.353, -25.593, 2.90, 'B'], ['Matar', 22.717, 30.221, 2.94, 'G'],
  ['Sadalmelik', 22.096, -0.320, 2.95, 'G'], ['Zaurak', 3.967, -13.509, 2.95, 'M'], ['Algorab', 12.498, -16.515, 2.95, 'B'],
  ['Gamma Persei', 3.080, 53.506, 2.93, 'G'], ['Mebsuta', 6.732, 25.131, 2.98, 'G'], ['Ras Elased', 9.764, 23.774, 2.98, 'G'],
  ['Almaaz', 5.033, 43.823, 2.99, 'F'], ['Zeta Aquilae', 19.090, 13.863, 2.99, 'A'], ['Alnasl', 18.097, -30.424, 2.99, 'K'],
  ['Gamma Hydrae', 13.315, -23.171, 3.00, 'G'], ['Beta Trianguli', 2.159, 34.987, 3.00, 'A'], ['Mira', 2.322, -2.978, 3.0, 'M'],
  ['Zeta Tauri', 5.627, 21.143, 3.00, 'B'], ['Delta Persei', 3.715, 47.788, 3.01, 'B'], ['Psi Ursae Majoris', 11.161, 44.498, 3.01, 'K'],
  ['Furud', 6.338, -30.063, 3.02, 'B'], ['Seginus', 14.535, 38.308, 3.03, 'A'], ['Tania Australis', 10.372, 41.499, 3.05, 'M'],
  ['Pherkad', 15.345, 71.834, 3.05, 'A'], ['Altais', 19.209, 67.662, 3.07, 'G'], ['Albireo', 19.512, 27.960, 3.08, 'K'],
  ['Dabih', 20.350, -14.781, 3.08, 'F'], ['Rasalgethi', 17.244, 14.390, 3.10, 'M'], ['Zeta Hydrae', 8.923, 5.946, 3.11, 'K'],
  ['Talitha', 8.987, 48.042, 3.14, 'A'], ['Sarin', 17.251, 24.839, 3.14, 'A'], ['Pi Herculis', 17.251, 36.809, 3.16, 'K'],
  ['Haedus', 5.109, 41.234, 3.17, 'B'], ['Theta Ursae Majoris', 9.548, 51.678, 3.17, 'F'], ['Zeta Draconis', 17.146, 65.715, 3.17, 'B'],
  ['Pi3 Orionis', 4.830, 6.961, 3.19, 'F'], ['Epsilon Leporis', 5.091, -22.371, 3.19, 'K'], ['Errai', 23.656, 77.632, 3.21, 'K'],
  ['Zeta Cygni', 21.216, 30.227, 3.21, 'G'], ['Alfirk', 21.478, 70.561, 3.23, 'B'], ['Sulafat', 18.982, 32.690, 3.25, 'B'],
  ['Skat', 22.911, -15.821, 3.27, 'A'], ['Delta Andromedae', 0.655, 30.861, 3.27, 'K'], ['Propus', 6.248, 22.507, 3.28, 'M'],
  ['Edasich', 15.415, 58.966, 3.29, 'K'], ['Chertan', 11.237, 15.430, 3.33, 'A'], ['Segin', 1.907, 63.670, 3.35, 'B'],
  ['Zeta Cephei', 22.181, 58.201, 3.35, 'K'], ['Alzirr', 6.755, 12.896, 3.36, 'F'], ['Muscida', 8.504, 60.718, 3.36, 'G'],
  ['Delta Aquilae', 19.425, 3.115, 3.36, 'F'], ['Delta Virginis', 12.927, 3.397, 3.38, 'M'], ['Zeta Virginis', 13.578, -0.596, 3.37, 'A'],
  ['Meissa', 5.585, 9.934, 3.39, 'O'], ['Homam', 22.691, 10.831, 3.40, 'B'], ['Theta2 Tauri', 4.478, 15.871, 3.40, 'A'],
  ['Eta Cephei', 20.755, 61.839, 3.41, 'K'], ['Mothallah', 1.885, 29.579, 3.41, 'F'], ['Adhafera', 10.278, 23.417, 3.43, 'F'],
  ['Tania Borealis', 10.284, 42.915, 3.45, 'A'], ['Eta Ceti', 1.143, -10.182, 3.45, 'K'], ['Gamma Ceti', 2.722, 3.236, 3.47, 'A'],
  ['Delta Bootis', 15.258, 33.315, 3.47, 'G'], ['Gamma Sagittae', 19.979, 19.492, 3.47, 'M'], ['Lambda Tauri', 4.011, 12.490, 3.47, 'B'],
  ['Alula Borealis', 11.308, 33.094, 3.48, 'K'], ['Eta Leonis', 10.122, 16.763, 3.48, 'A'], ['Nekkar', 15.032, 40.390, 3.49, 'G'],
  ['Mu Pegasi', 22.835, 24.602, 3.48, 'K'], ['Wasat', 7.335, 21.982, 3.53, 'F'], ['Ain', 4.477, 19.180, 3.53, 'K'],
  ['Sheliak', 18.835, 33.363, 3.52, 'B'], ['Tarf', 8.275, 9.186, 3.52, 'K'], ['Iota Cephei', 22.828, 66.201, 3.52, 'K'],
  ['Eta Herculis', 16.715, 38.922, 3.53, 'G'], ['Theta Pegasi', 22.170, 6.198, 3.53, 'A'], ['Rana', 3.721, -9.763, 3.54, 'K'],
  ['Kappa Geminorum', 7.741, 24.398, 3.57, 'G'], ['Lambda Geminorum', 7.301, 16.540, 3.58, 'A'], ['Rasalas', 9.879, 26.007, 3.88, 'K'],
  ['Atlas', 3.819, 24.053, 3.62, 'B'], ['Electra', 3.747, 24.113, 3.70, 'B'], ['Maia', 3.763, 24.368, 3.87, 'B'],
  ['Merope', 3.772, 23.948, 4.18, 'B'], ['Taygeta', 3.754, 24.467, 4.30, 'B'], ['Gamma Tauri', 4.330, 15.628, 3.65, 'K'],
  ['Delta Tauri', 4.382, 17.543, 3.76, 'K'], ['Thuban', 14.073, 64.376, 3.65, 'A'], ['Rotanev', 20.626, 14.595, 3.63, 'F'],
  ['Sualocin', 20.661, 15.912, 3.77, 'B'], ['Gamma Delphini', 20.777, 16.124, 4.27, 'K'], ['Delta Delphini', 20.724, 15.075, 4.43, 'A'],
  ['Epsilon Delphini', 20.554, 11.303, 4.03, 'B'], ['Beta Coronae Borealis', 15.464, 29.106, 3.68, 'F'], ['Gamma Coronae Borealis', 15.713, 26.296, 3.84, 'A'],
  ['Delta Coronae Borealis', 15.827, 26.068, 4.63, 'G'], ['Epsilon Coronae Borealis', 15.960, 26.878, 4.15, 'K'], ['Theta Coronae Borealis', 15.549, 31.359, 4.14, 'B'],
  ['Zeta1 Lyrae', 18.746, 37.605, 4.36, 'A'], ['Delta2 Lyrae', 18.908, 36.899, 4.30, 'M'], ['Epsilon Lyrae', 18.739, 39.670, 4.67, 'A'],
  ['Eta Cygni', 19.938, 35.083, 3.89, 'K'], ['Kappa Cygni', 19.285, 53.368, 3.80, 'K'], ['Iota Cygni', 19.495, 51.730, 3.79, 'A'],
  ['Mu Ursae Majoris', 10.372, 41.499, 3.05, 'M'], ['Alula Australis', 11.303, 31.529, 3.79, 'G'], ['Kappa Ursae Majoris', 9.060, 47.157, 3.60, 'A'],
  ['Upsilon Ursae Majoris', 9.849, 59.039, 3.80, 'F'], ['23 Ursae Majoris', 9.525, 63.062, 3.65, 'F'], ['Chi Ursae Majoris', 11.767, 47.779, 3.71, 'K'],
  ['Megrez', 12.257, 57.033, 3.31, 'A'], ['Yildun', 17.537, 86.586, 4.35, 'A'], ['Epsilon Ursae Minoris', 16.766, 82.037, 4.21, 'G'],
  ['Zeta Ursae Minoris', 15.734, 77.795, 4.29, 'A'], ['Eta Ursae Minoris', 16.292, 75.755, 4.95, 'F'], ['Mekbuda', 7.068, 20.570, 3.79, 'G'],
  ['Iota Geminorum', 7.429, 27.798, 3.79, 'K'], ['Mu Leporis', 5.216, -16.206, 3.31, 'B'], ['Pi4 Orionis', 4.853, 5.605, 3.68, 'B'],
  ['Pi5 Orionis', 4.904, 2.441, 3.71, 'B'], ['Pi2 Orionis', 4.843, 8.900, 4.35, 'A'], ['Mu Orionis', 6.040, 9.648, 4.12, 'A'],
  ['Xi Orionis', 6.199, 14.209, 4.45, 'B'], ['Nu Orionis', 6.126, 14.768, 4.42, 'B'], ['Chi1 Orionis', 5.906, 20.276, 4.39, 'G'],
  ['Omicron2 Canis Majoris', 7.050, -23.833, 3.02, 'B'], ['Sigma Canis Majoris', 7.028, -27.934, 3.47, 'K'], ['Delta Crucis', 12.252, -58.749, 2.79, 'B'],
  ['Asellus Australis', 8.745, 18.154, 3.94, 'K'], ['Asellus Borealis', 8.722, 21.469, 4.66, 'A'], ['Acubens', 8.975, 11.858, 4.25, 'A'],
  ['Iota Cancri', 8.778, 28.760, 4.02, 'G'], ['Pi Andromedae', 0.614, 33.719, 4.34, 'B'], ['Mu Andromedae', 0.946, 38.499, 3.86, 'A'],
  ['Lambda Pegasi', 22.775, 23.566, 3.95, 'G'], ['Iota Pegasi', 22.117, 25.345, 3.76, 'F'], ['Kappa Pegasi', 21.744, 25.645, 4.13, 'F'],
  ['Mesarthim', 1.892, 19.294, 3.88, 'A'], ['Rho Persei', 3.086, 38.840, 3.39, 'M'], ['Eta Persei', 2.845, 55.896, 3.76, 'K'],
  ['Kappa Persei', 3.158, 44.857, 3.80, 'K'], ['Omicron Persei', 3.738, 32.288, 3.83, 'B'], ['Xi Persei', 3.983, 35.791, 4.04, 'O'],
  ['Nu Persei', 3.753, 42.579, 3.77, 'F'], ['Zeta Aurigae', 5.041, 41.076, 3.75, 'K'], ['Iota Draconis', 15.415, 58.966, 3.29, 'K'],
  ['Chi Draconis', 18.351, 72.733, 3.55, 'F'], ['Epsilon Draconis', 19.803, 70.268, 3.83, 'G'], ['Grumium', 17.892, 56.873, 3.75, 'K'],
  ['Kappa Draconis', 12.558, 69.788, 3.87, 'B'], ['Giausar', 11.523, 69.331, 3.84, 'M'], ['Theta Draconis', 16.032, 58.565, 4.01, 'F'],
  ['Delta Cephei', 22.486, 58.415, 3.75, 'G'], ['Alpha Lyncis', 9.351, 34.393, 3.13, 'K'], ['Alpha Lacertae', 22.522, 50.282, 3.77, 'A'],
  ['Zeta Leporis', 5.783, -14.822, 3.55, 'A'], ['Gamma Leporis', 5.741, -22.448, 3.60, 'F'], ['Delta Leporis', 5.940, -20.879, 3.81, 'K'],
  ['Eta Leporis', 5.940, -14.168, 3.71, 'F'], ['Wazn', 5.849, -35.768, 3.12, 'K'], ['Epsilon Eridani', 3.549, -9.458, 3.73, 'K'],
  ['Baten Kaitos', 1.858, -10.335, 3.73, 'K'], ['Tau Ceti', 1.734, -15.938, 3.50, 'G'], ['Iota Ceti', 0.324, -8.824, 3.56, 'K'],
  ['Theta Ceti', 1.400, -8.183, 3.60, 'K'], ['Delta Ceti', 2.658, 0.329, 4.07, 'B'], ['Alrescha', 2.034, 2.764, 3.82, 'A'],
  ['Eta Piscium', 1.525, 15.346, 3.62, 'G'], ['Gamma Piscium', 23.286, 3.282, 3.69, 'G'], ['Omicron Andromedae', 23.032, 42.326, 3.62, 'B'],
  ['51 Andromedae', 1.633, 48.628, 3.57, 'K'], ['41 Arietis', 2.833, 27.261, 3.63, 'B'], ['Alshain', 19.922, 6.407, 3.71, 'G'],
  ['Lambda Aquilae', 19.104, -4.882, 3.43, 'B'], ['Theta Aquilae', 20.188, -0.822, 3.24, 'B'], ['Mu Herculis', 17.774, 27.721, 3.42, 'G'],
  ['Epsilon Herculis', 17.005, 30.926, 3.92, 'A'], ['Kappa Ophiuchi', 16.961, 9.375, 3.20, 'K'], ['Epsilon Ophiuchi', 16.305, -4.693, 3.24, 'G'],
  ['Nu Ophiuchi', 17.984, -9.774, 3.33, 'K'], ['Rho Bootis', 14.530, 30.371, 3.58, 'K'], ['Zeta Bootis', 14.686, 13.728, 3.78, 'A'],
  ['Mu1 Scorpii', 16.864, -38.048, 3.04, 'B'], ['Zeta2 Scorpii', 16.910, -42.362, 3.62, 'K'], ['Eta Scorpii', 17.202, -43.239, 3.33, 'F'],
  ['Iota1 Scorpii', 17.793, -40.127, 3.03, 'F'], ['Phi Sagittarii', 18.761, -26.991, 3.17, 'B'], ['Tau Sagittarii', 19.116, -27.671, 3.32, 'K'],
  ['Algedi', 20.300, -12.545, 3.57, 'G'], ['Gamma Capricorni', 21.668, -16.662, 3.67, 'A'], ['Zeta Capricorni', 21.444, -22.411, 3.74, 'G'],
  ['Omega Capricorni', 20.864, -26.919, 4.11, 'M'], ['Theta Capricorni', 21.099, -17.233, 4.07, 'A'], ['Zeta Aquarii', 22.481, -0.020, 3.65, 'F'],
  ['Gamma Aquarii', 22.361, -1.387, 3.84, 'A'], ['Eta Aquarii', 22.589, -0.117, 4.02, 'B'], ['Epsilon Aquarii', 20.795, -9.496, 3.77, 'A'],
  ['Lambda Aquarii', 22.877, -7.580, 3.74, 'M'], ['Epsilon Corvi', 12.169, -22.620, 3.00, 'K'], ['Alchiba', 12.140, -24.729, 4.02, 'F'],
  ['Zavijava', 11.845, 1.765, 3.61, 'F'], ['Nu Hydrae', 10.827, -16.194, 3.11, 'K'], ['Epsilon Hydrae', 8.780, 6.419, 3.38, 'G'],
  ['Theta Hydrae', 9.239, 2.314, 3.88, 'B'], ['Iota Hydrae', 9.664, -1.143, 3.91, 'K'], ['Lambda Hydrae', 10.176, -12.354, 3.61, 'K'],
  ['Sigma Librae', 15.068, -25.282, 3.29, 'M'], ['Gamma Librae', 15.592, -14.789, 3.91, 'K'], ['Gamma Sagittae', 19.979, 19.492, 3.47, 'M'],
  ['Delta Sagittae', 19.790, 18.534, 3.82, 'M'], ['Gamma Trianguli', 2.289, 33.847, 4.01, 'A'], ['46 Leonis Minoris', 10.889, 34.215, 3.83, 'K'],
  ['Beta Arae', 17.422, -55.530, 2.85, 'K'], ['Alpha Arae', 17.530, -49.876, 2.95, 'B'], ['Alpha Tucanae', 22.308, -60.260, 2.86, 'K'],
  ['Beta Hydri', 0.429, -77.254, 2.80, 'G'], ['Alpha Muscae', 12.620, -69.136, 2.69, 'B'], ['Theta Carinae', 10.716, -64.394, 2.76, 'B'],
  ['Mu Velorum', 10.779, -49.420, 2.69, 'G'], ['Tiaki', 22.711, -46.885, 2.07, 'M'], ['Delta Centauri', 12.139, -50.723, 2.52, 'B'],
  ['Tau Puppis', 6.832, -50.615, 2.93, 'K'], ['Rho Puppis', 8.126, -24.304, 2.81, 'F'], ['Alpha Pictoris', 6.803, -61.941, 3.27, 'A'],
  ['Omicron Leonis', 9.686, 9.892, 3.52, 'F'], ['Theta Aurigae', 5.995, 37.213, 2.62, 'A'], ['Beta Comae', 13.198, 27.878, 4.26, 'F'],
  ['Chara', 12.562, 41.357, 4.26, 'G'],
].filter((s, i, all) => all.findIndex((t) => t[0] === s[0] || (t[1] === s[1] && t[2] === s[2])) === i); // de-dupe my own typing

const STAR = Object.fromEntries(STARS.map((s) => [s[0], { name: s[0], ra: s[1] * 15, dec: s[2], mag: s[3], sp: s[4] }]));
// SKY-END
export {
  D2R, R2D, norm360, julianDate, gmstDeg, lstDeg, altAz, obliquity, eclToEq, sun, moon, phaseName,
  moonParallax, planets, project, galacticPlane, STARS, STAR,
};
