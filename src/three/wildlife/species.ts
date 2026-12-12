import * as THREE from "three";
import { cone, ellipsoid, glow, limb, merge } from "./creatureParts";
import { STRIDE, WALK, type Leg, type Rig, type Species, type Vec3 } from "./rig";

/**
 * The walking animals, modelled in metres from ellipsoids, tapered limbs and
 * cones (see creatureParts). They are seen from tens of metres away, so the
 * work goes into silhouette, proportion and the gait, not detail.
 *
 * Today: deer, Roosevelt elk, moose, plains bison, black bear, grey wolf.
 * Cretaceous (Hell Creek, about 66-68 million years ago): Tyrannosaurus,
 * Triceratops, Alamosaurus (a titanosaur) and a dromaeosaur in the size of
 * Dakotaraptor. Alien: a stilt-legged strider.
 */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

interface LegLook {
  color: string;
  lower?: string;
  foot?: string;
  r: [number, number, number];
  /** Extra muscle at the top of the upper segment: [radius x, radius y, radius z]. */
  thigh?: [number, number, number];
  /** Foot shape. */
  foot3?: "hoof" | "paw" | "claw" | "pad";
}

/** A leg whose foot rests on the ground: hip at upper + lower. */
function leg(x: number, z: number, upper: number, lower: number, look: LegLook, phase: number, fold: number): Leg {
  const [r0, r1, r2] = look.r;
  const up = [limb(V(0, 0, 0), V(0, -upper, 0), r0, r1, look.color)];
  if (look.thigh) up.push(ellipsoid(look.thigh, [0, -look.thigh[1] * 0.55, 0], look.color));
  const lowColor = look.lower ?? look.color;
  const low = [limb(V(0, 0, 0), V(0, -lower, 0), r1, r2, lowColor)];
  const foot = look.foot ?? "#2a2420";
  switch (look.foot3 ?? "hoof") {
    case "hoof":
      low.push(ellipsoid([r2 * 1.2, r2 * 0.9, r2 * 1.4], [0, -lower + r2 * 0.6, r2 * 0.3], foot));
      break;
    case "paw":
      low.push(ellipsoid([r2 * 1.5, r2 * 0.8, r2 * 2], [0, -lower + r2 * 0.6, r2 * 0.8], foot));
      break;
    case "claw":
      low.push(ellipsoid([r2 * 1.6, r2 * 0.7, r2 * 3.2], [0, -lower + r2 * 0.6, r2 * 1.6], foot));
      for (const s of [-1, 0, 1]) low.push(cone(r2 * 0.35, r2 * 1.4, [s * r2 * 0.9, -lower + r2 * 0.4, r2 * 4.4], "#d8ccb0", [Math.PI / 2, 0, 0], 4));
      break;
    case "pad":
      low.push(ellipsoid([r2 * 1.35, r2 * 0.55, r2 * 1.45], [0, -lower + r2 * 0.4, r2 * 0.15], foot));
      break;
  }
  return { at: [x, upper + lower, z], upper: merge(up), lower: merge(low), knee: upper, phase, fold };
}

/** A smooth tube through points (necks, tails), radius tapering from r0 to r1. */
function chain(points: Vec3[], r0: number, r1: number, color: string, under?: string) {
  const parts: THREE.BufferGeometry[] = [];
  const radius = (i: number) => r0 + (r1 - r0) * (i / Math.max(1, points.length - 1));
  for (let i = 0; i < points.length; i++) {
    const r = radius(i);
    // A ball at each joint keeps the bends round; tapered limbs span between.
    parts.push(ellipsoid([r, r, r], points[i], color, { under }));
    if (i < points.length - 1) parts.push(limb(V(...points[i]), V(...points[i + 1]), r, radius(i + 1), color, 10));
  }
  return parts;
}

/* ------------------------------------------------------------------------ */
/* Today                                                                     */
/* ------------------------------------------------------------------------ */

interface Cervid {
  coat: string;
  belly: string;
  neck: string;
  rump: string;
  legs: string;
  antlers: "none" | "deer" | "elk" | "moose";
  tall?: number;
  droop?: boolean;
}

