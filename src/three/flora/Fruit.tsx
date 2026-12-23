"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { OpportunityMaturity } from "@/domain/types";
import { maturityRank } from "@/domain/opportunity";
import type { AccountTreeModel } from "./accountTrees";
import { floraDebug, floraGlobals } from "./floraMaterials";
import { STEM, fruitCount, fruitRadius } from "./fruitSize";

/**
 * Opportunity fruit. Size follows deal value, colour and inner glow follow
 * maturity: a pale green bud in discovery, amber when qualified, a deep warm
 * red that softly glows when commercial. The glow keeps pipeline legible from
 * the territory overview without flashing or particles.
 */

export interface FruitSpec {
  opportunityId: string;
  maturity: OpportunityMaturity;
  value: number;
}

const COLOR: Record<OpportunityMaturity, THREE.Color> = {
  seed: new THREE.Color("#93a35e"),
  bud: new THREE.Color("#c2c063"),
  young: new THREE.Color("#e2a843"),
  growing: new THREE.Color("#e57a3a"),
  ripe: new THREE.Color("#cf3f2c"),
};
const GLOW: Record<OpportunityMaturity, number> = { seed: 0, bud: 0.06, young: 0.14, growing: 0.24, ripe: 0.4 };

// Apple-shaped: broad shoulders round a hollow where the stem goes in, five
// faint lobes toward the base.
const skin = new THREE.SphereGeometry(1, 48, 36);
{
  const p = skin.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const out = Math.hypot(x, z);
    const k = 1 + (y < 0 ? 0.1 * y : 0.05 * y) + 0.022 * Math.cos(5 * Math.atan2(z, x)) * Math.max(0, 0.2 - y);
    const hollow = y > 0 ? 0.34 * Math.exp(-((out / 0.27) ** 2)) : -0.16 * Math.exp(-((out / 0.2) ** 2));
    p.setXYZ(i, x * k, y * 1.02 - hollow, z * k);
  }
  skin.computeVertexNormals();
}
/** How far below a fruit's top the stem meets it, as a share of its radius. */
const HOLLOW = 0.3;

const stem = new THREE.CylinderGeometry(0.15, 0.085, 1, 7);
stem.translate(0, -0.5, 0);

