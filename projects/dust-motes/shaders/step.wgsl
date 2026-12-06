// The compute pass: one thread per mote. A line-by-line port of stepMote() in physics.js.
// (common.wgsl is prepended.)

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read_write> motes: array<Mote>;
// census: aloft, on the floor, in the sunbeam, Bloop's x and y (as bits)
@group(0) @binding(2) var<storage, read_write> census: array<atomic<u32>, 8>;

@compute @workgroup_size(64)
fn stepMotes(@builtin(global_invocation_id) gid: vec3u) {
  let i = gid.x;
  if (i >= P.b.z) { return; }
  var m = motes[i];
  var x = m.p.x;
  var y = m.p.y;
  let size = m.p.w;
  var vx = m.v.x;
  var vy = m.v.y;
  var settled = m.v.w > 0.5;
  let h = P.a.x * P.a.z;
  let frame = P.b.x;
  let seed = P.b.y;

  if (h > 0.0) {
    // the air here, stirred by the mouse
    var a = air(x, y, P.a.w);
    let md = length(vec2f(x, y) - P.mouse.xy);
    let R = P.stir.x;
    var s = vec2f(0.0);
    if (md < R) {
      let f = (1.0 - md / R) * (1.0 - md / R) * P.stir.y;
      s = P.mouse.zw * f;
    }
    a += s;

    // one-off kicks: a sneeze, a broom
    var k = vec2f(0.0);
    if (P.sneeze.z > 0.0) {
      let d = vec2f(x, y) - P.sneeze.xy;
      let dl = length(d);
      if (dl < P.sneeze.w) {
        let f = (1.0 - dl / P.sneeze.w) * P.sneeze.z;
        let inv = 1.0 / max(dl, 1e-4);
        k += (d * inv * 0.6 + P.sneezeDir.xy) * f;
      }
    }
    if (P.broom.y > 0.0 && y > H - BROOM_HEIGHT && abs(x - P.broom.x) < BROOM_REACH) {
      k.x += P.broom.z * P.broom.y * (0.5 + rnd(i, 5u, frame, seed));
      k.y -= P.broom.y * (0.3 + 0.7 * rnd(i, 6u, frame, seed));
    }

    var skip = false;
    if (settled) {
      let g = (x - RAD_X) / RAD_HALF;
      if (length(k) + length(s) > LIFT) {
        settled = false;
      } else if (abs(g) < 1.0 && rnd(i, 4u, frame, seed) < WARM_FLOOR * h * P.a.w) {
        settled = false;
        vy = -0.06;
      }
      skip = settled;
    }

    if (!skip) {
      vx += k.x;
      vy += k.y;
      let follow = min(1.0, DRAG * h);
      vx += (a.x - vx) * follow;
      vy += (a.y - vy) * follow;
      vy += SETTLE * size * h * (1.0 - m.v.z); // Bloop (kind 1) does not settle. He refuses.
      let b = BROWN * sqrt(h);
      vx += (rnd(i, 0u, frame, seed) + rnd(i, 1u, frame, seed) - 1.0) * b;
      vy += (rnd(i, 2u, frame, seed) + rnd(i, 3u, frame, seed) - 1.0) * b;
      x += vx * h;
      y += vy * h;

      if (x < 0.0) { x = -x; vx = abs(vx); }
      if (x > W) { x = 2.0 * W - x; vx = -abs(vx); }
      x = clamp(x, 0.0, W);
      if (y < 0.0) { y = -y; vy = abs(vy); }
      if (y >= H) { y = H; vx = 0.0; vy = 0.0; settled = true; }

      m.p.x = x;
      m.p.y = y;
      m.v.x = vx;
      m.v.y = vy;
    }
    m.v.w = select(0.0, 1.0, settled);
    motes[i] = m;
  }

  // the census
  if (settled) { atomicAdd(&census[1], 1u); } else { atomicAdd(&census[0], 1u); }
  if (beam(x, y) > 0.5) { atomicAdd(&census[2], 1u); }
  if (m.v.z > 0.5) {
    atomicStore(&census[3], bitcast<u32>(x));
    atomicStore(&census[4], bitcast<u32>(y));
  }
}
