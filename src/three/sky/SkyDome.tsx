"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { floraGlobals } from "../flora/floraMaterials";
import { genesisUniforms } from "../genesis/genesisState";
import { skyUniforms } from "./skyState";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import {COAST_GLSL} from "../biomes/coastGlsl";
import {useBiomeStore} from "@/store/useBiomeStore";
import { SKY_GRADIENT_GLSL } from "./skyGlsl";

/**
 * The sky: a gradient from horizon to zenith that runs through the whole
 * day, a sun with its scattering glow, a moon with the right phase, stars
 * and the Milky Way at night, northern lights on some nights, and two layers of drifting cloud whose cover
 * and weight come from the weather. Lightning lights the cloud from inside.
 */

const vert = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vDir = wp.xyz - cameraPosition;
    gl_Position = projectionMatrix * viewMatrix * wp;
    gl_Position.z = gl_Position.w;
  }
`;

const frag = /* glsl */ `
  uniform float uRealm;
  uniform vec3 uSunDir;
  uniform vec3 uMoonDir;
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uSunGlow;
  uniform vec3 uLightColor;
  uniform float uNight;
  uniform float uMoonIllum;
  uniform float uCloudCover;
  uniform float uCloudHeavy;
  uniform float uFlash;
  uniform float uTime;
  uniform float uAurora;
  uniform float uAuroraTime;
  varying vec3 vDir;

  ${SKY_GRADIENT_GLSL}
  ${COAST_GLSL}

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float hash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  // Stars live in cells on a sphere; a few cells hold one star each.
  vec3 stars(vec3 d) {
    vec3 acc = vec3(0.0);
    for (int layer = 0; layer < 2; layer++) {
      float scale = layer == 0 ? 180.0 : 420.0;
      vec3 p = d * scale;
      vec3 cell = floor(p);
      float h = hash3(cell + float(layer) * 17.0);
      float thresh = layer == 0 ? 0.965 : 0.94;
      if (h > thresh) {
        vec3 jitter = vec3(hash3(cell + 1.3), hash3(cell + 2.7), hash3(cell + 5.1));
        vec3 center = (cell + 0.25 + 0.5 * jitter) / scale;
        float dist = length(d - normalize(center)) * scale;
        float size = layer == 0 ? 0.11 : 0.07;
        float star = smoothstep(size, 0.0, dist);
        float twinkle = 0.75 + 0.25 * sin(uTime * (1.5 + h * 4.0) + h * 40.0);
        vec3 tint = mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.86, 0.72), hash3(cell + 9.9));
        acc += tint * star * twinkle * (layer == 0 ? 2.4 : 1.0) * (h - thresh) / (1.0 - thresh) * 1.6;
      }
    }
    return acc;
  }

  vec3 milkyWay(vec3 d) {
    // A band along a tilted great circle.
    vec3 n = normalize(vec3(0.35, 0.42, 0.84));
    float band = exp(-pow(dot(d, n) / 0.17, 2.0));
    vec2 uv = vec2(atan(d.z, d.x), dot(d, n)) * vec2(3.0, 9.0);
    float dust = fbm(uv * 1.7 + 3.0);
    float glow = band * (0.35 + 0.9 * fbm(uv * 3.1));
    glow *= 1.0 - smoothstep(0.45, 0.8, dust) * 0.7 * band;
    return vec3(0.55, 0.6, 0.78) * glow * 0.16;
  }

  // Northern lights: three curtains hanging in a layer high over the northern
  // sky (-z). Each step of the march looks at one altitude in the layer: where
  // the view ray crosses it, how close it passes to a curtain's foot line
  // decides how much light it collects. Rays come from noise along the
  // curtain, surges from slower noise; the foot is green, the top violet.
  vec3 aurora(vec3 d) {
    float up = max(d.y, 0.002);
    float t = uAuroraTime;
    // A light dither between steps: enough to hide banding, not enough to read as grain.
    float jitter = 0.5 + (hash(d.xz * 917.0) - 0.5) * 0.45;
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 22; i++) {
      float f = (float(i) + jitter) / 22.0;
      float alt = 1.0 + f * 1.9;
      vec2 q = d.xz * (alt / up);
      float x = q.x;
      float foot1 = -4.2 + 1.2 * sin(x * 0.21 + t * 0.021) + 1.8 * (noise(vec2(x * 0.32 + t * 0.03, 1.7)) - 0.5);
      float foot2 = -7.5 + 1.6 * sin(x * 0.14 - t * 0.017 + 2.0) + 2.2 * (noise(vec2(x * 0.22 - t * 0.024, 5.3)) - 0.5);
      float foot3 = -12.0 + 2.4 * sin(x * 0.09 + t * 0.012 + 4.0);
      float k1 = (q.y - foot1) / 0.32;
      float k2 = (q.y - foot2) / 0.5;
      float k3 = (q.y - foot3) / 0.9;
      float dens = exp(-k1 * k1) + 0.8 * exp(-k2 * k2) + 0.45 * exp(-k3 * k3);
      // Ridged noise along the curtain: thin bright rays with dark gaps.
      float ridge = 1.0 - abs(2.0 * noise(vec2(x * 4.2 + t * 0.11, 3.1 + t * 0.04)) - 1.0);
      float rays = 0.12 + 1.5 * ridge * ridge * ridge;
      rays *= 0.35 + 0.9 * noise(vec2(x * 0.9 - t * 0.07, 9.4));
      // A crisp lower edge that fades upward.
      float profile = smoothstep(0.0, 0.04, f) * exp(-f * 1.8) * (1.0 + 1.4 * exp(-f * 22.0));
      vec3 tint = mix(vec3(0.14, 1.0, 0.48), vec3(0.72, 0.22, 0.9), smoothstep(0.22, 0.85, f));
      acc += tint * dens * rays * profile;
    }
    acc *= 1.0 / 22.0;
    float north = smoothstep(0.3, -0.35, normalize(d.xz + 1e-5).y);
    return acc * north * smoothstep(0.01, 0.1, d.y);
  }

  vec3 moonDisc(vec3 d, out float mask) {
    vec3 m = normalize(uMoonDir);
    vec3 t1 = normalize(cross(abs(m.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), m));
    vec3 t2 = cross(m, t1);
    float radius = 0.022;
    vec2 p = vec2(dot(d, t1), dot(d, t2)) / radius;
    float r2 = dot(p, p);
    mask = smoothstep(1.0, 0.94, sqrt(r2)) * step(0.0, dot(d, m));
    if (r2 > 1.0) return vec3(0.0);
    vec3 n = normalize(p.x * t1 + p.y * t2 - sqrt(1.0 - r2) * m);
    // Lit from the sun's direction; the phase follows from geometry.
    float lit = smoothstep(-0.06, 0.12, dot(n, normalize(uSunDir)));
    // A simple mare pattern.
    float mare = fbm(p * 2.6 + 4.0);
    vec3 albedo = mix(vec3(0.92, 0.92, 0.88), vec3(0.6, 0.62, 0.64), smoothstep(0.45, 0.7, mare));
    // The unlit side keeps a faint earthshine.
    return albedo * (lit * 1.6 + 0.04);
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    if(uRealm>1.5){
      // The marine ceiling has no celestial discs, even without the effects pass.
      float light=smoothstep(-.48,.96,h);
      vec2 surface=d.xz/(max(h,0.)+.55);
      float caustic=fbm(surface*6.+uTime*.025);
      vec3 sea=mix(vec3(.004,.033,.054),vec3(.032,.32,.38),light);
      sea+=vec3(.18,.59,.57)*smoothstep(.21,.95,h)*smoothstep(.28,.78,caustic);
      gl_FragColor=vec4(sea*(1.-.86*uNight),1.);
      return;
    }
    float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
    float moonDot = max(dot(d, normalize(uMoonDir)), 0.0);
    vec3 col = skyGradient(d);
    float lowSun = 1.0 - smoothstep(-0.1, 0.5, uSunDir.y);
    // The sun's own halo.
    col += uSunGlow * pow(sunDot, 60.0) * 0.7;

    float clear = 1.0 - uCloudCover * 0.9;
    if (h > 0.0) {
      // Night sky.
      float starVis = uNight * clear * smoothstep(0.0, 0.18, h);
      col += (stars(d) + milkyWay(d)) * starVis;

      // Northern lights, on display nights only.
      float aur = uAurora * uNight * clear;
      if (aur > 0.01) col += aurora(d) * aur * 2.4;

      // Sun disc.
      col += uSunGlow * smoothstep(0.99935, 0.99975, sunDot) * 8.0 * clear * step(-0.02, uSunDir.y);

      // Moon disc and halo.
      float mm;
      vec3 moon = moonDisc(d, mm);
      float moonVis = smoothstep(-0.02, 0.06, uMoonDir.y) * (0.25 + 0.75 * uNight) * clear;
      // By day the part in shadow is simply the sky in front of it.
      col = mix(col, moon + col * mix(1.0, 0.25, uNight), mm * moonVis);
      col += vec3(0.55, 0.62, 0.8) * pow(moonDot, 300.0) * 0.35 * uMoonIllum * moonVis;
      col += vec3(0.4, 0.46, 0.62) * pow(moonDot, 18.0) * 0.12 * uMoonIllum * uNight * clear;

      // Clouds: two layers projected on a dome.
      vec2 uv = d.xz / (h + 0.14) * 0.85;
      float t = uTime;
      vec2 uv1 = uv + vec2(t * 0.0035, t * 0.0012);
      vec2 uv2 = uv * 0.55 + vec2(t * 0.0021, -t * 0.0008) + 7.0;
      float c1 = fbm(uv1 * 1.5);
      float c2 = fbm(uv2 * 1.1);
      float thresh = mix(0.86, 0.3, uCloudCover);
      float cover = smoothstep(thresh, thresh + 0.28, c1 * 0.65 + c2 * 0.45) * smoothstep(0.0, 0.12, h);
      cover = max(cover, smoothstep(0.75, 1.0, uCloudCover) * smoothstep(0.0, 0.08, h) * (0.75 + 0.25 * c2));
      float thick = smoothstep(thresh, thresh + 0.6, c1 * 0.65 + c2 * 0.45);
      float lit = fbm(uv1 * 1.5 + uSunDir.xz * 0.08);

      vec3 dayLight = uLightColor;
      vec3 bright = mix(vec3(0.82, 0.84, 0.9), vec3(1.06, 1.03, 0.98), smoothstep(0.35, 0.75, lit));
      vec3 shadowed = vec3(0.5, 0.53, 0.6);
      vec3 cloud = mix(bright, shadowed, thick * (0.4 + 0.6 * uCloudHeavy));
      cloud = mix(cloud, vec3(0.28, 0.3, 0.34), uCloudHeavy * 0.7);
      // Light level follows the sky: dim at night, coloured at dusk.
      float level = max(max(uZenith.r, uZenith.g), uZenith.b) * 2.4 + max(max(uHorizon.r, uHorizon.g), uHorizon.b) * 0.6;
      cloud *= clamp(level, 0.03, 1.15);
      // Undersides catch the low sun at dawn and dusk.
      cloud += uSunGlow * pow(sunDot, 3.0) * (0.35 + 0.65 * lowSun) * (1.0 - uCloudHeavy * 0.8) * 0.9;
      cloud += uSunGlow * lowSun * smoothstep(-0.25, 0.05, uSunDir.y) * (1.0 - thick) * 0.35 * (1.0 - uCloudHeavy);
      // Moonlit edges.
      cloud += vec3(0.25, 0.3, 0.42) * pow(moonDot, 6.0) * uMoonIllum * uNight * 0.5;
      // Lightning glows inside the cloud.
      cloud += vec3(0.75, 0.78, 0.95) * uFlash * (0.6 + 0.8 * thick);
      col = mix(col, cloud, cover * (0.62 + 0.3 * uCloudHeavy));
    } else {
      col = mix(skyGradient(normalize(vec3(d.x,0.,d.z))),uHorizon*.84,smoothstep(0.,.25,-h));
    }
    if(uRealm>.5){
      float twilight=smoothstep(-.23,.015,uSunDir.y)*(1.-smoothstep(.09,.34,uSunDir.y));
      float amber=exp(-abs(h-.085)*7.);
      vec3 afterglow=mix(vec3(.31,.092,.235),vec3(1.17,.355,.125),amber);
      float streaks=fbm(d.xz*vec2(4.,6.)+vec2(uTime*.007,h*19.));
      col=mix(col,afterglow,twilight*(.29+.35*streaks)*(1.-smoothstep(.08,.62,h)));
      col+=uSunGlow*twilight*pow(sunDot,12.)*(.64+.65*streaks);
      col=mix(coastAir(d),col,smoothstep(-.012,.102,h));
      col+=vec3(.3,.38,.52)*pow(moonDot,75.)*uMoonIllum*uNight*clear*smoothstep(0.,.12,h);
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function SkyDome() {
  const ref = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        uniforms: {
          uRealm:{value:0},
          uSunDir: skyUniforms.uSunDir,
          uMoonDir: skyUniforms.uMoonDir,
          uZenith: skyUniforms.uZenith,
          uHorizon: skyUniforms.uHorizon,
          uSunGlow: skyUniforms.uSunGlow,
          uLightColor: skyUniforms.uLightColor,
          uNight: skyUniforms.uNight,
          uMoonIllum: skyUniforms.uMoonIllum,
          uCloudCover: skyUniforms.uCloudCover,
          uCloudHeavy: skyUniforms.uCloudHeavy,
          uFlash: skyUniforms.uFlash,
          uTime: floraGlobals.uTime,
          uAurora: skyUniforms.uAurora,
          uAuroraTime: { value: 0 },
        },
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  const reducedMotion = useTerritoryStore((s) => s.reducedMotion);
  useFrame(({ camera }, dt) => {
    const biome=useBiomeStore.getState().biome;
    material.uniforms.uRealm.value=biome==="kelp"?2:biome==="mangrove"?1:0;
    if (ref.current) {
      ref.current.position.copy(camera.position);
      // Under water the air pass paints over everything open, sky included, once the opening's veil has lifted.
      ref.current.visible = biome !== "kelp" || genesisUniforms.uGenVeil.value > 0;
      // In the mangroves the trees stand in front of half of it: draw it after them, where they left it showing.
      ref.current.renderOrder = biome === "mangrove" ? 1 : -100;
    }
    // The curtains drift; with reduced motion they barely move.
    material.uniforms.uAuroraTime.value += Math.min(dt, 0.1) * (reducedMotion ? 0.25 : 1);
  });
  return (
    <mesh ref={ref} material={material} frustumCulled={false} renderOrder={-100}>
      <sphereGeometry args={[6000, 64, 32]} />
    </mesh>
  );
}
