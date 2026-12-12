/**
 * The prologue's one fragment shader (see cosmos.ts for what it shows and
 * when). Three layers hand over to one another as the camera dives:
 *
 *   deep    the universe: the point, the Big Bang, the fog clearing, the
 *           cosmic web, stars and galaxies, and the dive into the Milky Way
 *   system  a cloud collapsing into the Sun and its disk, the planets, and
 *           the zoom onto the third
 *   earth   the Earth itself: Theia, the debris ring and the Moon, the tilt,
 *           the magma ocean cooling, oceans, and the fall to the sea
 *
 * Everything is procedural (value noise), so there is nothing to download.
 * GLSL ES 1.0, so it runs on any WebGL.
 */

export const COSMOS_VERT = /* glsl */ `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export const COSMOS_FRAG = /* glsl */ `
precision highp float;

uniform vec2 uRes;
uniform float uT;
uniform float uSpark, uBang, uHeat, uFog, uAfter, uWeb, uStars, uGal, uSpiral, uGS, uAim, uDeep;
uniform float uSystem, uNursery, uCollapse, uJets, uSun, uDisk, uSwarm, uGiants, uRocky, uClear, uZoom;
uniform float uEarth, uTheia, uImpact, uRing, uMoon, uMoonOrbit, uAxis, uCrust, uBombard, uClouds, uOceans, uDescent, uSettle, uSpin, uTilt;
uniform vec3 uOcean;

#define PI 3.14159265

float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float hash13(vec3 p3) { p3 = fract(p3 * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }

float noise2(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm2(vec2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.1; a *= 0.5; }
  return v;
}
float noise3(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); vec3 u = f * f * (3.0 - 2.0 * f);
  float a = hash13(i), b = hash13(i + vec3(1, 0, 0)), c = hash13(i + vec3(0, 1, 0)), d = hash13(i + vec3(1, 1, 0));
  float e = hash13(i + vec3(0, 0, 1)), f1 = hash13(i + vec3(1, 0, 1)), g = hash13(i + vec3(0, 1, 1)), h = hash13(i + vec3(1, 1, 1));
  return mix(mix(mix(a, b, u.x), mix(c, d, u.x), u.y), mix(mix(e, f1, u.x), mix(g, h, u.x), u.y), u.z);
}
float fbm3(vec3 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise3(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; }
  return v;
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

/** Colour of something glowing at temperature k: 1 white-blue hot … 0 dull red. */
vec3 glow(float k) {
  vec3 c = mix(vec3(0.55, 0.06, 0.02), vec3(1.0, 0.36, 0.08), smoothstep(0.0, 0.35, k));
  c = mix(c, vec3(1.0, 0.78, 0.42), smoothstep(0.3, 0.65, k));
  return mix(c, vec3(0.92, 0.95, 1.0), smoothstep(0.62, 1.0, k));
}

/** Point stars on a grid of \`scale\` cells per unit: a few pixels each, whatever the scale. */
float stars(vec2 q, float scale, float density, float seed, float px) {
  vec2 g = q * scale; vec2 c = floor(g);
  float h = hash12(c + seed);
  if (h > density) return 0.0;
  vec2 o = hash22(c + seed * 1.7) * 0.8 + 0.1;
  float d = length(fract(g) - o) / scale;
  float b = 0.35 + 0.65 * fract(h * 91.7);
  return b * exp(-d * d / (px * px * 1.6));
}

/** Clouds of gas and dust streaming past: flying in along a spiral arm. */
vec3 flyClouds(vec2 p, float z) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float k = fract(z * 0.5 + float(i) / 3.0);
    float scale = 3.0 * exp2(-k * 2.0);
    float fade = smoothstep(0.0, 0.3, k) * smoothstep(1.0, 0.65, k);
    float seed = floor(z * 0.5 + float(i) / 3.0) * 5.3 + float(i) * 2.7;
    float n = fbm2(p * scale + seed);
    float glowing = smoothstep(0.5, 0.8, n);
    float dark = smoothstep(0.45, 0.7, fbm2(p * scale * 1.3 + seed + 4.0));
    c += fade * (mix(vec3(0.9, 0.35, 0.45), vec3(0.45, 0.55, 1.0), fract(seed * 0.37)) * glowing * 0.16 - vec3(0.02) * dark);
  }
  return c;
}

