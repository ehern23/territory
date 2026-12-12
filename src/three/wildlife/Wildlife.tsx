"use client";

import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useAccountViews } from "@/store/selectors";
import { gladeLife, perchedBirds } from "@/domain/forestCues";
import { useBiomeStore } from "@/store/useBiomeStore";
import { abundanceFactor, useWildlifeStore, type FaunaId } from "@/store/useWildlifeStore";
import { createRng, seededRng } from "@/lib/random";
import { feedingDoe } from "./doe";
import { GLADE_RADIUS, accountApproachAzimuth, accountIds, accountPosition, terrainHeight } from "../layout";
import { getAccountTree } from "../flora/accountTrees";
import { floraGlobals } from "../flora/floraMaterials";
import type { BiomeId } from "../biomes/biomes";
import { cone, creatureMaterial, ellipsoid, glow, glowCreatureMaterial, limb, merge } from "./creatureParts";
import { Visitors, Walker, roamer, useWildlifeDebug, type Species } from "./rig";
import { ALAMOSAURUS, BISON, BLACK_BEAR, BUCK, DEER, DOE, ELK, GRIZZLY, MOOSE, MOUNTAIN_LION, RAPTOR, STRIDER, TREX, TRICERATOPS, WOLF } from "./species";
import { Flock } from "./flyers";
import { Jellyfish, Octopi, type FloaterHome } from "./floaters";
import { Salmon } from "./salmon";
import { BearFishing, EagleNest } from "./ecologyBehaviours";
import { castPlan, ecologyFor, monthOfDay, type CastPlan, type VisitorKey } from "@/data/ecology";
import { SEASON_DAY, dayOfYear } from "../sky/celestial";

/**
 * Life in the forest. Three casts share the same glades and sky, chosen in
 * the sky panel:
 *
 * - Today: the animals the biome supports. Rabbits and squirrels in every
 *   glade, deer grazing, and visitors that take turns crossing the view
 *   (mountain forest: moose, bison, wolf, black bear; redwood grove: Roosevelt
 *   elk, black bear, wolf). Songbirds perch and flock, an eagle soars, and
 *   salmon leap where the river runs near the accounts.
 * - Cretaceous: Triceratops grazing in the glades with small dromaeosaurs
 *   darting between, Tyrannosaurus and Alamosaurus crossing, and pteranodons
 *   wheeling overhead.
 * - Alien: glowing hoppers in the glades, jellyfish and octopi drifting
 *   through the air between the giants, a stilt-legged strider, and mantas
 *   rippling across the sky. Everything glows at night.
 *
 * Everything is procedural and cheap: walkers are a few small meshes on a
 * shared rig, swarms and flocks are one instanced draw each.
 */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/* ------------------------------------------------------------------------ */
/* Models                                                                    */
/* ------------------------------------------------------------------------ */

function rabbitModel() {
  const fur = "#8a7a64";
  const light = "#cbbfa8";
  const body = merge([
    ellipsoid([0.3, 0.28, 0.4], [0, 0.32, 0], fur, { under: light }),
    ellipsoid([0.31, 0.3, 0.3], [0, 0.3, -0.2], fur, { under: light }),
    ellipsoid([0.09, 0.09, 0.09], [0, 0.4, -0.46], "#efeae0"),
  ]);
  const head = merge([
    ellipsoid([0.18, 0.18, 0.22], [0, 0, 0], fur, { under: light }),
    ellipsoid([0.035, 0.035, 0.035], [0.12, 0.05, 0.12], "#14110e"),
    ellipsoid([0.035, 0.035, 0.035], [-0.12, 0.05, 0.12], "#14110e"),
    ellipsoid([0.055, 0.24, 0.025], [0.07, 0.25, -0.06], fur, { rot: [-0.35, 0, -0.15] }),
    ellipsoid([0.055, 0.24, 0.025], [-0.07, 0.25, -0.06], fur, { rot: [-0.35, 0, 0.15] }),
  ]);
  return { body, head };
}

