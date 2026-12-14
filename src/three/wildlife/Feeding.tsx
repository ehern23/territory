"use client";
import * as T from "three";
import { useMemo, useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useWildlifeStore } from "@/store/useWildlifeStore";
import { useBiomeStore } from "@/store/useBiomeStore";
import { accountClearings, accountIds, accountPosition, terrainHeight } from "../layout";
import { getAccountTree } from "../flora/accountTrees";
import { shelf, tidal } from "../biomes/level";
import { coastalClock } from "../biomes/tides";
import { impact } from "../biomes/Channel";
import { floraGlobals } from "../flora/floraMaterials";
import { swimmer, ray, crocodile, macaque, rodent, skin } from "./coastModels";
import { buildFlyer, flyerMaterial } from "./flyers";
import { feed, feedingSite } from "./foodWeb";
import { genesis } from "../genesis/genesisState";

function batch(g: T.BufferGeometry, m: T.Material, n: number) {
  const mesh = new T.InstancedMesh(g, m, n);
  mesh.frustumCulled = false;
  mesh.raycast = () => undefined;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  return mesh;
}
function paths() {
  return accountIds().flatMap((id) => {
    const tree = getAccountTree(id);
    const base = accountPosition(id);
    return (tree?.shape.branches.filter((b) => b.level === 1 && b.points.length >= 3).slice(0, 2) ?? []).map((b) => ({
      curve: new T.CatmullRomCurve3(
        b.points.map((p, i) =>
          p
            .clone()
            .add(base)
            .add(new T.Vector3(0, b.radii[i] * 0.87, 0)),
        ),
      ),
    }));
  });
}
export function Feeding() {
  const biome = useBiomeStore((s) => s.biome);
  const density = useWildlifeStore((s) => s.abundance),
    fauna = useWildlifeStore((s) => s.fauna);
  const touch = useTerritoryStore((s) => s.isTouch || s.lowPower);
  const accounts = useTerritoryStore((s) => s.accounts);
  const coast = tidal(biome),
    deep = biome === "kelp",
    mud = biome === "mangrove";
  const enabled = density > 0 && (coast || fauna === "modern");
  const count = Math.ceil((touch ? 0.6 : 1) * density * (coast ? 28 : 8));
  const cast = useMemo(() => {
    if (!enabled) return;
    const banks = accountClearings();
    if (coast) banks.push({ x: -36, z: 243 }, { x: 130, z: 255 }, { x: -170, z: 50 });
    const sites = banks.map(({ x, z }, i) => {
      const c = new T.Vector3(
        x + (i === 0 ? 8 : 0),
        deep ? (i === 0 ? 4 : 18 + (i % 4) * 18) : 0,
        z + (i === 0 ? 27 : 30),
      );
      return feedingSite(biome, i, c, count);
    });
    const prey = batch(coast ? swimmer(false) : rodent(), skin(coast ? "fish" : "mouse"), sites.length * count);
    // Countershading is baked into the mesh. Tint schools without extra draw calls.
    const palette = [
      new T.Color(1, 0.84, 0.87),
      new T.Color(0.44, 0.8, 1.85),
      new T.Color(0.23, 0.8, 2.9),
      new T.Color(0.94, 1.2, 0.64),
    ];
    const forage = batch(
      new T.IcosahedronGeometry(1, 1),
      new T.MeshLambertMaterial({ color: coast ? "#d1c974" : "#97b453", emissive: coast ? "#616121" : "#121905" }),
      sites.length * 6,
    );
    const birds = deep ? null : batch(buildFlyer("eagle"), flyerMaterial("eagle"), sites.length);
    if (birds)
      birds.geometry.setAttribute(
        "aPhase",
        new T.InstancedBufferAttribute(
          Float32Array.from(sites, (_, i) => i * 0.12),
          1,
        ),
      );
    const sharks = coast ? batch(swimmer(true), skin("shark"), sites.length) : null;
    const crocs = mud ? batch(crocodile(), skin("croc"), sites.length) : null;
    const rays = coast ? batch(ray(), skin("ray"), sites.length) : null;
    const routes = mud ? paths() : [];
    const monkeys = routes.length ? batch(macaque(), skin("monkey"), routes.length) : null;
    const meshes = [prey, forage, birds, sharks, crocs, rays, monkeys].filter((m) => m !== null);
    const o = new T.Object3D(),
      position = new T.Vector3(),
      tangent = new T.Vector3();
    const push = (m: T.InstancedMesh, x: number, y: number, z: number, yaw: number, pitch: number, scale: number) => {
      o.position.set(x, y, z);
      o.rotation.set(pitch, yaw, 0, "YXZ");
      o.scale.setScalar(scale);
      o.updateMatrix();
      m.setMatrixAt(m.count++, o.matrix);
    };
    return {
      sites,
      meshes,
      birds,
      sharks,
      crocs,
      rays,
      prey,
      palette,
      forage,
      routes,
      monkeys,
      push,
      position,
      tangent,
    };
  }, [biome, coast, mud, deep, count, accounts, enabled]);
  useEffect(
    () => () => {
      if (!cast) return;
      for (const mesh of cast.meshes) {
        mesh.geometry.dispose();
        if (mesh !== cast.birds) (mesh.material as T.Material).dispose();
        mesh.dispose();
      }
    },
    [cast],
  );
  useFrame((_, delta) => {
    if (!cast) return;
    const {
      sites,
      meshes,
      birds,
      sharks,
      crocs,
      rays,
      prey,
      palette,
      forage,
      routes,
      monkeys,
      push,
      position,
      tangent,
    } = cast;
    const tm = floraGlobals.uTime.value,
      level = coastalClock.tide;
    for (const mesh of meshes) mesh.count = 0;
    if (genesis.running && genesis.frame.wildlife < 0.5) return;
    const dt = Math.min(delta, 0.064) * (useTerritoryStore.getState().reducedMotion ? 0.18 : 1);
    sites.forEach((s, i) => {
      feed(s, dt, mud, impact);
      const { p, yaw, pitch, center: c } = s;
      if (s.hunter === "raptor" && birds)
        push(birds, p.x, p.y + (mud ? level : terrainHeight(p.x, p.z)) + 1.5, p.z, yaw, pitch, 3.35);
      if (s.hunter === "shark" && sharks)
        push(sharks, p.x, deep ? p.y + 0.43 * Math.sin(tm + i) : level - 1.12, p.z, yaw, 0, deep ? 2.6 : 1.85);
      if (s.hunter === "croc" && crocs) {
        push(crocs, p.x, level - 0.36, p.z, yaw, 0, 2.28);
        if (Math.floor((s.elapsed - dt) * 1.7) !== Math.floor(s.elapsed * 1.7))
          impact(p.x - 5 * Math.sin(yaw), p.z - 5 * Math.cos(yaw), 0.34);
      }
      if (rays) {
        const a = tm * 0.15 + i * 7.1,
          x = c.x + 30 * Math.sin(a),
          z = c.z + 23 * Math.cos(a);
        push(
          rays,
          x,
          deep ? shelf(x, z) + 5.2 + Math.sin(2 * a) * 1.45 : level - 2.6,
          z,
          a + Math.PI / 2,
          0,
          deep ? 2.25 : 1.67,
        );
      }
      s.prey.forEach((f, j) => {
        if (f.absent > 0) return;
        const { x, z } = f.p;
        const leap = Math.max(0, f.jump);
        const y = deep
          ? c.y + Math.sin(j + tm * 0.7) * 2.2
          : mud
            ? level - 1.27 - 0.29 * Math.sin(j + tm * 0.7) + 23 * leap * (1 - leap)
            : terrainHeight(x, z) + 0.08;
        const tilt = leap > 0 ? Math.atan2(46 * leap - 23, 10) : 0;
        if (coast) prey.setColorAt(prey.count, palette[(i + j * 3) % palette.length]);
        push(prey, x, y, z, f.heading, tilt, (mud ? 0.54 : deep ? 0.82 : 1.12) + 0.16 * Math.sin(3 * i + j));
      });
      s.food.forEach(({ p, remaining }, j) => {
        push(
          forage,
          p.x,
          deep ? c.y : mud ? level - 1.05 : terrainHeight(p.x, p.z) + 0.16,
          p.z,
          j,
          0,
          0.49 * remaining,
        );
      });
    });
    if (monkeys)
      routes.forEach(({ curve }, i) => {
        const phase = tm * 0.31 + i * 2.4,
          u = 0.52 + 0.31 * Math.sin(phase);
        curve.getPointAt(u, position);
        curve.getTangentAt(u, tangent);
        const facing = Math.sign(Math.cos(phase)) || 1;
        push(
          monkeys,
          position.x,
          position.y,
          position.z,
          Math.atan2(facing * tangent.x, facing * tangent.z),
          -Math.asin(tangent.y) * facing,
          2.35,
        );
      });
    if (prey.instanceColor) prey.instanceColor.needsUpdate = true;
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      {cast?.meshes.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </>
  );
}
