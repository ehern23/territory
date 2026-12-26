import { SWELL } from "./swell";
import { ARM_WIND, COSMOS_SECONDS, GALAXY_BASIS, MOON_SIZE, SUN_PLACE, THEIA_SIZE, type V3 } from "./cosmos";

/**
 * The prologue's pictures (see cosmos.ts for what it shows and when, and
 * renderer.ts for the order they are drawn in). Everything stands in one
 * space, seen by one camera:
 *
 *   gas        three volumes, marched at a lower resolution: the universe's plasma thinning into the
 *              web, the galaxy, and the cloud that becomes the Sun's disk
 *   space      the far sky, the Sun and the planets
 *   earth      the Earth, Theia and the Moon as solid bodies, with sea, cloud and air
 *   particles  points of light moved in the vertex shader: matter streaming into the web, stars
 *              falling into the galaxy, planetesimals, the debris of the impact
 *   lens       glow round what is bright, then the grade
 *
 * Everything is procedural: one 3D noise texture is drawn at the start, and
 * there is nothing to download. GLSL ES 3.0 (WebGL 2, as the forest needs).
 */

const v3 = (v: V3) => `vec3(${v.map((x) => x.toFixed(6)).join(", ")})`;
const f = (x: number) => x.toFixed(6);

const HEAD = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;
#define PI 3.14159265
// A power of a number below zero is not a number, and one such pixel spreads into a black square with a white ring
// round it. Graphics chips differ: cos() can come out a hair under -1 on one and not on another. So every power
// goes through here, and squares of what may be negative through sq().
float power(float x, float y) { return pow(max(x, 0.0), y); }
vec3 power(vec3 x, vec3 y) { return pow(max(x, vec3(0.0)), y); }
float sq(float x) { return x * x; }
// What a pass hands on: always a number, never more than the next can hold.
vec3 sound(vec3 c) { return min(max(c, vec3(0.0)), vec3(4000.0)); }
`;

const HASH = /* glsl */ `
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float h1(uint n) { return float(pcg(n)) / 4294967295.0; }
vec3 h3(uint n) { uint a = pcg(n); uint b = pcg(a); uint c = pcg(b); return vec3(a, b, c) / 4294967295.0; }
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`;

/** What every pass knows: the moment and the camera. */
const SCENE = /* glsl */ `
uniform vec2 uRes;
uniform float uT;
uniform vec3 uRight, uUp, uForward;
uniform vec3 uWebAt, uGalaxyAt, uSystemAt, uEarthAt, uEarthPlace;
uniform float uWebFar, uGalaxyFar, uSystemFar, uHeight;
uniform float uSpark, uBall, uExpand, uHeat, uFog, uGather, uStars, uWeb;
uniform float uGalaxy, uGalaxyLight, uGalaxySpin, uSky;
uniform float uNursery, uCollapse, uProto, uJets, uSun, uWind, uDisk, uSwarm, uGiants, uRocky, uClear;
uniform float uTheia, uImpact, uRing, uMoon, uMoonOrbit, uCrust, uClouds, uOceans, uSpin, uTilt;
uniform sampler3D uNoise;
/** Half the picture's short side, as a slope: how wide the lens is. */
uniform float uLens;
#define LENS uLens