function cervid(c: Cervid): Rig {
  const tall = c.tall ?? 1;
  const fu = 0.45 * tall;
  const fl = 0.5 * tall;
  const look: LegLook = { color: c.coat, lower: c.legs, r: [0.075, 0.05, 0.035], thigh: [0.11, 0.2, 0.15], foot3: "hoof" };
  const hip = fu + fl;
  const body = merge([
    ellipsoid([0.27, 0.3, 0.7], [0, hip + 0.1, 0], c.coat, { under: c.belly }),
    ellipsoid([0.26, 0.33, 0.32], [0, hip + 0.13, 0.4], c.coat, { under: c.belly }),
    ellipsoid([0.26, 0.29, 0.3], [0, hip + 0.12, -0.42], c.coat, { under: c.belly }),
    ellipsoid([0.17, 0.17, 0.08], [0, hip + 0.14, -0.7], c.rump),
    ...(c.antlers === "moose" ? [ellipsoid([0.22, 0.2, 0.34], [0, hip + 0.38, 0.32], c.neck)] : []),
  ]);
  const head: THREE.BufferGeometry[] = [
    limb(V(0, 0, 0), V(0, 0.42, 0.24), 0.14, 0.09, c.neck),
    ellipsoid([0.1, 0.11, 0.2], [0, 0.48, 0.36], c.coat, { rot: [0.25, 0, 0] }),
    ellipsoid([0.07, 0.07, 0.1], [0, c.droop ? 0.36 : 0.42, c.droop ? 0.6 : 0.53], c.droop ? c.coat : "#3a2e24", { rot: [c.droop ? 0.6 : 0.3, 0, 0] }),
    ellipsoid([0.025, 0.025, 0.025], [0.085, 0.53, 0.42], "#120e0b"),
    ellipsoid([0.025, 0.025, 0.025], [-0.085, 0.53, 0.42], "#120e0b"),
    ellipsoid([0.05, 0.1, 0.02], [0.1, 0.6, 0.27], c.coat, { rot: [0, 0, -0.7] }),
    ellipsoid([0.05, 0.1, 0.02], [-0.1, 0.6, 0.27], c.coat, { rot: [0, 0, 0.7] }),
  ];
  if (c.droop) head.push(ellipsoid([0.045, 0.1, 0.04], [0, 0.34, 0.44], c.neck, { rot: [0.3, 0, 0] })); // the moose's bell
  if (c.antlers === "deer" || c.antlers === "elk") {
    const big = c.antlers === "elk" ? 1.7 : 1;
    const bone = "#d8cbb0";
    for (const s of [-1, 1]) {
      const base = V(s * 0.06, 0.6, 0.3);
      const beam = V(s * 0.22 * big, 0.6 + 0.42 * big, 0.18 - 0.12 * big);
      head.push(limb(base, beam, 0.025 * big, 0.012 * big, bone));
      for (let i = 1; i <= (c.antlers === "elk" ? 4 : 2); i++) {
        const t = i / (c.antlers === "elk" ? 5 : 3);
        const at = base.clone().lerp(beam, t);
        head.push(limb(at, at.clone().add(V(s * 0.03, 0.16 * big, 0.12)), 0.012 * big, 0.006 * big, bone));
      }
    }
  }
  if (c.antlers === "moose") {
    for (const s of [-1, 1]) {
      head.push(limb(V(s * 0.08, 0.58, 0.3), V(s * 0.22, 0.62, 0.28), 0.03, 0.025, "#cdbf9e"));
      head.push(ellipsoid([0.26, 0.05, 0.16], [s * 0.38, 0.68, 0.24], "#cdbf9e", { rot: [0, 0, s * -0.35] }));
      for (let i = 0; i < 4; i++) head.push(cone(0.025, 0.12, [s * (0.3 + i * 0.07), 0.76, 0.2 + i * 0.02], "#cdbf9e", [0, 0, s * -0.3]));
    }
  }
  const tail = merge([ellipsoid([0.05, 0.09, 0.05], [0, -0.06, -0.02], c.coat, { under: "#f2ede2" })]);
  return {
    body,
    head: { geometry: merge(head), at: [0, hip + 0.28, 0.6] },
    tail: { geometry: tail, at: [0, hip + 0.24, -0.72] },
    legs: [
      leg(0.15, 0.46, fu, fl, look, WALK.lf, 1),
      leg(-0.15, 0.46, fu, fl, look, WALK.rf, 1),
      leg(0.15, -0.48, fu * 1.05, fl, look, WALK.lh, -1),
      leg(-0.15, -0.48, fu * 1.05, fl, look, WALK.rh, -1),
    ],
  };
}

export const DEER: Species = {
  id: "deer",
  build: () => cervid({ coat: "#8a6a4a", belly: "#e0d2bb", neck: "#86664a", rump: "#efe8da", legs: "#7a5c40", antlers: "none" }),
  gait: { speed: 1.2, stride: 1.3, swing: 0.45, bend: 0.9, bob: 0.025, nod: 0.06, tail: 0.25, graze: 2.0, look: 0.9 },
};

/** Continuous cross sections from rump to brisket. The dorsal line
 * dips between the hips and shoulder and the belly tucks beside the flank. */
