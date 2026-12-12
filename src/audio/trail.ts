import { groundCover, lakeDistance, LAKE, riverAt, riverWidthAt } from "@/three/layout";
import { playStep, setTrailMix, useSoundStore } from "./sound";

// The explore yaw is a rotation from -Z. Project the nearest water on the
// listener's right axis. At the waterline the sound spreads across both ears.
export function waterAtEar(dx: number, dz: number, shore: number, yaw: number, altitude: number) {
  const distance = Math.hypot(Math.max(0, shore), altitude);
  const proximity = Math.max(0, 1 - distance / 48);
  const side = (Math.cos(yaw) * dx - Math.sin(yaw) * dz) / Math.max(1, Math.hypot(dx, dz));
  return { level: proximity * proximity, pan: side * Math.min(0.78, Math.max(0, shore) / 9) };
}

export function trailAt(x: number, z: number, yaw: number, altitude: number) {
  const hit = riverAt(x, z);
  const i = Math.min(Math.floor(hit.f), hit.river.path.length - 2);
  const a = hit.river.path[i],
    b = hit.river.path[i + 1];
  const bank = hit.d - riverWidthAt(hit.river, hit.f);
  const shore = (lakeDistance(x, z) - 1) * LAKE.radius;
  const water =
    shore < bank
      ? waterAtEar(LAKE.x - x, LAKE.z - z, shore, yaw, altitude)
      : waterAtEar(a.x + (b.x - a.x) * (hit.f - i) - x, a.y + (b.y - a.y) * (hit.f - i) - z, bank, yaw, altitude);
  const cover = groundCover(x, z);
  return {
    water: water.level * (shore < bank ? 0.4 : 1),
    pan: water.pan,
    shelter: Math.min(1, cover.trees) * Math.max(0, 1 - altitude / 35),
    surface: cover.water > 0.35 ? "water" : cover.rock > 0.46 ? "stone" : "duff",
  } as const;
}

let previous: { x: number; z: number } | undefined;
let elapsed = 1,
  stride = 0,
  side = -1;

export function leaveTrail() {
  previous = undefined;
  stride = 0;
  elapsed = 1;
  setTrailMix(0, 0, 0);
}

// Use actual displacement after collision handling. The world's compressed
// walking distances would otherwise turn a sprint into a rapid-fire click.
export function updateTrail(x: number, z: number, yaw: number, altitude: number, grounded: boolean, dt: number) {
  if (!useSoundStore.getState().on) {
    if (previous) leaveTrail();
    return;
  }
  const distance = previous ? Math.hypot(x - previous.x, z - previous.z) : 0;
  previous ??= { x, z };
  previous.x = x;
  previous.z = z;
  const speed = dt > 0 ? distance / dt : 0;
  stride = grounded && speed > 0.5 && speed < 100 ? stride + dt * Math.min(3.3, speed / 6.3) : 0;
  elapsed += dt;
  if (elapsed < 0.1 && stride < 1) return;
  elapsed = 0;
  const sample = trailAt(x, z, yaw, altitude);
  setTrailMix(sample.water, sample.pan, sample.shelter);
  if (stride >= 1) {
    stride -= 1;
    side *= -1;
    playStep(sample.surface, side, Math.min(1, speed / 36));
  }
}