function squirrelModel() {
  const fur = "#8a4a24";
  const light = "#d8c0a0";
  const body = merge([
    ellipsoid([0.12, 0.13, 0.26], [0, 0.2, 0], fur, { under: light }),
    ellipsoid([0.1, 0.1, 0.12], [0, 0.3, 0.24], fur, { under: light }),
    cone(0.035, 0.08, [0.05, 0.42, 0.22], fur),
    cone(0.035, 0.08, [-0.05, 0.42, 0.22], fur),
    ellipsoid([0.02, 0.02, 0.02], [0.06, 0.33, 0.33], "#100c0a"),
    ellipsoid([0.02, 0.02, 0.02], [-0.06, 0.33, 0.33], "#100c0a"),
  ]);
  const tailParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const a = t * 2.4;
    tailParts.push(ellipsoid([0.08 + t * 0.07, 0.08 + t * 0.07, 0.1], [0, 0.18 + Math.sin(a) * 0.32, -0.22 - Math.sin(a * 0.6) * 0.22 + t * 0.05], "#9a5a30"));
  }
  return { body, tail: merge(tailParts) };
}

function songbirdModel() {
  const back = "#5a4636";
  const breast = "#b8643a";
  return merge([
    ellipsoid([0.12, 0.12, 0.2], [0, 0.14, 0], back, { under: breast }),
    ellipsoid([0.09, 0.09, 0.09], [0, 0.26, 0.13], back),
    cone(0.025, 0.08, [0, 0.25, 0.25], "#d8a040", [Math.PI / 2, 0, 0], 4),
    ellipsoid([0.05, 0.015, 0.14], [0, 0.16, -0.22], back, { rot: [0.35, 0, 0] }),
  ]);
}

/* ------------------------------------------------------------------------ */
/* Helpers                                                                   */
/* ------------------------------------------------------------------------ */

function groundAt(x: number, z: number) {
  return terrainHeight(x, z);
}

