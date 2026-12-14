"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import {placeRocks} from "./Rocks";
import {useTerritoryStore} from "@/store/useTerritoryStore";
import { floraGlobals } from "../flora/floraMaterials";
import { LAKE, RIVERS, lakeDistance, lakeRadiusAt, type River } from "../layout";
import { skyUniforms } from "../sky/skyState";
import { genesisUniforms } from "../genesis/genesisState";

/**
 * The stream: a ribbon along the carved channel. Two scrolling noise layers
 * flowing downstream perturb the normal; the surface mixes a deep tea-brown
 * with sky reflection by Fresnel, picks up sun glints, and turns shallow and
 * clear toward the banks.
 */

const vert = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  attribute float aAlong;
  attribute vec4 aCurrent;
  varying vec4 vCurrent;
  attribute float aSlope;
  attribute float aFoam;
  attribute float aFade;
  varying vec2 vFlow;
  varying vec3 vWorld;
  varying float vSlope;
  varying float vFoam;
  varying float vFade;
  void main() {
    vFlow = vec2(aAlong, uv.y);
    vCurrent = aCurrent;
    vFade = aFade;
    vSlope = aSlope;
    vFoam = aFoam;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

// Rasterise boulder footprints once. Each fragment looks upstream to
// find the body breaking the flow, avoiding a loop over rocks per pixel.
function footprints(lite:boolean){
 const side=1024, bytes=new Uint8Array(side*side)
 const pos=new THREE.Vector3(), scale=new THREE.Vector3(),rotation=new THREE.Quaternion()
 for(const group of placeRocks(lite?260:620))for(const {matrix} of group){
   matrix.decompose(pos,rotation,scale)
   const cx=side/2+pos.x/2,cy=side/2+pos.z/2,r=Math.max(scale.x,scale.z)/2+0.75
   for(let y=Math.max(0,Math.floor(cy-r));y<=Math.min(side-1,cy+r);y++){
    for(let x=Math.max(0,Math.floor(cx-r));x<=Math.min(side-1,cx+r);x++){
     const d=Math.hypot(x+0.5-cx,y+0.5-cy)/r
     if(d<1)bytes[x+y*side]=Math.max(bytes[x+y*side],Math.min(255,460*(1-d)))
    }
   }
 }
 const tex=new THREE.DataTexture(bytes,side,side,THREE.RedFormat)
 tex.minFilter=tex.magFilter=THREE.LinearFilter;tex.needsUpdate=true
 return tex
}

const frag = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform float uGenWater;
  uniform float uTime;
  uniform vec3 uSun;
  uniform vec3 uHorizon;
  uniform vec3 uZenith;
  uniform vec3 uShade;
  uniform vec3 uLightColor;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform sampler2D uBoulders;
  varying vec2 vFlow;
  varying vec3 vWorld;
  varying float vSlope;
  varying float vFoam;
  varying float vFade;
  varying vec4 vCurrent;
  float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float n2(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y);
  }
  float waves(vec2 p) {
    return n2(p) * 0.55 + n2(p * 2.3 + 7.1) * 0.3 + n2(p * 5.1 - 3.7) * 0.15;
  }
  vec4 mountainWater() {
    // Flow coordinates: along the stream (metres) and across it (-1..1).
    vec2 p1 = vec2(vFlow.x * 0.35 - uTime * 0.9, vFlow.y * 2.2);
    vec2 p2 = vec2(vFlow.x * 0.8 - uTime * 1.6, vFlow.y * 4.0 + 3.0);
    float e = 0.08;
    float h0 = waves(p1) + 0.5 * waves(p2);
    float hx = waves(p1 + vec2(e, 0.0)) + 0.5 * waves(p2 + vec2(e, 0.0));
    float hy = waves(p1 + vec2(0.0, e)) + 0.5 * waves(p2 + vec2(0.0, e));
    vec3 n = normalize(vec3((h0 - hx) * 2.4, 1.0, (h0 - hy) * 2.4));

    vec3 V = normalize(cameraPosition - vWorld);
    float fres = pow(1.0 - max(dot(n, V), 0.0), 4.0);
    float edge = abs(vFlow.y);
    float shallow = smoothstep(0.35, 1.0, edge);
    vec3 base = mix(uDeep, uShallow, shallow) * uShade;
    vec3 skyCol = mix(uHorizon, uZenith, 0.3);
    vec3 col = mix(base, skyCol, clamp(0.12 + fres * 0.85, 0.0, 1.0));
    vec3 R = reflect(-V, n);
    float spec = pow(max(dot(R, normalize(uSun)), 0.0), 220.0);
    col += uLightColor * spec * 3.0 * step(0.0, uSun.y);
    // Bright flecks where ripples break near rocks and banks.
    float foam = smoothstep(0.72, 0.95, h0) * smoothstep(0.6, 1.0, edge);
    col = mix(col, vec3(0.86, 0.88, 0.86) * uShade, foam * 0.35);
    float alpha = mix(0.92, 0.35, smoothstep(0.55, 1.0, edge));

    // White water: rapids where the bed steepens, a falling curtain of
    // streaks over the falls, and churned foam in the plunge pool.
    float rapids = smoothstep(0.05, 0.35, vSlope);
    float falls = smoothstep(0.6, 1.2, vSlope);
    float speed = 1.0 + rapids * 2.0 + falls * 2.0;
    vec2 q = vec2(vFlow.y * mix(3.0, 14.0, falls), vFlow.x * mix(0.5, 0.12, falls) - uTime * speed * 0.6);
    float streak = n2(q * vec2(1.0, 1.0)) * 0.6 + n2(q * vec2(2.3, 2.0) + 4.0) * 0.4;
    float churn = n2(vec2(vFlow.x * 0.6 - uTime * 2.2, vFlow.y * 5.0)) * 0.5 + n2(vec2(vFlow.x * 1.7 + uTime * 1.3, vFlow.y * 9.0 + 2.0)) * 0.5;
    float white = max(rapids * smoothstep(0.42, 0.75, churn) * 0.85, falls * (0.3 + 0.7 * smoothstep(0.28, 0.72, streak)));
    white = max(white, vFoam * smoothstep(0.25, 0.7, churn + vFoam * 0.3));
    vec3 foamCol = vec3(0.92, 0.95, 0.97) * (uShade * 0.92 + 0.08);
    col = mix(col, foamCol, clamp(white, 0.0, 1.0));
    alpha = max(alpha, white * 0.95);
    // Over a falls the sheet frays at its edges: ribbons of water peel away
    // from the main curtain and the rock shows between them.
    // Stable channels at the lip break the sheet apart, with ribbons
    // brightening downstream as spray develops. The same seam remains
    // visible through camera motion, instead of a solid white rectangle.
    float channel = n2(vec2(vFlow.y * 6.0, vFlow.x * 0.018));
    float lace = smoothstep(0.14, 0.67, channel * 0.73 + 0.27 * streak);
    vec3 curtain = mix(vec3(0.052, 0.155, 0.18), vec3(0.79, 0.91, 0.96), 0.17 + 0.53 * streak + 0.30 * lace);
    col = mix(col, curtain * uShade, falls * (1.0 - vFoam * 0.8));
    alpha *= 1.0 - falls * (1.0 - lace) * 0.74;
    float fray = 0.5 + 0.29 * n2(vec2(vFlow.x * 0.06 + sign(vFlow.y) * 13.0, sign(vFlow.y))) + 0.16 * streak;
    alpha *= 1.0 - falls * smoothstep(fray, fray + 0.12, edge);
    return vec4(col, alpha);
  }

  // Travel time increases along the channel. Subtracting one clock carries
  // the ripples through changes of grade without stretching them over time.
  vec4 valleyWater() {
    float travel = vCurrent.z;
    float side = vFlow.y;
    float edge = abs(side);
    float swift = smoothstep(0.015, 0.38, vSlope);
    float t = travel - uTime;
    float drift = n2(vec2(side * 3.0, travel * 0.32));
    float eddy = n2(vec2(side * 6.0, travel * 1.1 + 0.5 * t));
    float lane = side + 0.09 * (drift - 0.5) + 0.025 * (eddy - 0.5);
    // Long silver threads braid together. The short ripples ride with them.
    vec2 flow = vec2(lane * 21.0, (t + drift) * 0.82);
    float ripple = n2(flow * vec2(2.5, 3.2) + 8.1);
    float thread = n2(flow + ripple * 0.32);
    float detail = n2(flow * vec2(4.1, 6.3) + thread * 0.6);
    float closeUp = 1.0 - smoothstep(95.0, 460.0, distance(cameraPosition, vWorld));
    float grain = n2(flow * vec2(9.6, 13.0) + ripple);
    float spray = n2(vec2(side * 96.0 + 2.0 * detail, t * 22.0 + 2.0 * eddy));
    float froth = n2(vec2(side * 32.0 + detail, t * 9.4 + eddy));
    float fine = (detail - 0.5 + 0.6 * (grain - 0.5)) * closeUp;
    vec2 tangent = normalize(vCurrent.xy);
    vec3 down = normalize(vec3(tangent.x, -vSlope, tangent.y));
    vec3 across = vec3(-tangent.y, 0.0, tangent.x);
    vec3 up = cross(across, down);
    vec3 N = normalize(up + across * ((thread - 0.5) * 0.29 + fine * 0.13)
                          + down * ((ripple - 0.5) * 0.12 + fine * 0.07));
    vec3 V = normalize(cameraPosition - vWorld);
    float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
    float shade = 0.72 + 0.28 * drift;
    vec3 bed = mix(uDeep, uShallow, smoothstep(0.46, 1.0, edge)) * uShade;
    // Bend the sample on the shallow bed with the surface normal.
    vec2 offset = refract(-V, N, 0.751).xz * (1.8 - 1.35 * edge);
    float gravel = n2((vWorld.xz + offset) * 2.9);
    float shallows = closeUp * (1.0 - fresnel) * smoothstep(0.16,0.86,edge);
    bed *= 1.0 + (gravel - 0.5) * shallows * 0.86;
    vec3 reflection = mix(uHorizon, uZenith, 0.54 + 0.28 * thread);
    vec3 col = mix(bed, reflection, 0.09 + 0.54 * fresnel) * shade;
    float gleam = pow(max(0.0, dot(reflect(-V, N), normalize(uSun))), 155.0);
    col += uLightColor * gleam * step(0.0, uSun.y) * 1.65;
    float seams = smoothstep(0.56, 0.95, thread * 0.64 + ripple * 0.36 + fine * 0.21);
    float white = seams * (0.12 + swift * 0.19 + 0.14 * edge);
    float boil = smoothstep(0.52, 0.87, ripple * 0.58 + thread * 0.42 + fine * 0.32);
    white *= mix(1.0, 0.2 + froth * 1.15, swift);
    vec2 rockUV = vWorld.xz / 2048.0 + 0.5;
    float wake = texture2D(uBoulders,rockUV-tangent*(0.0022+0.0012*ripple)).r;
    float collar = texture2D(uBoulders,rockUV).r;
    white += (0.65 * wake + 0.36 * collar) * smoothstep(0.2,0.88,froth * 0.6 + spray * 0.4) * (0.5+0.5*closeUp);
    white += boil * (swift * 0.23 + vFoam * 0.32);
    float fracture = mix(0.5, spray, closeUp);
    white += swift * smoothstep(0.48, 0.9, froth * 0.45 + ripple * 0.23 + fracture * 0.32) * 0.42;
    white *= mix(1.0, 0.18 + fracture * 1.55, swift);
    col += swift * vec3(0.04, 0.095, 0.095) * uShade * (0.6 + fine * 0.5);
    col = mix(col, vec3(0.81, 0.91, 0.93) * uShade, min(0.94, white));
    return vec4(col, mix(0.95, 0.24, smoothstep(0.68, 1.0, edge)) * (1.0 - 0.28 * shallows * (1.0-clamp(white,0.0,1.0))));
  }

  void main() {
    // Keep the falling curtain at the steep ledge midway down the east run.
    float k = smoothstep(0.0, 0.7, vCurrent.w) * (1.0 - smoothstep(0.63, 0.96, vSlope));
    vec4 water;
    if (k <= 0.0) water = mountainWater();
    else if (k >= 1.0) water = valleyWater();
    else water = mix(mountainWater(), valleyWater(), k);
    vec3 col = water.rgb;
    float alpha = water.a * vFade;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha * uGenWater);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