/** Stars streaming outward: the feeling of flying in, for zoom level z (log2). */
float flyStars(vec2 p, float z, float px) {
  float s = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = fract(z * 0.5 + float(i) / 3.0);
    float scale = 40.0 * exp2(-k * 2.0);
    float fade = smoothstep(0.0, 0.25, k) * smoothstep(1.0, 0.7, k);
    s += fade * stars(p, scale, 0.18, float(i) * 13.0 + floor(z * 0.5 + float(i) / 3.0) * 7.0, px);
  }
  return s;
}

// ---- The Milky Way: two main arms on a logarithmic spiral, a bulge, dust lanes and star-forming knots.
const float ARM_WIND = 3.2;
vec2 galaxySpace(vec2 g) { vec2 q = rot(0.5) * g; q.y /= 0.84; return q; }
/** Where the Sun is: on an arm, about three fifths of the way out. */
vec2 sunPlace() {
  float r = 0.6;
  float a = log(r) * ARM_WIND;
  vec2 q = r * vec2(cos(a), sin(a));
  q.y *= 0.84;
  return rot(-0.5) * q;
}
vec3 milkyWay(vec2 g, float form, float spiral) {
  vec2 q = galaxySpace(g);
  float r = length(q);
  float a = atan(q.y, q.x);
  float ph = a - log(max(r, 1e-3)) * ARM_WIND;
  float arm = pow(0.5 + 0.5 * cos(2.0 * ph), 3.0);
  float lane = pow(0.5 + 0.5 * cos(2.0 * ph + 0.75), 8.0);
  arm = mix(0.35, arm, spiral);
  float disc = exp(-r / 0.3) * smoothstep(1.25, 0.6, r);
  float bulge = exp(-r * r / 0.014);
  float grain = fbm2(q * 14.0);
  vec3 c = vec3(1.0, 0.82, 0.55) * bulge * 2.6;
  c += vec3(0.62, 0.72, 1.0) * arm * disc * (1.1 + 0.8 * grain);
  c += vec3(0.85, 0.78, 0.7) * disc * 0.35;
  c += vec3(1.0, 0.42, 0.62) * pow(arm, 4.0) * smoothstep(0.62, 0.85, fbm2(q * 26.0)) * disc * 2.2;
  c *= 1.0 - 0.72 * lane * spiral * smoothstep(0.08, 0.3, r) * smoothstep(0.35, 0.7, fbm2(q * 8.0 + 3.0));
  // Young, it is a thick, clumpy, gas-rich disk with bright knots of new stars, not yet a neat spiral.
  float clumps = smoothstep(0.55, 0.8, fbm2(q * 9.0 + 17.0)) * exp(-r / 0.35) * smoothstep(1.1, 0.5, r);
  c += vec3(0.7, 0.8, 1.0) * clumps * (1.0 - spiral) * 2.2;
  return c * form;
}

