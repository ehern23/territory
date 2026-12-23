"use client";

import { useMemo } from "react";
import * as THREE from "three";
import {useBiomeStore} from "@/store/useBiomeStore";
import { useFrame } from "@react-three/fiber";
import { BlendFunction, Effect, EffectAttribute } from "postprocessing";
import { floraGlobals } from "../flora/floraMaterials";
import {COAST_GLSL} from "../biomes/coastGlsl";
import { SKY_GRADIENT_GLSL } from "../sky/skyGlsl";
import { sky, skyUniforms } from "../sky/skyState";
import { FBM_PERIOD, getFbmTexture } from "./noiseTexture";
import { genesisUniforms } from "../genesis/genesisState";
import { CANOPY_GLSL, canopyUniforms, getGroundMap } from "./canopyMap";
import { MAP_HALF } from "../layout";
import { readSunShadow, sunShadow } from "./sunShadow";
import { airLight } from "./airLight";
import { BIOMES } from "../biomes/biomes";
import { tidal } from "../biomes/level";
import { useTerritoryStore } from "@/store/useTerritoryStore";

/**
 * The air between the camera and the forest, as one screen pass over the
 * finished frame and its depth:
 *
 * - Aerial perspective. Distant ground fades toward the colour the sky has in
 *   that same direction, so ridges dissolve gold toward a low sun and blue
 *   away from it. A single fog colour can only ever match one side.
 * - Valley mist. A thin layer that thickens toward the valley floor: the
 *   canopy sits in it at dawn and the account giants stand clear of it.
 * - Light in the air. Under the trees the ray is walked step by step and the
 *   sun's shadow map says which of it is lit, so trunks and crowns cut the
 *   low sun into beams and mist pools between them (see airLight).
 * - Cloud shadows. Soft patches that drift over the whole valley with the
 *   wind, sized and thinned by the cloud cover.
 *
 * It replaces per-material scene fog, so every surface (lit, unlit, impostor)
 * is hazed identically and no shader pays for fog of its own.
 */

