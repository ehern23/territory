import { useExploreStore } from "@/store/useExploreStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { groundCover, terrainHeight } from "../layout";
import type { Driver, Pose } from "./rig";

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const difference = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** One resident doe in the flagship clearing. Distances are staged for the
 * walking camera. See docs/forest-encounter.md for the biological reference. */
export function feedingDoe(home: { x: number; z: number }, az: number, trunk: number): Driver {
  const ax = Math.sin(az),
    azimuthZ = Math.cos(az);
  const x0 = home.x + ax * 34 + azimuthZ * 4;
  const z0 = home.z + azimuthZ * 34 - ax * 4;
  const p: Pose = { x: x0, z: z0, visible: true, speed: 0, yaw: az + 1.4, graze: 1, gaze: 0 };
  let memory = 0,
    nextMove = 0,
    settle = 0,
    time = 0,
    lastX = 0,
    lastZ = 0;
  let tx = x0,
    tz = z0;
  let withdrawing = false;
  return ({ dt, camera }) => {
    const ex = useExploreStore.getState();
    const still = useTerritoryStore.getState().reducedMotion;
    const x = camera.position.x,
      z = camera.position.z;
    const horizontal = ex.active && !ex.flying ? Math.hypot(x - p.x, z - p.z) : Infinity;
    const distance = horizontal < 20 && Math.abs(camera.position.y - terrainHeight(p.x, p.z)) < 7 ? horizontal : Infinity;
    time += dt;
    memory = Math.max(0, memory - dt);
    nextMove = Math.max(0, nextMove - dt);
    settle = Math.max(0, settle - dt);

    // The alert radius is wider immediately after a disturbance. Remember
    // the last sighting while watching, even after the walker disappears.
    if (distance < (memory ? 20 : 17)) {
      lastX = x;
      lastZ = z;
      memory = 4;
    }
    if (!still && distance < 9 && p.graze < 0.3 && !nextMove) {
      // Bias the retreat towards the side already faced. Test the route,
      // not just the destination, against the giant and the water.
      const away = Math.atan2(p.x - x, p.z - z);
      const side = Math.sign(difference(away, p.yaw)) || 1;
      for (const offset of [0.81 * side, 0, -0.81 * side, 1.48 * side, -1.48 * side]) {
        const dx = Math.sin(away + offset),
          dz = Math.cos(away + offset);
        let clear = true;
        for (let d = 2; d <= 12; d += 2) {
          const u = p.x + dx * d,
            v = p.z + dz * d;
          const radius = Math.hypot(u - home.x, v - home.z);
          if (radius > 47 || radius < trunk + 3 || groundCover(u, v).water > 0.1) {
            clear = false;
            break;
          }
        }
        if (!clear) continue;
        tx = p.x + dx * 12;
        tz = p.z + dz * 12;
        withdrawing = true;
        break;
      }
      nextMove = 2;
    }

    // Stay alert at the new patch. Once undisturbed, feed there, then walk
    // back towards the preferred feeding area rather than snapping home.
    if (!memory && !withdrawing && !still && !settle && Math.hypot(x0 - p.x, z0 - p.z) > 2) {
      tx = x0;
      tz = z0;
    }
    if (memory && !withdrawing) {
      tx = p.x;
      tz = p.z;
      settle = 8;
    }
    const remaining = Math.hypot(tx - p.x, tz - p.z);
    if (remaining < 0.34 && withdrawing) {
      withdrawing = false;
      settle = 9;
    }
    const walk = !still && remaining > 0.34;
    const turn = walk ? difference(p.yaw, Math.atan2(tx - p.x, tz - p.z)) : 0;
    const rotation = clamp(turn, -2.4 * dt, 2.4 * dt);
    p.yaw += rotation;
    const desired = walk ? Math.min(withdrawing ? 3.3 : 1.14, remaining * 2) * Math.max(0.04, Math.cos(turn)) : 0;
    p.speed += clamp(desired - p.speed, -dt * 8, dt * 5);
    p.x += Math.sin(p.yaw) * p.speed * dt;
    p.z += Math.cos(p.yaw) * p.speed * dt;
    const feeding = !walk && memory === 0;
    const lower = feeding ? 0.96 + 0.04 * Math.sin(time * 2.8) : 0;
    p.graze += (lower - p.graze) * (1 - Math.exp(-dt * (feeding ? 2.2 : 8)));
    const look = memory ? clamp(difference(p.yaw, Math.atan2(lastX - p.x, lastZ - p.z)), -1.2, 1.2) : 0;
    p.gaze = (p.gaze ?? 0) + (look * (withdrawing ? 0.25 : 1) - (p.gaze ?? 0)) * (1 - Math.exp(-dt * 6));
    return p;
  };
}

/** Two-link hoof placement. During stance the hoof moves backwards by the
 * distance the body advances. The airborne return clears the ground. */
export function hoof(phase: number, stride: number, moving: number, hip: number, upper: number, lower: number, fold: number) {
  const t = (phase / (2 * Math.PI)) % 1;
  const swing = Math.max(0, (t - 0.55) / 0.45);
  const reach = (t < 0.55 ? 0.275 - t : 0.275 * -Math.cos(Math.PI * swing)) * stride * moving;
  const drop = hip - Math.sin(Math.PI * swing) * 0.14 * moving;
  const cosine = (drop * drop + reach * reach - upper * upper - lower * lower) / (2 * upper * lower);
  const knee = Math.acos(clamp(cosine, -1, 1)) * fold;
  const shoulder = Math.atan2(-reach, drop) - Math.atan2(lower * Math.sin(knee), upper + lower * Math.cos(knee));
  return { shoulder, knee };
}