vec3 deepLayer(vec2 p, float px) {
  vec3 col = vec3(0.0004, 0.0005, 0.0009);
  float r = length(p);

  // The one point.
  col += vec3(1.0, 0.93, 0.82) * uSpark * (0.00003 / (r * r + 0.00003) + 0.25 * 0.002 / (r * r + 0.002));

  // The Big Bang: white hot, expanding, cooling through yellow and orange to red; opaque until atoms form.
  if (uFog > 0.0) {
    float R = mix(0.003, 1.9, uBang);
    float inside = smoothstep(R, R * 0.72, r);
    // Seen from inside: it is everywhere, nearly uniform, and every lump in it keeps drawing away from every
    // other as space itself expands (so the pattern keeps growing after the light fills the screen).
    vec2 q = p / max(R, 0.05) / (1.0 + 0.45 * max(0.0, uT - 1.4));
    float swirl = fbm2(q * 2.0 + vec2(uT * 0.3, 0.0));
    float turb = fbm2(q * 4.5 / (1.0 + uT * 0.25) + swirl * 2.2 + vec2(0.0, uT * 0.4));
    float fine = fbm2(q * 13.0 + turb * 3.0);
    float lump = pow(turb, 2.2) * 2.4 + fine * 0.35;
    float rim = smoothstep(R * 0.55, R, r) * inside;
    vec3 hot = glow(clamp(uHeat + (lump - 0.6) * 0.25, 0.0, 1.0));
    col += hot * inside * uFog * (0.25 + lump) * (0.75 + rim * 1.4) * mix(0.55, 1.6, uHeat);
    float flash = exp(-max(0.0, uT - 1.0) * 5.0) * step(1.0, uT);
    col += vec3(1.0, 0.96, 0.9) * flash * 6.0 * exp(-r * r * 3.0);
  }

  // The afterglow, everywhere at once: a faint mottled warmth (the cosmic microwave background).
  if (uAfter > 0.0) col += vec3(0.42, 0.14, 0.05) * uAfter * (0.01 + 0.07 * pow(fbm2(p * 7.0 + 11.0), 2.0));

  // The dive: galaxy units, centred on the look-at point.
  vec2 aim = sunPlace() * uAim;
  vec2 g = p / uGS + aim;
  vec2 u = g * 0.03;
  float wide = 1.0 - smoothstep(0.05, 0.5, uGS);
  // One unit of u, on screen: stars stay points however far in the camera is.
  float upx = px * 0.03 / uGS;

  if (uWeb > 0.0 && wide > 0.0) {
    float f = fbm2(u * 2.3 + 7.3);
    float ridge = 1.0 - abs(2.0 * f - 1.0);
    float fil = pow(ridge, 7.0);
    float knot = pow(ridge, 18.0) * smoothstep(0.4, 0.7, fbm2(u * 5.0 + 3.1));
    col += (vec3(0.32, 0.3, 0.62) * fil * 0.22 + vec3(0.85, 0.7, 0.95) * knot * 0.7) * uWeb * wide;
    // The first stars light up along it, then whole galaxies gather at the knots.
    float s = stars(u, 90.0, 0.08 + 0.5 * fil, 3.0, upx) + stars(u, 220.0, 0.04 + 0.3 * fil, 9.0, upx) * 0.6;
    col += vec3(0.75, 0.85, 1.0) * s * uStars * wide * 1.4;
    // The first stars are huge and short-lived: a few already die as supernovae, scattering the first heavy elements.
    if (uStars > 0.0) {
      vec2 sc = floor(u * 16.0);
      float when = 4.9 + 1.3 * hash12(sc + 31.0);
      float age = uT - when;
      if (hash12(sc + 77.0) < 0.22 && age > 0.0 && age < 1.2) {
        vec2 sp = (sc + 0.2 + 0.6 * hash22(sc + 3.0)) / 16.0;
        float dd = length(u - sp) * uGS / 0.03;
        // Kept well inside its cell, so nothing is cut off at the cell's edge.
        float edge = 0.5 / 16.0 * uGS / 0.03;
        float core = exp(-age * 5.0) * (exp(-dd * dd / 0.000012) + 0.25 * exp(-dd * dd / 0.00012));
        float shell = exp(-pow((dd - age * edge * 0.55) / (edge * 0.12), 2.0)) * exp(-age * 2.5);
        core *= smoothstep(edge, edge * 0.6, dd);
        shell *= smoothstep(edge, edge * 0.75, dd);
        col += (vec3(1.0, 0.92, 0.8) * core * 3.0 + vec3(0.6, 0.75, 1.0) * shell * 0.35) * wide;
      }
    }
    vec2 cell = floor(u * 9.0);
    vec2 cc = (cell + 0.5) / 9.0;
    float there = pow(1.0 - abs(2.0 * fbm2(cc * 2.3 + 7.3) - 1.0), 7.0);
    if (hash12(cell + 5.0) < there * 1.6 && length(cell) > 0.5) {
      vec2 o = (hash22(cell) - 0.5) * 0.3 / 9.0;
      vec2 d = rot(hash12(cell + 2.0) * 6.28) * (u - cc - o);
      d.y /= 0.35 + 0.6 * hash12(cell + 8.0);
      float size = (0.008 + 0.012 * hash12(cell + 4.0));
      float gl = exp(-dot(d, d) / (size * size * 0.3)) + 2.0 * exp(-dot(d, d) / (size * size * 0.02));
      col += vec3(1.0, 0.9, 0.78) * gl * uGal * wide * 0.5;
    }
  }

  // The Milky Way itself, which the camera dives into.
  if (uGal > 0.0) col += milkyWay(g, uGal, uSpiral) * 1.2 / (1.0 + uGS * 0.9);
  // Flying in among its stars.
  float z = log2(max(uGS, 0.03) / 0.03);
  float inside = smoothstep(0.25, 2.0, uGS);
  col += vec3(0.85, 0.88, 1.0) * flyStars(p, z, px) * inside * 2.0;
  col = max(col + flyClouds(p, z) * inside * smoothstep(1.0, 4.0, uGS), 0.0);
  return col;
}

