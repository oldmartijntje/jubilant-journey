// The render pass: each mote is a soft little quad, glowing only where the sunbeam
// reaches it. (common.wgsl is prepended.) Drawn additively onto a transparent canvas
// that sits over the painted room.

@group(0) @binding(0) var<uniform> P: Params;
@group(0) @binding(1) var<storage, read> motes: array<Mote>;

struct Out {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
  @location(1) glow: f32,
  @location(2) kind: f32,
}

@vertex
fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> Out {
  var corners = array<vec2f, 6>(vec2f(-1, -1), vec2f(1, -1), vec2f(-1, 1), vec2f(-1, 1), vec2f(1, -1), vec2f(1, 1));
  let m = motes[ii];
  let c = corners[vi];
  let bloop = m.v.z > 0.5;
  // size in CSS-ish pixels, then to clip space (P.view.zw is the canvas size in device pixels)
  var px = (0.8 + 2.2 * m.p.z) * m.p.w * P.view.z / 900.0;
  if (bloop) { px = px * 2.2; }
  let clip = vec2f(m.p.x / W * 2.0 - 1.0, 1.0 - m.p.y / H * 2.0);
  var o: Out;
  o.pos = vec4f(clip + c * vec2f(px * 2.0 / P.view.z, px * 2.0 / P.view.w), 0.0, 1.0);
  o.uv = c;
  o.glow = beam(m.p.x, m.p.y);
  o.kind = m.v.z;
  return o;
}

@fragment
fn fs(i: Out) -> @location(0) vec4f {
  let d2 = dot(i.uv, i.uv);
  if (d2 > 1.0) { discard; }
  let soft = exp(-d2 * 3.5);
  var col = vec3f(1.0, 0.86, 0.6);
  var a = soft * (0.035 + 0.9 * i.glow);
  if (i.kind > 0.5) {
    // Bloop: a small green gremlin. Visible in the shade too, if you look hard.
    col = vec3f(0.55, 1.0, 0.45);
    a = soft * (0.25 + 0.75 * i.glow);
  }
  return vec4f(col * a, a);
}