function yawTo(from: THREE.Vector3, to: THREE.Vector3) {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

/** The alien cast's rabbit: a glowing blob that hops, with eyes on stalks. */
function hopperModel() {
  const skin = "#2a2a6a";
  const body = merge([
    ellipsoid([0.34, 0.3, 0.38], [0, 0.32, 0], skin, { under: "#3ae0c8" }),
    ...[-0.18, 0, 0.18].map((z, i) => glow(ellipsoid([0.06, 0.06, 0.06], [0, 0.6, z], i === 1 ? "#ff8af0" : "#7af0e0"), 1)),
    glow(ellipsoid([0.22, 0.08, 0.26], [0, 0.08, 0], "#3ae0c8"), 0.7),
  ]);
  const head = merge(
    [-1, 0, 1].flatMap((sx) => [
      limb(new THREE.Vector3(sx * 0.08, -0.05, 0), new THREE.Vector3(sx * 0.16, 0.25 + (sx === 0 ? 0.08 : 0), 0.04), 0.03, 0.02, skin),
      glow(ellipsoid([0.06, 0.06, 0.06], [sx * 0.16, 0.28 + (sx === 0 ? 0.08 : 0), 0.05], "#ffd36a"), 1),
    ]),
  );
  return { body, head };
}

function lerpAngle(a: number, b: number, k: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

/* ------------------------------------------------------------------------ */
/* Rabbits                                                                   */
/* ------------------------------------------------------------------------ */

function Rabbit({ home, trunk, seed, alien = false }: { home: THREE.Vector3; trunk: number; seed: number; alien?: boolean }) {
  const model = useMemo(() => (alien ? hopperModel() : rabbitModel()), [alien]);
  const mat = alien ? glowCreatureMaterial() : creatureMaterial();
  const root = useRef<THREE.Group>(null);
  useWildlifeDebug(alien ? "hopper" : "rabbit", root);
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Mesh>(null);
  const st = useRef({
    rng: createRng(seed),
    pos: home.clone().add(V(trunk + 10, 0, 6)),
    yaw: 0,
    target: new THREE.Vector3(),
    hops: 0,
    hopT: 0,
    wait: 1 + (seed % 5),
    from: new THREE.Vector3(),
  });
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const s = st.current;
    const r = root.current;
    if (!r) return;
    let lift = 0;
    let stretch = 1;
    if (s.hops > 0) {
      s.hopT += dt / 0.34;
      const k = Math.min(1, s.hopT);
      const dir = s.target.clone().sub(s.from);
      const step = Math.min(1.4, dir.length());
      const next = s.from.clone().addScaledVector(dir.normalize(), step * k);
      s.pos.set(next.x, 0, next.z);
      lift = Math.sin(k * Math.PI) * (alien ? 1.1 : 0.55);
      stretch = 1 + Math.sin(k * Math.PI) * 0.18;
      s.yaw = lerpAngle(s.yaw, yawTo(s.from, s.target), 0.4);
      if (k >= 1) {
        s.hops -= 1;
        s.hopT = 0;
        s.from.copy(s.pos);
        if (s.from.distanceTo(s.target) < 0.8) s.hops = 0;
      }
    } else {
      s.wait -= dt;
      if (s.wait <= 0) {
        // Pick a new spot in the glade, away from the trunk.
        const a = s.rng.range(0, Math.PI * 2);
        const d = s.rng.range(trunk + 5, GLADE_RADIUS * 0.8);
        s.target.set(home.x + Math.cos(a) * d, 0, home.z + Math.sin(a) * d);
        s.from.copy(s.pos);
        s.hops = s.rng.int(3, 7);
        s.hopT = 0;
        s.wait = s.rng.range(2, 6);
      }
    }
    const y = groundAt(s.pos.x, s.pos.z);
    r.position.set(s.pos.x, y + lift, s.pos.z);
    r.rotation.y = s.yaw;
    if (body.current) body.current.scale.set(1, 1 / stretch, stretch);
    // Nibble and look around while resting.
    if (head.current) {
      const t = floraGlobals.uTime.value + seed;
      head.current.rotation.x = s.hops > 0 ? -0.2 : 0.25 + Math.max(0, Math.sin(t * 2.3)) * 0.35;
      head.current.rotation.y = s.hops > 0 ? 0 : Math.sin(t * 0.7) * 0.5;
    }
  });
  return (
    <group ref={root} scale={1.25}>
      <group ref={body}>
        <mesh geometry={model.body} material={mat} castShadow />
        <mesh ref={head} geometry={model.head} material={mat} position={[0, 0.55, 0.32]} castShadow />
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------------ */
/* Squirrels                                                                 */
/* ------------------------------------------------------------------------ */

function Squirrel({ home, trunk, seed }: { home: THREE.Vector3; trunk: number; seed: number }) {
  const model = useMemo(squirrelModel, []);
  const mat = creatureMaterial();
  const root = useRef<THREE.Group>(null);
  const tail = useRef<THREE.Mesh>(null);
  const st = useRef({
    rng: createRng(seed * 31),
    mode: "rest" as "rest" | "dash" | "toTrunk" | "climb" | "down",
    pos: home.clone().add(V(trunk + 14, 0, -8)),
    target: new THREE.Vector3(),
    yaw: 0,
    t: 0,
    height: 0,
    climbTo: 12,
    angle: 0,
    wait: 1.5,
  });
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const s = st.current;
    const r = root.current;
    if (!r) return;
    const speed = 7;
    if (s.mode === "rest") {
      s.wait -= dt;
      if (s.wait <= 0) {
        if (s.rng.chance(0.35)) {
          s.mode = "toTrunk";
          s.angle = s.rng.range(0, Math.PI * 2);
          s.target.set(home.x + Math.cos(s.angle) * (trunk + 0.4), 0, home.z + Math.sin(s.angle) * (trunk + 0.4));
          s.climbTo = s.rng.range(8, 22);
        } else {
          s.mode = "dash";
          const a = s.rng.range(0, Math.PI * 2);
          const d = s.rng.range(trunk + 4, GLADE_RADIUS * 0.85);
          s.target.set(home.x + Math.cos(a) * d, 0, home.z + Math.sin(a) * d);
        }
      }
    } else if (s.mode === "dash" || s.mode === "toTrunk") {
      const dir = s.target.clone().sub(s.pos);
      const dist = dir.length();
      // Squirrels run in bursts.
      const burst = 0.5 + 0.5 * Math.max(0, Math.sin(floraGlobals.uTime.value * 9 + seed));
      const step = Math.min(dist, speed * burst * dt);
      if (dist > 0.05) {
        s.pos.addScaledVector(dir.normalize(), step);
        s.yaw = lerpAngle(s.yaw, Math.atan2(dir.x, dir.z), 0.3);
      }
      if (dist < 0.1) {
        if (s.mode === "toTrunk") s.mode = "climb";
        else {
          s.mode = "rest";
          s.wait = s.rng.range(1, 4);
        }
      }
    } else if (s.mode === "climb") {
      s.height += dt * 4.5;
      if (s.height >= s.climbTo) {
        s.mode = "down";
        s.t = s.rng.range(1.5, 3.5);
      }
    } else if (s.mode === "down") {
      if (s.t > 0) s.t -= dt;
      else {
        s.height -= dt * 5.5;
        if (s.height <= 0) {
          s.height = 0;
          s.mode = "rest";
          s.wait = s.rng.range(0.5, 2);
        }
      }
    }
    const y = groundAt(s.pos.x, s.pos.z);
    const onTrunk = s.mode === "climb" || s.mode === "down";
    r.position.set(s.pos.x, y + s.height, s.pos.z);
    if (onTrunk) {
      // Face the trunk, body vertical, head up or down.
      const out = Math.atan2(s.pos.x - home.x, s.pos.z - home.z);
      r.rotation.set(0, out + Math.PI, 0);
      r.rotateX(s.mode === "climb" ? -Math.PI / 2 : s.t > 0 ? -Math.PI / 2 : Math.PI / 2);
    } else {
      r.rotation.set(0, s.yaw, 0);
    }
    if (tail.current) tail.current.rotation.x = Math.sin(floraGlobals.uTime.value * 6 + seed) * 0.12;
  });
  return (
    <group ref={root} scale={1.6}>
      <mesh geometry={model.body} material={mat} castShadow />
      <mesh ref={tail} geometry={model.tail} material={mat} castShadow />
    </group>
  );
}

