// The Royal Stained-Glass Window: fragment shader (GLSL ES 1.00, runs in WebGL 1 and 2).
//
// Every pixel asks three questions: am I stone or glass? If glass, which pane, and which panel
// of museum lore? And what light is coming through me at this hour?
//
// The window geometry (the pointed arch and the six roundels) is repeated, number for number,
// in glass.js, which does the click hit-testing. The tests render in u_debug mode, where each
// pixel paints its region code instead of glass, and compare it with the JavaScript's answer.

precision highp float;

uniform vec2  u_resolution;  // canvas size in device pixels
uniform float u_time;        // seconds since the page opened (drifting light, candle flicker)
uniform float u_hour;        // local hour of day, 0..24 (the slider, or the real clock)
uniform float u_motion;      // 1.0 normally, 0.0 under prefers-reduced-motion (nothing drifts)
uniform float u_selected;    // the panel whose legend is open, or -1.0
uniform float u_debug;       // 1.0: paint region codes for the tests instead of glass

const float PI = 3.14159265;

/* ------------------------------------------------------------------ geometry (mirrored in glass.js) */

// Map a pixel to window space: the window is 2 units wide, from y = -1.4 to the arch apex at y = 1.914.
vec2 toWindow(vec2 frag) {
  float s = max(3.9 / u_resolution.y, 2.6 / u_resolution.x);
  return (frag - 0.5 * u_resolution) * s + vec2(0.0, 0.25);
}

// Signed distance to the window opening (negative inside): a rectangle below y = 0.5 and an
// equilateral-ish pointed arch above it, made of two circles of radius 1.5 centred at x = -0.5 and 0.5.
float windowSDF(vec2 p) {
  float bottom = -1.4 - p.y;
  if (p.y < 0.5) return max(abs(p.x) - 1.0, bottom);
  float arch = max(length(p - vec2(-0.5, 0.5)), length(p - vec2(0.5, 0.5))) - 1.5;
  return max(arch, bottom);
}

// The six roundels: xy = centre, z = outer radius (the gilt border band is the outer 0.06).
// 0 His Mothship, 1 Bloop, 2 the Three Moths, 3 the Porch Light, 4 Gerald, 5 Mayor Mittens.
vec3 panel(float i) {
  if (i < 0.5) return vec3( 0.00,  0.35, 0.58);
  if (i < 1.5) return vec3(-0.52,  1.15, 0.25);
  if (i < 2.5) return vec3( 0.52,  1.15, 0.25);
  if (i < 3.5) return vec3( 0.00,  1.56, 0.21);
  if (i < 4.5) return vec3(-0.55, -0.78, 0.31);
  return vec3(0.55, -0.78, 0.31);
}
const float BAND = 0.06;

/* ------------------------------------------------------------------ small tools */

float hash1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash1(i), hash1(i + vec2(1.0, 0.0)), u.x),
             mix(hash1(i + vec2(0.0, 1.0)), hash1(i + vec2(1.0, 1.0)), u.x), u.y);
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

float sdCircle(vec2 p, vec2 c, float r) { return length(p - c) - r; }
float sdEllipse(vec2 p, vec2 c, vec2 ab) { return (length((p - c) / ab) - 1.0) * min(ab.x, ab.y); }
float sdBox(vec2 p, vec2 c, vec2 b) { vec2 d = abs(p - c) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float sdSeg(vec2 p, vec2 a, vec2 b, float r) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - r;
}
float sdTri(vec2 p, vec2 p0, vec2 p1, vec2 p2) {
  vec2 e0 = p1 - p0, e1 = p2 - p1, e2 = p0 - p2;
  vec2 v0 = p - p0, v1 = p - p1, v2 = p - p2;
  vec2 q0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
  vec2 q1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
  vec2 q2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
  float s = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 d = min(min(vec2(dot(q0, q0), s * (v0.x * e0.y - v0.y * e0.x)),
                   vec2(dot(q1, q1), s * (v1.x * e1.y - v1.y * e1.x))),
                   vec2(dot(q2, q2), s * (v2.x * e2.y - v2.y * e2.x)));
  return -sqrt(d.x) * sign(d.y);
}