// Subdivide the bank-to-bank strips where the valley grade changes.
// Monotone cubic interpolation rounds each break in grade, with zero
// tangent where a run meets a pool. No overshoot above either endpoint.
function smoothRun(values: number[], i: number, t: number) {
  const a = values[i], b = values[i + 1];
  const d = b - a;
  const tangent = (adjacent: number) => adjacent * d > 0 ? 2 * adjacent * d / (adjacent + d) : 0;
  const start = tangent(a - values[i - 1]);
  const end = tangent(values[i + 2] - b);
  return a + t * (start + t * (3 * d - 2 * start - end + t * (start + end - 2 * d)));
}

export function riverGeometry(r: River) {
  const n = r.path.length;
  const pos: number[] = [];
  const uv: number[] = [];
  const along: number[] = [];
  const current: number[] = [];
  const slope: number[] = [];
  const foam: number[] = [];
  const fade: number[] = [];
  const idx: number[] = [];
  const L = r.levels;
  const slopeAt = (i: number) =>
    (L[Math.max(0, i - 1)] - L[Math.min(n - 1, i + 1)]) / Math.max(1, r.path[Math.max(0, i - 1)].distanceTo(r.path[Math.min(n - 1, i + 1)]));
  // Foam churns in the pools below every drop.
  const poolSources: number[] = [];
  for (let i = 1; i < n - 1; i++) if (slopeAt(i) > 0.6 && slopeAt(i + 1) <= 0.6) poolSources.push(i);
  const times = [0];
  for (let i = 1; i < n; i++) {
    const run = r.path[i].distanceTo(r.path[i - 1]);
    const drop = L[i - 1] - L[i];
    const speed = 3.6 + 6.8 * THREE.MathUtils.smoothstep(drop / run, 0, 0.42);
    times.push(times[i - 1] + Math.hypot(run, drop) / speed);
  }
  const x = r.path.map((p) => p.x);
  const z = r.path.map((p) => p.y);
  const grades = r.path.map((_, i) => slopeAt(i));
  const pools = r.path.map((_, i) => {
    let pool = 0;
    for (const src of poolSources) if (i >= src) pool = Math.max(pool, Math.exp(-(i - src) / 2.5));
    return pool;
  });
  const tangent = r.path.map((_, i) =>
    r.path[Math.min(n - 1, i + 1)].clone().sub(r.path[Math.max(0, i - 1)]).normalize(),
  );

  function row(i: number, t: number) {
    const at = (v: number[]) => t ? smoothRun(v, i, t) : v[i];
    const px = at(x), pz = at(z);
    const tan = t ? tangent[i].clone().lerp(tangent[i + 1], t).normalize() : tangent[i];
    const side = new THREE.Vector2(-tan.y, tan.x);
    const sl = at(grades);
    // Over the falls the sheet spreads and stands proud of the rock so the
    // channel walls never slice it.
    const steep = Math.min(1, Math.max(0, (sl - 0.3) / 0.6));
    const w = (at(r.widths) + 1.2) * (1 + steep * 0.35);
    const ld = lakeDistance(px, pz);
    const f = Math.min(1, Math.max(0, (ld - 0.82) / 0.24));
    // Sink the ribbon under the lake surface as it fades into it.
    const y = at(L) + steep * 1.6 - (1 - f) * 0.3;
    for (const s of [-1, 1]) {
      pos.push(px + side.x * w * s, y, pz + side.y * w * s);
      uv.push((i + t) / (n - 1), s);
      along.push(at(r.station));
      current.push(tan.x, tan.y, at(times), at(r.valley));
      slope.push(sl);
      foam.push(at(pools));
      fade.push(f);
    }
  }
  for (let i = 0; i < n; i++) {
    row(i, 0);
    if (r.valley[i] && r.valley[i + 1]) {
      for (let j = 1; j < 5; j++) row(i, j / 5);
    }
  }
  for (let a = 0; a < fade.length - 2; a += 2) {
    if (fade[a] === 0 && fade[a + 2] === 0) continue;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("aAlong", new THREE.Float32BufferAttribute(along, 1));
  g.setAttribute("aCurrent", new THREE.Float32BufferAttribute(current, 4));
  g.setAttribute("aSlope", new THREE.Float32BufferAttribute(slope, 1));
  g.setAttribute("aFoam", new THREE.Float32BufferAttribute(foam, 1));
  g.setAttribute("aFade", new THREE.Float32BufferAttribute(fade, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** The lake: open water with wind ripples, shallow and clear toward the shore. */
const lakeVert = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  varying vec3 vWorld;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const lakeFrag = /* glsl */ `
  #include <common>
  #include <fog_pars_fragment>
  uniform float uGenWater;
  uniform float uTime;
  uniform vec3 uSun;
  uniform vec3 uHorizon;
  uniform vec3 uZenith;
  uniform vec3 uShade;
  uniform vec3 uLightColor;
  uniform vec3 uCenter;
  uniform float uRadius;
  varying vec3 vWorld;
  float h21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float n2(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y);
  }
  float waves(vec2 p) { return n2(p) * 0.55 + n2(p * 2.3 + 7.1) * 0.3 + n2(p * 5.1 - 3.7) * 0.15; }
  void main() {
    vec2 q = vWorld.xz * 0.11;
    vec2 p1 = q + vec2(uTime * 0.16, uTime * 0.05);
    vec2 p2 = q * 2.1 + vec2(-uTime * 0.11, uTime * 0.13) + 5.0;
    float e = 0.06;
    float h0 = waves(p1) + 0.5 * waves(p2);
    float hx = waves(p1 + vec2(e, 0.0)) + 0.5 * waves(p2 + vec2(e, 0.0));
    float hy = waves(p1 + vec2(0.0, e)) + 0.5 * waves(p2 + vec2(0.0, e));
    vec3 n = normalize(vec3((h0 - hx) * 1.2, 1.0, (h0 - hy) * 1.2));
    vec3 V = normalize(cameraPosition - vWorld);
    float fres = pow(1.0 - max(dot(n, V), 0.0), 4.0);
    float shore = smoothstep(0.55, 1.0, length(vWorld.xz - uCenter.xz) / uRadius);
    vec3 deep = vec3(0.07, 0.12, 0.11) * uShade;
    vec3 shallow = vec3(0.24, 0.27, 0.2) * uShade;
    vec3 base = mix(deep, shallow, shore * 0.7);
    vec3 skyCol = mix(uHorizon, uZenith, 0.35);
    vec3 col = mix(base, skyCol, clamp(0.1 + fres * 0.9, 0.0, 1.0));
    vec3 R = reflect(-V, n);
    col += uLightColor * pow(max(dot(R, normalize(uSun)), 0.0), 260.0) * 3.2 * step(0.0, uSun.y);
    gl_FragColor = vec4(col, mix(0.94, 0.7, shore) * uGenWater);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

function Lake() {
  const { geometry, material } = useMemo(() => {
    // A disc a little larger than the farthest shore; the rising banks hide
    // the rest, so the shoreline is wherever the land meets the water.
    let maxR = 0;
    for (let a = 0; a < Math.PI * 2; a += 0.05) maxR = Math.max(maxR, lakeRadiusAt(a));
    const g = new THREE.CircleGeometry(maxR * 1.12, 96);
    g.rotateX(-Math.PI / 2);
    g.translate(LAKE.x, LAKE.level + 0.02, LAKE.z);
    const m = new THREE.ShaderMaterial({
      vertexShader: lakeVert,
      fragmentShader: lakeFrag,
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        uTime: floraGlobals.uTime,
        uSun: skyUniforms.uLightDir,
        uHorizon: skyUniforms.uHorizon,
        uZenith: skyUniforms.uZenith,
        uShade: skyUniforms.uShade,
        uLightColor: skyUniforms.uLightColor,
        uCenter: { value: new THREE.Vector3(LAKE.x, LAKE.level, LAKE.z) },
        uGenWater: genesisUniforms.uGenWater,
        uRadius: { value: maxR },
      },
      transparent: true,
      depthWrite: false,
      fog: true,
    });
    return { geometry: g, material: m };
  }, []);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  return <mesh geometry={geometry} material={material} renderOrder={1} raycast={() => undefined} />;
}

export function Stream() {
  const lite=useTerritoryStore(s=>s.isTouch);
  const rocks=useMemo(()=>footprints(lite),[lite]);
  useEffect(()=>()=>rocks.dispose(),[rocks]);
  const geometries = useMemo(() => RIVERS.map(riverGeometry), []);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        uniforms: {
          ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
          uTime: floraGlobals.uTime,
          uSun: skyUniforms.uLightDir,
          uHorizon: skyUniforms.uHorizon,
          uZenith: skyUniforms.uZenith,
          uShade: skyUniforms.uShade,
          uLightColor: skyUniforms.uLightColor,
          uBoulders: {value:rocks},
          uDeep: { value: new THREE.Color("#1b3939") },
          uGenWater: genesisUniforms.uGenWater,
          uShallow: { value: new THREE.Color("#5b5a44") },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: true,
      }),
    [rocks],
  );
  useEffect(() => () => geometries.forEach((g) => g.dispose()), [geometries]);
  useEffect(() => () => material.dispose(), [material]);
  return (
    <>
      {geometries.map((g, i) => (
        <mesh key={RIVERS[i].id} geometry={g} material={material} renderOrder={1} raycast={() => undefined} />
      ))}
      <Lake />
    </>
  );
}
