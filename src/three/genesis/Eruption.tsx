"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { createRng } from "@/lib/random";
import { floraGlobals } from "../flora/floraMaterials";
import { skyUniforms } from "../sky/skyState";
import { genesisUniforms } from "./genesisState";
import { getVolcanoes } from "./volcanoes";

/**
 * The eruption: fountains of molten rock from three peaks and the ash that
 * climbs above them. Two draw calls of points, moved entirely in the vertex
 * shader, mounted only while the genesis plays.
 */

const EMBER_VERT = /* glsl */ `
  attribute vec3 aOrigin;
  attribute vec4 aSeed;
  uniform float uTime;
  uniform vec4 uGenLife;
  uniform float uPixel;
  varying float vLife;
  varying float vAlpha;
  void main() {
    // Each ember is thrown, arcs and falls, then is thrown again.
    float life = fract(uTime * (0.17 + 0.09 * aSeed.z) + aSeed.x);
    float T = life * 5.4;
    float ang = aSeed.y * 6.2831853;
    float lean = 0.12 + 0.55 * aSeed.w * aSeed.w;
    vec3 v0 = vec3(cos(ang) * lean, 1.0, sin(ang) * lean) * (130.0 + 150.0 * aSeed.z);
    vec3 p = aOrigin + v0 * T + vec3(0.0, -45.0, 0.0) * T * T;
    vLife = life;
    // The fountain builds: only part of it plays at part strength.
    vAlpha = step(aSeed.x * 0.85, uGenLife.y) * uGenLife.y * smoothstep(0.0, 0.04, life) * (1.0 - smoothstep(0.75, 1.0, life));
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(uPixel * (9.0 + 16.0 * aSeed.w) * (1.0 - 0.5 * life) / max(1.0, -mv.z), 1.5, 48.0);
    if (vAlpha <= 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }
`;

const EMBER_FRAG = /* glsl */ `
  varying float vLife;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float core = 1.0 - smoothstep(0.0, 1.0, d);
    // White-hot at the vent, cooling through orange to a dull red.
    vec3 col = mix(vec3(1.0, 0.82, 0.4), vec3(1.0, 0.3, 0.05), smoothstep(0.0, 0.45, vLife));
    col = mix(col, vec3(0.5, 0.06, 0.02), smoothstep(0.45, 1.0, vLife));
    gl_FragColor = vec4(col * 5.0 * core * vAlpha, 1.0);
  }
`;

const ASH_VERT = /* glsl */ `
  attribute vec3 aOrigin;
  attribute vec4 aSeed;
  uniform float uTime;
  uniform vec4 uGenLife;
  uniform vec3 uWind;
  uniform float uPixel;
  varying float vAge;
  varying float vAlpha;
  varying float vSeed;
  void main() {
    float age = fract(uTime * (0.085 + 0.04 * aSeed.z) + aSeed.x);
    float ang = aSeed.y * 6.2831853;
    // A column that rises fast, slows and spreads downwind.
    float up = 70.0 + 620.0 * (1.0 - pow(1.0 - age, 2.2));
    float out_ = 20.0 + 190.0 * age * age;
    vec3 p = aOrigin + vec3(cos(ang) * out_, up, sin(ang) * out_) + vec3(uWind.x, 0.0, uWind.z) * 260.0 * age * age;
    vAge = age;
    vSeed = aSeed.w;
    // The column lingers after the fountains stop, and thins as it climbs.
    float strength = max(uGenLife.y, (1.0 - smoothstep(0.75, 1.0, uGenLife.z)) * step(0.02, uGenLife.z));
    vAlpha = strength * step(aSeed.x * 0.6, uGenLife.z * 3.0) * smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.5, 1.0, age));
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(uPixel * (70.0 + 250.0 * age) * (0.7 + 0.6 * aSeed.w) / max(1.0, -mv.z), 2.0, 240.0);
    if (vAlpha <= 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }
`;

const ASH_FRAG = /* glsl */ `
  uniform vec3 uShade;
  varying float vAge;
  varying float vAlpha;
  varying float vSeed;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c) * 2.0;
    // A lumpy puff rather than a disc.
    float lump = 0.82 + 0.18 * sin(atan(c.y, c.x) * 5.0 + vSeed * 40.0);
    float a = (1.0 - smoothstep(0.25 * lump, lump, d)) * vAlpha * 0.5;
    if (a <= 0.003) discard;
    // Lit from below by the vent while young, then grey ash in daylight, brighter on top.
    vec3 ash = mix(vec3(0.16, 0.14, 0.13), vec3(0.46, 0.44, 0.42), smoothstep(0.1, 0.9, vAge)) * (0.75 + 0.5 * (0.5 - c.y)) * uShade;
    vec3 glow = vec3(1.0, 0.32, 0.06) * 1.6 * (1.0 - smoothstep(0.0, 0.22, vAge)) * smoothstep(-0.1, 0.5, c.y);
    gl_FragColor = vec4(ash + glow, a);
  }
`;

function pointsGeometry(count: number, seed: number) {
  const volcanoes = getVolcanoes();
  const rng = createRng(seed);
  const origin = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const v = volcanoes[i % volcanoes.length];
    origin[i * 3] = v.x + rng.gauss() * 14;
    origin[i * 3 + 1] = v.y + 4;
    origin[i * 3 + 2] = v.z + rng.gauss() * 14;
    for (let k = 0; k < 4; k++) seeds[i * 4 + k] = rng.next();
  }
  const g = new THREE.BufferGeometry();
  // Points need a position attribute; the real one is computed in the shader.
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute("aOrigin", new THREE.BufferAttribute(origin, 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));
  return g;
}

export function Eruption({event}:{event?:{value:THREE.Vector4}}={}) {
  const isTouch = useTerritoryStore((s) => s.isTouch);
  const size = useThree((s) => s.size);
  const pixel = useMemo(() => ({ value: 1000 }), []);
  const { embers, ash } = useMemo(() => {
    const uniforms = { uTime: floraGlobals.uTime, uGenLife: event ?? genesisUniforms.uGenLife, uPixel: pixel };
    const emberMat = new THREE.ShaderMaterial({
      vertexShader: EMBER_VERT,
      fragmentShader: EMBER_FRAG,
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ashMat = new THREE.ShaderMaterial({
      vertexShader: ASH_VERT,
      fragmentShader: ASH_FRAG,
      uniforms: { ...uniforms, uWind: floraGlobals.uWind, uShade: skyUniforms.uShade },
      transparent: true,
      depthWrite: false,
    });
    const embers = new THREE.Points(pointsGeometry(isTouch ? 540 : 1260, 11), emberMat);
    const ash = new THREE.Points(pointsGeometry(isTouch ? 84 : 150, 29), ashMat);
    for (const p of [embers, ash]) {
      p.frustumCulled = false;
      p.raycast = () => undefined;
    }
    ash.renderOrder = 4;
    embers.renderOrder = 5;
    return { embers, ash };
  }, [isTouch, pixel, event]);

  useFrame(({ camera, gl }) => {
    // Point size in device pixels for one metre at one metre.
    const cam = camera as THREE.PerspectiveCamera;
    pixel.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
  });

  useEffect(
    () => () => {
      for (const p of [embers, ash]) {
        p.geometry.dispose();
        (p.material as THREE.Material).dispose();
      }
    },
    [embers, ash],
  );

  return (
    <>
      <primitive object={ash} />
      <primitive object={embers} />
    </>
  );
}