// Voronoi quarries. Returns (distance to the nearest lead line, cell hash).
vec2 voronoi(vec2 x) {
  vec2 n = floor(x), f = fract(x), mg = vec2(0.0), mr = vec2(0.0);
  float md = 8.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 r = g + 0.15 + 0.7 * hash2(n + g) - f;
    float d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; }
  }
  md = 8.0;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(float(i), float(j));
    vec2 r = g + 0.15 + 0.7 * hash2(n + g) - f;
    if (dot(mr - r, mr - r) > 0.00001) md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
  }
  return vec2(md, hash1(n + mg));
}

/* ------------------------------------------------------------------ the glazier's palette (transmittance) */

const vec3 RUBY    = vec3(0.78, 0.07, 0.12);
const vec3 COBALT  = vec3(0.10, 0.22, 0.80);
const vec3 ROYAL   = vec3(0.13, 0.10, 0.52);
const vec3 AMBER   = vec3(0.96, 0.58, 0.10);
const vec3 GOLD    = vec3(1.00, 0.84, 0.25);
const vec3 EMERALD = vec3(0.10, 0.56, 0.26);
const vec3 VIOLET  = vec3(0.48, 0.16, 0.62);
const vec3 MILK    = vec3(0.92, 0.92, 0.86);
const vec3 BROWN   = vec3(0.70, 0.42, 0.16);
const vec3 GREY    = vec3(0.58, 0.58, 0.62);
const vec3 ORANGE  = vec3(1.00, 0.45, 0.05);
const vec3 SLIME   = vec3(0.38, 0.82, 0.18);
const vec3 SKY     = vec3(0.45, 0.70, 0.95);
const vec3 PAINT   = vec3(0.05, 0.04, 0.04);   // grisaille: painted, nearly opaque

// The figure painter writes into these: the glass colour, the distance to the nearest lead came,
// and how much the piece glows by itself (the halo and the porch light do).
vec3 gCol;
float gLead;
float gGlow;

void layer(float d, vec3 c) {
  if (d < 0.0) { gCol = c; gGlow = 0.0; }
  gLead = min(gLead, abs(d));
}
void glowLayer(float d, vec3 c, float g) {
  if (d < 0.0) { gCol = c; gGlow = g; }
  gLead = min(gLead, abs(d));
}
// Painted detail (eyes, pupils, the semicolon): no lead came around it.
void paint(float d, vec3 c) { if (d < 0.0) { gCol = c; gGlow = 0.0; } }

// A moth, mirrored about x = at.x, scaled by s.
void moth(vec2 q, vec2 at, float s, vec3 wing, vec3 spot) {
  vec2 m = (q - at) / s;
  vec2 a = vec2(abs(m.x), m.y);
  layer(sdEllipse(rot(-0.45) * (a - vec2(0.36, 0.08)), vec2(0.0), vec2(0.36, 0.21)) * s, wing);
  layer(sdEllipse(rot(0.55) * (a - vec2(0.24, -0.26)), vec2(0.0), vec2(0.22, 0.15)) * s, wing * 0.8);
  paint(sdCircle(a, vec2(0.42, 0.12), 0.07) * s, spot);
  layer(sdEllipse(m, vec2(0.0, -0.06), vec2(0.11, 0.36)) * s, BROWN);
  layer(sdCircle(m, vec2(0.0, 0.34), 0.09) * s, BROWN * 0.7);
  gLead = min(gLead, sdSeg(a, vec2(0.04, 0.4), vec2(0.17, 0.62), 0.0) * s);
}

/* ------------------------------------------------------------------ the six panels of lore */