/** Three leaves where the stem leaves the twig: folded along the midrib, drooping to the tip. */
const sprig = (() => {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const LONG = 10;
  const WIDE = 4;
  const at = new THREE.Vector3();
  [0.5, 2.5, 4.4].forEach((turn, leaf) => {
    const length = [3.5, 3, 2.6][leaf];
    const first = pos.length / 3;
    for (let i = 0; i <= LONG; i++) {
      const t = i / LONG;
      const half = length * 0.27 * Math.sin(Math.PI * Math.min(1, t ** 0.8)) ** 0.8;
      for (let j = 0; j <= WIDE; j++) {
        const side = (j / WIDE) * 2 - 1;
        at.set(side * half, 0.3 * t - 1.05 * t * t * (0.8 + 0.2 * leaf) + Math.abs(side) * half * 0.35 + 0.05 * Math.sin(t * 17 + leaf) * Math.abs(side), 0.25 + t * length);
        at.applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn);
        pos.push(at.x, at.y - 0.25 * leaf, at.z);
        uv.push(side, t);
        if (i < LONG && j < WIDE) {
          const v = first + i * (WIDE + 1) + j;
          index.push(v, v + WIDE + 1, v + 1, v + 1, v + WIDE + 1, v + WIDE + 2);
        }
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
})();

const NOISE = /* glsl */ `
float fruitHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fruitNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fruitHash(i), fruitHash(i + vec3(1,0,0)), f.x), mix(fruitHash(i + vec3(0,1,0)), fruitHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(fruitHash(i + vec3(0,0,1)), fruitHash(i + vec3(1,0,1)), f.x), mix(fruitHash(i + vec3(0,1,1)), fruitHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;

/** A lit leaf that glows when the sun is behind it, in the tree's own colour. */
function createSprigMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.55, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  m.defines = { USE_UV: "" };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uSunView: floraGlobals.uSunView, uSunColor: floraGlobals.uSunColor });
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uSunView;\nuniform vec3 uSunColor;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
         float rib = abs(vUv.x);
         float vein = smoothstep(0.35, 0.0, abs(fract(vUv.y * 9.0 - rib * 1.1) - 0.5)) * 0.16 * (1.0 - rib);
         diffuseColor.rgb *= 0.86 + vein + 0.5 * smoothstep(0.09, 0.0, rib);`,
      )
      .replace(
        "#include <opaque_fragment>",
        `outgoingLight += diffuseColor.rgb * uSunColor * vec3(1.3, 1.25, 0.8) * (0.08 + 0.8 * pow(saturate(0.45 - 0.55 * dot(normalize(vViewPosition), uSunView)), 3.0));
         #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => "territory-fruit-sprig-v1";
  return m;
}

/** A leaf's colour on a tree of this health, from the same ramp as its crown. */
function leafColor(vitality: number, out: THREE.Color) {
  const ramp = floraGlobals.uPal.value;
  const x = THREE.MathUtils.clamp(vitality, 0, 1) * (ramp.length - 1);
  const i = Math.min(ramp.length - 2, Math.floor(x));
  return out.copy(ramp[i]).lerp(ramp[i + 1], x - i);
}

/** Seconds since the first fruit mounted: fruit present at load does not flash. */
let firstFruitAt = 0;
function sceneAge() {
  const now = performance.now();
  if (!firstFruitAt) firstFruitAt = now;
  return (now - firstFruitAt) / 1000;
}

const DOWN = new THREE.Vector3(0, -1, 0);
const STALK = new THREE.Vector3();

/** Pseudo-random but stable offsets for the fruit in a cluster. */
const CLUSTER = [
  [0, 0, 0],
  [1.55, 0.75, 0.3],
  [-1.3, 0.95, 0.75],
  [0.25, 1, -1.55],
] as const;

function OneFruit({
  spec,
  hang,
  vitality,
  selected,
  onSelect,
}: {
  spec: FruitSpec;
  hang: THREE.Vector3;
  vitality: number;
  selected: boolean;
  onSelect?: (id: string) => void;
}) {
  const group = useRef<THREE.Group>(null);
  const fruitRefs = useRef<(THREE.Mesh | null)[]>([]);
  const material = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({
      color: COLOR[spec.maturity].clone(),
      roughness: 0.5,
      clearcoat: 0.3,
      clearcoatRoughness: 0.32,
      emissive: COLOR[spec.maturity].clone(),
      emissiveIntensity: 0,
    });
    // Organic skin: a paler shoulder by the stem, a deeper blush underneath,
    // and faint vertical streaks.
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vObj;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvObj = position;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vObj;\n${NOISE}`)
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
           // A warm rim keeps ripening fruit legible from the territory overview.
           float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.5);
           totalEmissiveRadiance += emissive * rim * 2.2;
           // Up close the light on its skin says enough.
           totalEmissiveRadiance *= mix(0.1, 1.0, smoothstep(45.0, 190.0, length(vViewPosition)));`,
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
           float yy = clamp(vObj.y * 0.5 + 0.5, 0.0, 1.0);
           float round = atan(vObj.z, vObj.x);
           float out2 = dot(vObj.xz, vObj.xz);
           // Streaks run from stem to base, broken up as they go.
           float streak = fruitNoise(vec3(cos(round) * 9.0, vObj.y * 1.6, sin(round) * 9.0)) * 0.6 + fruitNoise(vec3(cos(round) * 26.0, vObj.y * 3.0, sin(round) * 26.0)) * 0.4;
           float cheek = fruitNoise(vObj * 1.7 + 3.0);
           diffuseColor.rgb *= mix(0.8, 1.1, smoothstep(0.1, 0.95, yy)) * (0.68 + 0.6 * streak);
           diffuseColor.rgb *= mix(vec3(1.0), diffuseColor.rgb / max(0.001, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))), 0.45);
           // The ground colour shows through on one side and round the stem.
           vec3 pale = mix(diffuseColor.rgb, vec3(0.72, 0.6, 0.15), 0.75);
           diffuseColor.rgb = mix(diffuseColor.rgb, pale, 0.8 * smoothstep(0.45, 0.78, cheek + 0.5 * (streak - 0.5)));
           diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.27, 0.09), 0.75 * smoothstep(0.16, 0.0, out2) * step(0.0, vObj.y));
           // Pores.
           vec3 cell = vObj * 13.0;
           vec3 id = floor(cell);
           vec3 jit = vec3(fruitHash(id), fruitHash(id + 7.0), fruitHash(id + 13.0)) * 0.5 + 0.25;
           float pore = smoothstep(0.17, 0.07, length(fract(cell) - jit)) * (1.0 - smoothstep(0.02, 0.09, fwidth(cell.y) * 0.25));
           diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.72, 0.42), pore * 0.45);`,
        );
    };
    m.customProgramCacheKey = () => "territory-fruit-v4";
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const sprigMaterial = useMemo(createSprigMaterial, []);
  useEffect(
    () => () => {
      material.dispose();
      sprigMaterial.dispose();
    },
    [material, sprigMaterial],
  );
  useEffect(() => void leafColor(vitality, sprigMaterial.color), [vitality, sprigMaterial]);

  const count = fruitCount(spec.value);
  const radius = fruitRadius(spec.value, spec.maturity);
  const stemLen = STEM;
  // The cluster's size is a lightly under-damped spring: fruit swells a touch
  // past its size and settles, both when it first sets and each time the deal
  // matures. Each fruit of a cluster also has its own 0-1 "set" so a second
  // or third fruit grows in rather than appearing at full size.
  const scaleRef = useRef(0);
  const velRef = useRef(0);
  const setRef = useRef<number[]>([]);
  const stemRefs = useRef<(THREE.Mesh | null)[]>([]);
  const sprigRef = useRef<THREE.Mesh>(null);
  const phase = useMemo(() => (hang.x * 13.1 + hang.z * 7.3) % 10, [hang]);

  // Ripening flash: a brief warm bloom when the deal moves up a stage, or
  // when fruit sets on a tree after the territory has loaded.
  const flashRef = useRef(0);
  const lastMaturity = useRef(spec.maturity);
  useEffect(() => {
    if (sceneAge() > 4) flashRef.current = 1;
  }, []);
  useEffect(() => {
    if (spec.maturity === lastMaturity.current) return;
    if (maturityRank(spec.maturity) > maturityRank(lastMaturity.current)) flashRef.current = 1;
    lastMaturity.current = spec.maturity;
  }, [spec.maturity]);

  useFrame((_, rawDt) => {
    const settle = floraDebug.settle;
    const dt = settle ? 10 : Math.min(rawDt, 0.1);
    const k = 1 - Math.exp(-dt * 1.8);
    if (settle) {
      scaleRef.current = radius;
      velRef.current = 0;
    } else {
      // Two sub-steps keep the spring stable through a slow frame.
      const h = dt / 2;
      for (let i = 0; i < 2; i++) {
        velRef.current += ((radius - scaleRef.current) * 26 - velRef.current * 6.2) * h;
        scaleRef.current += velRef.current * h;
      }
    }
    material.color.lerp(COLOR[spec.maturity], k);
    material.emissive.lerp(COLOR[spec.maturity], k);
    const targetGlow = GLOW[spec.maturity] * (selected ? 1.5 : 1);
    material.emissiveIntensity += (targetGlow - material.emissiveIntensity) * k;
    if (flashRef.current > 0) {
      flashRef.current = settle ? 0 : Math.max(0, flashRef.current - dt * 0.9);
      const f = flashRef.current;
      // Rises fast, falls slowly.
      material.emissiveIntensity = Math.max(material.emissiveIntensity, targetGlow + 0.9 * f * f * (3 - 2 * f));
    }
    const r = Math.max(0.001, scaleRef.current);
    const grownStem = Math.min(1, (r / radius) * 1.6);
    sprigRef.current?.scale.setScalar(Math.max(0.001, grownStem));
    fruitRefs.current.forEach((m, i) => {
      if (!m) return;
      const o = CLUSTER[i];
      const shrink = i === 0 ? 1 : 0.86 - i * 0.05;
      // Later fruit wait for the ones before them.
      const before = i === 0 ? 1 : (setRef.current[i - 1] ?? 0);
      const set = settle ? 1 : (setRef.current[i] ?? 0) + (1 - (setRef.current[i] ?? 0)) * (1 - Math.exp(-dt * 3.2)) * (before > 0.6 ? 1 : 0);
      setRef.current[i] = set;
      const grown = set * set * (3 - 2 * set);
      m.scale.setScalar(Math.max(0.001, r * shrink * grown));
      m.position.set(o[0] * r * 1.05 * grown, -stemLen * grownStem - r + o[1] * r * grown, o[2] * r * 1.05 * grown);
      // Each hangs from the twig by a stem of its own, into the hollow at its top.
      const stalk = stemRefs.current[i];
      if (stalk) {
        const top = STALK.copy(m.position);
        top.y += r * shrink * grown * (1.02 - HOLLOW);
        stalk.scale.set(1, Math.max(0.001, top.length()), 1);
        stalk.quaternion.setFromUnitVectors(DOWN, top.normalize());
      }
    });
    if (group.current) {
      // The cluster hangs and swings gently with the wind.
      const t = floraGlobals.uTime.value;
      group.current.rotation.z = Math.sin(t * 1.3 + phase) * 0.06;
      group.current.rotation.x = Math.cos(t * 1.1 + phase) * 0.05;
    }
  });

  const handlers = onSelect
    ? {
        onClick: (e: { stopPropagation: () => void }) => {
          e.stopPropagation();
          onSelect(spec.opportunityId);
        },
        onPointerOver: (e: { stopPropagation: () => void }) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
        },
        onPointerOut: () => {
          document.body.style.cursor = "";
        },
      }
    : {};

  return (
    <group ref={group} position={hang}>
      <mesh ref={sprigRef} geometry={sprig} material={sprigMaterial} castShadow />
      {Array.from({ length: count }, (_, i) => (
        <mesh
          key={`stem${i}`}
          ref={(m) => {
            stemRefs.current[i] = m;
          }}
          geometry={stem}
        >
          <meshStandardMaterial color="#5b5030" roughness={0.85} />
        </mesh>
      ))}
      {Array.from({ length: count }, (_, i) => (
        <mesh
          key={i}
          ref={(m) => {
            fruitRefs.current[i] = m;
          }}
          geometry={skin}
          material={material}
          castShadow
          {...handlers}
        />
      ))}
    </group>
  );
}

export function FruitCluster({
  model,
  fruit,
  vitality,
  selectedId,
  onSelect,
}: {
  model: AccountTreeModel;
  fruit: FruitSpec[];
  /** The tree's health, 0-1: the leaves by the fruit match its crown. */
  vitality: number;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}) {
  return (
    <group>
      {fruit.map((spec) => (
        <OneFruit
          key={spec.opportunityId}
          spec={spec}
          hang={model.fruitHang[spec.opportunityId] ?? model.shape.crownCenter}
          vitality={vitality}
          selected={selectedId === spec.opportunityId}
          onSelect={onSelect}
        />
      ))}
    </group>
  );
}
