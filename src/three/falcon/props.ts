import * as THREE from "three";
import { createRng } from "@/lib/random";
import { fbm, noise2 } from "../layout";
import type { Prey } from "@/store/useFalconStore";
import { getRockTextures } from "../world/rockTexture";
import { cone, creatureMaterial, ellipsoid, limb, merge } from "../wildlife/creatureParts";

/** What the messenger carries and catches, and the stone of its cave. */

/** A heavy ivory envelope, sealed in wax. Faces +Z. */
export function letterMesh(): THREE.Group {
  const g = new THREE.Group();
  const w = 0.44;
  const h = 0.29;
  const paper = new THREE.MeshStandardMaterial({ color: "#f5efe1", roughness: 0.86, envMapIntensity: 0.8 });
  const fold = new THREE.MeshStandardMaterial({ color: "#e9e0cc", roughness: 0.86, envMapIntensity: 0.8 });
  const wax = new THREE.MeshPhysicalMaterial({ color: "#8d2f25", roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.3 });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.014), paper));
  const flap = new THREE.Shape();
  flap.moveTo(-w / 2, h / 2);
  flap.lineTo(w / 2, h / 2);
  flap.lineTo(0.02, -0.015);
  flap.quadraticCurveTo(0, -0.03, -0.02, -0.015);
  flap.closePath();
  const f = new THREE.Mesh(new THREE.ExtrudeGeometry(flap, { depth: 0.004, bevelEnabled: false }), fold);
  f.position.z = 0.0075;
  g.add(f);
  const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.012, 28), wax);
  seal.rotation.x = Math.PI / 2;
  seal.position.set(0, -0.012, 0.016);
  g.add(seal);
  g.traverse((o) => {
    o.frustumCulled = false;
    o.raycast = () => undefined;
  });
  g.scale.setScalar(0.001);
  return g;
}

/** The mountains' own stone, for rocks built by hand. `scale` is how many metres one tile covers. */
export function stoneMaterial(): THREE.MeshStandardMaterial {
  const { color, normal } = getRockTextures();
  return new THREE.MeshStandardMaterial({ color: "#8f8b84", map: color, normalMap: normal, normalScale: new THREE.Vector2(1.1, 1.1), vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.6, side: THREE.DoubleSide });
}

/** Lay the stone texture on a shape from whichever side each face looks. */
export function boxUv(g: THREE.BufferGeometry, scale: number) {
  g.computeVertexNormals();
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    const [a, b] = ay > ax && ay > az ? [p.getX(i), p.getZ(i)] : ax > az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = a / scale;
    uv[i * 2 + 1] = b / scale;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return g;
}

/** A lump of rock: a sphere broken up by noise, flattened on top where something stands. */
export function boulder(size: [number, number, number], seed: number, opts: { rough?: number; flat?: number; detail?: number } = {}) {
  const { rough = 0.34, flat = Infinity, detail = 48 } = opts;
  const g = new THREE.SphereGeometry(1, detail, Math.round(detail * 0.7));
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const n = fbm(x * 1.7 + y * 1.1 + seed, z * 1.7 - y * 0.9 + seed * 0.7, 4) - 0.48;
    const ledge = Math.abs(((y * 3.1 + noise2(x * 2 + seed, z * 2) * 0.8) % 1) - 0.5) * 0.12;
    const k = 1 + n * rough * 2 + ledge;
    const top = Math.min(y * k * size[1], flat + noise2(x * 4 + seed, z * 4) * 0.12 * size[1]);
    p.setXYZ(i, x * k * size[0], top, z * k * size[2]);
    const shade = 0.62 + 0.3 * THREE.MathUtils.smoothstep(y, -0.6, 0.6) + n * 0.4;
    col.set([shade, shade * 0.985, shade * 0.95], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

const PREY: Partial<Record<Prey, { geometry: () => THREE.BufferGeometry; length: [number, number] }>> = {
  fish: {
    geometry: () =>
      merge([
        ellipsoid([0.1, 0.15, 0.4], [0, 0, 0], "#5d7580", { under: "#d9d2c6" }),
        cone(0.12, 0.22, [0, 0, -0.46], "#4f6670", [-Math.PI / 2, 0, 0], 4),
      ]),
    length: [1.2, 3.4],
  },
  rabbit: {
    geometry: () =>
      merge([
        ellipsoid([0.15, 0.16, 0.34], [0, 0, 0], "#8a7a64", { under: "#cbbfa8" }),
        ellipsoid([0.1, 0.1, 0.12], [0, -0.06, 0.36], "#8a7a64"),
        ellipsoid([0.03, 0.14, 0.02], [0.04, 0.08, 0.34], "#8a7a64"),
        ellipsoid([0.03, 0.14, 0.02], [-0.04, 0.08, 0.34], "#8a7a64"),
      ]),
    length: [1, 1.6],
  },
  raptor: {
    geometry: () =>
      merge([
        ellipsoid([0.1, 0.12, 0.22], [0, 0, 0], "#6b5236", { under: "#c8b088" }),
        cone(0.07, 0.5, [0, 0.02, -0.4], "#6b5236", [-Math.PI / 2, 0, 0], 6),
        limb(new THREE.Vector3(0, 0.03, 0.16), new THREE.Vector3(0, 0.1, 0.34), 0.05, 0.035, "#6b5236"),
        ellipsoid([0.04, 0.045, 0.1], [0, 0.11, 0.4], "#5a442c"),
        limb(new THREE.Vector3(0.07, -0.05, 0), new THREE.Vector3(0.1, -0.3, 0.06), 0.035, 0.015, "#5a442c"),
        limb(new THREE.Vector3(-0.07, -0.05, 0), new THREE.Vector3(-0.1, -0.28, -0.08), 0.035, 0.015, "#5a442c"),
      ]),
    length: [2, 5],
  },
};

const preyGeometry: Partial<Record<Prey, THREE.BufferGeometry>> = {};

/** What it has caught, sized for an animal that is `world` times its model's size. */
export function preyMesh(prey: Prey, world: number): THREE.Object3D | null {
  const kind = PREY[prey];
  if (!kind) return null;
  const g = (preyGeometry[prey] ??= kind.geometry());
  const m = new THREE.Mesh(g, creatureMaterial());
  const big = world > 2;
  // The Quetzalcoatlus holds things in a bill two and a half times the size of the falcon's feet.
  m.userData.size = kind.length[big ? 1 : 0] / (world * (big ? 2.5 : 1));
  m.scale.setScalar(m.userData.size);
  m.position.set(0, big ? 0.1 : -0.12, 0);
  m.rotation.set(0, big ? Math.PI / 2 : 0, 0.2);
  m.frustumCulled = false;
  m.raycast = () => undefined;
  return m;
}

/** The ring a fish leaves behind. */
export function splashMesh(): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.78, 1, 40), new THREE.MeshBasicMaterial({ color: "#eef6f8", transparent: true, opacity: 0, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.visible = false;
  m.raycast = () => undefined;
  return m;
}