const FRAG = /* glsl */ `
uniform mat4 uCamWorld;
uniform vec3 uCamPos;
uniform vec2 uTan;
uniform vec3 uSunDir;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunGlow;
uniform vec3 uMistColor;
uniform vec3 uLightDir;
uniform float uHaze;
uniform float uWater;
uniform float uCoast;
uniform float uMist;
uniform float uCloudShadow;
uniform float uCloudCover;
uniform float uNight;
uniform float uTime;
uniform sampler2D uNoise;
uniform sampler2D uGround;
uniform vec3 uBeamColor;
uniform float uBeam;
uniform float uPool;
uniform float uSunPower;
uniform float uTidal;
/** Strides per ray, and how far out the trees are solid. */
uniform int uSteps;
uniform float uSolid;
${CANOPY_GLSL}

float groundAt(vec2 xz) { return uTidal > 0.5 ? 0.0 : textureLod(uGround, xz / ${(2 * MAP_HALF).toFixed(1)} + 0.5, 0.0).r; }

uniform highp sampler2DShadow uSunShadow;
uniform mat4 uSunMatrix;

/** How much sun reaches a point in the air. Near the camera the sun's own shadow map knows; past it, open sky between crowns. */
float sunReaches(vec3 p, float h, float along) {
  vec3 q = (uSunMatrix * vec4(p, 1.0)).xyz;
  vec3 e = abs(q - 0.5);
  float inside = 1.0 - smoothstep(0.42, 0.495, max(e.x, max(e.y, e.z)));
  float far = 1.0 - 0.85 * canopyShade(p.xz + normalize(uLightDir).xz * 14.0, 1.5) * (1.0 - smoothstep(18.0, 60.0, h));
  // Too far off to tell one gap from the next: settle to the forest's average, or whole hillsides hang in stripes.
  far = mix(far, 0.55, max(uTidal, smoothstep(180.0, 420.0, along)));
  if (inside <= 0.0) return far;
  // Beyond the solid trees stand pictures of trees, which cast nothing into the map: there it knows only the giants.
  float solid = max(uTidal, 1.0 - smoothstep(0.62 * uSolid, uSolid, distance(p, uCamPos)));
  return mix(far, texture(uSunShadow, q) * mix(far, 1.0, solid), inside);
}

/** Mist stands only this high over the ground, so only this much of a ray is worth walking. */
#define AIR_TOP 85.0
#define AIR_FAR 760.0

/**
 * Light in the air under the trees. Walk the ray and add what the mist at
 * each step scatters to the eye: bright where the sun finds a way between the
 * trunks, dim where it doesn't.
 */
vec3 forestAir(vec3 col, vec3 dir, float dist) {
  float here = groundAt(uCamPos.xz);
  float top = here + AIR_TOP;
  float s0 = 0.0;
  float s1 = min(dist, AIR_FAR);
  if (uCamPos.y > top) { if (dir.y >= 0.0) return col; s0 = (uCamPos.y - top) / -dir.y; s1 = min(dist, s0 + AIR_FAR); }
  else if (dir.y > 0.0) s1 = min(s1, (top - uCamPos.y) / dir.y);
  if (s1 <= s0) return col;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float cosT = dot(dir, normalize(uLightDir));
  // Mist throws light forward, so beams blaze toward the sun and fade away from it.
  float phase = 0.10 + 0.55 * pow(max(0.0, 0.5 + 0.5 * cosT), 4.0) + 1.1 * pow(max(cosT, 0.0), 18.0);
  float through = 1.0;
  vec3 glow = vec3(0.0);
  float span = s1 - s0;
  float bend = uCamPos.y > top ? 1.0 : 1.7;
  float prev = 0.0;
  for (int i = 0; i < uSteps; i++) {
    float next = span * pow(float(i + 1) / float(uSteps), bend);
    float ds = next - prev;
    vec3 p = uCamPos + dir * (s0 + prev + ds * jitter);
    prev = next;
    float h = max(p.y - groundAt(p.xz), 0.0);
    float n = textureLod(uNoise, p.xz * 0.0019 + vec2(uTime * 0.0011, h * 0.0024), 0.0).r;
    float fade = 1.0 - smoothstep(0.55, 1.0, (prev) / AIR_FAR);
    float rho = (uPool * exp(-h / 13.0) * smoothstep(0.32, 0.72, n) + uBeam * 0.0011 * exp(-h / 48.0)) * fade;
    float a = 1.0 - exp(-rho * ds);
    float shade = canopyShade(p.xz, 2.0) * (1.0 - smoothstep(12.0, 50.0, h));
    glow += through * a * (uBeamColor * vec3(1.12, 0.96, 0.74) * uSunPower * phase * sunReaches(p, h, s0 + prev) + uMistColor * mix(0.4, 0.1, shade));
    through *= 1.0 - a;
  }
  return col * through + glow;
}

/** Under water the surface is the canopy: ripples let the sun down in blades, and the kelp cuts into them. */
vec3 seaShafts(vec3 dir, float dist) {
  float s1 = min(dist, 380.0);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 l = normalize(uLightDir);
  vec2 slant = l.xz / max(l.y, 0.3);
  float sum = 0.0;
  float prev = 0.0;
  for (int i = 0; i < uSteps; i++) {
    float next = s1 * pow(float(i + 1) / float(uSteps), 1.5);
    float ds = next - prev;
    float s = prev + ds * jitter;
    prev = next;
    vec3 p = uCamPos + dir * s;
    // Where this point's light came in through the surface.
    vec2 q = p.xz + slant * (120.0 - p.y);
    float rip = textureLod(uNoise, q * 0.0052 + uTime * vec2(0.0021, -0.0013), 1.0).r * 0.62 + textureLod(uNoise, q * 0.0113 - uTime * vec2(0.0016, 0.0024), 1.0).r * 0.38;
    sum += ds * exp(-s * 0.0052) * smoothstep(0.5, 0.68, rip) * sunReaches(p, 0.0, s) * smoothstep(-30.0, 110.0, p.y);
  }
  float toward = 0.45 + 0.9 * pow(max(dot(dir, l), 0.0), 3.0);
  return vec3(0.34, 0.74, 0.66) * uSunPower * uBeam * toward * sum * 0.0034;
}

${SKY_GRADIENT_GLSL}
${COAST_GLSL}

/** Scale height of the valley mist, metres. */
#define MIST_FALL ${(1 / 42).toFixed(6)}
#define NOISE_INV ${(1 / FBM_PERIOD).toFixed(6)}

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  // The sky dome paints its own air.
  bool open = depth >= 0.9999995 && uWater < .001;
  if (open && uBeam < 0.001 && uPool < 0.0001) { outputColor = vec4(inputColor.rgb, 1.0); return; }
  float viewZ = getViewZ(depth);
  vec3 vp = vec3((uv * 2.0 - 1.0) * uTan * -viewZ, viewZ);
  float dist = length(vp);
  vec3 dir = normalize((uCamWorld * vec4(vp, 0.0)).xyz);
  vec3 wp = uCamPos + dir * dist;
  vec3 col = inputColor.rgb;
  if (open) { outputColor = vec4(forestAir(col, dir, 1.0e5), 1.0); return; }

  if(uWater>.001){
    float loft=smoothstep(-.63,.5,dir.y);
    float veil=smoothstep(90.,1650.,dist);
    vec3 ocean=mix(vec3(.003,.04,.06),vec3(.055,.41,.47),loft);
    vec2 q=(dir.xz+vec2(.46,-.34)*dir.y)*.36+uCamPos.xz*.00023;
    // Low mips: light in water has no hard edges.
    float shafts=textureLod(uNoise,q+uTime*.00085,4.2).r;
    float ripple=textureLod(uNoise,q*2.6-uTime*.0014,3.8).r;
    float sunlit=.26+.5*loft;
    ocean+=vec3(.30,.62,.58)*sunlit*(.2+.8*loft)*smoothstep(.4,.78,shafts*.85+ripple*.15)*.6;
    ocean+=vec3(.12,.42,.46)*smoothstep(.2,1.,dir.y)*smoothstep(.36,.72,ripple);
    ocean*=1.-.9*uNight;
    vec3 nearCol=col*vec3(.78,.96,.91)+vec3(.001,.021,.025);
    nearCol=mix(nearCol,ocean,depth>=.9999995?1.:min(1.,veil*.73+.14*loft+.26*smoothstep(1300.,1990.,dist)));
    if(uBeam>.001) nearCol+=seaShafts(dir,depth>=.9999995?1.e5:dist);
    outputColor=vec4(mix(col,nearCol,uWater),1.);return;
  }

  if(uCoast>.5){
    float fog=smoothstep(280.,2300.,dist);
    vec3 mist=coastAir(dir);
    // Leave clear water near the viewer. Fade to a single horizon at grazing angles.
    float fade=max(fog*.52+.34*smoothstep(1430.,2750.,dist),smoothstep(0.,.015,dir.y)*fog);
    col=mix(col,mist,fade);
    if(uBeam>.001||uPool>.0001) col=forestAir(col,dir,dist);
    outputColor=vec4(col,1.);return;
  }
  // Cloud shadows, cast along the light from a deck well above the peaks.
  if (uCloudShadow > 0.001) {
    vec2 q = (wp.xz + uLightDir.xz / max(uLightDir.y, 0.25) * (1500.0 - wp.y)) * (NOISE_INV / 520.0);
    q += uTime * vec2(0.0011, 0.00038);
    float c = texture2D(uNoise, q).r * 0.65 + texture2D(uNoise, q * 0.47 + 0.37).r * 0.45;
    float thresh = mix(0.86, 0.3, uCloudCover);
    col *= 1.0 - uCloudShadow * smoothstep(thresh - 0.06, thresh + 0.3, c);
  }

  // Aerial perspective toward the sky just above the horizon in this direction.
  vec3 toSky = normalize(vec3(dir.x, max(dir.y, 0.0) * 0.35 + 0.03, dir.z));
  // Squared falloff: the valley stays clear and the haze gathers on the ranges.
  // A shallow bank of cooler air in the folds of the foothills softens
  // the foot of each ridge. Retain clear air in the immediate glade.
  float basin = smoothstep(240.0, 1300.0, dist) * (1.0 - smoothstep(90.0, 540.0, wp.y));
  // Sample two depths in the low layer. The wisps stay in the valley
  // under camera rotation and converge to zero at the viewer.
  vec2 drift = uTime * vec2(0.00024, 0.00008);
  float bank = textureLod(uNoise, (mix(uCamPos.xz, wp.xz, 0.77) + wp.y * vec2(0.9, 0.7)) * vec2(0.005, 0.012) * NOISE_INV + drift, 0.0).r;
  // Height counts too, or on a cliff, where only height changes, the wisps hang in stripes.
  float wisp = textureLod(uNoise, (wp.xz + wp.y * vec2(0.8, 1.1)) * vec2(0.012, 0.019) * NOISE_INV + drift * 1.6, 0.0).r;
  float density = smoothstep(0.27, 0.69, mix(bank, wisp, 0.32));
  float opticalDepth = dist * uHaze * (0.97 + (0.03 + 0.50 * density) * basin);
  float haze = 1.0 - exp(-opticalDepth * opticalDepth);
  // Thin haze over nearby forest is far dimmer than the open sky; only the
  // farthest ridges reach the sky's own brightness. A low sun lights the air
  // itself: the haze glows instead of dulling to brown.
  float sunY = normalize(uSunDir).y;
  float lowSun = (1.0 - smoothstep(0.1, 0.5, sunY)) * smoothstep(-0.02, 0.12, sunY);
  vec3 air = skyGradient(toSky) * mix(mix(0.5, 0.85, lowSun), 1.0, haze);
  float facing = max(dot(dir, normalize(uSunDir)), 0.0);
  float blue = (1.0 - 0.95 * facing * facing) * (1.0 - uNight) * (1.0 - 0.86 * uCloudCover);
  air = mix(air, uZenith * vec3(0.56, 0.72, 0.76), blue * (0.32 + 0.30 * basin) * (1.0 - haze));
  // Cooler air in mountain shade, amber forward scatter along the sun.
  float grazing = lowSun * (1.0 - uCloudCover) * (1.0 - haze);
  air *= mix(vec3(1.0), mix(vec3(0.63, 0.83, 1.18), vec3(1.65, 1.16, 0.84),
    smoothstep(0.0, 0.7, facing)), grazing);
  col = mix(col, air, haze);
  // Project one layer of broken canopy/cloud cover along the solar ray.
  // The third coordinate is height, so a column remains anchored in wind.
  if (grazing > 0.01 && facing > 0.18) {
    vec3 mid = uCamPos + dir * min(dist * 0.62, 490.0);
    vec2 sheet = mid.xz - uSunDir.xz * mid.y / max(0.09,sunY);
    float gap = textureLod(uNoise, sheet * 0.00082 + drift, 0.0).r;
    float ray = smoothstep(0.46,0.73,gap) * smoothstep(0.18,0.94,facing);
    col += uSunGlow * vec3(0.24,0.19,0.13) * grazing * ray * smoothstep(25.0,450.0,dist);
  }

  // Valley mist: density falls off exponentially with height, integrated
  // along the ray in closed form.
  if (uMist > 0.0) {
    float y0 = max(uCamPos.y, -30.0);
    float y1 = max(wp.y, -30.0);
    // (1 - exp(-x)) / x, with its series near x = 0 where the difference of
    // two nearly equal exponentials would turn to noise along the eye line.
    float x = (y1 - y0) * MIST_FALL;
    float column = exp(-y0 * MIST_FALL) * (abs(x) > 0.02 ? (1.0 - exp(-x)) / x : 1.0 - 0.5 * x);
    float mist = 1.0 - exp(-uMist * column * dist * (0.46 + 1.05 * density));
    // Mist glows where the light comes through it.
    float through = pow(max(dot(dir, normalize(uSunDir)), 0.0), 6.0);
    vec3 mistCol = uMistColor + uSunGlow * through * 0.35;
    col = mix(col, mistCol, mist);
  }

  if (uBeam > 0.001 || uPool > 0.0001) col = forestAir(col, dir, dist);

  // Alpha-to-coverage leaves fractional alpha along leaf edges; every later
  // effect blends by it, which drew a pale hairline around each leaf.
  // Night vision: by moonlight the eye loses colour and what is left leans
  // blue. Done here so every surface cools together.
  if (uNight > 0.001) {
    // The eye also adapts: lift the ground so the forest keeps its shapes.
    col *= 1.0 + 1.1 * uNight;
    float l = dot(col, vec3(0.25, 0.6, 0.15));
    // Only in the dim: a lantern, or anything that glows, is bright enough to keep its colour.
    col = mix(col, l * vec3(0.62, 0.82, 1.3), uNight * 0.62 * (1.0 - smoothstep(0.3, 0.75, max(col.r, max(col.g, col.b)))));
  }

  outputColor = vec4(col, 1.0);
}
`;