function doeBody() {
  const sections = [
    [-.76, .02, .06, 1.06],[-.70,.15,.19,1.09],[-.55,.237,.282,1.1],
    [-.40,.246,.29,1.085],[-.24,.213,.257,1.08],[-.02,.223,.276,1.04],
    [.20,.243,.32,1.015],[.39,.236,.346,1.03],[.51,.211,.32,1.06],
    [.63,.144,.232,1.09],[.695,.073,.126,1.12],[.71,.003,.005,1.125]
  ];
  const count = 32, positions: number[] = [], colors: number[] = [], faces: number[] = [];
  const coat = new THREE.Color("#8a674c"), belly = new THREE.Color("#cbb89a"), spine = new THREE.Color("#493527");
  sections.forEach(([z,w,h,y],i) => {
    for (let j = 0; j < count; j++) {
      const a = j*2*Math.PI/count, up = Math.sin(a);
      positions.push(Math.cos(a)*w*(1-.1*up), y+h*up,z);
      const c = coat.clone().lerp(belly,THREE.MathUtils.smoothstep(-up,.46,.95));
      c.lerp(spine, THREE.MathUtils.smoothstep(up,.55,1)*.78);
      if (z < -.55) c.lerp(belly,THREE.MathUtils.smoothstep(-z,.57,.75)*.86);
      colors.push(c.r,c.g,c.b);
      if (!i) continue;
      const b=i*count+j, next=i*count+(j+1)%count;
      faces.push(b-count,next-count,b, b,next-count,next);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

/** The doe nearest the walk-in path has a separate poll joint so that
 * lowering the neck to browse does not turn the entire head upside down. */
export const DOE: Species = {
  id: "doe",
  gait: { ...DEER.gait, graze: 2.33, stride: 1.22 },
  build() {
    const rig = DEER.build();
    rig.body.dispose();
    rig.body = doeBody();
    rig.head?.geometry.dispose();
    rig.head = {
      at: [0, 1.09, 0.45],
      geometry: merge([
        limb(V(0, 0, 0), V(0, 0.52, 0.36), 0.175, 0.09, "#917150", 14),
        ellipsoid([0.12, 0.26, 0.1], [0, 0.22, 0.24], "#d7b790", { rot: [0.55, 0, 0] }),
      ]),
    };
    rig.face = {
      at: [0, 0.52, 0.36],
      geometry: merge([
        ellipsoid([0.11, 0.13, 0.17], [0, 0.035, 0.07], "#93724f", { under: "#e3ceb0" }),
        ellipsoid([0.072, 0.075, 0.16], [0, -0.02, 0.225], "#926c46", { rot: [0.38, 0, 0], under: "#dfc795" }),
        ellipsoid([0.058, 0.041, 0.049], [0, -0.05, 0.36], "#201b16"),
        ...[-1, 1].flatMap(s => [
          ellipsoid([0.067, 0.165, 0.033], [s * 0.13, 0.195, -0.01], "#816040", { rot: [-0.15, 0, -s * 0.55] }),
          ellipsoid([0.049, 0.136, 0.012], [s * 0.13, 0.2, 0.016], "#dcc2a1", { rot: [-0.15, 0, -s * 0.55] }),
          ellipsoid([0.028, 0.034, 0.042], [s * 0.083, 0.067, 0.148], "#dbb584"),
          ellipsoid([0.02, 0.024, 0.034], [s * 0.095, 0.066, 0.15], "#120e0b"),
          ellipsoid([0.005, 0.005, 0.005], [s * 0.112, 0.075, 0.164], "#f6eece"),
        ]),
      ]),
    };
    return rig;
  },
};

export const BUCK: Species = {
  id: "buck",
  build: () => cervid({ coat: "#7c5e40", belly: "#ddd0b8", neck: "#6e5238", rump: "#efe8da", legs: "#6e5238", antlers: "deer" }),
  gait: DEER.gait,
};

export const ELK: Species = {
  id: "elk",
  build: () => cervid({ coat: "#a27c54", belly: "#4a3628", neck: "#4a3426", rump: "#e6d2a6", legs: "#4a3628", antlers: "elk" }),
  gait: { speed: 1.4, stride: 1.4, swing: 0.42, bend: 0.85, bob: 0.025, nod: 0.05, tail: 0.15, graze: 1.9, look: 0.6 },
};

export const MOOSE: Species = {
  id: "moose",
  build: () => cervid({ coat: "#3a2c22", belly: "#2c221a", neck: "#2e231b", rump: "#3a2c22", legs: "#a6957a", antlers: "moose", tall: 1.3, droop: true }),
  gait: { speed: 1.5, stride: 1.7, swing: 0.4, bend: 0.8, bob: 0.03, nod: 0.04, tail: 0.05, graze: 1.6, look: 0.5 },
};

export const BISON: Species = {
  id: "bison",
  build: () => {
    const shag = "#3a2818";
    const back = "#6a4a2c";
    const look: LegLook = { color: shag, lower: "#2e2016", r: [0.13, 0.09, 0.07], thigh: [0.18, 0.26, 0.22], foot3: "hoof" };
    const hip = 0.36 + 0.42;
    const body = merge([
      ellipsoid([0.52, 0.6, 0.66], [0, hip + 0.48, 0.28], shag, { under: "#2a1c12" }),
      ellipsoid([0.46, 0.5, 0.66], [0, hip + 0.32, -0.42], back, { under: "#4a3220" }),
      ellipsoid([0.5, 0.42, 0.4], [0, hip + 0.2, 0.55], shag),
    ]);
    const head = merge([
      ellipsoid([0.3, 0.34, 0.3], [0, -0.18, 0.22], shag),
      ellipsoid([0.2, 0.18, 0.18], [0, -0.32, 0.44], "#2a1e16"),
      ellipsoid([0.16, 0.22, 0.12], [0, -0.48, 0.3], shag),
      cone(0.05, 0.22, [0.28, 0.0, 0.25], "#1c1714", [0, 0, -1.2]),
      cone(0.05, 0.22, [-0.28, 0.0, 0.25], "#1c1714", [0, 0, 1.2]),
    ]);
    const tail = merge([limb(V(0, 0, 0), V(0, -0.5, -0.1), 0.04, 0.03, back), ellipsoid([0.05, 0.1, 0.05], [0, -0.55, -0.1], shag)]);
    return {
      body,
      head: { geometry: head, at: [0, hip + 0.45, 0.85] },
      tail: { geometry: tail, at: [0, hip + 0.5, -1.05] },
      legs: [
        leg(0.26, 0.48, 0.36, 0.42, look, WALK.lf, 1),
        leg(-0.26, 0.48, 0.36, 0.42, look, WALK.rf, 1),
        leg(0.24, -0.62, 0.38, 0.4, look, WALK.lh, -1),
        leg(-0.24, -0.62, 0.38, 0.4, look, WALK.rh, -1),
      ],
    };
  },
  gait: { speed: 1.1, stride: 1.2, swing: 0.38, bend: 0.7, bob: 0.03, nod: 0.05, tail: 0.25, graze: 0.55, look: 0.35 },
};

export const BLACK_BEAR: Species = {
  id: "black-bear",
  build: () => {
    const fur = "#1f1a17";
    const look: LegLook = { color: fur, r: [0.14, 0.11, 0.09], thigh: [0.18, 0.22, 0.2], foot3: "paw", foot: "#141110" };
    const hip = 0.32 + 0.34;
    const body = merge([
      ellipsoid([0.42, 0.44, 0.74], [0, hip + 0.22, 0], fur),
      ellipsoid([0.4, 0.46, 0.38], [0, hip + 0.28, 0.4], fur),
      ellipsoid([0.42, 0.44, 0.4], [0, hip + 0.24, -0.42], fur),
    ]);
    const head = merge([
      limb(V(0, 0, 0), V(0, 0.02, 0.22), 0.22, 0.18, fur),
      ellipsoid([0.2, 0.19, 0.22], [0, 0.04, 0.3], fur),
      ellipsoid([0.09, 0.08, 0.12], [0, -0.02, 0.5], "#8a6a4a"),
      ellipsoid([0.035, 0.03, 0.03], [0, 0.0, 0.62], "#0e0c0b"),
      ellipsoid([0.07, 0.07, 0.03], [0.14, 0.22, 0.22], fur),
      ellipsoid([0.07, 0.07, 0.03], [-0.14, 0.22, 0.22], fur),
      ellipsoid([0.025, 0.025, 0.025], [0.09, 0.1, 0.46], "#0a0808"),
      ellipsoid([0.025, 0.025, 0.025], [-0.09, 0.1, 0.46], "#0a0808"),
    ]);
    return {
      body,
      head: { geometry: head, at: [0, hip + 0.32, 0.7] },
      tail: { geometry: merge([ellipsoid([0.06, 0.06, 0.06], [0, 0, -0.03], fur)]), at: [0, hip + 0.3, -0.82] },
      legs: [
        leg(0.24, 0.44, 0.32, 0.34, look, WALK.lf, 1),
        leg(-0.24, 0.44, 0.32, 0.34, look, WALK.rf, 1),
        leg(0.25, -0.46, 0.33, 0.33, look, WALK.lh, -1),
        leg(-0.25, -0.46, 0.33, 0.33, look, WALK.rh, -1),
      ],
    };
  },
  gait: { speed: 1.1, stride: 1.1, swing: 0.5, bend: 0.75, bob: 0.03, roll: 0.05, nod: 0.08, tail: 0.1, graze: 0.6, look: 0.7 },
};

export const WOLF: Species = {
  id: "wolf",
  build: () => {
    const fur = "#6b655c";
    const belly = "#a8a090";
    const dark = "#3a3632";
    const look: LegLook = { color: fur, lower: belly, r: [0.13, 0.08, 0.06], foot3: "paw", foot: dark };
    const body = merge([
      ellipsoid([0.42, 0.44, 1.0], [0, 1.18, 0], fur, { under: belly }),
      ellipsoid([0.46, 0.52, 0.5], [0, 1.24, 0.72], fur, { under: belly }),
      ellipsoid([0.4, 0.44, 0.46], [0, 1.18, -0.72], fur, { under: belly }),
      ellipsoid([0.42, 0.46, 0.34], [0, 1.42, 1.02], "#7a7266", { rot: [0.5, 0, 0] }),
    ]);
    const head = merge([
      ellipsoid([0.28, 0.27, 0.34], [0, 0, 0], fur, { under: belly }),
      ellipsoid([0.13, 0.12, 0.3], [0, -0.08, 0.38], "#7d7569", { under: belly }),
      ellipsoid([0.06, 0.05, 0.05], [0, -0.02, 0.67], "#1d1b19"),
      cone(0.09, 0.24, [0.15, 0.27, -0.05], dark, [-0.25, 0, -0.3]),
      cone(0.09, 0.24, [-0.15, 0.27, -0.05], dark, [-0.25, 0, 0.3]),
    ]);
    const tail = merge([
      limb(V(0, 0, 0), V(0, -0.35, -0.5), 0.12, 0.17, fur),
      ellipsoid([0.17, 0.17, 0.38], [0, -0.48, -0.72], fur, { rot: [0.7, 0, 0] }),
      ellipsoid([0.1, 0.1, 0.16], [0, -0.66, -0.98], dark, { rot: [0.7, 0, 0] }),
    ]);
    // A trot: diagonal pairs move together.
    return {
      body,
      head: { geometry: head, at: [0, 1.62, 1.28] },
      tail: { geometry: tail, at: [0, 1.3, -1.08] },
      legs: [
        leg(0.22, 0.72, 0.55, 0.47, look, 0, 1),
        leg(-0.22, 0.72, 0.55, 0.47, look, Math.PI, 1),
        leg(0.22, -0.72, 0.55, 0.47, look, Math.PI, -1),
        leg(-0.22, -0.72, 0.55, 0.47, look, 0, -1),
      ],
    };
  },
  gait: { speed: 3.8, stride: 1.9, swing: 0.55, bend: 0.9, bob: 0.05, nod: 0.04, tail: 0.2, look: 0.3 },
};

export const GRIZZLY: Species = {
  id: "grizzly-bear",
  build: () => {
    // Brown with grizzled (pale-tipped) back, the shoulder hump and dished face that tell it from a black bear.
    const fur = "#5e4128";
    const tips = "#8a6a46";
    const look: LegLook = { color: fur, r: [0.17, 0.13, 0.11], thigh: [0.22, 0.26, 0.24], foot3: "paw", foot: "#2a1e14" };
    const hip = 0.38 + 0.4;
    const body = merge([
      ellipsoid([0.52, 0.52, 0.9], [0, hip + 0.26, 0], fur, { under: "#4a321e" }),
      ellipsoid([0.5, 0.58, 0.46], [0, hip + 0.34, 0.48], fur),
      // The hump: muscle over the shoulders for digging.
      ellipsoid([0.4, 0.3, 0.36], [0, hip + 0.78, 0.5], tips),
      ellipsoid([0.5, 0.52, 0.48], [0, hip + 0.28, -0.5], fur),
      ellipsoid([0.36, 0.16, 0.6], [0, hip + 0.7, -0.05], tips),
    ]);
    const head = merge([
      limb(V(0, 0, 0), V(0, 0, 0.24), 0.26, 0.21, fur),
      ellipsoid([0.25, 0.23, 0.24], [0, 0.06, 0.32], fur),
      // A dished (concave) profile: the muzzle steps down from a broad brow.
      ellipsoid([0.12, 0.1, 0.17], [0, -0.04, 0.56], "#7a5a3a"),
      ellipsoid([0.04, 0.035, 0.035], [0, -0.01, 0.73], "#0e0c0b"),
      ellipsoid([0.075, 0.075, 0.035], [0.17, 0.26, 0.24], fur),
      ellipsoid([0.075, 0.075, 0.035], [-0.17, 0.26, 0.24], fur),
      ellipsoid([0.025, 0.025, 0.025], [0.1, 0.12, 0.5], "#0a0808"),
      ellipsoid([0.025, 0.025, 0.025], [-0.1, 0.12, 0.5], "#0a0808"),
    ]);
    return {
      body,
      head: { geometry: head, at: [0, hip + 0.36, 0.86] },
      tail: { geometry: merge([ellipsoid([0.07, 0.07, 0.07], [0, 0, -0.03], fur)]), at: [0, hip + 0.34, -0.98] },
      legs: [
        leg(0.3, 0.52, 0.38, 0.4, look, WALK.lf, 1),
        leg(-0.3, 0.52, 0.38, 0.4, look, WALK.rf, 1),
        leg(0.3, -0.56, 0.4, 0.38, look, WALK.lh, -1),
        leg(-0.3, -0.56, 0.4, 0.38, look, WALK.rh, -1),
      ],
    };
  },
  gait: { speed: 1.2, stride: 1.3, swing: 0.5, bend: 0.75, bob: 0.035, roll: 0.06, nod: 0.08, tail: 0.1, graze: 0.6, look: 0.6 },
};

export const MOUNTAIN_LION: Species = {
  id: "mountain-lion",
  build: () => {
    // Long, low and tawny, with a small round head and a long, heavy, dark-tipped tail.
    const coat = "#b08a5c";
    const belly = "#e2d2b4";
    const look: LegLook = { color: coat, lower: coat, r: [0.1, 0.07, 0.055], thigh: [0.13, 0.2, 0.17], foot3: "pad", foot: "#8a6a46" };
    const hip = 0.34 + 0.32;
    const body = merge([
      ellipsoid([0.26, 0.28, 0.82], [0, hip + 0.06, 0], coat, { under: belly }),
      ellipsoid([0.27, 0.3, 0.34], [0, hip + 0.08, 0.5], coat, { under: belly }),
      ellipsoid([0.27, 0.3, 0.34], [0, hip + 0.1, -0.5], coat, { under: belly }),
    ]);
    const head = merge([
      limb(V(0, 0, 0), V(0, 0.08, 0.16), 0.14, 0.12, coat),
      ellipsoid([0.15, 0.14, 0.16], [0, 0.1, 0.22], coat, { under: belly }),
      ellipsoid([0.08, 0.07, 0.08], [0, 0.04, 0.36], belly),
      ellipsoid([0.03, 0.025, 0.02], [0, 0.07, 0.44], "#3a2a22"),
      cone(0.045, 0.08, [0.09, 0.25, 0.16], coat, [-0.2, 0, -0.25]),
      cone(0.045, 0.08, [-0.09, 0.25, 0.16], coat, [-0.2, 0, 0.25]),
      ellipsoid([0.022, 0.022, 0.022], [0.06, 0.14, 0.34], "#1a1408"),
      ellipsoid([0.022, 0.022, 0.022], [-0.06, 0.14, 0.34], "#1a1408"),
    ]);
    const tail = merge([
      limb(V(0, 0, 0), V(0, -0.45, -0.35), 0.07, 0.06, coat),
      limb(V(0, -0.45, -0.35), V(0, -0.5, -0.8), 0.06, 0.06, coat),
      ellipsoid([0.07, 0.07, 0.12], [0, -0.48, -0.86], "#3a2a1e"),
    ]);
    return {
      body,
      head: { geometry: head, at: [0, hip + 0.2, 0.78] },
      tail: { geometry: tail, at: [0, hip + 0.14, -0.84] },
      legs: [
        leg(0.16, 0.5, 0.34, 0.32, look, WALK.lf, 1),
        leg(-0.16, 0.5, 0.34, 0.32, look, WALK.rf, 1),
        leg(0.16, -0.52, 0.35, 0.31, look, WALK.lh, -1),
        leg(-0.16, -0.52, 0.35, 0.31, look, WALK.rh, -1),
      ],
    };
  },
  gait: { speed: 1.6, stride: 1.2, swing: 0.5, bend: 0.8, bob: 0.015, nod: 0.03, tail: 0.3, graze: 0.2, look: 0.8 },
};

/* ------------------------------------------------------------------------ */
/* Cretaceous                                                                */
/* ------------------------------------------------------------------------ */

export const TREX: Species = {
  id: "tyrannosaurus",
  build: () => {
    const hide = "#5b5536";
    const belly = "#b0a272";
    const look: LegLook = { color: hide, r: [0.42, 0.26, 0.16], thigh: [0.5, 1.0, 0.65], foot3: "claw", foot: "#4a4430" };
    const hip = 1.8 + 1.9;
    const body = merge([
      ellipsoid([1.05, 1.2, 2.3], [0, hip + 0.45, 0.2], hide, { under: belly }),
      ellipsoid([0.95, 1.05, 1.1], [0, hip + 0.35, -0.8], hide, { under: belly }),
      ellipsoid([0.92, 1.15, 1.05], [0, hip + 0.6, 1.5], hide, { under: belly }),
      // The famous little arms.
      limb(V(0.62, hip + 0.1, 2.1), V(0.72, hip - 0.35, 2.5), 0.12, 0.08, hide),
      limb(V(-0.62, hip + 0.1, 2.1), V(-0.72, hip - 0.35, 2.5), 0.12, 0.08, hide),
      cone(0.04, 0.16, [0.74, hip - 0.45, 2.58], "#d8ccb0", [2.6, 0, 0], 4),
      cone(0.04, 0.16, [-0.74, hip - 0.45, 2.58], "#d8ccb0", [2.6, 0, 0], 4),
    ]);
    const head = merge([
      limb(V(0, -0.2, -0.3), V(0, 0.5, 0.9), 0.7, 0.55, hide),
      ellipsoid([0.55, 0.62, 1.1], [0, 0.78, 1.6], hide, { under: belly }),
      ellipsoid([0.44, 0.44, 0.75], [0, 0.62, 2.4], hide, { under: belly }),
      ellipsoid([0.42, 0.24, 1.0], [0, 0.28, 1.95], belly),
      ellipsoid([0.1, 0.07, 0.24], [0.4, 0.98, 1.85], "#3a3420"),
      ellipsoid([0.1, 0.07, 0.24], [-0.4, 0.98, 1.85], "#3a3420"),
      ellipsoid([0.07, 0.07, 0.07], [0.42, 0.88, 1.98], "#c8a040"),
      ellipsoid([0.07, 0.07, 0.07], [-0.42, 0.88, 1.98], "#c8a040"),
      // A row of teeth along the upper jaw.
      ...Array.from({ length: 7 }, (_, i) => cone(0.04, 0.16, [0.36 - (i % 2) * 0.72, 0.42, 1.7 + i * 0.14], "#ece2c8", [Math.PI, 0, 0], 4)),
    ]);
    const tail = merge(chain([[0, 0, 0], [0, -0.1, -1.2], [0, -0.25, -2.4], [0, -0.45, -3.6], [0, -0.65, -4.7], [0, -0.85, -5.7]], 0.85, 0.16, hide, belly));
    return {
      body,
      head: { geometry: head, at: [0, hip + 0.9, 2.3] },
      tail: { geometry: tail, at: [0, hip + 0.4, -1.5] },
      legs: [leg(0.72, 0, 1.8, 1.9, look, STRIDE.l, 1), leg(-0.72, 0, 1.8, 1.9, look, STRIDE.r, 1)],
    };
  },
  gait: { speed: 2.6, stride: 4.2, swing: 0.42, bend: 0.75, bob: 0.1, roll: 0.05, nod: 0.05, tail: 0.12, look: 0.45, turn: 0.6 },
};

export const TRICERATOPS: Species = {
  id: "triceratops",
  build: () => {
    const hide = "#6d6a46";
    const belly = "#a59e74";
    const look: LegLook = { color: hide, r: [0.32, 0.24, 0.2], thigh: [0.38, 0.5, 0.45], foot3: "pad", foot: "#4a4630" };
    const body = merge([
      ellipsoid([1.15, 1.05, 2.3], [0, 2.1, -0.1], hide, { under: belly }),
      ellipsoid([1.05, 1.1, 0.9], [0, 2.3, -1.1], hide, { under: belly }),
      ellipsoid([0.95, 0.9, 0.8], [0, 1.85, 1.4], hide, { under: belly }),
    ]);
    const horn = "#e8dcc0";
    const head = merge([
      ellipsoid([0.55, 0.55, 0.85], [0, -0.05, 0.65], hide, { under: belly }),
      cone(0.22, 0.5, [0, -0.25, 1.55], "#2e2a22", [Math.PI / 2, 0, 0], 6),
      cone(0.09, 0.35, [0, 0.28, 1.25], horn, [0.6, 0, 0]),
      cone(0.11, 1.0, [0.3, 0.55, 1.05], horn, [1.05, 0, -0.18]),
      cone(0.11, 1.0, [-0.3, 0.55, 1.05], horn, [1.05, 0, 0.18]),
      ellipsoid([1.15, 1.05, 0.12], [0, 0.6, 0.0], "#a8643a", { rot: [-0.6, 0, 0], under: "#5e4a30" }),
      ...Array.from({ length: 9 }, (_, i) => {
        const a = -1.2 + (i / 8) * 2.4;
        return cone(0.07, 0.18, [Math.sin(a) * 1.12, 0.6 + Math.cos(a) * 0.98 * 0.82, -Math.cos(a) * 0.55], "#d8b070", [-0.6, 0, -a]);
      }),
      ellipsoid([0.06, 0.06, 0.06], [0.42, 0.18, 0.95], "#141210"),
      ellipsoid([0.06, 0.06, 0.06], [-0.42, 0.18, 0.95], "#141210"),
    ]);
    const tail = merge(chain([[0, 0, 0], [0, -0.3, -0.9], [0, -0.6, -1.8], [0, -0.85, -2.6]], 0.55, 0.15, hide, belly));
    return {
      body,
      head: { geometry: head, at: [0, 2.0, 2.15] },
      tail: { geometry: tail, at: [0, 2.4, -1.9] },
      legs: [
        leg(0.78, 1.45, 0.75, 0.75, look, WALK.lf, 1),
        leg(-0.78, 1.45, 0.75, 0.75, look, WALK.rf, 1),
        leg(0.85, -1.25, 0.95, 0.95, look, WALK.lh, -1),
        leg(-0.85, -1.25, 0.95, 0.95, look, WALK.rh, -1),
      ],
    };
  },
  gait: { speed: 1.2, stride: 1.9, swing: 0.38, bend: 0.55, bob: 0.05, nod: 0.03, tail: 0.15, graze: 0.55, look: 0.35, turn: 0.7 },
};

export const ALAMOSAURUS: Species = {
  id: "alamosaurus",
  build: () => {
    const hide = "#6f7360";
    const belly = "#a6a68c";
    const look: LegLook = { color: hide, r: [0.62, 0.5, 0.48], thigh: [0.75, 1.3, 0.85], foot3: "pad", foot: "#55584a" };
    const body = merge([
      ellipsoid([2.0, 2.0, 4.0], [0, 6.2, 0], hide, { under: belly }),
      ellipsoid([1.8, 2.0, 1.6], [0, 6.5, 2.4], hide, { under: belly }),
    ]);
    const neckPts: Vec3[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      neckPts.push([0, 6.2 * t ** 0.85, 1.2 + 6.4 * t]);
    }
    const head = merge([
      ...chain(neckPts, 1.0, 0.32, hide, belly),
      ellipsoid([0.36, 0.38, 0.7], [0, 6.3, 7.9], hide, { under: belly, rot: [0.35, 0, 0] }),
      ellipsoid([0.06, 0.06, 0.06], [0.3, 6.45, 7.95], "#121210"),
      ellipsoid([0.06, 0.06, 0.06], [-0.3, 6.45, 7.95], "#121210"),
    ]);
    const tailPts: Vec3[] = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 9;
      tailPts.push([0, -3.2 * t ** 1.3, -9.5 * t]);
    }
    const tail = merge(chain(tailPts, 1.3, 0.18, hide, belly));
    return {
      body,
      head: { geometry: head, at: [0, 6.8, 2.8] },
      tail: { geometry: tail, at: [0, 6.4, -3.6] },
      legs: [
        leg(1.15, 2.6, 2.4, 2.5, look, WALK.lf, 1),
        leg(-1.15, 2.6, 2.4, 2.5, look, WALK.rf, 1),
        leg(1.25, -2.4, 2.5, 2.6, look, WALK.lh, -1),
        leg(-1.25, -2.4, 2.5, 2.6, look, WALK.rh, -1),
      ],
    };
  },
  gait: { speed: 1.8, stride: 4.6, swing: 0.28, bend: 0.25, bob: 0.12, nod: 0.02, tail: 0.1, look: 0.25, turn: 0.3 },
};

export const RAPTOR: Species = {
  id: "dromaeosaur",
  build: () => {
    const hide = "#6e4e30";
    const belly = "#c8a878";
    const bars = "#5a3c26";
    const look: LegLook = { color: hide, r: [0.11, 0.06, 0.04], thigh: [0.14, 0.24, 0.18], foot3: "claw", foot: "#3a2a1c" };
    const hip = 0.5 + 0.55;
    const body = merge([
      ellipsoid([0.3, 0.34, 0.72], [0, hip + 0.18, 0.15], hide, { under: belly }),
      // A darker saddle of feathers, and folded, feathered arms.
      ellipsoid([0.24, 0.16, 0.6], [0, hip + 0.36, 0.1], bars),
      ellipsoid([0.04, 0.1, 0.24], [0.27, hip + 0.1, 0.45], "#4a3422", { rot: [0.5, 0, 0] }),
      ellipsoid([0.04, 0.1, 0.24], [-0.27, hip + 0.1, 0.45], "#4a3422", { rot: [0.5, 0, 0] }),
    ]);
    const head = merge([
      limb(V(0, 0, 0), V(0, 0.32, 0.28), 0.13, 0.08, hide),
      ellipsoid([0.11, 0.12, 0.32], [0, 0.4, 0.48], hide, { under: belly }),
      ellipsoid([0.08, 0.05, 0.2], [0, 0.31, 0.6], belly),
      ellipsoid([0.025, 0.025, 0.025], [0.09, 0.45, 0.55], "#d0a030"),
      ellipsoid([0.025, 0.025, 0.025], [-0.09, 0.45, 0.55], "#d0a030"),
      ...[0, 1, 2].map((i) => cone(0.03, 0.18, [0, 0.52 - i * 0.03, 0.3 - i * 0.09], "#8a3020", [-0.9, 0, 0], 4)),
    ]);
    const tail = merge([
      ...chain([[0, 0, 0], [0, 0.02, -0.5], [0, 0.03, -1.0], [0, 0.04, -1.5], [0, 0.05, -1.95]], 0.18, 0.05, hide, belly),
      ellipsoid([0.2, 0.03, 0.28], [0, 0.06, -2.05], bars),
    ]);
    return {
      body,
      head: { geometry: head, at: [0, hip + 0.3, 0.72] },
      tail: { geometry: tail, at: [0, hip + 0.2, -0.5] },
      legs: [leg(0.2, 0, 0.5, 0.55, look, STRIDE.l, 1), leg(-0.2, 0, 0.5, 0.55, look, STRIDE.r, 1)],
    };
  },
  gait: { speed: 5.5, stride: 2.0, swing: 0.6, bend: 1.0, bob: 0.05, roll: 0.04, nod: 0.06, tail: 0.08, graze: 0.7, look: 0.9, turn: 3 },
};

/* ------------------------------------------------------------------------ */
/* Alien                                                                     */
/* ------------------------------------------------------------------------ */

export const STRIDER: Species = {
  id: "strider",
  glow: true,
  build: () => {
    const shell = "#3a2a6e";
    const lit = "#7af0e0";
    const body = merge([
      ellipsoid([2.0, 0.55, 2.0], [0, 9.6, 0], shell, { under: "#22184a" }),
      ellipsoid([1.0, 0.7, 1.0], [0, 10.0, 0], "#5a3a9a"),
      glow(ellipsoid([1.75, 0.22, 1.75], [0, 9.2, 0], lit), 0.9),
      // Tendrils that hang from the rim and glow at the tips.
      ...Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        return glow(limb(V(Math.cos(a) * 1.2, 9.1, Math.sin(a) * 1.2), V(Math.cos(a) * 1.35, 6.8 - (i % 3) * 0.7, Math.sin(a) * 1.35), 0.07, 0.03, "#b48cff"), 0.7);
      }),
    ]);
    const head = merge([
      glow(ellipsoid([0.22, 0.22, 0.22], [0.42, 0.1, 0.1], "#ffd36a"), 1),
      glow(ellipsoid([0.3, 0.3, 0.3], [0, 0.18, 0.2], "#ffd36a"), 1),
      glow(ellipsoid([0.22, 0.22, 0.22], [-0.42, 0.1, 0.1], "#ffd36a"), 1),
    ]);
    const legs: Leg[] = [];
    const corners: [number, number, number][] = [
      [1, 1, WALK.lf],
      [-1, 1, WALK.rf],
      [1, -1, WALK.lh],
      [-1, -1, WALK.rh],
    ];
    for (const [sx, sz, phase] of corners) {
      const knee: Vec3 = [sx * 2.4, 1.6, sz * 0.6];
      const up = merge([limb(V(0, 0, 0), V(...knee), 0.26, 0.16, shell), glow(ellipsoid([0.2, 0.2, 0.2], knee, lit), 0.8)]);
      const low = merge([limb(V(0, 0, 0), V(sx * 0.8, -(9.4 + 1.6), sz * 0.2), 0.16, 0.07, "#3a2a6e"), glow(ellipsoid([0.12, 0.08, 0.12], [sx * 0.8, -(9.4 + 1.6) + 0.06, sz * 0.2], lit), 0.6)]);
      legs.push({ at: [sx * 1.4, 9.4, sz * 1.4], upper: up, lower: low, knee: 0, kneeAt: knee, phase, fold: -sz });
    }
    return { body, head: { geometry: head, at: [0, 9.6, 1.9] }, legs };
  },
  gait: { speed: 2.2, stride: 5, swing: 0.32, bend: 0.25, bob: 0.25, roll: 0.03, nod: 0.05, look: 0.6, turn: 0.5 },
};
