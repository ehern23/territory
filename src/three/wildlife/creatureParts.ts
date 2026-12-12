import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { floraGlobals } from "../flora/floraMaterials";
import { skyUniforms } from "../sky/skyState";

/**
 * Small modelling kit for creatures: ellipsoids, tapered limbs and cones with
 * baked vertex colour, merged into one geometry per moving part. Creatures
 * are seen at a distance, so the work goes into silhouette and proportion.
 */

export interface Part {
  geometry: THREE.BufferGeometry;
}

function colorize(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, shadeAxis?: { y0: number; y1: number; under: THREE.ColorRepresentation }) {
  const c = new THREE.Color(color);
  const u = shadeAxis ? new THREE.Color(shadeAxis.under) : c;
  const p = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    tmp.copy(c);
    if (shadeAxis) {
      const t = THREE.MathUtils.smoothstep(p.getY(i), shadeAxis.y0, shadeAxis.y1);
      tmp.copy(u).lerp(c, t);
    }
    col[i * 3] = tmp.r;
    col[i * 3 + 1] = tmp.g;
    col[i * 3 + 2] = tmp.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

function clean(g: THREE.BufferGeometry) {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute("uv");
  return out;
}

export function ellipsoid(
  radii: [number, number, number],
  at: [number, number, number],
  color: THREE.ColorRepresentation,
  opts: { rot?: [number, number, number]; under?: THREE.ColorRepresentation; detail?: [number, number] } = {},
) {
  const [ws, hs] = opts.detail ?? [12, 9];
  const g = new THREE.SphereGeometry(1, ws, hs);
  g.scale(radii[0], radii[1], radii[2]);
  if (opts.under) colorize(g, color, { y0: -radii[1] * 0.6, y1: radii[1] * 0.3, under: opts.under });
  else colorize(g, color);
  if (opts.rot) g.rotateX(opts.rot[0]).rotateY(opts.rot[1]).rotateZ(opts.rot[2]);
  g.translate(...at);
  return clean(g);
}

/** Tapered limb from a to b. */
export function limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, color: THREE.ColorRepresentation, sides = 7) {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r1, r0, len, sides, 1, false);
  colorize(g, color);
  g.translate(0, len / 2, 0);
  const dir = b.clone().sub(a).normalize();
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
  g.translate(a.x, a.y, a.z);
  return clean(g);
}

export function cone(r: number, h: number, at: [number, number, number], color: THREE.ColorRepresentation, rot: [number, number, number] = [0, 0, 0], sides = 6) {
  const g = new THREE.ConeGeometry(r, h, sides);
  colorize(g, color);
  g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]);
  g.translate(...at);
  return clean(g);
}

/** Mark a part as glowing (0-1). Glow shows faintly by day and strongly at night. */
export function glow<T extends THREE.BufferGeometry>(g: T, amount: number): T {
  const p = g.attributes.position as THREE.BufferAttribute;
  g.setAttribute("aGlow", new THREE.BufferAttribute(new Float32Array(p.count).fill(amount), 1));
  return g;
}

export function merge(parts: THREE.BufferGeometry[]) {
  // Parts must share attributes: if any glows, the rest get a zero glow.
  if (parts.some((p) => p.attributes.aGlow)) for (const p of parts) if (!p.attributes.aGlow) glow(p, 0);
  const g = mergeGeometries(parts, false);
  // Parts carry their own smooth normals; recomputing on the merged,
  // non-indexed mesh would facet every curve.
  if (!g.attributes.normal) g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

let sharedMaterial: THREE.MeshStandardMaterial | null = null;

/** One fur/feather material for all creatures: vertex colour, soft and matte. */
export function creatureMaterial() {
  if (sharedMaterial) return sharedMaterial;
  sharedMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0,
    envMapIntensity: 0.6,
  });
  // Short guard hairs follow the moving surface. Filter the grain away in the distance.
  sharedMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vCoat;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvCoat = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vCoat;").replace(
      "#include <color_fragment>",
      `#include <color_fragment>
       vec3 p = vCoat * vec3(88.,135.,39.);
       float fine = 1.0-smoothstep(0.45,2.0,length(fwidth(p)));
       vec3 cell = fract(floor(p) * vec3(.1031,.11369,.13787));
       cell += dot(cell,cell.yzx+19.19);
       float hair = fract((cell.x+cell.y)*cell.z);
       diffuseColor.rgb *= 1.0 + fine * .34 * (hair-.5);`
    ).replace(
      "#include <opaque_fragment>",
      `{
         float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);
         outgoingLight += diffuseColor.rgb * rim * 0.14;
       }
       #include <opaque_fragment>`,
    );
  };
  sharedMaterial.customProgramCacheKey = () => "territory-creature-v1";
  return sharedMaterial;
}

let sharedGlowMaterial: THREE.MeshStandardMaterial | null = null;

/**
 * The creature material with light of its own: parts marked with `glow()`
 * shine in their own colour, softly by day and brightly at night, with a slow
 * shimmer so a herd never pulses in step.
 */
export function glowCreatureMaterial() {
  if (sharedGlowMaterial) return sharedGlowMaterial;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, envMapIntensity: 0.7 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = skyUniforms.uNight;
    shader.uniforms.uTime = floraGlobals.uTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aGlow;\nvarying float vGlow;\nvarying vec3 vGlowPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = aGlow;\nvGlowPos = (modelMatrix * vec4(position, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uNight;\nuniform float uTime;\nvarying float vGlow;\nvarying vec3 vGlowPos;")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
         float shimmer = 0.75 + 0.25 * sin(uTime * 1.7 + dot(vGlowPos, vec3(0.11, 0.07, 0.13)));
         totalEmissiveRadiance += diffuseColor.rgb * vGlow * (0.35 + 2.6 * uNight) * shimmer;`,
      )
      .replace(
        "#include <opaque_fragment>",
        `{
           float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);
           outgoingLight += diffuseColor.rgb * rim * 0.3;
         }
         #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => "territory-creature-glow-v1";
  sharedGlowMaterial = m;
  return m;
}