// ---- The solar system: planets (orbital radius in the disk's own plane).
float planetR(int i) { return i == 0 ? 0.14 : i == 1 ? 0.22 : i == 2 ? 0.34 : i == 3 ? 0.47 : i == 4 ? 0.72 : 0.95; }
float planetSize(int i) { return i == 0 ? 0.0035 : i == 1 ? 0.0055 : i == 2 ? 0.006 : i == 3 ? 0.0042 : i == 4 ? 0.016 : 0.013; }
vec2 planetAt(int i, float t) {
  float r = planetR(i);
  float a = float(i) * 2.1 + 0.4 + t * 0.06 / pow(r, 1.5);
  return vec2(cos(a), sin(a) * 0.3) * r;
}
vec3 planetColour(int i) {
  if (i == 2) return vec3(1.0, 0.42, 0.13);
  if (i == 4) return vec3(0.85, 0.7, 0.52);
  if (i == 5) return vec3(0.86, 0.78, 0.6);
  return vec3(0.6, 0.52, 0.46);
}

vec3 systemLayer(vec2 p, float px) {
  vec2 e = planetAt(2, uT);
  vec2 s = e * smoothstep(1.0, 3.0, uZoom) + p / uZoom;
  vec3 col = vec3(0.0005, 0.0005, 0.001);
  col += vec3(0.85, 0.85, 1.0) * (stars(p, 60.0, 0.1, 21.0, px) + 0.6 * stars(p, 140.0, 0.08, 33.0, px));
  col += vec3(0.5, 0.42, 0.55) * 0.02 * fbm2(p * 2.0 + 4.0);

  // The nursery: a dark cloud on a spiral arm among young blue-white stars and the pink glow of the gas they light.
  if (uNursery > 0.0) {
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      vec2 at = vec2(cos(fi * 2.4 + 0.6), sin(fi * 2.4 + 0.6)) * (1.05 + 0.35 * fract(fi * 0.618));
      vec2 d = s - at;
      float dd = dot(d, d);
      col += uNursery * (vec3(0.85, 0.9, 1.0) * 0.0006 / (dd + 0.0006) + vec3(1.0, 0.3, 0.45) * 0.03 * exp(-dd / 0.12) * fbm2(s * 5.0 + fi));
    }
  }
  // The cloud: it pulls in and spins up as it falls.
  if (uCollapse < 1.0) {
    float Rc = mix(0.9, 0.08, uCollapse);
    float rs = length(s);
    vec2 q = rot(uCollapse * 3.0 + (1.0 - rs / max(Rc, 0.05)) * uCollapse * 2.5) * s / max(Rc, 0.05);
    float dens = fbm2(q * 2.6 + 1.3);
    float body = smoothstep(1.0, 0.25, length(q)) * smoothstep(0.3, 0.6, dens);
    float edge = body * smoothstep(0.72, 0.5, dens);
    col *= 1.0 - body * 0.92;
    col += (vec3(0.07, 0.05, 0.045) * body + vec3(0.9, 0.32, 0.3) * edge * 0.45) * (1.0 - uCollapse * 0.6);
  }

  // The disk of dust round the young Sun, seen at a slant; it clears into rings and planets.
  if (uDisk > 0.0) {
    vec2 dq = vec2(s.x, s.y / 0.3);
    float rd = length(dq);
    float ang = atan(dq.y, dq.x);
    float streak = fbm2(vec2(rd * 22.0, ang * 1.6 - uT * 0.8));
    float dens = exp(-rd / 0.3) * smoothstep(0.03, 0.07, rd) * smoothstep(1.15, 0.85, rd) * (0.6 + 0.8 * streak);
    for (int i = 0; i < 6; i++) dens *= 1.0 - uClear * 0.9 * exp(-pow((rd - planetR(i)) / 0.025, 2.0));
    // The gas and dust clear within a few million years: by the time of the Earth's last great impact, the sky is dark.
    dens *= 1.0 - 0.97 * uClear;
    float light = 0.5 + 1.0 / (1.0 + rd * 7.0);
    col += vec3(1.0, 0.55, 0.26) * dens * light * uDisk * 1.3 / (1.0 + max(uZoom - 1.0, 0.0) * 0.35);
    // Dust sticks into pebbles and planetesimals: a swarm of small bodies, swept up as the planets grow.
    if (uSwarm > 0.0) {
      float spin = uT * 0.06 / pow(max(rd, 0.05), 1.5);
      vec2 w = rot(spin) * dq;
      float bits = stars(w, 160.0, 0.35, 61.0, px / uZoom * 3.4) + stars(w, 330.0, 0.25, 67.0, px / uZoom * 3.4);
      col += vec3(1.0, 0.72, 0.5) * bits * uSwarm * smoothstep(0.05, 0.1, rd) * smoothstep(1.1, 0.8, rd) * light * 0.8;
    }
  }

  // The Sun.
  float r = length(s);
  // Its wide glow is light scattered by the dust: it goes when the dust does, and space is black again.
  col += uSun * (vec3(1.0, 0.95, 0.85) * exp(-r * r / 0.0003) * 8.0 + vec3(1.0, 0.75, 0.45) * (0.006 / (r * r + 0.006) * (1.0 - 0.85 * uClear) + 0.0008 / (r * r + 0.0008)));
  // The protostar fires two jets out of the poles, at right angles to its disk.
  if (uJets > 0.0) {
    float across = abs(s.x + s.y * 0.04);
    float along = abs(s.y);
    // Clumpy, not even: the outflow comes in bursts, which shock the gas they run into.
    float knots = 0.35 + 1.1 * smoothstep(0.45, 0.8, fbm2(vec2(along * 9.0 - uT * 1.6, s.x * 40.0 + step(0.0, s.y) * 5.0)));
    float beam = exp(-across * across / (0.00002 + along * 0.00025)) * smoothstep(0.75, 0.15, along) * smoothstep(0.005, 0.03, along);
    col += vec3(0.6, 0.7, 1.0) * beam * knots * uJets * 0.6 + vec3(1.0, 0.35, 0.5) * beam * smoothstep(0.3, 0.7, along) * uJets * 0.6;
  }
  // A protostar glows red before it ignites.
  col += vec3(1.0, 0.35, 0.12) * smoothstep(0.5, 1.0, uCollapse) * (1.0 - uSun) * 0.004 / (r * r + 0.004);

  // The planets, gathering in the gaps: the giants within a few million years, the rocky ones over tens of millions.
  if (uGiants > 0.0) {
    for (int i = 0; i < 6; i++) {
      float grown = i >= 4 ? uGiants : uRocky;
      vec2 d = (s - planetAt(i, uT)) / planetSize(i);
      float dd = dot(d, d);
      if (dd < 1.0) {
        vec3 n = vec3(d, sqrt(1.0 - dd));
        vec3 toSun = normalize(vec3(-planetAt(i, uT), 0.15));
        float lit = 0.12 + 0.88 * max(0.0, dot(n, toSun));
        vec3 c = planetColour(i) * lit * (i == 2 ? 2.2 : 1.4);
        col = mix(col, c, smoothstep(1.0, 0.8, dd) * grown);
      }
    }
  }
  return col;
}