/** Colour of something glowing at temperature k: 1 white-blue hot … 0 dull red. */
vec3 glow(float k) {
  vec3 c = mix(vec3(0.42, 0.028, 0.008), vec3(1.0, 0.24, 0.035), smoothstep(0.0, 0.35, k));
  c = mix(c, vec3(1.0, 0.66, 0.28), smoothstep(0.3, 0.65, k));
  return mix(c, vec3(0.86, 0.92, 1.0), smoothstep(0.62, 1.0, k));
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
// Noise. r and g: four octaves; b: billows; a: one smooth octave.
vec4 N(vec3 p) { return textureLod(uNoise, p, 0.0); }
vec4 Nl(vec3 p, float lod) { return textureLod(uNoise, p, lod); }
const mat3 GALAXY = mat3(${GALAXY_BASIS.map(v3).join(", ")});
const vec3 SUN_PLACE = ${v3(SUN_PLACE)};
const float WIND = ${f(ARM_WIND)};

// ---- The web: threads where two smooth fields both cross their middle, all space drawing apart with uExpand.
const float THREAD = 0.185;
const vec3 OFF2 = vec3(0.37, 0.71, 0.13);
vec2 knot;
void findKnot() { knot = vec2(N(vec3(0.0)).a, N(OFF2).a) - 0.5; }
/** Bent near the middle so that threads meet there: the knot the galaxy forms at. */
vec2 threadField(vec3 c) {
  vec2 v = vec2(N(c * THREAD).a, N(c * THREAD + OFF2).a) - 0.5;
  return v - knot * exp(-dot(c, c) * 0.7);
}
`;

const RAY = /* glsl */ `
in vec2 vUv;
vec3 rayDir() {
  vec2 p = (vUv - 0.5) * uRes / min(uRes.x, uRes.y) * 2.0 * LENS;
  return normalize(uForward + uRight * p.x + uUp * p.y);
}
/** Where along its step a ray starts: sixteen even places in every 4x4 block, so that SOFT_FRAG, which is exactly that wide, takes the pattern out whole. */
float dither() {
  ivec2 p = ivec2(gl_FragCoord.xy) & 3;
  ivec2 q = ivec2(p.x ^ p.y, p.y);
  int n = ((q.x & 1) << 3) | ((q.y & 1) << 2) | (q.x & 2) | ((q.y & 2) >> 1);
  return fract((float(n) + 0.5) / 16.0 + 0.61803399 * floor(mod(uT * 60.0, 64.0)));
}
vec2 sphere(vec3 ro, vec3 rd, float r) {
  float b = dot(ro, rd), c = dot(ro, ro) - r * r, h = b * b - c;
  if (h < 0.0) return vec2(1e9, -1e9);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}
`;

export const FULL_VERT = /* glsl */ `#version 300 es
out vec2 vUv;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }
`;

/** One slice of the noise volume: it repeats on every side, so it can fill any space. */
export const NOISE_FRAG = /* glsl */ `${HEAD}
in vec2 vUv;
uniform float uSlice;
out vec4 o;
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
vec3 g3(ivec3 i, int per, uint seed) { i = (i % per + per) % per; uint n = pcg(uint(i.x) + pcg(uint(i.y) + pcg(uint(i.z) + seed))); uint m = pcg(n); return vec3(n, m, pcg(m)) / 4294967295.0; }
float perlin(vec3 p, int per, uint seed) {
  ivec3 i = ivec3(floor(p)); vec3 f = fract(p); vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float r[8];
  for (int k = 0; k < 8; k++) { ivec3 d = ivec3(k & 1, (k >> 1) & 1, k >> 2); r[k] = dot(normalize(g3(i + d, per, seed) - 0.5), f - vec3(d)); }
  return mix(mix(mix(r[0], r[1], u.x), mix(r[2], r[3], u.x), u.y), mix(mix(r[4], r[5], u.x), mix(r[6], r[7], u.x), u.y), u.z);
}
float worley(vec3 p, int per, uint seed) {
  ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float d = 1.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { ivec3 c = ivec3(x, y, z); vec3 q = vec3(c) + g3(i + c, per, seed) - f; d = min(d, dot(q, q)); }
  return 1.0 - sqrt(d);
}
void main() {
  vec3 p = vec3(vUv, uSlice);
  float a = 0.0, b = 0.0, w = 0.5; int per = 4;
  for (int k = 0; k < 4; k++) { a += w * perlin(p * float(per), per, uint(k) * 7u + 1u); b += w * perlin(p * float(per), per, uint(k) * 7u + 90u); w *= 0.52; per *= 2; }
  float c = worley(p * 5.0, 5, 3u) * 0.6 + worley(p * 11.0, 11, 4u) * 0.27 + worley(p * 23.0, 23, 5u) * 0.13;
  o = vec4(clamp(0.5 + a * 1.05, 0.0, 1.0), clamp(0.5 + b * 1.05, 0.0, 1.0), clamp(c, 0.0, 1.0), clamp(0.5 + perlin(p * 4.0, 4, 200u) * 0.75, 0.0, 1.0));
}
`;

// ---------------------------------------------------------------- gas

/** The young universe's plasma, and the web it thins into. */
export const WEB_FRAG = /* glsl */ `${HEAD}${SCENE}${RAY}
out vec4 o;
void main() {
  vec3 rd = rayDir(), ro = uWebAt;
  findKnot();
  float j = dither();
  vec3 acc = vec3(0.0); float through = 1.0;
  const int STEPS = 28;
  float reach = 7.5;
  // How closely matter hugs the threads: everywhere, then ever finer.
  float w = mix(0.5, 0.0013, power(uGather, 0.16));
    for (int i = 0; i < STEPS; i++) {
    float s = (float(i) + j) / float(STEPS);
    float t = reach * s * s;
    float dt = reach * 2.0 * s / float(STEPS);
    vec3 x = ro + rd * t;
    float r = length(x);
    float inside = r < uBall * 0.35 ? 1.0 : 1.0 - smoothstep(uBall * 0.7, uBall, r + (N(x * 0.21 + 0.3).r - 0.5) * uBall * 0.7);
    if (inside <= 0.0) continue;
    vec3 c = x / uExpand;
    vec3 drift = vec3(0.0, uT * 0.004, uT * 0.003);
    vec4 big = N(c * 0.085 + drift);
    vec3 warp = (big.rgb - 0.5) * 0.9;
    vec4 fine = N(c * 0.31 + warp * 0.35 - drift);
    // The plasma: opaque, so what is seen is the glowing skin of its nearest billows, hot in the thick of them.
    float lump = clamp((big.r - 0.5) * 1.9 + (fine.g - 0.5) * 1.5 + 0.5, 0.0, 1.0);
    float dens = uFog * inside * (0.12 + 4.2 * smoothstep(0.32, 0.8, lump));
    vec3 light = glow(clamp(uHeat * 1.1 + (lump - 0.62) * 0.75 * (1.0 - uHeat * 0.65), 0.0, 1.0)) * mix(0.42, 5.5, uHeat * uHeat) * (0.25 + 1.5 * lump * lump);
    // The web.
    vec2 q = threadField(c) + (fine.rg - 0.5) * 0.05;
    float d2 = dot(q, q);
    // Between the great threads, a finer net of them.
    vec2 q2 = N(c * 0.47 + warp * 0.12 + 0.2).ag - 0.5;
    float net = exp(-dot(q2, q2) / (w * 2.2));
    float thread = exp(-d2 / w);
    float hub = exp(-dot(c, c) / (0.02 + 0.5 * (1.0 - uGather)));
    float gas = (thread * 1.25 + net * 0.3 * uGather + hub * 0.4) * uGather * uWeb;
    // Its grain, only where there is any.
    if (gas > 0.004) gas *= 0.25 + 1.5 * smoothstep(0.34, 0.68, N(c * 1.35 + warp * 0.3).r);
    // The first threads still hold the last of the red warmth; then the stars in them light them blue.
    vec3 lit = mix(vec3(0.42, 0.075, 0.03), mix(mix(vec3(0.035, 0.07, 0.27), vec3(0.34, 0.2, 0.55), smoothstep(0.15, 0.7, thread)), vec3(1.0, 0.58, 0.32), smoothstep(0.7, 1.0, thread) * smoothstep(0.45, 0.62, big.g + 0.25 * hub)), smoothstep(0.1, 0.85, uStars * 0.75 + uGather * 0.3));
    lit *= 0.55 + 1.5 * uStars * thread;
    float fade = smoothstep(reach, reach * 0.45, t) * smoothstep(0.02, 0.5, t);
    float a = 1.0 - exp(-dens * dt * 3.2);
    acc += through * (light * a + lit * gas * fade * dt * 0.4);
    through *= 1.0 - a;
    if (through < 0.01) break;
  }
  o = vec4(sound(acc), clamp(through, 0.0, 1.0));
}
`;

/** The Milky Way: a thin disk of gas, dust and starlight on two main arms. */
export const GALAXY_FRAG = /* glsl */ `${HEAD}${SCENE}${RAY}
out vec4 o;
void main() {
  vec3 rd = rayDir() * GALAXY, ro = uGalaxyAt * GALAXY;
  vec2 hit = sphere(ro, rd, 1.35);
  if (hit.y <= 0.0) { o = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float t0 = max(hit.x, 0.0), t1 = hit.y;
  // As it settles, only the slab holds anything.
  float H = mix(1.0, 0.13, uGalaxy);
  float a = (-H - ro.y) / rd.y, b = (H - ro.y) / rd.y;
  t0 = max(t0, min(a, b)); t1 = min(t1, max(a, b));
  if (t1 <= t0) { o = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float j = dither();
  vec3 acc = vec3(0.0); float through = 1.0;
  const int STEPS = 26;
  float near = step(t0, 1e-4);
  float thick = mix(0.34, 0.022, uGalaxy);
  for (int i = 0; i < STEPS; i++) {
    float s = (float(i) + j) / float(STEPS);
    float k = mix(s, s * s * s, near);
    float t = t0 + (t1 - t0) * k;
    float dt = (t1 - t0) * mix(1.0, 3.0 * s * s, near) / float(STEPS);
    vec3 x = ro + rd * t;
    float r = length(x.xz);
    // It winds up as it falls together, faster toward the middle.
    float turn = uGalaxySpin + (1.0 - uGalaxy) * 2.2 / (r + 0.35);
    x.xz = rot(turn) * x.xz;
    float ph = 2.0 * (atan(x.z, x.x) - log(r + 0.012) * WIND);
    float arm = 0.5 + 0.5 * cos(ph);
    float lane = power(0.5 + 0.5 * cos(ph + 0.85), 6.0);
    vec4 n = N(vec3(x.x, x.y * 2.0, x.z) * 0.55 + 0.21);
    vec4 m = N(x * 2.3 + n.rgb * 0.12);
    vec4 q = N(x * 13.0 + 0.4);
    float close = smoothstep(0.5, 0.05, t);
    float grain = mix(m.r, m.r * 0.55 + q.r * 0.45, close);
    float disk = exp(-r / 0.36) * smoothstep(1.3, 0.55, length(x));
    float h = exp(-abs(x.y) / (thick * (0.6 + 0.9 * r)));
    float ragged = mix(smoothstep(0.52, 0.78, n.r), 1.0, uGalaxy);
    float arms = mix(0.55, 0.10 + 1.25 * power(arm, 2.2), uGalaxy);
    float gas = disk * h * arms * ragged * smoothstep(0.24, 0.74, grain) * 2.0;
    vec3 blue = mix(vec3(0.42, 0.5, 0.86), vec3(0.95, 0.72, 0.46), exp(-r / 0.2));
    vec3 e = blue * gas * 7.0;
    // Gas lit pink by the young stars in it, in knots along the arms.
    e += vec3(1.0, 0.17, 0.3) * power(arm, 3.0) * disk * h * smoothstep(0.6, 0.76, m.g) * 26.0 * uGalaxy;
    // Old stars: an even, warm light.
    e += vec3(1.0, 0.74, 0.46) * exp(-r / 0.2) * exp(-abs(x.y) / 0.03) * 2.6;
    float bulge = dot(x, x * vec3(1.0, 1.9, 1.0));
    e += vec3(1.0, 0.7, 0.4) * 14.0 * exp(-bulge / 0.0035) + vec3(1.0, 0.62, 0.34) * 2.4 * exp(-bulge / 0.022);
    float dust = disk * exp(-abs(x.y) / 0.012) * (0.25 + 2.4 * lane) * smoothstep(0.4, 0.7, m.b * 0.6 + grain * 0.5) * smoothstep(0.03, 0.14, r) * uGalaxy * 34.0;
    vec3 cut = exp(-dust * dt * vec3(0.75, 1.0, 1.35));
    acc += through * e * dt * uGalaxyLight * mix(0.22, 1.0, smoothstep(0.02, 0.35, uGalaxyFar));
    through *= mix(1.0, cut.g, uGalaxyLight);
  }
  o = vec4(sound(acc * 0.6), clamp(through, 0.0, 1.0));
}
`;

/** The cloud on the arm, which falls together, spins up and flattens into the disk the planets form in. */
export const CLOUD_FRAG = /* glsl */ `${HEAD}${SCENE}${RAY}
out vec4 o;
/** How thick the gas is at x. \`fine\` 0 leaves out what is too small to matter to a shadow. */
float density(vec3 x, bool fine) {
  float r = length(x.xz) + 1e-4;
  float R = length(x);
  float c = uCollapse;
  // Its own turning, faster toward the middle: arms and streamers wind in.
  float turn = c * c * 2.6 / power(r + 0.16, 1.15) + uT * 0.05 * c / (r + 0.3);
  vec3 q = x;
  q.xz = rot(turn) * q.xz;
  // What is here now fell from further out, and from above and below.
  q *= 1.0 + 0.9 * c * exp(-R * 0.6);
  q.y *= 1.0 + 1.6 * c;
  float blown = smoothstep(uWind * 0.55, uWind, R);
  vec4 n = vec4(0.5), m = vec4(0.5), s = vec4(0.5);
  float h = 0.018 + 0.052 * r;
  bool inDisk = uDisk * (1.0 - uClear) > 0.0 && abs(x.y) < h * 2.2 && r < 3.4;
  bool inCloud = blown > 0.0;
  if (!inDisk && !inCloud) return 0.0;
  if (inCloud) n = N(q * 0.105 + vec3(0.13, 0.42, 0.77));
  m = N(q * 0.36 + (n.rgb - 0.5) * 0.32);
  float cloud = 0.0;
  if (inCloud) {
    float shape = n.r * 1.25 - 0.125 + (m.r - 0.5) * 0.55 + (m.b - 0.45) * 0.34 + 0.16 * exp(-R * R * 0.5) - 0.05 * smoothstep(2.5, 6.0, R);
    // The finest torn edges, only where there is an edge to tear.
    if (fine && shape > 0.42 && shape < 0.95) { s = N(q * 1.35 + (m.rgb - 0.5) * 0.2); shape += (s.b - 0.45) * 0.17; }
    // A ragged cloud with a hollow the camera comes in by.
    cloud = smoothstep(0.5, 0.86, shape) * smoothstep(7.5, 2.4, length(x * vec3(0.66, 1.4, 0.9)) + (n.g - 0.5) * 17.0);
    cloud *= mix(smoothstep(0.35, 1.5, length(x - uSystemAt)), 1.0, 0.12);
    cloud *= mix(1.0, 0.18, smoothstep(0.35, 1.0, c)) * blown;
  }
  // The disk: thin, flaring outward, combed into rings by its own turning.
  float disk = 0.0;
  if (inDisk) {
    if (fine) s = N(q * 1.35 + (m.rgb - 0.5) * 0.2);
    float comb = N(vec3(r * 0.9, r * 0.23 + 0.1, 0.4)).r;
    float ring = 0.12 + 1.6 * power(smoothstep(0.32, 0.68, comb), 1.5);
    float streak = 0.25 + 1.5 * smoothstep(0.36, 0.66, m.r * 0.5 + s.r * 0.5);
    disk = exp(-x.y * x.y / (h * h)) * smoothstep(3.4, 1.6, r) * smoothstep(0.05, 0.16, r) * (0.55 / (0.3 + r)) * ring * streak;
    disk *= 1.0 - 0.8 * uRocky * exp(-sq((r - 1.0) / 0.07));
    disk *= 1.0 - 0.8 * uGiants * exp(-sq((r - 1.6) / 0.16));
    disk *= uDisk * (1.0 - uClear) * 5.5;
  }
  return cloud * 1.5 + disk;
}
void main() {
  vec3 rd = rayDir(), ro = uSystemAt;
  float j = dither();
  vec3 acc = vec3(0.0); float through = 1.0;
  vec2 hit = sphere(ro, rd, 10.0);
  if (hit.y <= 0.0) { o = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float t0 = max(hit.x, 0.0);
  // Steps bunch up where the detail is: near the plane once there is a disk.
  float reach = min(hit.y - t0, mix(16.0, 7.0, uDisk));
  float plane = abs(rd.y) > 1e-3 ? clamp(-ro.y / rd.y - t0, 0.0, reach) : reach;
  const int STEPS = 32;
  float last = 0.0;
  float rim = uNursery * (1.0 - 0.75 * uDisk) * (1.0 - uSun);
  vec3 hot = mix(vec3(1.0, 0.3, 0.09), vec3(1.0, 0.8, 0.55), uSun);
  float lamp = uProto * 0.62 * (1.0 - uSun) + uSun * 0.72;
  // What reaches a place, from the middle and from the stars outside. It changes slowly along the ray, so every other step will do.
  float shade = 0.0, lit = 0.0;
  int lightAt = 0;
  for (int i = 0; i < STEPS; i++) {
    float s = (float(i) + j) / float(STEPS);
    float even = s * reach;
    float e = s < 0.5 ? plane * (1.0 - sq(1.0 - 2.0 * s)) : plane + (reach - plane) * sq(2.0 * s - 1.0);
    float t = mix(even, e, 0.85 * uDisk);
    float dt = max(t - last, 0.0); last = t;
    vec3 x = ro + rd * (t0 + t);
    float R = length(x);
    float d = density(x, true);
    if (d > 0.002) {
      // Light from the middle, dimmed by what it has come through.
      vec3 toward = -x / R;
      vec3 over = normalize(vec3(-0.5, 0.75, 0.42));
      if (i >= lightAt) {
        lightAt = i + 2;
        shade = lamp > 0.004 ? density(x + toward * min(0.3, R * 0.45), false) * 1.5 : 0.0;
        lit = rim > 0.004 ? exp(-1.6 * (density(x + over * 0.3, false) + density(x + over * 0.85, false))) : 0.0;
      }
      float facing = dot(rd, x / R);
      float phase = 0.55 + 0.9 * power(max(-facing, 0.0), 3.0) + 0.35 * max(facing, 0.0);
      vec3 inner = mix(vec3(1.0, 0.5, 0.24), hot, exp(-R * 0.9)) * lamp * phase * exp(-shade * mix(vec3(0.5, 0.75, 1.0), vec3(0.3, 0.42, 0.56), uSun)) / (R * R + 0.05);
      // Light from the hot young stars round it: rims of rose and teal, deep rust in the thick.
      float thin = exp(-d * 2.1);
      vec3 outer = mix(vec3(0.11, 0.026, 0.012), vec3(0.95, 0.33, 0.15), clamp(lit, 0.0, 1.0)) * (0.05 + 0.95 * lit * lit);
      outer = mix(outer, vec3(0.07, 0.30, 0.44) * (0.25 + 0.75 * lit), smoothstep(0.35, 1.0, thin) * 0.8);
      outer *= rim;
      float a = 1.0 - exp(-d * dt * 1.9);
      acc += through * a * (outer * 0.95 + inner * vec3(1.0, 0.82, 0.66));
      through *= 1.0 - a;
      if (through < 0.02) break;
    }
    // Thin glowing gas in the hollow, so that light has something to hang in.
    acc += through * dt * uNursery * (1.0 - uClear) * (vec3(0.012, 0.024, 0.045) * (1.0 - uCollapse) * smoothstep(6.0, 1.0, R) * 0.5 + hot * lamp * 0.012 / (R * R + 0.04));
  }
  o = vec4(sound(acc), clamp(through, 0.0, 1.0));
}
`;

// ---------------------------------------------------------------- solid things

export const PLANETS = 6;

/** The far sky, the Sun and the planets. The gas is laid over it here. */
export const SPACE_FRAG = /* glsl */ `${HEAD}${SCENE}${HASH}${RAY}
uniform sampler2D uGas;
uniform vec4 uPlanets[${PLANETS}];
out vec4 o;
void main() {
  vec3 rd = rayDir();
  vec3 col = vec3(0.00035, 0.0004, 0.0008);
  // The band of our own galaxy, seen from inside.
  if (uSky > 0.0) {
    vec3 g = rd * GALAXY;
    vec4 n = N(rd * 0.42 + 0.3);
    vec4 m = N(rd * 1.9 + n.rgb * 0.1);
    float lat = g.y + (n.r - 0.5) * 0.12;
    float band = exp(-lat * lat / 0.035);
    float core = exp(-dot(rd - normalize(-SUN_PLACE), rd - normalize(-SUN_PLACE)) / 0.35);
    float dust = smoothstep(0.42, 0.68, m.r * 0.6 + n.g * 0.45) * exp(-lat * lat / 0.007);
    vec3 b = (mix(vec3(0.3, 0.36, 0.55), vec3(0.75, 0.55, 0.38), core) * band * (0.35 + 1.2 * m.r * m.r + 1.4 * core)) * (1.0 - 0.85 * dust);
    col += b * 0.022 * uSky;
  }
  float px = 2.0 * LENS / min(uRes.x, uRes.y);
  vec3 ro = uSystemAt;
  // The Sun: a boiling disk far brighter than anything round it; its glare is the lens's.
  if (uSun > 0.0 || uProto > 0.0) {
    float R = mix(0.03, 0.045, uSun);
    float b = -dot(ro, rd);
    float d = length(ro + rd * b);
    if (b > 0.0) {
      float lod = b * px;
      float disc = smoothstep(R + lod, R - lod, d);
      float mu = sqrt(max(0.0, 1.0 - d * d / (R * R)));
      vec3 n = normalize(ro + rd * (b - R * mu));
      float boil = N(n * 1.1 + uT * 0.02).r * 0.6 + N(n * 4.0 - uT * 0.03).b * 0.5;
      float power = uProto * 1.8 * (1.0 - uSun) + uSun * 46.0;
      vec3 c = mix(vec3(1.0, 0.26, 0.07), vec3(1.0, 0.86, 0.66), uSun);
      col += c * power * disc * (0.35 + 0.65 * mu) * (0.6 + 0.7 * boil);
      col += c * power * (0.00022 / (d * d + 0.0011) + 0.0009 * (1.0 - uClear) / (d * d + 0.03)) * (1.0 - disc) * smoothstep(0.0, 0.7, b / length(ro));
    }
  }
  // Softened over the pattern its steps are spread in, so that it never shows.
  vec4 gas = textureLod(uGas, vUv - 0.5 / vec2(textureSize(uGas, 0)), 0.0);
  col = col * gas.a + gas.rgb;
  // The planets, each lit from the Sun, seen through some of the gas.
  for (int i = 0; i < ${PLANETS}; i++) {
    vec4 P = uPlanets[i];
    if (P.w <= 0.0) continue;
    vec3 q = ro - P.xyz;
    float b = -dot(q, rd);
    if (b <= 0.0) continue;
    vec3 L = -normalize(P.xyz);
    float d = length(q + rd * b);
    float edge = max(b * px, 1e-6);
    float a = smoothstep(P.w + edge, P.w - edge, d);
    bool ringed = i == 5;
    bool giant = i >= 4;
    vec3 pole = normalize(vec3(0.3, 0.9, 0.28));
    vec4 ring = vec4(0.0); bool front = false;
    if (ringed) {
      float s = -dot(q, pole) / dot(rd, pole);
      vec3 x = q + rd * s;
      float rr = length(x) / P.w;
      float band = smoothstep(1.25, 1.32, rr) * smoothstep(2.35, 2.25, rr) * (0.35 + 0.65 * smoothstep(0.3, 0.6, N(vec3(rr * 0.9, 0.3, 0.6)).r)) * (1.0 - 0.8 * smoothstep(0.05, 0.0, abs(rr - 1.98)));
      float dark = smoothstep(P.w * 0.95, P.w * 1.05, length(x - L * dot(x, L)) + step(0.0, dot(x, L)) * 9.0);
      ring = vec4(vec3(0.85, 0.72, 0.54) * 0.9 * dark, band * 0.8 * step(0.0, s));
      front = s < b;
    }
    if (ringed && !front) col = mix(col, ring.rgb, ring.a * uGiants);
    if (a > 0.0) {
      float mu = sqrt(max(0.0, 1.0 - min(1.0, d * d / (P.w * P.w))));
      vec3 n = normalize(q + rd * (b - P.w * mu));
      float lat = dot(n, pole);
      vec4 m = N(vec3(n.x, n.y, n.z) * 0.33 + float(i) * 0.17);
      vec3 base;
      if (giant) {
        vec4 w = N(vec3(n.x * 0.25, lat * 1.3, n.z * 0.25) + (m.rgb - 0.5) * 0.1);
        float bands = N(vec3(0.2, lat * 0.62 + (w.r - 0.5) * 0.09, 0.7)).r;
        base = mix(vec3(0.42, 0.2, 0.1), vec3(0.93, 0.8, 0.62), smoothstep(0.3, 0.68, bands));
        base = mix(base, vec3(0.75, 0.42, 0.24), smoothstep(0.55, 0.8, w.g) * 0.5);
        if (i == 5) base = mix(base, vec3(0.86, 0.72, 0.5), 0.65);
      } else {
        base = mix(vec3(0.24, 0.17, 0.13), vec3(0.55, 0.4, 0.3), m.r);
      }
      float lit = max(0.0, dot(n, L));
      vec3 c = base * (power(lit, 0.85) * 1.7 + 0.006);
      if (!giant) c += vec3(1.0, 0.2, 0.03) * power(1.0 - abs(2.0 * m.g - 1.0), 7.0) * 1.2;
      c += vec3(0.9, 0.7, 0.5) * power(1.0 - mu, 3.0) * smoothstep(-0.2, 0.5, dot(n, L)) * 0.35;
      if (ringed) c *= 1.0 - 0.6 * smoothstep(0.1, 0.0, abs(lat + 0.22));
      col = mix(col, mix(c, gas.rgb, (1.0 - gas.a) * (giant ? 0.3 : 0.7)), a);
    }
    if (ringed && front) col = mix(col, ring.rgb, ring.a * uGiants);
  }
  o = vec4(sound(col), 1.0);
}
`;

/** The Earth and what happens to it. Drawn over space wherever it covers it. */
export const EARTH_FRAG = /* glsl */ `${HEAD}${SCENE}${RAY}
uniform vec3 uTheiaAt, uMoonAt, uHitAt;
out vec4 o;
vec3 L;
mat3 toGround;

float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }

/** The two worlds while they are one shape: they run into each other like liquid, because at this speed rock is. */
float body(vec3 x) {
  float d = length(x) - 1.0;
  float swell = smoothstep(0.0, 0.2, uImpact) * exp(-uImpact * 1.5);
  float th = length(x - uTheiaAt) - ${f(THEIA_SIZE)} * (uImpact > 0.0 ? (1.0 - smoothstep(0.0, 1.7, uImpact)) : 1.0);
  float k = 0.02 + 0.42 * smoothstep(0.0, 0.4, uImpact);
  float m = smin(d, th, k);
  if (swell > 0.02 && m < 0.25) m -= swell * 0.13 * (N(x * 0.42 + uImpact * 0.05).r - 0.42) * smoothstep(1.7, 0.2, length(x - uHitAt));
  return m;
}

/** The ground's height, as many layers of it as can be seen from here. */
float relief(vec3 m, float lod) {
  float h = Nl(m * 0.29 + 0.11, lod).r;
  vec3 w = (Nl(m * 0.21 + 0.6, lod).rgb - 0.5) * 0.22;
  h = h * 0.7 + 0.3 * Nl(m * 0.62 + w, lod + 1.0).g;
  return h + 0.075 * (Nl(m * 3.1, lod + 3.4).r - 0.5) + 0.018 * (Nl(m * 19.0, lod + 6.0).r - 0.5);
}

/** Cloud in the shell round the Earth: weather systems, combed along the winds. xyz is where the finer layers are read from. */
vec4 weather(vec3 m, float lod, out vec3 q) {
  q = m; q.xz = rot(0.22 * sin(m.y * 6.0) + 0.02 * uT) * q.xz;
  vec4 a = Nl(q * vec3(0.3, 0.42, 0.3) + 0.27, lod);
  vec4 b = Nl(q * vec3(0.8, 1.25, 0.8) + (a.rgb - 0.5) * 0.85, lod + 1.2);
  vec4 c = Nl(q * 3.3 + (b.rgb - 0.5) * 0.6, lod + 3.3);
  return vec4(c.rgb - 0.5, a.r * 0.4 + b.g * 0.36 + c.r * 0.24);
}
/** Its torn edges, finer the nearer it is. */
float torn(vec3 q, vec3 c, float up, float lod) {
  float n = (Nl(q * (14.0 + up) + c * 0.7, lod + 5.4).r - 0.5) * 0.17;
  float close = smoothstep(0.9, 0.12, uHeight);
  if (close > 0.0) n += close * (Nl(q * (61.0 + 1.1 * up), lod + 7.5).b - 0.45) * 0.1;
  // The finest only once it is near enough to be seen: before that it is less than a pixel.
  if (lod < -5.6) n += close * (Nl(q * (263.0 + 2.5 * up), lod + 9.6).b - 0.45) * 0.08 * smoothstep(-5.6, -6.6, lod);
  return n;
}

vec3 air(vec3 ro, vec3 rd, float far, out vec3 cut) {
  // Sunlight scattered by the air, stepped through its shell.
  float top = 1.055;
  vec2 h = sphere(ro, rd, top);
  cut = vec3(1.0);
  if (h.y <= 0.0) return vec3(0.0);
  float a = max(h.x, 0.0), b = min(h.y, far);
  if (b <= a) return vec3(0.0);
  const int S = 10;
  float dt = (b - a) / float(S);
  vec3 sum = vec3(0.0); float depth = 0.0;
  // Brown and heavy with rock vapour and steam at first, blue once there are oceans.
  vec3 beta = mix(vec3(6.0, 3.0, 1.5), vec3(3.3, 8.2, 20.0), uOceans);
  for (int i = 0; i < S; i++) {
    vec3 x = ro + rd * (a + (float(i) + 0.5) * dt);
    float r = length(x);
    float d = exp(-(r - 1.0) / 0.0125);
    depth += d * dt;
    float up = dot(x / r, L);
    float path = 0.0125 * d * (up > 0.0 ? 1.0 / (up + 0.1) : 10.0 - 500.0 * up + 5000.0 * up * up);
    sum += d * dt * exp(-beta * (path + depth * 0.9));
  }
  cut = exp(-beta * depth * 0.55);
  float mu = dot(rd, L);
  return sum * beta * (0.75 * (1.0 + mu * mu)) * 0.72 + sum * power(max(mu, 0.0), 24.0) * 9.0;
}

vec3 moonSurface(vec3 n, float hot, vec3 at) {
  vec4 m = N(n * 0.42 + 0.35);
  vec4 c = N(n * 1.3 + 0.1);
  vec3 bump = (N(n * 1.3 + 0.1 + vec3(0.012, 0.0, 0.0)).rgb - c.rgb) * vec3(1.0) ;
  float lit = max(0.0, dot(normalize(n + (vec3(c.b, m.b, c.r) - 0.45) * 0.42), L));
  vec3 base = mix(vec3(0.2, 0.19, 0.18), vec3(0.56, 0.53, 0.49), smoothstep(0.35, 0.65, m.r)) * (0.65 + 0.7 * c.b);
  float crack = power(1.0 - abs(2.0 * m.g - 1.0), 6.0);
  return base * (lit * 1.5 + 0.004) + glow(0.3 + 0.3 * crack) * hot * (0.15 + 1.6 * crack) * 1.5 + bump * 0.0;
}

void main() {
  vec3 rd = rayDir(), ro = uEarthAt;
  L = -normalize(uEarthPlace);
  float px = 2.0 * LENS / min(uRes.x, uRes.y);
  float cx = cos(uTilt), sx = sin(uTilt), cy = cos(uSpin), sy = sin(uSpin);
  toGround = mat3(cy, 0.0, sy, 0.0, 1.0, 0.0, -sy, 0.0, cy) * mat3(1.0, 0.0, 0.0, 0.0, cx, -sx, 0.0, sx, cx);
  vec4 col = vec4(0.0);

  // The Moon.
  float moonFar = 1e9;
  vec3 mc = vec3(0.0); float ma = 0.0;
  if (uMoon > 0.0) {
    float R = ${f(MOON_SIZE)} * (0.25 + 0.75 * uMoon);
    vec3 q = ro - uMoonAt;
    float b = -dot(q, rd), d = length(q + rd * b);
    float e = b * px;
    ma = b > 0.0 ? smoothstep(R + e, R - e, d) : 0.0;
    if (ma > 0.0) {
      float mu = sqrt(max(0.0, 1.0 - min(1.0, d * d / (R * R))));
      moonFar = b - R * mu;
      mc = moonSurface(normalize(q + rd * moonFar), 1.0 - smoothstep(0.35, 1.0, uMoon), uMoonAt);
    }
  }

  float far = 1e9;
  float cover = 0.0;
  vec3 surf = vec3(0.0);
  vec3 x = vec3(0.0), n = vec3(0.0);
  bool theia = false;
  bool joined = uTheia > 0.0 && uImpact < 2.2;
  if (joined) {
    float t = max(0.0, min(sphere(ro, rd, 1.6).x, sphere(ro - uTheiaAt, rd, ${f(THEIA_SIZE)} * 1.3).x));
    float least = 1e9;
    if (t < 1e8) {
      for (int i = 0; i < 60; i++) {
        float d = body(ro + rd * t);
        float e = px * t;
        least = min(least, d / e);
        if (d < e * 0.4) { far = t; break; }
        t += d * 0.82;
        if (t > length(ro) + 6.0) break;
      }
    }
    if (far < 1e8) {
      cover = 1.0;
      x = ro + rd * far;
      vec2 e = vec2(0.004, 0.0);
      n = normalize(vec3(body(x + e.xyy) - body(x - e.xyy), body(x + e.yxy) - body(x - e.yxy), body(x + e.yyx) - body(x - e.yyx)));
      theia = length(x - uTheiaAt) - ${f(THEIA_SIZE)} < length(x) - 1.0;
    } else cover = 0.0;
  } else {
    float b = -dot(ro, rd), d = length(ro + rd * b);
    float e = max(b * px, 1e-7);
    cover = b > 0.0 ? smoothstep(1.0 + e, 1.0 - e, d) : 0.0;
    if (cover > 0.0) { far = b - sqrt(max(0.0, 1.0 - d * d)); x = ro + rd * far; n = normalize(x); }
  }

  if (cover > 0.0) {
    float day = smoothstep(-0.12, 0.2, dot(n, L));
    float cool = uCrust;
    float th = 1.0; vec3 cc = vec3(0.0);
    // Cloud: marched through its shell, so it stands above the ground and, close to, has sides to fall past.
    if (uClouds > 0.0 && !theia) {
      float topR = 1.0125, lowR = 1.004;
      vec2 ht = sphere(ro, rd, topR), hl = sphere(ro, rd, lowR);
      float a = max(ht.x, 0.0);
      float r0 = length(ro);
      float bEnd = hl.x > 0.0 ? hl.x : (r0 < lowR ? 0.0 : min(far, ht.y));
      if (bEnd > a) {
        // From far off the shell is thin; falling into it, it is deep.
        int S = uHeight > 0.8 ? 6 : 8;
        float dt = (bEnd - a) / float(S);
        float j = dither();
        float edge = mix(0.72, 0.465, uClouds);
        vec3 Lg = toGround * L;
        float cl = min(log2(max(a, 0.0005) * px * 128.0 * 0.4), 5.0);
        // The great shapes barely change across the shell from above; read them at every fourth step there.
        int held = uHeight > 0.8 ? 1 : 4;
        vec4 w = vec4(0.0); vec3 q = vec3(0.0), q0 = vec3(0.0), g0 = vec3(0.0); float toward = 0.0;
        for (int i = 0; i < S; i++) {
          vec3 y = ro + rd * (a + (float(i) + j) * dt);
          float r = length(y);
          float up = (r - lowR) / (topR - lowR);
          vec3 g = toGround * (y / r);
          if (i % held == 0) {
            w = weather(g, cl, q0); g0 = g;
            vec3 unused;
            toward = w.w > edge - 0.14 ? smoothstep(edge, edge + 0.2, weather(normalize(g + Lg * mix(0.004, 0.016, smoothstep(0.05, 1.0, uHeight))), cl + 0.5, unused).w) : 0.0;
          }
          // Nothing to tear where there is no cloud near.
          if (w.w < edge - 0.14) continue;
          q = g - g0; q.xz = rot(0.22 * sin(g0.y * 6.0) + 0.02 * uT) * q.xz; q += q0;
          float d = power(smoothstep(edge, edge + 0.2, w.w + torn(q, w.xyz, up, cl) - 0.05 * up * up), 1.6);
          if (d > 0.0) {
            float sunUp = max(dot(y / r, L), 0.0);
            float bright = mix(1.0, 0.36, toward * (1.0 - up * 0.7)) * (0.55 + 0.45 * up);
            vec3 tint = mix(vec3(1.0, 0.5, 0.26), vec3(1.0, 0.97, 0.93), smoothstep(0.0, 0.3, sunUp));
            // Steam over hot rock is lit from below too.
            vec3 cloudCol = tint * bright * power(sunUp, 0.8) * 1.5 + vec3(0.05, 0.07, 0.1) * day * 0.6 + vec3(1.0, 0.25, 0.06) * (1.0 - cool) * 0.25;
            cloudCol = mix(cloudCol, cloudCol * vec3(0.95, 0.78, 0.62), 1.0 - uOceans);
            float al = 1.0 - exp(-d * dt * 620.0 * mix(0.35, 1.0, uClouds));
            cc += th * al * cloudCol; th *= 1.0 - al;
            if (th < 0.02) break;
          }
        }
      }
    }
    // The ground, only where it shows through.
    if (th > 0.02) {
    vec3 m = theia ? (x - uTheiaAt) / ${f(THEIA_SIZE)} * 0.8 + 3.0 : toGround * normalize(x);
    float grazing = max(dot(n, -rd), 0.08);
    float foot = far * px / grazing;
    float lod = min(log2(foot * 128.0 * 0.4), 5.0);
    // Slopes, from the height a little way off in two directions.
    vec3 side = normalize(cross(m, vec3(0.21, 0.9, 0.38)));
    vec3 fore = cross(m, side);
    float e = clamp(foot * 1.5, 0.0004, 0.01);
    float h = relief(m, lod);
    vec2 slope = vec2(relief(m + side * e, lod) - h, relief(m + fore * e, lod) - h) / e;
    vec3 bump = theia ? vec3(0.0) : transpose(toGround) * (side * slope.x + fore * slope.y);

    float struck = smoothstep(0.0, 0.2, uImpact);
    float away = length(x - uHitAt);
    // The blow heats the whole globe: a front of melt runs round it from where Theia struck.
    float front = struck * smoothstep(0.35, -0.1, away - uImpact * 1.5) * exp(-uImpact * 0.42);
    // Plates of dark crust on glowing rock, cracks between them.
    vec4 p1 = Nl(m * 0.52 + (Nl(m * 0.3, lod).rgb - 0.5) * 0.3, lod);
    vec4 p2 = Nl(m * 1.55 + (p1.rgb - 0.5) * 0.18, lod + 1.5);
    float seam = 1.0 - smoothstep(0.0, mix(0.10, 0.03, cool), abs(p1.g - 0.5));
    float hair = 1.0 - smoothstep(0.0, mix(0.085, 0.02, cool), abs(p2.r - 0.5));
    float pool = smoothstep(0.52, 0.72, p1.r + (p2.g - 0.5) * 0.3);
    float heat = clamp(seam * 0.8 + hair * 0.42 + pool * 0.75, 0.0, 1.35) * (1.0 - smoothstep(0.15, 1.0, cool)) ;
    heat = heat * (theia ? 0.35 + 0.65 * smoothstep(0.7, 1.0, uTheia) : 1.0) + front * (0.15 + 1.25 * smoothstep(0.32, 0.66, p2.g * 0.5 + p1.r * 0.5));
    float lit = max(0.0, dot(normalize(n - bump * 0.055), L));
    vec3 rock = mix(vec3(0.026, 0.025, 0.026), vec3(0.105, 0.088, 0.072), smoothstep(0.42, 0.68, h)) * (0.45 + 1.1 * p2.b);
    if (theia) rock = mix(vec3(0.13, 0.085, 0.065), vec3(0.4, 0.29, 0.22), p1.r) * (0.6 + 0.8 * p2.b);
    surf = rock * (lit * 1.75 + 0.003);
    surf += glow(clamp(0.1 + heat * 0.4 + front * 0.04, 0.0, 1.0)) * heat * heat * (1.25 + 0.5 * front);

    // Oceans fill the low ground as the steam rains out; the early Earth was nearly all sea.
    float level = mix(0.2, 0.585, uOceans);
    float depth = level - h;
    float sea = smoothstep(0.0, 0.006 + foot * 2.0, depth) * smoothstep(0.0, 0.25, uOceans) * (theia ? 0.0 : 1.0);
    if (sea > 0.0) {
      vec3 water = mix(vec3(0.02, 0.105, 0.13), vec3(0.0045, 0.022, 0.052), smoothstep(0.0, 0.06, depth));
      float rough = mix(0.0, 0.05, smoothstep(0.4, 0.01, uHeight));
      vec3 wn = normalize(n + (Nl(m * 60.0, 1.0).rgb - 0.5) * rough);
      vec3 H = normalize(L - rd);
      float spec = power(max(dot(wn, H), 0.0), 260.0) * 0.8 + power(max(dot(wn, H), 0.0), 60.0) * 0.12;
      float fres = 0.02 + 0.6 * power(1.0 - max(dot(n, -rd), 0.0), 5.0);
      surf = mix(surf, water * (0.03 + 1.7 * max(dot(n, L), 0.0)) + (vec3(1.0, 0.9, 0.72) * spec + vec3(0.18, 0.3, 0.5) * fres) * day, sea);
    }

    }
    surf = surf * th + cc;
  }
  vec3 cut = vec3(1.0);
  float haze = smoothstep(0.1, 0.8, uCrust);
  vec3 sky = haze > 0.0 ? air(ro, rd, cover > 0.5 ? far : 1e9, cut) * haze : vec3(0.0);
  cut = mix(vec3(1.0), cut, haze);
  // While it is molten its own light hangs round it.
  float b = -dot(ro, rd);
  float off = length(ro + rd * max(b, 0.0));
  vec3 warm = vec3(1.0, 0.26, 0.06) * 0.16 * (1.0 - uCrust) * exp(-max(off - 1.0, 0.0) * 16.0);
  vec3 c = surf * cover * cut + sky + (cover > 0.5 ? vec3(0.0) : warm);
  float a = max(cover, 1.0 - cut.g);
  col = vec4(c, a);
  if (ma > 0.0) {
    if (moonFar < far) col = mix(col, vec4(mc, 1.0), ma);
    else col = vec4(col.rgb + mc * ma * (1.0 - a), max(col.a, ma));
  }

  // The impact itself: a flash too bright to look at, and a fireball rolling out from under it.
  if (uImpact > 0.0) {
    vec3 q = ro - uHitAt * 1.02;
    float s = -dot(q, rd), d = length(q + rd * s);
    float hid = far < s - 0.5 ? 0.25 : 1.0;
    float grow = 0.1 + 1.0 * (1.0 - exp(-uImpact * 1.5));
    float fire = exp(-d * d / (grow * grow * 0.42)) * exp(-uImpact * 1.7);
    vec3 fq = (q + rd * s) / (0.6 + 1.1 * uImpact);
    float turb = 0.35 + N(fq * 0.4 + (N(fq * 0.3 - uImpact * 0.05).rgb - 0.5) * 0.3).r * 1.3;
    // The flash builds over a tenth of a second or so: from nothing in a single frame, it reads as a fault.
    col.rgb += hid * (vec3(1.0, 0.72, 0.42) * 18.0 * smoothstep(0.0, 0.16, uImpact) * exp(-uImpact * 5.0) * power(0.05 / (d * d + 0.05), 1.7) * (0.4 + turb * 0.6) + glow(clamp(0.85 - uImpact * 0.4 - d * 0.45, 0.05, 1.0)) * 3.4 * fire * power(turb, 4.0) * smoothstep(0.0, 0.12, uImpact));
  }
  // The debris as a whole: a glowing haze lying in the ring's plane.
  o = vec4(sound(col.rgb), clamp(col.a, 0.0, 1.0));
}
`;

// ---------------------------------------------------------------- particles

const POINT_HEAD = /* glsl */ `${HEAD}${SCENE}${HASH}
out vec3 vCol;
out float vSoft;
/**
 * Put a light at x (from the camera, in its own units): \`size\` across there, giving out \`power\`.
 * Far off it is a pixel that dims with distance; near, it opens into a soft disk instead of a glare.
 */
void place(vec3 x, float size, vec3 colour, float power) {
  float z = dot(x, uForward);
  float m = min(uRes.x, uRes.y);
  vec2 p = vec2(dot(x, uRight), dot(x, uUp)) / max(z, 1e-6) / LENS * m / uRes;
  if (z <= 0.0 || abs(p.x) > 1.1 || abs(p.y) > 1.1) { gl_Position = vec4(9.0, 9.0, 9.0, 1.0); gl_PointSize = 1.0; vCol = vec3(0.0); vSoft = 0.0; return; }
  float px = size / z / LENS * m * 0.5;
  float draw = clamp(px, 0.8 * m / 720.0, 11.0 * m / 720.0);
  gl_Position = vec4(p, 0.0, 1.0);
  gl_PointSize = draw * 2.0 + 1.0;
  float k = px / draw;
  vCol = colour * power * min(k * k, 1.0);
  vSoft = smoothstep(1.5, 5.0, draw * 720.0 / m);
}
const float UINT = 4294967295.0;
vec3 ballPoint(vec3 h) { float z = h.x * 2.0 - 1.0, a = h.y * 6.2831853, s = sqrt(max(0.0, 1.0 - z * z)); return vec3(s * cos(a), z, s * sin(a)); }
vec2 gauss(vec2 h) { return sqrt(-2.0 * log(max(h.x, 1e-6))) * vec2(cos(h.y * 6.2831853), sin(h.y * 6.2831853)); }
/** The colours stars come in, few of them strong. */
vec3 starColour(float h) { return h < 0.55 ? mix(vec3(0.62, 0.74, 1.0), vec3(0.94, 0.95, 1.0), h / 0.55) : mix(vec3(1.0, 0.93, 0.82), vec3(1.0, 0.62, 0.34), (h - 0.55) / 0.45); }
`;

export const POINT_FRAG = /* glsl */ `${HEAD}
in vec3 vCol; in float vSoft;
out vec4 o;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r = dot(d, d);
  if (r > 1.0) discard;
  float hard = exp(-r * 3.2);
  float soft = exp(-r * 5.0) * 0.5 + exp(-r * 40.0) * 0.9;
  o = vec4(sound(vCol * mix(hard, soft, vSoft) * (1.0 - r * r)), 1.0);
}
`;

/** Matter in the young universe: sown evenly, then drawn into the threads, where it lights up as stars and galaxies. */
export const WEB_POINTS = /* glsl */ `${POINT_HEAD}
void main() {
  findKnot();
  uint id = uint(gl_VertexID);
  vec3 h = h3(id * 3u + 11u), k = h3(id * 3u + 5000011u);
  // A box of them, always round the camera however far it flies.
  float box = 9.0;
  vec3 at = uWebAt / uExpand;
  vec3 c = at + (fract(h - at / box) - 0.5) * box;
  bool hub = k.z > 0.955;
  if (hub) { vec3 d = ballPoint(h); c = d * (0.08 + 2.2 * k.x * k.x); }
  vec3 x = c;
  float mine = smoothstep(k.x * 0.4, 0.6 + 0.4 * k.x, uGather);
  if (mine > 0.0) {
    // Down the slope of both fields to where they cross: the nearest thread.
    for (int i = 0; i < 3; i++) {
      float e = 0.12;
      vec2 v = threadField(x);
      vec2 gx = (threadField(x + vec3(e, 0.0, 0.0)) - v) / e, gy = (threadField(x + vec3(0.0, e, 0.0)) - v) / e, gz = (threadField(x + vec3(0.0, 0.0, e)) - v) / e;
      vec3 g1 = vec3(gx.x, gy.x, gz.x), g2 = vec3(gx.y, gy.y, gz.y);
      vec3 go = v.x * g1 / (dot(g1, g1) + 0.004) + v.y * g2 / (dot(g2, g2) + 0.004);
      x -= go * min(1.0, 0.55 / (length(go) + 1e-4)) * 0.8;
    }
    vec3 spread = (h3(id * 3u + 9000011u) - 0.5) * 0.34 * k.y;
    x = mix(c, x + spread, mine * 0.93);
    if (hub) x = mix(x, c * (1.0 - 0.8 * mine), 0.35);
  }
  vec3 p = x * uExpand;
  float edge = smoothstep(box * 0.5, box * 0.3, length(x - at)) * smoothstep(uBall, uBall * 0.8, length(p));
  float late = smoothstep(k.y * 0.75, k.y * 0.75 + 0.25, uStars);
  bool galaxy = k.x > 0.965;
  vec3 ember = vec3(1.0, 0.3, 0.1) * 0.5 * (1.0 - smoothstep(0.35, 0.95, uGather)) * smoothstep(0.75, 0.2, uFog);
  vec3 lit = starColour(fract(k.y * 7.3)) * late * (galaxy ? 1.5 : 0.13 + 2.6 * power(fract(k.z * 31.0), 9.0));
  float size = galaxy ? 0.017 : 0.0052;
  // Not in the lens: they thin out as they come right up to it.
  float d = length(p - uWebAt);
  place(p - uWebAt, size, ember + lit, (hub ? 0.38 : 0.7) * edge * uWeb * smoothstep(0.05, 0.7, d));
}
`;

/** The galaxy's stars: a ragged fall of them that winds up into a disk with arms. */
export const GALAXY_POINTS = /* glsl */ `${POINT_HEAD}
void main() {
  uint id = uint(gl_VertexID);
  vec3 h = h3(id * 3u + 77u), k = h3(id * 3u + 7000077u);
  vec2 g = gauss(h3(id * 3u + 3000077u).xy);
  bool old = k.z < 0.2;
  float r = -log(1.0 - h.x * 0.965) * 0.29;
  float a;
  vec3 x;
  float turn = -uGalaxySpin;
  if (old) {
    x = ballPoint(vec3(h.y, h.z, 0.0)) * (0.015 + 0.16 * power(h.x, 2.2)) * vec3(1.0, 0.72, 1.0);
    r = length(x.xz);
  } else {
    float arm = floor(k.x * 2.0) * PI;
    float loose = mix(0.3, 1.5, step(0.62, k.y));
    a = log(r + 0.012) * WIND + arm + g.x * loose;
    x = vec3(cos(a) * r, g.y * 0.012 * (0.7 + r), sin(a) * r);
  }
  // Each comes in from its own place, late or early, and is swung round as it falls.
  float f = smoothstep(k.x * 0.35, 0.65 + k.x * 0.35, uGalaxy);
  vec3 clump = h3(id / 900u * 3u + 88u);
  vec3 from = ballPoint(clump.yzx) * vec3(1.7, 0.8, 1.1) * (0.1 + 1.3 * clump.x) + vec3(gauss(h3(id * 3u + 888u).xy), gauss(h3(id * 3u + 1888u).xy).x) * (0.10 + 0.26 * clump.z);
  x = mix(from, x, f);
  x.xz = rot(turn + (1.0 - f) * (1.0 - f) * 2.4) * x.xz;
  float young = old ? 0.0 : smoothstep(0.1, 0.5, r);
  vec3 c = mix(vec3(1.0, 0.72, 0.44), starColour(k.y * 0.75), young);
  if (!old && k.y > 0.965) c = vec3(1.0, 0.25, 0.4) * 2.0;
  float bright = 0.32 + 6.0 * power(k.z, 16.0);
  vec3 p = GALAXY * x - uGalaxyAt;
  float d = length(p);
  // Among them, they pass as the points they are.
  place(p, 0.0017, c, 0.75 * bright * uGalaxyLight * smoothstep(0.004, 0.05, d));
}
`;

/** The stars all round, from inside the galaxy. Far enough off never to move. */
export const SKY_POINTS = /* glsl */ `${POINT_HEAD}
void main() {
  uint id = uint(gl_VertexID);
  vec3 h = h3(id * 3u + 1234u), k = h3(id * 3u + 71234u);
  vec3 d = ballPoint(h);
  // Thicker toward the galaxy's plane.
  if (k.x < 0.45) { d.y *= 0.16; d = GALAXY * normalize(d); }
  float b = power(k.y, 9.0);
  place(d * 10.0, 0.009 + 0.012 * b, starColour(k.z), (0.10 + 2.6 * b) * uSky);
}
`;

/** Dust, pebbles and planetesimals, falling in with the cloud and going round with the disk. */
export const DISK_POINTS = /* glsl */ `${POINT_HEAD}
void main() {
  uint id = uint(gl_VertexID);
  vec3 h = h3(id * 3u + 4321u), k = h3(id * 3u + 94321u);
  float r = 0.16 + 2.7 * power(h.x, 0.8);
  float a = h.y * 6.2831853 + uT * 0.34 / power(r, 1.5);
  vec2 g = gauss(h3(id * 3u + 54321u).xy);
  vec3 x = vec3(cos(a) * r, g.x * 0.013 * (0.5 + r), sin(a) * r);
  // The planets sweep their lanes clear.
  float lane = 1.0 - uRocky * exp(-sq((r - 1.0) / 0.05)) - uGiants * exp(-sq((r - 1.6) / 0.13));
  float gone = smoothstep(h.z * 0.7, h.z * 0.7 + 0.3, uClear);
  vec3 p = x - uSystemAt;
  float d = length(p);
  vec3 light = mix(vec3(1.0, 0.34, 0.12) * 0.5, vec3(1.0, 0.8, 0.58), uSun);
  // Lit from behind they shine, from in front they are dull.
  float back = 0.55 + 1.3 * power(max(dot(normalize(p), normalize(-x)) , 0.0), 2.0) + 0.6 * power(max(dot(normalize(p), normalize(x)), 0.0), 4.0);
  place(p, 0.0026 * (0.5 + 1.8 * power(k.x, 8.0)), light, 0.9 / (0.4 + r * r) * back * uSwarm * lane * (1.0 - gone) * smoothstep(0.01, 0.12, d));
}
`;

/** What the impact throws out: a spray that arcs over, falls into orbit as a ring, and gathers into the Moon. */
export const DEBRIS_POINTS = /* glsl */ `${POINT_HEAD}
uniform vec3 uHitAt, uMoonAt, uRingX, uRingZ;
void main() {
  uint id = uint(gl_VertexID);
  vec3 h = h3(id * 3u + 999u), k = h3(id * 3u + 80999u);
  vec3 up = normalize(uHitAt);
  vec3 pole = normalize(cross(uRingZ, uRingX));
  vec3 along = normalize(cross(pole, up));
  float t = uImpact;
  // Off the ground in a leaning cone, the way Theia was going.
  vec3 v = normalize(up * (0.3 + 0.9 * h.x) + along * (0.2 + 2.0 * h.y) + (k - 0.5) * (0.5 + 1.1 * h.x));
  float speed = (0.45 + 2.5 * power(h.z, 2.4)) * (0.6 + 0.6 * h.y);
  vec3 spray = uHitAt * 1.0 + v * speed * (1.0 - exp(-t * 0.95)) * 1.25 - up * 0.10 * t * t * (1.0 - h.z);
  // The orbit it is caught in: inside the Roche limit, nearer in the faster.
  float r = 1.35 + 1.4 * power(k.x, 0.75);
  float a = atan(dot(spray, uRingZ), dot(spray, uRingX)) * 0.0 + k.y * 6.2831853 + t * 1.5 / power(r, 1.5);
  vec3 orbit = (uRingX * cos(a) + uRingZ * sin(a)) * r + pole * (k.z - 0.5) * 0.06;
  float caught = smoothstep(0.15 + 0.7 * h.x, 1.3 + 1.1 * h.x, t);
  // Round, not through: blend direction and height apart.
  vec3 dirNow = normalize(mix(normalize(spray), normalize(orbit), caught) + along * 0.6 * caught * (1.0 - caught));
  vec3 x = dirNow * mix(length(spray), length(orbit), caught);
  // Then the Moon takes most of it.
  float taken = smoothstep(h.y * 0.75, h.y * 0.75 + 0.25, uMoon);
  x = mix(x, uMoonAt + (k - 0.5) * 0.1, taken * taken);
  vec3 p = x - uEarthAt;
  float d = length(p);
  // Behind the Earth, or fallen back into it.
  vec3 rd = p / d;
  float b = -dot(uEarthAt, rd);
  float off = length(uEarthAt + rd * b);
  float seen = (b < d && off < 1.0) || length(x) < 1.0 ? 0.0 : 1.0;
  float hot = exp(-t * (0.6 + 0.6 * k.z));
  vec3 L = -normalize(uEarthPlace);
  float lit = step(0.0, dot(x, L)) + step(1.0, length(x - L * dot(x, L)));
  vec3 c = glow(0.08 + 0.62 * hot * (0.7 + 0.3 * h.z)) * (0.12 + 1.9 * hot) + vec3(0.62, 0.55, 0.47) * min(lit, 1.0) * (1.0 - hot) * 0.5;
  place(p, 0.0040 * (0.45 + 2.0 * power(k.z, 14.0)), c, uRing * seen * (1.0 - smoothstep(0.7, 1.0, taken)) * smoothstep(0.0, 0.12, t));
}
`;

/** The protostar's jets: gas streaming out of both poles in bursts. */
export const JET_POINTS = /* glsl */ `${POINT_HEAD}
void main() {
  uint id = uint(gl_VertexID);
  vec3 h = h3(id * 3u + 31u), k = h3(id * 3u + 60031u);
  float side = k.x < 0.5 ? -1.0 : 1.0;
  float s = fract(h.x + uT * (0.42 + 0.2 * k.y));
  float y = 0.04 + s * 2.6 * uJets;
  float burst = 0.35 + 1.4 * smoothstep(0.5, 0.75, N(vec3(y * 0.4 - uT * 0.3, 0.2 * side, 0.6)).r);
  vec2 g = gauss(h.yz);
  float a = uT * 3.0 + y * 9.0;
  vec3 x = vec3((g * (0.005 + 0.045 * y) + vec2(cos(a), sin(a)) * 0.012 * y).x, y * side, (g * (0.005 + 0.045 * y)).y);
  vec3 c = mix(vec3(0.62, 0.78, 1.0), vec3(1.0, 0.34, 0.42), smoothstep(0.5, 2.2, y));
  place(x - uSystemAt, 0.011, c, 0.55 * uJets * burst * (1.0 - s) * (1.0 - s));
}
`;

// ---------------------------------------------------------------- lens

/** The gas averaged over 4x4 texels: the width of its dither, so none of the pattern is left. Four samples, each on a corner between four texels; the result sits half a texel up and right. */
export const SOFT_FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uGas;
out vec4 o;
void main() {
  vec2 tx = 1.0 / vec2(textureSize(uGas, 0));
  vec2 at = gl_FragCoord.xy * tx;
  o = 0.25 * (textureLod(uGas, at + tx * vec2(-0.5, -0.5), 0.0) + textureLod(uGas, at + tx * vec2(1.5, -0.5), 0.0) + textureLod(uGas, at + tx * vec2(-0.5, 1.5), 0.0) + textureLod(uGas, at + tx * vec2(1.5, 1.5), 0.0));
}
`;

/** A smaller picture laid over the big one. */
export const LAY_FRAG = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uFrom;
in vec2 vUv;
out vec4 o;
void main() {
  vec2 tx = 0.5 / vec2(textureSize(uFrom, 0));
  o = 0.25 * (textureLod(uFrom, vUv + tx * vec2(-1.0, -1.0), 0.0) + textureLod(uFrom, vUv + tx * vec2(1.0, -1.0), 0.0) + textureLod(uFrom, vUv + tx * vec2(-1.0, 1.0), 0.0) + textureLod(uFrom, vUv + tx, 0.0));
}
`;

/** Down a size, keeping lone bright pixels from flickering. */
export const DOWN_FRAG = /* glsl */ `${HEAD}
in vec2 vUv; uniform sampler2D uFrom; uniform vec2 uTexel; uniform float uFirst; out vec4 o;
vec3 s(vec2 d) { vec3 c = min(texture(uFrom, vUv + d * uTexel).rgb, vec3(60.0)); return c / (1.0 + uFirst * max(c.r, max(c.g, c.b)) * 0.12); }
void main() {
  vec3 c = s(vec2(0.0)) * 0.125;
  c += (s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0))) * 0.125;
  c += (s(vec2(-2.0, 0.0)) + s(vec2(2.0, 0.0)) + s(vec2(0.0, -2.0)) + s(vec2(0.0, 2.0))) * 0.0625;
  c += (s(vec2(-2.0, -2.0)) + s(vec2(2.0, -2.0)) + s(vec2(-2.0, 2.0)) + s(vec2(2.0, 2.0))) * 0.03125;
  o = vec4(c, 1.0);
}
`;

/** And back up, each size adding its own width of glow. */
export const UP_FRAG = /* glsl */ `${HEAD}
in vec2 vUv; uniform sampler2D uFrom; uniform vec2 uTexel; out vec4 o;
void main() {
  vec3 c = texture(uFrom, vUv).rgb * 4.0;
  for (int i = 0; i < 4; i++) { vec2 d = vec2(i < 2 ? -1.0 : 1.0, (i & 1) == 0 ? -1.0 : 1.0); c += texture(uFrom, vUv + d * uTexel).rgb; }
  for (int i = 0; i < 4; i++) { vec2 d = i < 2 ? vec2(i == 0 ? -1.0 : 1.0, 0.0) : vec2(0.0, i == 2 ? -1.0 : 1.0); c += texture(uFrom, vUv + d * uTexel).rgb * 2.0; }
  o = vec4(c / 16.0, 1.0);
}
`;

export const GRADE_FRAG = /* glsl */ `${HEAD}
in vec2 vUv;
uniform sampler2D uPicture, uGlow;
uniform vec2 uRes; uniform float uT, uExposure, uSpark, uSettle; uniform vec3 uOcean;
uniform vec3 uRight, uUp, uForward, uWebAt; uniform float uLens;
out vec4 o;
${HASH}
${SWELL}
/** Film's response (Hill's fit of the ACES curve): highlights roll off to white and keep their colour on the way. */
vec3 film(vec3 c) {
  c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
}
void main() {
  vec2 p = (vUv - 0.5) * uRes / min(uRes.x, uRes.y);
  vec3 col = texture(uPicture, vUv).rgb + texture(uGlow, vUv).rgb * 0.085;
  // The one point, before there is anywhere for it to be.
  if (uSpark > 0.0) {
    vec3 d = -uWebAt; float z = dot(d, uForward);
    vec2 c = vec2(dot(d, uRight), dot(d, uUp)) / z / (2.0 * uLens);
    float r2 = dot(p - c, p - c);
    float beat = 1.0 + 0.12 * sin(uT * 9.0) * uSpark;
    col += vec3(1.0, 0.9, 0.76) * uSpark * beat * (0.0000085 / (r2 + 0.0000021) + 0.00012 / (r2 + 0.0008));
  }
  col *= uExposure * (1.0 - 0.32 * smoothstep(0.1, 1.1, dot(p, p)));
  col = film(col * 1.25);
  col = power(col, vec3(1.0 / 2.2));
  if (uSettle > 0.0) {
    // Out of the cloud, onto the sea, still falling (the swell opens out by the same clock on both sides of the join).
    col = mix(col, firstSwell(vUv, uRes.x / uRes.y, uT - ${f(COSMOS_SECONDS)}, uOcean), uSettle);
  }
  col += (hash12(gl_FragCoord.xy + fract(uT) * 91.0) - 0.5) * 1.6 / 255.0;
  o = vec4(col, 1.0);
}
`;