class AerialEffect extends Effect {
  constructor() {
    super("AerialEffect", FRAG, {
      blendFunction: BlendFunction.SET,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, THREE.Uniform>([
        ["uCamWorld", new THREE.Uniform(new THREE.Matrix4())],
        ["uCamPos", new THREE.Uniform(new THREE.Vector3())],
        ["uTan", new THREE.Uniform(new THREE.Vector2(1, 1))],
        ["uSunDir", skyUniforms.uSunDir as THREE.Uniform],
        ["uLightDir", skyUniforms.uLightDir as THREE.Uniform],
        ["uZenith", skyUniforms.uZenith as THREE.Uniform],
        ["uHorizon", skyUniforms.uHorizon as THREE.Uniform],
        ["uSunGlow", skyUniforms.uSunGlow as THREE.Uniform],
        ["uMistColor", new THREE.Uniform(sky.mistColor)],
        ["uCoast",new THREE.Uniform(0)],
        ["uWater", new THREE.Uniform(0)],
        ["uHaze", new THREE.Uniform(0.0003)],
        ["uMist", new THREE.Uniform(0)],
        ["uCloudShadow", new THREE.Uniform(0)],
        ["uCloudCover", skyUniforms.uCloudCover as THREE.Uniform],
        ["uNight", skyUniforms.uNight as THREE.Uniform],
        ["uTime", floraGlobals.uTime as THREE.Uniform],
        ["uNoise", new THREE.Uniform(getFbmTexture())],
        ["uCanopy", canopyUniforms.uCanopy as THREE.Uniform],
        ["uCanopyGrown", canopyUniforms.uCanopyGrown as THREE.Uniform],
        ["uGround", new THREE.Uniform(getGroundMap())],
        ["uBeamColor", new THREE.Uniform(sky.lightColor)],
        ["uBeam", new THREE.Uniform(0)],
        ["uSunPower", new THREE.Uniform(0)],
        ["uSunShadow", sunShadow.map as THREE.Uniform],
        ["uSunMatrix", sunShadow.matrix as THREE.Uniform],
        ["uPool", new THREE.Uniform(0)],
        ["uTidal", new THREE.Uniform(0)],
        ["uSteps", new THREE.Uniform(20)],
        ["uSolid", new THREE.Uniform(150)],
      ]),
    });
  }

