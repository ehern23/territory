"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useRoundStore } from "@/store/useRoundStore";
import { LAKE, terrainHeight } from "../layout";
import { floraGlobals } from "../flora/floraMaterials";
import { lakeDrop, shoreline } from "./lakeLevel";
import { lakeSurface } from "../world/Stream";

/**
 * The line of light on the shore: where the lake should stand today for the
 * seller to be on pace for the quarter. Drawn on the bed at that level; once
 * the water passes it, it floats on the surface, so it can still be seen that
 * the seller is ahead of it.
 */

const HALF_WIDTH = 1.5;

export function PaceLine() {
  const active = useRoundStore((s) => s.active);
  const pace = useRoundStore((s) => s.pace);
  return active && pace > 0 ? <Line pace={pace} /> : null;
}

function Line({ pace }: { pace: number }) {
  const mesh = useRef<THREE.Mesh>(null);
  const { geometry, material, level } = useMemo(() => {
    const shore = shoreline(pace);
    const n = shore.length;
    const pos: number[] = [];
    const side: number[] = [];
    const along: number[] = [];
    const idx: number[] = [];
    const y0 = LAKE.level - lakeDrop(pace);
    shore.forEach((p, i) => {
      const out = new THREE.Vector2(p.x - LAKE.x, p.z - LAKE.z).normalize();
      for (const s of [-1, 1]) {
        const x = p.x + out.x * HALF_WIDTH * s;
        const z = p.z + out.y * HALF_WIDTH * s;
        // Lies on the ground where the ground is proud of the line.
        pos.push(x, Math.max(y0, terrainHeight(x, z)) - y0 + 0.55, z);
        side.push(s);
        along.push(i / n);
      }
      const a = i * 2;
      const b = ((i + 1) % n) * 2;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aSide", new THREE.Float32BufferAttribute(side, 1));
    g.setAttribute("aAlong", new THREE.Float32BufferAttribute(along, 1));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: floraGlobals.uTime, uShow: { value: 0 }, uFlat: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float aSide;
        attribute float aAlong;
        uniform float uFlat;
        varying float vSide;
        varying float vAlong;
        void main() {
          vSide = aSide;
          vAlong = aAlong;
          vec3 p = position;
          // Afloat, it lies level with the water rather than following the bank.
          p.y = mix(p.y, 0.25, uFlat);
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uShow;
        varying float vSide;
        varying float vAlong;
        void main() {
          float d = abs(vSide);
          float core = smoothstep(0.42, 0.0, d);
          float halo = pow(1.0 - d, 2.0) * 0.5;
          // A slow glint travels round it.
          float glint = pow(0.5 + 0.5 * cos((vAlong - uTime * 0.05) * 6.2831853), 24.0);
          vec3 col = (vec3(1.0, 0.6, 0.16) * halo * 1.5 + vec3(1.0, 0.7, 0.28) * core * 0.9) * (0.85 + glint * 1.4);
          gl_FragColor = vec4(col * uShow, 1.0);
        }
      `,
    });
    return { geometry: g, material: m, level: y0 };
  }, [pace]);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  useFrame((_, dt) => {
    if (!mesh.current) return;
    const beat = useRoundStore.getState().beat;
    // Full strength only when the story is about the quarter; a thread of light otherwise.
    const show = beat === "rise" ? 1 : 0.42;
    const u = material.uniforms;
    u.uShow.value += (show - u.uShow.value) * (1 - Math.exp(-dt * 2));
    const afloat = lakeSurface.y > level;
    mesh.current.position.y = afloat ? lakeSurface.y : level;
    u.uFlat.value += ((afloat ? 1 : 0) - u.uFlat.value) * (1 - Math.exp(-dt * 6));
  });
  return <mesh ref={mesh} geometry={geometry} material={material} position={[0, level, 0]} renderOrder={3} raycast={() => undefined} />;
}