/* ------------------------------------------------------------------------ */
/* Perched songbirds                                                         */
/* ------------------------------------------------------------------------ */

function PerchedBirds({ accountId, count }: { accountId: string; count: number }) {
  const geometry = useMemo(songbirdModel, []);
  const mat = creatureMaterial();
  const model = getAccountTree(accountId);
  const base = useMemo(() => accountPosition(accountId), [accountId]);
  const birds = useRef<(THREE.Group | null)[]>([]);
  const perch = model?.shape.perches[0];
  const layout = useMemo(() => {
    const rng = seededRng("perch", accountId);
    return Array.from({ length: count }, (_, i) => ({ offset: (i - (count - 1) / 2) * 0.9 + rng.gauss() * 0.15, phase: rng.range(0, 10) }));
  }, [accountId, count]);
  useFrame(() => {
    const t = floraGlobals.uTime.value;
    birds.current.forEach((b, i) => {
      if (!b) return;
      const l = layout[i];
      // Short hops along the limb and quick head turns.
      const hop = Math.max(0, Math.sin(t * 0.9 + l.phase) - 0.92) * 6;
      b.position.y = hop * 0.3;
      b.rotation.y = Math.sin(t * 0.6 + l.phase) > 0.3 ? 0.6 : -0.4;
      const head = b.children[0];
      if (head) head.rotation.z = Math.sin(t * 3.1 + l.phase) * 0.12;
    });
  });
  if (!perch) return null;
  const across = new THREE.Vector3(perch.along.z, 0, -perch.along.x);
  return (
    <group position={base.clone().add(perch.position)}>
      {layout.map((l, i) => (
        <group key={i} position={perch.along.clone().multiplyScalar(l.offset).toArray()}>
          <group
            ref={(g) => {
              birds.current[i] = g;
            }}
            rotation={[0, Math.atan2(across.x, across.z), 0]}
            scale={2.2}
          >
            <mesh geometry={geometry} material={mat} castShadow />
          </group>
        </group>
      ))}
    </group>
  );
}


/* ------------------------------------------------------------------------ */
/* Casts                                                                     */
/* ------------------------------------------------------------------------ */

interface Glade {
  id: string;
  home: THREE.Vector3;
  trunk: number;
  i: number;
}

/** How lively each account's glade is, from its signals (see domain/forestCues). */
interface Mood {
  /** 0-1: a cold account's glade empties out. */
  life: number;
  /** Songbirds perched in the account's crown. */
  birds: number;
}

/** A walker that lives in one glade. */
function Roamer({ species, glade, seed, scale = 1, darting, grazeChance }: { species: Species; glade: Glade; seed: number; scale?: number; darting?: boolean; grazeChance?: number }) {
  const drive = useMemo(
    () =>
      species === DOE ? feedingDoe(glade.home, accountApproachAzimuth(glade.id), glade.trunk) : roamer({
        home: glade.home,
        inner: glade.trunk + 6 * scale,
        outer: GLADE_RADIUS * 0.85,
        seed,
        gait: { ...species.gait, speed: species.gait.speed * scale },
        darting,
        grazeChance,
      }),
    [glade, seed, species, scale, darting, grazeChance],
  );
  return <Walker species={species} drive={drive} scale={scale} />;
}