  /** Runs after the scene pass, once this frame's shadow map exists. */
  update() {
    readSunShadow();
  }
}

const AIR = { beam: 0, pool: 0, power: 0 };

export function Aerial() {
  // One effect for the life of the scene: the composer would go on drawing the first if it were ever replaced.
  const effect = useMemo(() => new AerialEffect(), []);
  useFrame(({ camera }) => {
    const u = effect.uniforms;
    (u.get("uCamWorld")!.value as THREE.Matrix4).copy(camera.matrixWorld);
    (u.get("uCamPos")!.value as THREE.Vector3).copy(camera.position);
    const cam = camera as THREE.PerspectiveCamera;
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    (u.get("uTan")!.value as THREE.Vector2).set(t * cam.aspect, t);
    // Genesis: white space has no weather; the air arrives as the veil lifts.
    const air = 1 - genesisUniforms.uGenVeil.value;
    u.get("uCoast")!.value=useBiomeStore.getState().biome==="mangrove"?1:0;
    u.get("uWater")!.value=useBiomeStore.getState().biome==="kelp"?air:0;
    u.get("uHaze")!.value = sky.haze * air;
    u.get("uMist")!.value = sky.mist * air;
    u.get("uCloudShadow")!.value = sky.cloudShadow * air;
    const biome = BIOMES[useBiomeStore.getState().biome];
    const lit = airLight(sky, biome.air ?? 1, AIR);
    u.get("uBeam")!.value = lit.beam * air;
    u.get("uPool")!.value = biome.id === "kelp" ? 0 : lit.pool * air;
    u.get("uSunPower")!.value = lit.power;
    // A phone, or a machine that is struggling, walks the air in half as many strides.
    const { isTouch, lowPower } = useTerritoryStore.getState();
    u.get("uSteps")!.value = isTouch || lowPower ? 10 : 20;
    u.get("uSolid")!.value = isTouch ? 95 : 150;
    u.get("uTidal")!.value = tidal(biome.id) ? 1 : 0;
  });
  return <primitive object={effect} dispose={null} />;
}