// ---- The Earth.
vec3 rotX(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z); }
vec3 rotY(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z); }
vec3 rotZ(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(c * v.x - s * v.y, s * v.x + c * v.y, v.z); }

/** A rocky body lit from the Sun: d is the pixel in units of its radius. */
vec3 rocky(vec2 d, vec3 base, float hot, vec3 L, float seed) {
  vec3 n = vec3(d, sqrt(max(0.0, 1.0 - dot(d, d))));
  float h = fbm3(n * 3.0 + seed);
  float lit = max(0.0, dot(n, L));
  vec3 c = base * (0.55 + 0.7 * h) * lit;
  float crack = pow(1.0 - abs(2.0 * fbm3(n * 4.0 + seed * 2.0) - 1.0), 9.0);
  c += vec3(1.0, 0.35, 0.08) * (crack * 2.5 + 0.25) * hot;
  return c;
}

vec3 earthLayer(vec2 p, float px) {
  vec3 col = vec3(0.0005, 0.0005, 0.001) + vec3(0.85, 0.87, 1.0) * stars(p, 70.0, 0.1, 51.0, px);
  vec3 L = normalize(vec3(-0.75, 0.3, 0.6));
  // Glare from the Sun, off to the left.
  col += vec3(1.0, 0.85, 0.65) * 0.012 / (length(p - vec2(-1.6, 0.4)) + 0.2);

  // The same zoom that brought the camera here carries it down to the sea.
  float R = 0.006 * uZoom;
  vec2 focus = vec2(-0.3, 0.2);
  vec2 c = -focus * R * smoothstep(0.0, 0.5, uDescent);
  vec2 axis = vec2(sin(uTilt), cos(uTilt));
  vec2 major = vec2(axis.y, -axis.x);

  // Debris ring and Moon: behind the Earth on their far side.
  float ringA = 0.0; vec3 ringC = vec3(0.0); bool ringBehind = false;
  if (uRing > 0.0) {
    vec2 rel = (p - c) / R;
    float x = dot(rel, major), y = dot(rel, axis) / 0.22;
    float rr = length(vec2(x, y));
    float a = atan(y, x);
    float band = exp(-pow((rr - 2.0) / (0.6 - 0.25 * uMoon), 2.0)) * (0.5 + 0.9 * fbm2(vec2(a * 3.0, rr * 4.0) + uT * 0.6));
    ringA = band * uRing;
    ringC = mix(vec3(1.0, 0.5, 0.2) * 1.6, vec3(0.6, 0.52, 0.45), smoothstep(14.7, 16.0, uT));
    ringBehind = y > 0.0;
  }
  float moonA = 0.0; vec3 moonC = vec3(0.0); bool moonBehind = false;
  if (uMoon > 0.0) {
    float psi = -0.42 + (uT - 15.3) * 0.05;
    vec2 m = c + R * (major * cos(psi) * uMoonOrbit + axis * sin(psi) * uMoonOrbit * 0.22);
    float mr = R * 0.273 * (0.45 + 0.55 * uMoon);
    vec2 d = (p - m) / mr;
    if (dot(d, d) < 1.0) {
      moonA = smoothstep(1.0, 0.85, dot(d, d)) * uMoon;
      moonC = rocky(d, vec3(0.55, 0.53, 0.5), 1.0 - uMoon * 0.9, L, 4.0);
    }
    moonBehind = sin(psi) > 0.0;
  }
  if (ringBehind) col = mix(col, ringC, clamp(ringA, 0.0, 1.0));
  if (moonBehind) col = mix(col, moonC, moonA);

  // The Earth.
  vec2 d = (p - c) / R;
  float rr = dot(d, d);
  if (rr < 1.0) {
    vec3 n = vec3(d, sqrt(1.0 - rr));
    vec3 m = rotY(rotZ(n, uTilt), uSpin);
    float h = fbm3(m * 2.4);
    float lit = max(0.0, dot(n, L));
    // Molten: a sea of magma under a thin skin that keeps breaking; it glows on the night side too.
    float crack = pow(1.0 - abs(2.0 * fbm3(m * 3.6 + 2.0) - 1.0), 7.0);
    float pool = smoothstep(0.55, 0.75, fbm3(m * 2.0 + 7.0));
    float skinK = mix(0.45, 1.0, uCrust);
    vec3 skin = vec3(0.16, 0.1, 0.08) * (0.5 + 0.8 * h) * (0.08 + lit);
    float hotness = (crack * 2.2 + pool * 1.4) * (1.0 - uCrust * 0.92) + (1.0 - skinK) * 0.6;
    vec3 surf = skin + vec3(1.0, 0.32, 0.06) * hotness * (0.7 + 0.6 * fbm3(m * 7.0 + uT * 0.4));
    vec3 rock = vec3(0.13, 0.12, 0.11) * (0.5 + 0.8 * h) * (0.04 + lit);
    surf = mix(surf, rock + vec3(1.0, 0.3, 0.05) * crack * 0.6 * (1.0 - uCrust), smoothstep(0.6, 1.0, uCrust));
    // Still struck now and then: a flash, and a crater that glows and cools.
    if (uBombard > 0.0) {
      for (int k = 0; k < 6; k++) {
        float fk = float(k);
        float when = 15.5 + fk * 0.27 + 0.12 * sin(fk * 7.1);
        float age = uT - when;
        if (age > 0.0 && age < 1.0) {
          vec3 at = normalize(vec3(sin(fk * 2.3 + 1.0), cos(fk * 1.7) * 0.6, 0.6 + 0.4 * sin(fk * 3.1)));
          float dd = 1.0 - dot(m, rotY(at, uSpin));
          surf += vec3(1.0, 0.5, 0.18) * (exp(-dd / 0.0015) * 3.0 * exp(-age * 7.0) + exp(-dd / 0.004) * 0.8 * exp(-age * 2.5));
        }
      }
    }
    // Oceans fill the low ground as the steam rains out.
    // The early Earth was nearly all ocean, with little land: the fall comes down over open sea.
    float sea = smoothstep(0.0, 0.02, mix(0.2, 0.56, uOceans) + 0.5 * uDescent - h) * uOceans;
    vec3 r = reflect(-L, n);
    vec3 water = vec3(0.012, 0.05, 0.085) * (0.15 + lit) + vec3(1.0, 0.95, 0.85) * pow(max(0.0, r.z), 40.0) * 0.6 * lit * (1.0 - uDescent);
    surf = mix(surf, water, sea);
    // Cloud and steam.
    float cl = smoothstep(0.42, 0.7, fbm3(rotY(m, uSpin * 0.15) * 3.4 + 5.0)) * uClouds * (1.0 - smoothstep(0.15, 0.6, uDescent));
    surf = mix(surf, vec3(0.8, 0.8, 0.78) * (0.03 + lit), cl * 0.9);
    // Air at the limb: brown and hazy at first, blue once there are oceans.
    float limb = pow(1.0 - n.z, 3.0);
    surf += mix(vec3(0.5, 0.25, 0.1), vec3(0.2, 0.38, 0.9), uOceans) * limb * (0.05 + lit) * uCrust * 0.6;
    float a = smoothstep(1.0, 0.985 - px * 2.0 / R, rr);
    col = mix(col, surf, a);
  }
  // Falling through the clouds: they rush up and past.
  if (uDescent > 0.25 && uDescent < 0.95) {
    float pass = smoothstep(0.25, 0.5, uDescent) * smoothstep(0.95, 0.7, uDescent);
    float sc = exp(uDescent * 6.0);
    float wisp = smoothstep(0.45, 0.85, fbm2(p * 3.0 / (sc * 0.02) + 9.0) * 0.7 + fbm2(p * 7.0 / (sc * 0.02) + 4.0) * 0.4);
    col = mix(col, vec3(0.62, 0.66, 0.7) * 0.5, wisp * pass * 0.85);
  }
  // A hazy rim beyond the limb.
  col += mix(vec3(0.6, 0.3, 0.1), vec3(0.3, 0.5, 1.0), uOceans) * uCrust * 0.25 * exp(-max(0.0, sqrt(rr) - 1.0) * 30.0) * step(1.0, rr);

  // Theia, about the size of Mars, coming in for a glancing blow.
  if (uTheia > 0.0) {
    vec2 tc = c + R * mix(vec2(-4.2, 2.8), vec2(-1.12, 1.02), uTheia);
    vec2 td = (p - tc) / (R * 0.53);
    if (dot(td, td) < 1.0) col = mix(col, rocky(td, vec3(0.45, 0.36, 0.3), 0.3, L, 9.0), smoothstep(1.0, 0.9, dot(td, td)));
  }
  // The impact: a flash, and a plume of debris thrown out round the Earth.
  if (uImpact > 0.0 && uImpact < 3.0) {
    vec2 ip = c + R * normalize(vec2(-1.12, 1.02));
    vec2 rel = p - ip;
    col += vec3(1.0, 0.85, 0.6) * 9.0 * exp(-uImpact * 2.6) * exp(-dot(rel, rel) / (R * R * (0.05 + uImpact * 0.5)));
    vec2 out1 = normalize(vec2(-1.12, 1.02));
    vec2 plumeAt = ip + out1 * R * uImpact * 0.9;
    float pl = exp(-dot(p - plumeAt, p - plumeAt) / (R * R * (0.1 + uImpact * 0.6))) * (0.4 + fbm2((p - c) / R * 3.0 + uT * 0.5));
    col += vec3(1.0, 0.45, 0.15) * pl * 2.2 * exp(-uImpact * 1.5) * smoothstep(1.8, 0.5, uImpact);
  }
  if (!ringBehind) col = mix(col, ringC, clamp(ringA, 0.0, 1.0));
  if (!moonBehind) col = mix(col, moonC, moonA);

  // The axis it was left on, beside true north, for a moment.
  if (uAxis > 0.0) {
    vec2 rel = (p - c) / R;
    float along = dot(rel, axis);
    float off = abs(dot(rel, major));
    float line = smoothstep(px * 1.6 / R, 0.0, off) * smoothstep(1.55, 1.4, abs(along));
    float upright = abs(rel.x);
    float ref = smoothstep(px * 1.2 / R, 0.0, upright) * smoothstep(1.45, 1.3, abs(rel.y)) * step(0.5, fract(rel.y * 9.0));
    float outside = smoothstep(0.98, 1.04, length(rel));
    col += vec3(0.9, 0.95, 1.0) * (line * (0.35 + 0.65 * outside) * 0.9 + ref * outside * 0.35) * uAxis;
  }
  return col;
}

void main() {
  float m = min(uRes.x, uRes.y);
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / m;
  float px = 1.0 / m;
  vec3 col = vec3(0.0);
  if (uDeep > 0.0) col += deepLayer(p, px) * uDeep;
  if (uSystem > 0.0) col += systemLayer(p, px) * uSystem;
  if (uEarth > 0.0) col += earthLayer(p, px) * uEarth;
  // Film-like: highlights roll off instead of clipping; then to the screen.
  col = 1.0 - exp(-col * 1.15);
  col = pow(col, vec3(1.0 / 2.2));
  col *= 1.0 - 0.25 * dot(p * 0.9, p * 0.9);
  // The last second settles onto the flat sea the film's plates arrive over.
  col = mix(col, uOcean, uSettle);
  col += (hash12(gl_FragCoord.xy + fract(uT) * 91.0) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}
`;