const VISITORS: Record<"mountain" | "redwood" | "cretaceous" | "alien", { species: Species; weight: number; scale?: number; reach?: number }[]> = {
  mountain: [
    { species: WOLF, weight: 3, scale: 1.45 },
    { species: MOOSE, weight: 2, scale: 1.45 },
    { species: BISON, weight: 2, scale: 1.3 },
    { species: BLACK_BEAR, weight: 2, scale: 1.3 },
  ],
  redwood: [
    { species: ELK, weight: 3, scale: 1.5 },
    { species: BLACK_BEAR, weight: 2, scale: 1.3 },
    { species: WOLF, weight: 2, scale: 1.45 },
  ],
  cretaceous: [
    { species: TREX, weight: 3 },
    { species: ALAMOSAURUS, weight: 2, reach: 1.4 },
  ],
  alien: [{ species: STRIDER, weight: 1, reach: 1.2 }],
};

/**
 * How many of an animal a glade gets: `base` scaled by the abundance factor,
 * with the fraction spread evenly over the glades (a golden-ratio stagger), so
 * the cast grows a glade at a time as the slider moves.
 */
function perGlade(base: number, m: number, i: number, salt = 0) {
  if (base * m <= 0) return 0;
  return Math.floor(base * m + (((i + salt) * 0.6180339887) % 1));
}

/** A count for a single group (a flock, the salmon), scaled and rounded. */
function scaled(base: number, m: number) {
  return Math.round(base * m);
}

/** Seeds for the copies of one animal in a glade; the first two match the original cast. */
const seedFor = (base: number, c: number, second: number) => (c === 0 ? base : c === 1 ? second : base + c * 97);

function times(n: number) {
  return Array.from({ length: Math.max(0, n) }, (_, c) => c);
}

/** Today's visitors by ecology key, sized as the original cast. */
const VISITOR_SPECIES: Record<VisitorKey, { species: Species; scale: number }> = {
  wolf: { species: WOLF, scale: 1.45 },
  moose: { species: MOOSE, scale: 1.45 },
  bison: { species: BISON, scale: 1.3 },
  "black-bear": { species: BLACK_BEAR, scale: 1.3 },
  "grizzly-bear": { species: GRIZZLY, scale: 1.35 },
  elk: { species: ELK, scale: 1.5 },
  "mountain-lion": { species: MOUNTAIN_LION, scale: 1.4 },
};

/** The month the scene shows: the sky is pinned to the equinox unless the calendar is followed. */
function sceneMonth() {
  return monthOfDay(SEASON_DAY ?? dayOfYear(new Date()));
}

/**
 * Who appears, from the biome's researched ecology profile (data/ecology):
 * animals the research found absent stay away, and seasonal behaviours
 * appear in their months. Biomes without a profile keep the designed cast.
 */
function usePlan(biome: BiomeId): CastPlan | null {
  return useMemo(() => {
    const profile = ecologyFor(biome);
    return profile ? castPlan(profile, sceneMonth()) : null;
  }, [biome]);
}