// q is the panel's own coordinate (the picture disc has radius 1). Lead distances are in q units.
void figure(float id, vec2 q) {
  if (id < 0.5) {
    // His Mothship in glory: royal blue field, a lamp for a halo, purple wings, a crown.
    gCol = ROYAL;
    float a = atan(q.y - 0.42, q.x);
    float rays = step(0.5, fract(a / (2.0 * PI) * 16.0));
    glowLayer(sdCircle(q, vec2(0.0, 0.42), 0.40), mix(AMBER, GOLD, rays), 0.35);
    glowLayer(sdCircle(q, vec2(0.0, 0.42), 0.27), vec3(1.0, 0.95, 0.65), 0.9);   // the lamp itself
    moth(q, vec2(0.0, -0.05), 1.25, VIOLET, GOLD);
    layer(sdTri(q, vec2(-0.10, 0.44), vec2(0.10, 0.44), vec2(0.0, 0.58)), GOLD);  // crown
    layer(sdTri(q, vec2(-0.13, 0.44), vec2(-0.05, 0.44), vec2(-0.13, 0.55)), GOLD);
    layer(sdTri(q, vec2(0.05, 0.44), vec2(0.13, 0.44), vec2(0.13, 0.55)), GOLD);
    paint(sdCircle(q, vec2(0.0, 0.535), 0.025), RUBY);
  } else if (id < 1.5) {
    // Bloop eating a semicolon.
    gCol = AMBER;
    float wob = 0.04 * sin(atan(q.y, q.x) * 5.0);
    layer(length(q - vec2(-0.12, -0.12)) - 0.55 - wob, SLIME);
    paint(sdCircle(q, vec2(-0.30, 0.10), 0.12), MILK);
    paint(sdCircle(q, vec2(0.02, 0.12), 0.12), MILK);
    paint(sdCircle(q, vec2(-0.27, 0.08), 0.05), PAINT);
    paint(sdCircle(q, vec2(0.05, 0.10), 0.05), PAINT);
    layer(sdEllipse(q, vec2(-0.05, -0.28), vec2(0.30, 0.14)), RUBY * 0.6);       // the open mouth
    paint(sdCircle(q, vec2(0.48, 0.12), 0.08), PAINT);                          // the semicolon
    paint(sdCircle(q, vec2(0.40, -0.12), 0.08), PAINT);
    paint(sdSeg(q, vec2(0.42, -0.14), vec2(0.30, -0.30), 0.035), PAINT);
  } else if (id < 2.5) {
    // The Three Moths: Dusty, Flutter, and Sir Bartholomew Wigglesworth III (in a top hat).
    gCol = EMERALD;
    moth(q, vec2(-0.45, -0.10), 0.55, SKY, MILK);
    moth(q, vec2(0.45, -0.10), 0.55, ORANGE, MILK);
    moth(q, vec2(0.0, 0.25), 0.62, VIOLET, GOLD);
    layer(sdBox(q, vec2(0.0, 0.58), vec2(0.07, 0.08)), PAINT * 3.0);           // the hat
    layer(sdBox(q, vec2(0.0, 0.50), vec2(0.13, 0.02)), PAINT * 3.0);
  } else if (id < 3.5) {
    // The Porch Light: when it is lit, start wrapping up.
    gCol = ROYAL * 0.7;
    glowLayer(sdCircle(q, vec2(0.0, -0.05), 0.62), mix(ROYAL, AMBER, 0.35), 0.25);
    glowLayer(sdBox(q, vec2(0.0, -0.08), vec2(0.22, 0.30)), vec3(1.0, 0.9, 0.5), 1.0);
    layer(sdTri(q, vec2(-0.34, 0.22), vec2(0.34, 0.22), vec2(0.0, 0.50)), PAINT * 4.0);
    layer(sdBox(q, vec2(0.0, -0.42), vec2(0.26, 0.05)), PAINT * 4.0);
  } else if (id < 4.5) {
    // Gerald honking.
    gCol = SKY * 0.85;
    layer(sdEllipse(q, vec2(-0.12, -0.30), vec2(0.45, 0.25)), MILK);
    layer(sdSeg(q, vec2(0.12, -0.20), vec2(0.20, 0.25), 0.09), MILK);
    layer(sdCircle(q, vec2(0.22, 0.32), 0.13), MILK);
    layer(sdTri(q, vec2(0.30, 0.38), vec2(0.30, 0.26), vec2(0.58, 0.33)), ORANGE);
    paint(sdCircle(q, vec2(0.22, 0.36), 0.03), PAINT);
    for (int k = 0; k < 3; k++) {                                               // HONK, in arcs
      float rr = 0.18 + 0.12 * float(k);
      vec2 v = q - vec2(0.55, 0.33);
      float arc = max(abs(length(v) - rr) - 0.025, -(v.x - abs(v.y) * 0.9));
      layer(arc, RUBY);
    }
  } else {
    // Mayor Mittens banning soup.
    gCol = VIOLET * 0.8;
    vec2 a = vec2(abs(q.x), q.y);
    layer(sdTri(a, vec2(0.12, 0.40), vec2(0.38, 0.30), vec2(0.34, 0.66)), ORANGE);    // ears
    layer(sdCircle(q, vec2(0.0, 0.22), 0.36), ORANGE);
    paint(sdEllipse(a, vec2(0.14, 0.27), vec2(0.06, 0.08)), EMERALD);
    paint(sdEllipse(a, vec2(0.14, 0.27), vec2(0.02, 0.07)), PAINT);
    layer(sdBox(q, vec2(0.0, 0.62), vec2(0.20, 0.06)), GOLD);                       // chain of office
    layer(sdTri(a, vec2(0.0, 0.66), vec2(0.20, 0.66), vec2(0.16, 0.80)), GOLD);
    layer(max(sdCircle(q, vec2(0.0, -0.48), 0.30), q.y + 0.48), MILK);              // the soup
    layer(sdBox(q, vec2(0.0, -0.46), vec2(0.30, 0.03)), AMBER);
    float ring = abs(sdCircle(q, vec2(0.0, -0.52), 0.36)) - 0.05;                   // NO SOUP
    float slash = sdSeg(q, vec2(-0.25, -0.77), vec2(0.25, -0.27), 0.05);
    layer(min(ring, max(slash, sdCircle(q, vec2(0.0, -0.52), 0.36))), RUBY);
  }
}

