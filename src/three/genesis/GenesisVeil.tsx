"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { BlendFunction, Effect } from "postprocessing";
import { genesis, genesisUniforms } from "./genesisState";
import { skyUniforms } from "../sky/skyState";
import { floraGlobals } from "../flora/floraMaterials";
import { getFbmTexture } from "../world/noiseTexture";
import { SWELL } from "./swell";
import { COSMOS_OCEAN } from "./cosmos";
import { ramp, smooth } from "./timeline";

/**
 * White space. The genesis opens on an empty page, and the page is this: the
 * last step of the grade (after tone mapping, so it is exactly the colour of
 * the loading veil it takes over from) paints the sky and everything beyond a
 * radius of the valley paper white. As the veil lifts the radius runs out to
 * the horizon and the real sky comes through.
 *
 * At rest the uniform is zero and the effect is one comparison per pixel.
 *
 * It reads the scene depth through a sampler of its own rather than asking
 * for it as an effect attribute: a merged pass runs effects that declare
 * attributes first, which would put this before tone mapping and the vignette.
 */

/** The page colour; the loading veil uses the same (globals.css, --genesis-paper). */
export const GENESIS_PAPER = "#f6f4ee";

const FRAG = /* glsl */ `
${SWELL}
uniform float uArrivalTime;
uniform float uDeck;
uniform float uWaveTime;
uniform float uGenVeil;
uniform vec3 uGenSea;
uniform vec3 uPaper;
uniform vec3 uSunDir;
uniform vec3 uHorizon;
uniform float uTime;
uniform mat4 uCamWorld;
uniform vec3 uCamPos;
uniform vec2 uTan;
uniform vec2 uNearFar;
uniform sampler2D uSceneDepth;
uniform sampler2D uSeaNoise;

/** Swell and chop on the sea: the slope of a few travelling waves, fading out with distance so it never shimmers. */
vec2 seaSlope(vec2 p, float far) {
  vec2 g = vec2(0.0);
  float fade = 1.0 / (1.0 + far / 900.0);
  const int N = 5;
  for (int i = 0; i < N; i++) {
    float fi = float(i);
    float a = fi * 2.399 + 0.6;
    vec2 d = vec2(cos(a), sin(a));
    float k = 0.012 * pow(1.85, fi) * (0.8 + 0.4 * fract(fi * 0.618));
    float amp = 0.22 / pow(1.7, fi);
    float phase = dot(p, d) * k - uTime * sqrt(9.8 * k) * 1.6 + fi * 1.3;
    g += d * amp * k * 31.0 * cos(phase);
    p += d * (0.46 * sin(phase) / k);
  }
  return g * fade;
}

/** The cloud deck over the young sea: how thick it is at a place. */
const float DECK = 1500.0;
float deckAt(vec2 p, float lod) {
  vec2 w = vec2(0.0021, -0.0009) * uTime;
  float a = textureLod(uSeaNoise, p * 0.00017 + w, lod).r;
  float b = textureLod(uSeaNoise, p * 0.00071 + w * 1.7 + (a - 0.5) * 0.22, lod).r;
  float c = textureLod(uSeaNoise, p * 0.0032 + w * 3.0 + (b - 0.5) * 0.2, lod + 0.5).r;
  return a * 0.5 + b * 0.33 + c * 0.17;
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  if (uGenVeil <= 0.0005 && uGenSea.z <= 0.0005) { outputColor = inputColor; return; }
  vec3 col = inputColor.rgb;
  vec3 dir = normalize((uCamWorld * vec4((uv * 2.0 - 1.0) * uTan, -1.0, 0.0)).xyz);
  float depth = texture2D(uSceneDepth, uv).r;
  bool hit = depth < 0.9999995;
  vec3 wp = vec3(0.0);
  float tScene = 1e7;
  if (hit) {
    float viewZ = (uNearFar.x * uNearFar.y) / ((uNearFar.y - uNearFar.x) * depth - uNearFar.y);
    vec3 vp = vec3((uv * 2.0 - 1.0) * uTan * -viewZ, viewZ);
    wp = uCamPos + (uCamWorld * vec4(vp, 0.0)).xyz;
    tScene = length(wp - uCamPos);
  }
  // Where this pixel lands, for the page's edge: the ground, the sea's surface, or (looking up) nowhere.
  bool placed = hit;
  vec3 at = wp;

  // The sea the land rises out of. It is drawn here, on the finished picture, so its deep water is exactly
  // the colour the prologue ends on and the page beyond it.
  if (uGenSea.z > 0.0005 && dir.y < -1e-4) {
    float tSea = (uGenSea.y - uCamPos.y) / dir.y;
    if (tSea > 0.0 && tSea < tScene) {
      vec3 sp = uCamPos + dir * tSea;
      // Through the water to the bottom: shallow shelves show, deep water is the plain ocean.
      float path = hit ? tScene - tSea : 1e5;
      // Sea water swallows light within a few tens of metres: the sea floor is a dim shape, the shelves turquoise.
      float shallow = path * max(-dir.y, 0.2);
      float clear = exp(-path / 20.0);
      vec2 flow = vec2(-0.0012, 0.0006) * uTime;
      float lod = max(0.0, log2(tSea / 1100.0));
      float swell = textureLod(uSeaNoise, sp.xz * 0.0011 + flow, lod).r;
      float chop = textureLod(uSeaNoise, sp.xz * 0.005 + flow * 2.4 + swell * 0.02, lod + 1.0).r;
      vec3 ground = col * vec3(0.26, 0.52, 0.56) + vec3(0.0, 0.03, 0.035);
      vec3 deep = uPaper * (0.75 + swell) + vec3(0.002, 0.010, 0.015) * chop;
      vec3 water = mix(deep, ground, clear);
      water += vec3(0.002, 0.093, 0.084) * exp(-shallow / 10.0) * swell;
      // Molten rock along the seams glows up through the water, and where it is shallow, boils it into steam.
      float molten = clamp((col.r - col.b * 1.4 - 0.12) * 3.0, 0.0, 1.0);
      float churn = textureLod(uSeaNoise, sp.xz * 0.0031 + flow * 9.0 + (swell - 0.5) * 0.09, max(0.0, lod - 0.5)).r;
      float skin = textureLod(uSeaNoise, sp.xz * 0.0117 - flow * 12.0 + (churn - 0.5) * 0.12, max(0.0, lod - 0.5)).r;
      float fissure = smoothstep(0.40, 0.60, 0.55 * skin + 0.45 * churn);
      float up = exp(-path / 85.0);
      // Red where it only just shows, orange and yellow where the rock is open; the water round it takes the light.
      float core = molten * up;
      vec3 rock = mix(vec3(0.30, 0.035, 0.012), vec3(1.0, 0.33, 0.045), fissure) + vec3(0.25, 0.42, 0.20) * smoothstep(0.72, 1.0, fissure) * up;
      water = mix(water, rock, clamp(core * (0.55 + 0.6 * fissure), 0.0, 0.94));
      // Its light spreads through the water round it: gathered from the glowing rock near by in the picture.
      float halo = 0.0;
      for (int i = 0; i < 14; i++) {
        float fi = float(i) + 0.5;
        float a = fi * 2.399963;
        vec3 near = texture2D(inputBuffer, uv + vec2(cos(a) * uTan.y / uTan.x, sin(a)) * 0.034 * sqrt(fi / 14.0)).rgb;
        halo += clamp((near.r - near.b * 1.6) * 0.9, 0.0, 1.0);
      }
      halo /= 14.0;
      water += vec3(0.80, 0.17, 0.025) * halo * up * (0.65 + 0.5 * swell);
      float hot = molten * exp(-path / 12.0) * smoothstep(0.36, 0.66, 0.5 * churn + 0.5 * chop);
      vec2 sl = seaSlope(sp.xz + 36.0 * (swell - 0.5), tSea);
      sl += (vec2(chop, swell) - 0.48) * 0.42;
      vec3 n = normalize(vec3(-sl.x, 1.0, -sl.y));
      float facing = max(dot(n, -dir), 0.0);
      float fresnel = 0.02 + 0.98 * pow(max(0.0, 1.0 - facing), 5.0);
      vec3 sky = pow(max(uHorizon, vec3(0.0)), vec3(1.0 / 2.2)) * 0.85;
      water = mix(water, sky, fresnel * 0.7);
      float glint = pow(max(dot(reflect(dir, n), normalize(uSunDir)), 0.0), 380.0);
      water += vec3(1.0, 0.94, 0.82) * glint * 1.6 * step(0.0, uSunDir.y);
      // Surf where the water is shallow over new land.
      if (hit) {
        float breaker = 0.5 + 0.5 * sin(shallow * 2.3 + swell * 11.0 + uTime * 2.0);
        float foam = smoothstep(0.45, 0.74, chop + 0.14 * breaker);
        float surf = (1.0 - smoothstep(0.0, 1.4 + 3.8 * swell, shallow)) * foam;
        water = mix(water, vec3(0.66, 0.83, 0.82), surf * 0.48 / (1.0 + tSea / 2200.0));
      }
      water = mix(water, vec3(0.88, 0.88, 0.86), hot * 0.75);
      // The clouds above shade it.
      if (uDeck > 0.001) water *= 1.0 - 0.38 * uDeck * smoothstep(0.5, 0.74, deckAt(sp.xz + uSunDir.xz / max(uSunDir.y, 0.25) * DECK, lod));
      // Far off, just the plain ocean, as the prologue last saw it.
      water = mix(water, uPaper, smoothstep(2600.0, 7000.0, tSea));
      col = mix(col, water, uGenSea.z);
      placed = true;
      at = sp;
    } else if (hit) {
      // New land just out of the water: wet and dark. Keep the foam on the water side.
      float above = wp.y - uGenSea.y;
      float wet = (1.0 - smoothstep(0.0, 2.4, above)) * uGenSea.z;
      col = mix(col, col * 0.62, wet);
    }
  }

  if (uGenVeil > 0.0005) {
    float mask = uGenVeil;
    if (placed) {
      float edge = 1750.0 + (1.0 - uGenVeil) * 4200.0;
      mask = smoothstep(edge, edge + 620.0, length(at.xz - vec2(0.0, -120.0))) * smoothstep(0.0, 0.3, uGenVeil);
    }
    col = mix(col, uPaper, mask);
  }
  // Scraps of low cloud between the camera and the sea. They slide over it as it falls, and it goes down through them.
  if (uDeck > 0.001 && uCamPos.y > DECK && dir.y < -0.02) {
    float tc = (DECK - uCamPos.y) / dir.y;
    if (tc < tScene) {
      vec2 cp = uCamPos.xz + dir.xz * tc;
      float l = max(0.0, log2(tc / 2600.0));
      float d0 = deckAt(cp, l);
      float edge = mix(0.78, 0.5, uDeck);
      float body = smoothstep(edge, edge + 0.24, d0);
      float shade = smoothstep(edge, edge + 0.28, deckAt(cp + uSunDir.xz * 150.0, l));
      vec3 cloud = mix(vec3(0.93, 0.92, 0.89), vec3(0.46, 0.53, 0.60), 0.75 * shade * (0.4 + 0.6 * body));
      col = mix(col, cloud, body * 0.95 * smoothstep(0.0, 0.12, uDeck) * smoothstep(0.0, 420.0, tc));
    }
  }
  // Carry the worker's reflections over the deep ocean as the camera
  // descends, releasing the shore and hot plate seams first.
  if (uArrivalTime < 7.0) {
    vec3 sea = firstSwell(uv, uTan.x/uTan.y, uWaveTime, vec3(0.04706,0.14118,0.2));
    vec3 linearSea = pow((sea+0.055)/1.055, vec3(2.4));
    float ocean = (1.0 - smoothstep(0.02, 0.13, col.r)) * uGenSea.z;
    float carry = 0.64 * ocean * (1.0 - smoothstep(2.0, 7.0, uArrivalTime));
    col = mix(linearSea, col, smoothstep(0.45, 3.1, uArrivalTime) * (1.0 - carry));
  }
  outputColor = vec4(col, inputColor.a);
}
`;