function ModernCast({ glades, biome, isTouch, m, moods }: CastProps & { biome: BiomeId }) {
  const redwood = biome === "redwood";
  const plan = usePlan(biome);
  const visitors = useMemo(
    () =>
      plan
        ? plan.visitors.map((v) => ({ species: VISITOR_SPECIES[v.key].species, weight: v.weight, scale: VISITOR_SPECIES[v.key].scale }))
        : redwood
          ? VISITORS.redwood
          : VISITORS.mountain,
    [plan, redwood],
  );
  const near = useMemo(() => glades.map((g) => g.home), [glades]);
  const passage = plan?.songbirdPassage ? 1.35 : 1;
  const songA = scaled((isTouch ? 10 : 18) * passage, m);
  const songB = scaled((isTouch ? 7 : 12) * passage, m);
  const salmon = !plan || plan.salmonRun ? scaled(isTouch ? 2 : 4, m) : 0;
  const treesKey = `${biome}:${glades.map((g) => g.id).join(",")}`;
  return (
    <group>
      {glades.map((g) => {
        // Each glade's life follows its account: a cold account's glade empties out.
        const mood = moods[g.id] ?? { life: 1, birds: 0 };
        const gm = m * mood.life;
        const birds = Math.min(8, scaled(mood.birds, m));
        return (
          <group key={g.id}>
            {times(perGlade(isTouch ? 1 : 2, gm, g.i)).map((c) => (
              <Rabbit key={`r${c}`} home={g.home} trunk={g.trunk} seed={seedFor(g.i * 13 + 1, c, g.i * 13 + 7)} />
            ))}
            {times(perGlade(1, gm, g.i, 0.3)).map((c) => (
              <Squirrel key={`s${c}`} home={g.home} trunk={g.trunk} seed={seedFor(g.i * 13 + 3, c, g.i * 13 + 11)} />
            ))}
            {times(perGlade(isTouch ? 0.5 : 1, gm, g.i, 0.6)).map((c) => (
              <Roamer key={`d${c}`} species={biome === "mountain" && g.i === 0 && c === 0 ? DOE : (g.i + c) % 3 === 1 ? BUCK : DEER} glade={g} seed={seedFor(g.i * 13 + 5, c, g.i * 13 + 17)} scale={1.15} />
            ))}
            {redwood &&
              g.i % 3 === 0 &&
              times(perGlade(isTouch ? 0 : 1, gm, g.i, 0.9)).map((c) => <Roamer key={`e${c}`} species={ELK} glade={g} seed={seedFor(g.i * 13 + 9, c, g.i * 13 + 23)} scale={1.45} />)}
            {/* Songbirds gather in the crowns of accounts with fresh news. */}
            {birds > 0 && <PerchedBirds key={`${g.id}-${birds}`} accountId={g.id} count={birds} />}
          </group>
        );
      })}
      {visitors.length > 0 && <Visitors key={biome} list={visitors} seed={4242} />}
      {m >= 2 && visitors.length > 0 && <Visitors key={`${biome}-2`} list={visitors} seed={4343} />}
      {songA > 0 && <Flock key={`s1-${songA}`} kind="songbird" seed={1} center={V(-80, 0, -120)} radius={260} height={190} count={songA} />}
      {songB > 0 && <Flock key={`s2-${songB}`} kind="songbird" seed={2} center={V(180, 0, 120)} radius={160} height={150} count={songB} />}
      {m >= 0.3 && <Flock kind="eagle" seed={3} center={V(40, 0, -200)} radius={230} height={230} count={1} scale={2.4} speed={0.035} spread={0} />}
      {!isTouch && m >= 0.7 && <Flock kind="eagle" seed={4} center={V(-220, 0, 60)} radius={150} height={200} count={1} scale={2.4} speed={0.045} spread={0} />}
      {m >= 1.8 && <Flock kind="eagle" seed={5} center={V(260, 0, -320)} radius={180} height={240} count={1} scale={2.4} speed={0.04} spread={0} />}
      {salmon > 0 && <Salmon key={`salmon-${salmon}`} near={near} max={salmon} />}
      {plan?.bearFishing && m > 0 && <BearFishing key={`bear-${treesKey}`} near={near} />}
      {plan?.eagleNest && m > 0 && <EagleNest key={`nest-${treesKey}`} nesting={plan.eaglesNesting} />}
    </group>
  );
}

function CretaceousCast({ glades, isTouch, m }: CastProps) {
  const pteroA = scaled(isTouch ? 4 : 7, m);
  const pteroB = scaled(isTouch ? 3 : 5, m);
  return (
    <group>
      {glades.map((g) => (
        <group key={g.id}>
          {times(perGlade(isTouch ? 0.5 : 1, m, g.i)).map((c) => (
            <Roamer key={`t${c}`} species={TRICERATOPS} glade={g} seed={seedFor(g.i * 19 + 2, c, g.i * 19 + 13)} grazeChance={0.8} />
          ))}
          {times(perGlade(isTouch ? 1 : 1.5, m, g.i, 0.4)).map((c) => (
            <Roamer key={`r${c}`} species={RAPTOR} glade={g} seed={seedFor(g.i * 19 + 5, c, g.i * 19 + 8)} darting grazeChance={0.4} />
          ))}
        </group>
      ))}
      <Visitors list={VISITORS.cretaceous} seed={6801} />
      {m >= 2 && <Visitors key="second" list={VISITORS.cretaceous} seed={6902} />}
      {pteroA > 0 && <Flock key={`p1-${pteroA}`} kind="pteranodon" seed={11} center={V(-60, 0, -140)} radius={240} height={170} count={pteroA} scale={2.2} speed={0.04} spread={22} />}
      {pteroB > 0 && <Flock key={`p2-${pteroB}`} kind="pteranodon" seed={12} center={V(200, 0, 80)} radius={170} height={140} count={pteroB} scale={2.2} speed={0.05} spread={18} />}
    </group>
  );
}