/* ------------------------------------------------------------------ the light of the day (mirrored in glass.js) */

float daylight(float h) { return smoothstep(5.0, 7.0, h) * (1.0 - smoothstep(18.5, 20.5, h)); }
vec3 sunColour(float h) {
  vec3 dawn = vec3(1.0, 0.64, 0.22), noon = vec3(1.0, 0.98, 0.95), dusk = vec3(1.0, 0.45, 0.58);
  return mix(mix(dawn, noon, smoothstep(6.0, 10.5, h)), dusk, smoothstep(14.5, 18.5, h));
}

/* ------------------------------------------------------------------ main */

void main() {
  vec2 p = toWindow(gl_FragCoord.xy);
  float px = max(3.9 / u_resolution.y, 2.6 / u_resolution.x);   // one pixel, in window units
  float h = u_hour;
  float day = daylight(h);
  vec3 sun = sunColour(h);
  float elev = max(0.0, sin((h - 6.0) / 12.0 * PI));
  float flicker = 1.0 + u_motion * (0.10 * sin(u_time * 7.3) + 0.06 * sin(u_time * 13.1 + 1.7));
  // Candles stand inside, below the window: warm light that falls off upwards.
  vec3 candle = vec3(1.0, 0.56, 0.24) * (1.0 - day) * flicker;
  float candleReach = 1.0 - smoothstep(-1.9, 1.2, p.y);

  float wd = windowSDF(p);

  // Which region? 0 stone, 1 plain quarry glass, 2.. = panel i + 2.
  float code = wd > 0.0 ? 0.0 : 1.0;
  float pid = -1.0;
  vec3 pc = vec3(0.0);
  if (wd <= 0.0) {
    for (int i = 0; i < 6; i++) {
      vec3 c = panel(float(i));
      if (pid < 0.0 && length(p - c.xy) < c.z) { pid = float(i); pc = c; }
    }
    if (pid >= 0.0) code = pid + 2.0;
  }
  if (u_debug > 0.5) { gl_FragColor = vec4(code * 32.0 / 255.0, wd <= 0.0 ? 1.0 : 0.0, 0.0, 1.0); return; }

  vec3 col;
  if (wd > 0.0) {
    // Stone: a moulded frame, then the wall, lit by the day's spill and the candles.
    float frame = 1.0 - smoothstep(0.0, 0.16, wd);
    vec3 stone = vec3(0.42, 0.38, 0.34) * (0.8 + 0.4 * noise(p * 9.0)) * (0.85 + 0.3 * noise(p * 47.0));
    vec3 light = sun * day * (0.10 + 0.5 * frame * exp(-wd * 3.0)) + candle * 0.30 * candleReach + vec3(0.02, 0.025, 0.04);
    col = stone * light * mix(0.55, 1.15, frame) * (1.0 - 0.5 * smoothstep(0.13, 0.16, wd) * (1.0 - smoothstep(0.16, 0.22, wd)));
  } else {
    gLead = 9.0;
    gGlow = 0.0;
    float lw = 0.011;                 // the width of the lead came, in window units
    float sel = 0.0;
    if (pid >= 0.0) {
      float r = length(p - pc.xy);
      float inner = pc.z - BAND;
      if (r > inner) {
        // The gilt border: beads of gold and ruby, a lead came either side.
        float beads = step(0.5, fract(atan(p.y - pc.y, p.x - pc.x) / (2.0 * PI) * floor(pc.z * 70.0)));
        gCol = mix(GOLD, RUBY, beads);
        gLead = min(abs(r - inner), abs(pc.z - r));
        if (abs(pid - u_selected) < 0.5) { gCol = vec3(1.0, 0.95, 0.6); gGlow = 0.8 + 0.2 * sin(u_time * 3.0 * u_motion); }
      } else {
        figure(pid, (p - pc.xy) / inner);
        gLead *= inner;
        lw = 0.003 + 0.016 * inner;    // finer lead for the finer roundels
        sel = abs(pid - u_selected) < 0.5 ? 1.0 : 0.0;
      }
    } else {
      vec2 v = voronoi(p * 5.5);
      float k = v.y;
      gCol = k < 0.30 ? vec3(0.35, 0.50, 0.85) : k < 0.55 ? vec3(0.40, 0.70, 0.55)
           : k < 0.80 ? vec3(0.90, 0.75, 0.45) : k < 0.92 ? RUBY : VIOLET;
      gCol *= 0.85 + 0.3 * fract(k * 17.0);
      gLead = v.x / 5.5;
      // the roundels' outer came
      for (int i = 0; i < 6; i++) { vec3 c = panel(float(i)); gLead = min(gLead, length(p - c.xy) - c.z); }
    }
    gLead = min(gLead, -wd);   // the came against the stone

    // The glass itself: uneven thickness, a fine grain, the odd seed bubble.
    vec3 tint = gCol * (0.82 + 0.32 * noise(p * 6.0 + 3.1)) * (0.92 + 0.16 * noise(p * 90.0));
    float seed = step(0.985, hash1(floor(p * 160.0))) * 0.25;

    // Daylight from behind, brightest where the sun stands (east at dawn, high at noon, west at dusk).
    vec2 sunPos = vec2(mix(-2.4, 2.4, clamp((h - 5.0) / 15.0, 0.0, 1.0)), -0.8 + 2.4 * elev);
    float hot = exp(-dot(p - sunPos, p - sunPos) * 0.45);
    float shafts = u_motion * 0.10 * sin((p.x * 0.9 + p.y * 0.5) * 3.0 - u_time * 0.21)
                 * sin((p.x * 0.4 - p.y * 0.7) * 2.3 + u_time * 0.13);
    vec3 behind = sun * day * (0.45 + 0.85 * hot + shafts) * (0.70 + 0.40 * elev)
                + vec3(0.07, 0.10, 0.24) * (1.0 - day);          // moonlight and the blue night
    col = tint * behind * (1.0 + seed);
    col += tint * gGlow * mix(0.25, 0.9, 1.0 - day) * vec3(1.0, 0.85, 0.55);
    col += mix(tint, vec3(1.0), 0.5) * candle * 0.12 * candleReach;   // candlelight on the inside face
    col += sel * 0.10 * vec3(1.0, 0.9, 0.6);

    // Lead: opaque, nearly black, with a faint candle sheen.
    lw += 0.5 * px;
    float leadMask = 1.0 - smoothstep(lw - px, lw + px, gLead);
    vec3 lead = vec3(0.035, 0.035, 0.04) + candle * 0.05 * candleReach + sun * day * 0.02;
    col = mix(col, lead, leadMask);
  }

  col = 1.0 - exp(-1.6 * col);           // gentle tone mapping
  col = pow(col, vec3(0.85));
  gl_FragColor = vec4(col, 1.0);
}