class GenesisVeilEffect extends Effect {
  constructor() {
    super("GenesisVeilEffect", FRAG, {
      blendFunction: BlendFunction.SET,
      uniforms: new Map<string, THREE.Uniform>([
        ["uWaveTime", new THREE.Uniform(0)],
        ["uArrivalTime", new THREE.Uniform(10)],
        ["uDeck", new THREE.Uniform(0)],
        ["uGenVeil", genesisUniforms.uGenVeil as THREE.Uniform],
        ["uGenSea", genesisUniforms.uGenSea as THREE.Uniform],
        ["uSunDir", skyUniforms.uSunDir as THREE.Uniform],
        ["uHorizon", skyUniforms.uHorizon as THREE.Uniform],
        ["uTime", floraGlobals.uTime as THREE.Uniform],
        // A first visit comes down from space onto the sea the plates arrive over; reduced motion clears from the page.
        ["uPaper", new THREE.Uniform(new THREE.Color(genesis.mode === "full" ? COSMOS_OCEAN : GENESIS_PAPER))],
        ["uCamWorld", new THREE.Uniform(new THREE.Matrix4())],
        ["uCamPos", new THREE.Uniform(new THREE.Vector3())],
        ["uTan", new THREE.Uniform(new THREE.Vector2(1, 1))],
        ["uNearFar", new THREE.Uniform(new THREE.Vector2(1, 9000))],
        ["uSeaNoise", new THREE.Uniform(getFbmTexture())],
        ["uSceneDepth", new THREE.Uniform(null)],
      ]),
    });
  }