function AlienCast({ glades, isTouch, m }: CastProps) {
  const homes = useMemo<FloaterHome[]>(() => glades.map((g) => ({ x: g.home.x, z: g.home.z, inner: g.trunk + 8, outer: GLADE_RADIUS * 0.95 })), [glades]);
  const octoHomes = useMemo(() => homes.filter((_, i) => i % 2 === 0), [homes]);
  const jelly = scaled(isTouch ? 3 : 6, m);
  const octo = scaled(1, m);
  const mantaA = scaled(isTouch ? 4 : 7, m);
  const mantaB = scaled(isTouch ? 3 : 5, m);
  return (
    <group>
      {glades.map((g) => (
        <group key={g.id}>
          {times(perGlade(isTouch ? 1 : 2, m, g.i)).map((c) => (
            <Rabbit key={`r${c}`} home={g.home} trunk={g.trunk} seed={seedFor(g.i * 13 + 1, c, g.i * 13 + 7)} alien />
          ))}
        </group>
      ))}
      {jelly > 0 && <Jellyfish key={`j-${jelly}`} homes={homes} perHome={jelly} />}
      {octo > 0 && <Octopi key={`o-${octo}`} homes={octoHomes} perHome={octo} />}
      <Visitors list={VISITORS.alien} seed={9133} />
      {m >= 2 && <Visitors key="second" list={VISITORS.alien} seed={9244} />}
      {mantaA > 0 && <Flock key={`m1-${mantaA}`} kind="manta" seed={21} center={V(-80, 0, -120)} radius={240} height={150} count={mantaA} scale={3.2} speed={0.035} spread={26} />}
      {mantaB > 0 && <Flock key={`m2-${mantaB}`} kind="manta" seed={22} center={V(180, 0, 120)} radius={160} height={120} count={mantaB} scale={3.2} speed={0.045} spread={20} />}
    </group>
  );
}

interface CastProps {
  glades: Glade[];
  isTouch: boolean;
  /** Abundance factor: 0 none, 1 the cast as designed, more for a busier forest. */
  m: number;
  moods: Record<string, Mood>;
}

export function Wildlife() {
  const isTouch = useTerritoryStore((s) => s.isTouch);
  const fauna: FaunaId = useWildlifeStore((s) => s.fauna);
  const biome = useBiomeStore((s) => s.biome);
  // Glades follow the active territory's accounts.
  const accounts = useTerritoryStore((s) => s.accounts);
  const glades = useMemo<Glade[]>(
    () =>
      accountIds().map((id, i) => {
        const model = getAccountTree(id);
        return { id, home: accountPosition(id), trunk: (model?.shape.trunkRadius ?? 4) * 1.7, i };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- accountIds() reads the same accounts
    [accounts],
  );
  const views = useAccountViews();
  // Rounded, and keyed by value, so the cast only changes when an account's mood really does.
  const moodKey = JSON.stringify(
    Object.fromEntries(views.map((v) => [v.account.id, { life: Math.round(gladeLife(v.cues.hush) * 4) / 4, birds: perchedBirds(v.cues.chorus) }])),
  );
  const moods = useMemo<Record<string, Mood>>(() => JSON.parse(moodKey) as Record<string, Mood>, [moodKey]);
  const abundance = useWildlifeStore((s) => s.abundance);
  const lowPower = useTerritoryStore((s) => s.lowPower);
  // Phones and struggling devices top out lower: an abundant forest is many animated creatures.
  const m = abundanceFactor(abundance, isTouch || lowPower ? 1.8 : 2.5);
  if (m <= 0) return null;
  const props: CastProps = { glades, isTouch, m, moods };
  if (fauna === "cretaceous") return <CretaceousCast {...props} />;
  if (fauna === "alien") return <AlienCast {...props} />;
  return <ModernCast {...props} biome={biome} />;
}
