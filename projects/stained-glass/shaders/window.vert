// The Royal Stained-Glass Window: vertex shader.
// One full-screen quad (two triangles, a strip of four corners). Nothing else moves here;
// all the glazing happens in window.frag.
attribute vec2 a_corner;

void main() {
  gl_Position = vec4(a_corner, 0.0, 1.0);
}
