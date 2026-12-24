// The crypt painting relit in real time. Coordinates are in painting space:
// x runs from 0 to 1, y is scaled by the same amount so distances stay round.
export const vertex = `#version 300 es
in vec2 at;
void main() { gl_Position = vec4(at, 0., 1.); }`;

export const fragment = `#version 300 es
precision highp float;
out vec4 color;
uniform sampler2D art, relief;
uniform vec4 frame;      // painting rectangle in canvas pixels, from the top left
uniform vec2 size;       // canvas pixels
uniform vec2 light;      // carried light, painting space
uniform vec2 drift;      // parallax, -1 to 1
uniform vec2 gaze;       // where the eyes look, -1 to 1
uniform vec2 aim;        // where the doorway lands while walking in
uniform float time, glow, door, eyes, zoom, burst;
uniform vec3 ripples[4]; // painting space and age in seconds
const float RATIO = 992. / 1586.;
const vec3 INK = vec3(.055, .043, .075);
const vec3 SULPHUR = vec3(.94, .72, .31);
const vec3 LAVENDER = vec3(.70, .63, .78);
const vec2 MOUTH = vec2(.846, .262);

float fall(float lit, float dark, float x) { return 1. - smoothstep(lit, dark, x); }
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float cloud(vec2 p) {
  return noise(p) * .55 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 3.) * .15;
}
vec2 uv(vec2 p) { return vec2(p.x, p.y / RATIO); }
float lum(vec2 p, float lod) {
  return dot(textureLod(art, uv(p), lod).rgb, vec3(.3, .5, .2));
}
// Returns the lit slit in x and its halo in y.
vec2 eye(vec2 p, vec2 center, float angle, float width, float open) {
  vec2 q = p - center;
  float s = sin(angle), c = cos(angle);
  q = vec2(c * q.x + s * q.y, c * q.y - s * q.x);
  q.y -= 5. * q.x * q.x;
  float span = 1. - (q.x * q.x) / (width * width);
  float lid = open * .0072 * max(span, 0.);
  float slit = fall(-.0012, .0012, abs(q.y) - lid) * step(.0, span) * smoothstep(0., .15, open);
  vec2 iris = q - vec2(gaze.x * width * .55, gaze.y * .002);
  float pupil = smoothstep(.0022, .0036, length(iris * vec2(1.6, .55)));
  float rim = .65 + .35 * fall(.004, .02, length(iris));
  return vec2(slit * pupil * rim, open * exp(-length(q * vec2(.55, 1.)) * 62.));
}
void main() {
  vec2 pixel = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec2 p = (pixel - frame.xy) / frame.z;
  p = MOUTH + (p - aim) / zoom;
  vec2 flat_ = p;
  for (int i = 0; i < 2; i++)
    p = flat_ - (texture(relief, uv(p)).r - .3) * drift * .011;
  vec3 zone = texture(relief, uv(p)).rgb;

  float wave = 0.;
  if (zone.g > .02) {
    float far = 1. + 26. * max(p.y - .39, 0.);
    p.x += zone.g * .00016 * far * sin(p.y * 900. / far + time * 1.7);
    for (int i = 0; i < 4; i++) {
      vec3 r = ripples[i];
      if (r.z < 0. || r.z > 4.) continue;
      vec2 away = (p - r.xy) * vec2(1., 2.6);
      float d = length(away), ring = r.z * .055;
      float w = sin((d - ring) * 420.) * exp(-pow((d - ring) * 75., 2.)) * exp(-r.z * .9);
      p += zone.g * normalize(away + 1e-5) * w * .003;
      wave += zone.g * w;
    }
  }
  vec3 paint = texture(art, uv(p)).rgb;

  // Broad strokes of the painting stand in for relief under the moving light.
  float e = .0045;
  vec3 normal = normalize(vec3(lum(p - vec2(e, 0), 3.) - lum(p + vec2(e, 0), 3.),
                               lum(p - vec2(0, e), 3.) - lum(p + vec2(0, e), 3.), .24));
  vec2 to = light - p;
  float reach = length(to);
  float carried = glow * (.35 + .95 * max(dot(normalize(vec3(to, .07)), normal), 0.))
                  * exp(-reach * reach * 34.);
  vec2 lantern = vec2(.6608, .2535);
  float flame = .82 + .18 * noise(vec2(time * 5., 1.));
  float held = glow * flame * exp(-pow(length(p - lantern) * 11., 2.));
  vec3 lit = paint * (.40 + carried * mix(vec3(1.15, 1.08, 1.2), vec3(2.1, 1.65, 1.05), exp(-reach * 9.))
                      + held * vec3(1.7, 1.2, .6));

  // The mouth of the crypt.
  vec2 m = p - vec2(.846, .272);
  float half_ = .044 * sqrt(clamp((m.y + .068) / .05, 0., 1.));
  float inside = fall(-.004, .002, abs(m.x) - half_) * fall(.044, .0485, m.y) * step(-.068, m.y);
  inside *= fall(.16, .34, lum(p, 1.));
  float pulse = door * (.86 + .14 * noise(vec2(time * 2.3, 9.)));
  float depth = exp(-length(m * vec2(1.1, .8) - vec2(0., .012)) * 17.);
  // Someone waits on the far side, clearer as the light grows.
  vec2 f = m - vec2(.002, .020);
  float hood = mix(.0004, .0052, smoothstep(-.040, -.024, f.y));
  float cloak = mix(.0050, .0130, smoothstep(-.023, .034, f.y) * .65 + smoothstep(-.023, -.013, f.y) * .35);
  float guest = max(abs(f.x) - (f.y < -.022 ? hood : cloak), max(-f.y - .040, f.y - .034));
  guest = fall(-.0010, .0010, guest) * smoothstep(.55, .95, door);
  vec3 beyond = mix(vec3(.20, .07, .06), vec3(.80, .44, .13), smoothstep(.004, .030, depth * .03 + .001));
  beyond = mix(beyond, vec3(1., .84, .46), smoothstep(.55, 1., depth));
  beyond *= .62 + .55 * cloud(vec2(p.x * 70., p.y * 26. + time * .35));
  lit += inside * pulse * beyond * (1. - guest * .86);
  float spill = exp(-length((p - vec2(.846, .30)) * vec2(1.1, .8)) * 13.);
  lit += paint * SULPHUR * spill * pulse * 1.9 * (1. - inside);
  float mirror = zone.g * exp(-pow((p.x - .846) * 21., 2.)) * fall(.39, .62, p.y);
  lit += (paint * 1.6 + .05) * SULPHUR * mirror * pulse * (.7 + .5 * sin(p.y * 520. + time * 2.2));
  lit += wave * LAVENDER * .35 * (.3 + carried);

  // Keep the engraving readable where lights add up.
  vec3 over = max(lit - .5, 0.);
  lit = min(lit, .5) + over / (1. + over * 2.5);

  // The face wakes.
  vec2 a = eye(p, vec2(.7732, .1218), -.30, .0285, eyes);
  vec2 b = eye(p, vec2(.9052, .0945), .02, .0330, eyes);
  lit = mix(lit, SULPHUR * 1.05, max(a.x, b.x));
  lit += SULPHUR * (a.y + b.y) * (.10 + paint * .9);

  // Mist and dust, visible only where light reaches.
  float mist = cloud(vec2(p.x * 7. - time * .045, p.y * 13. + time * .012));
  mist = smoothstep(.38, .85, mist) * (zone.b * .75 + .06);
  lit += LAVENDER * mist * (.13 + carried * .55 + spill * pulse * .8);
  vec2 cell = p * 46. + vec2(time * .10, -time * .16);
  vec2 id = floor(cell);
  float mote = hash(id);
  vec2 spot = fract(cell) - .25 - .5 * vec2(hash(id + 3.), hash(id + 8.));
  lit += SULPHUR * step(.72, mote) * fall(.0, .05, length(spot))
         * (.5 + .5 * sin(time * 1.4 + mote * 40.)) * (carried + held * .8) * .9;

  // Dissolve into the dark where the painting ends.
  vec2 t = uv(flat_);
  float edge = smoothstep(0., .05, t.x);
  if (frame.y > 1.) edge *= smoothstep(0., .16, t.y) * fall(.93, 1., t.y);
  lit = mix(INK, lit, edge);
  color = vec4(mix(lit, vec3(1., .86, .55), burst), 1.);
}`;