  /** The composer hands every effect its depth texture; keep it. */
  setDepthTexture(depthTexture: THREE.Texture) {
    this.uniforms.get("uSceneDepth")!.value = depthTexture;
  }
}

export function GenesisVeil() {
  const effect = useMemo(() => new GenesisVeilEffect(), []);
  useFrame(({ camera }) => {
    if (genesisUniforms.uGenVeil.value <= 0 && genesisUniforms.uGenSea.value.z <= 0) return;
    const u = effect.uniforms;
    u.get("uArrivalTime")!.value = genesis.mode === "full" ? genesis.t : 10;
    u.get("uDeck")!.value = genesis.mode === "full" ? smooth(ramp(genesis.t, 0.3, 3.2)) * (1 - smooth(ramp(genesis.t, 7.4, 9))) : 0;
    // The worker may have been drawing the sea for several seconds while
    // waiting for the scene. Keep the swell in phase without skipping land.
    u.get("uWaveTime")!.value = genesis.swellEpoch === null ? genesis.t
      : (performance.timeOrigin + performance.now() - genesis.swellEpoch) / 1000;
    (u.get("uCamWorld")!.value as THREE.Matrix4).copy(camera.matrixWorld);
    (u.get("uCamPos")!.value as THREE.Vector3).copy(camera.position);
    const cam = camera as THREE.PerspectiveCamera;
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    (u.get("uTan")!.value as THREE.Vector2).set(t * cam.aspect, t);
    (u.get("uNearFar")!.value as THREE.Vector2).set(cam.near, cam.far);
  });
  return <primitive object={effect} dispose={null} />;
}
