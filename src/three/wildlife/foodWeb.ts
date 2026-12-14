import { Vector3, MathUtils } from "three";
import { createRng } from "@/lib/random";
import type { BiomeId } from "../biomes/biomes";

export type Hunter = "shark" | "croc" | "raptor";
export type Forager = { p: Vector3; heading: number; absent: number; jump: number; patch: number; speed: number };
export type FeedingSite = {
  center: Vector3;
  hunter: Hunter;
  p: Vector3;
  yaw: number;
  pitch: number;
  lock: number;
  rest: number;
  elapsed: number;
  food: { p: Vector3; remaining: number }[];
  prey: Forager[];
  consumed: number;
  catches: number;
  nextLeap: number;
};
// Every site has a local, replenishing resource, foragers and one hunter.
// Animals leaving the site are replaced by visitors from outside the camera area.
export function feedingSite(id: BiomeId, i: number, center: Vector3, count: number): FeedingSite {
  const rng = createRng(1198 + i * 153);
  const position = (r: number) => center.clone().add(new Vector3(rng.range(-r, r), 0, rng.range(-r, r)));
  return {
    center,
    hunter: id === "kelp" ? "shark" : id === "mangrove" ? (["croc", "shark", "raptor"] as const)[i % 3] : "raptor",
    p: position(33),
    yaw: rng.next() * 6.28,
    pitch: 0,
    lock: -1,
    rest: 3 + (i % 5) * 2,
    elapsed: 0,
    food: Array.from({ length: 6 }, () => ({ p: position(24), remaining: 1 })),
    prey: Array.from({ length: count }, (_, j) => ({
      p: position(26),
      heading: rng.next() * 6.28,
      absent: 0,
      jump: 0,
      patch: j % 6,
      speed: rng.range(0.72, 1.21),
    })),
    consumed: 0,
    catches: 0,
    nextLeap: 0,
  };
}
function turn(yaw: number, dx: number, dz: number, limit: number) {
  const d = Math.atan2(dx, dz) - yaw;
  return yaw + MathUtils.clamp(Math.atan2(Math.sin(d), Math.cos(d)), -limit, limit);
}
export function feed(
  s: FeedingSite,
  dt: number,
  coast: boolean,
  splash: (x: number, z: number, weight: number) => void,
) {
  s.elapsed += dt;
  s.rest -= dt;
  for (const a of s.food) a.remaining = Math.min(1, a.remaining + dt * 0.038);
  if (s.rest <= 0 && s.lock < 0) {
    let best = Infinity;
    s.prey.forEach((f, index) => {
      const d = f.p.distanceToSquared(s.p);
      if (!f.absent && d < best) {
        best = d;
        s.lock = index;
      }
    });
  }
  const target = s.prey[s.lock];
  const bird = s.hunter === "raptor";
  const dest = target?.p ?? s.center;
  const dx = dest.x - s.p.x,
    dz = dest.z - s.p.z,
    d = Math.hypot(dx, dz);
  const steer = target ? 0 : Math.atan2(35, Math.max(-60, d - 46));
  s.yaw = turn(
    s.yaw,
    dx * Math.cos(steer) + dz * Math.sin(steer),
    dz * Math.cos(steer) - dx * Math.sin(steer),
    dt * (target ? 3.35 : 1.5),
  );
  const pace = target ? (bird ? 26 : s.hunter === "shark" ? 18 : 13) : bird ? 13 : 6;
  s.p.x += dt * pace * Math.sin(s.yaw);
  s.p.z += dt * pace * Math.cos(s.yaw);
  if (bird) {
    const alt = target ? Math.min(35, d * 0.72) : 36 + 5 * Math.sin(s.elapsed);
    s.pitch = MathUtils.clamp((s.p.y - s.center.y - alt) * 0.074, -0.8, 0.8);
    s.p.y += MathUtils.clamp(s.center.y + alt - s.p.y, -29 * dt, 13 * dt);
  }
  if (target && d < (bird ? 3 : 6) && (!bird || s.p.y - s.center.y < 4)) {
    target.absent = 16 + s.lock * 0.75;
    s.catches++;
    s.rest = 11 + (s.catches % 4) * 4;
    s.lock = -1;
    if (coast) splash(target.p.x, target.p.z, 1.3);
  } else if (target && s.rest < -9) {
    s.rest = 5;
    s.lock = -1;
  }
  for (let i = 0; i < s.prey.length; i++) {
    const f = s.prey[i];
    if (f.absent > 0) {
      f.absent = Math.max(0, f.absent - dt);
      if (!f.absent) {
        f.p.copy(s.center);
        f.p.x += 37 * Math.sin(i);
        f.p.z += 37 * Math.cos(i);
        f.jump = 0;
      }
      continue;
    }
    const patch = s.food[f.patch],
      awayX = f.p.x - s.p.x,
      awayZ = f.p.z - s.p.z;
    const flee = !!target && awayX ** 2 + awayZ ** 2 < 245;
    if (flee && coast && f !== target && f.jump === 0 && s.elapsed >= s.nextLeap) {
      f.jump = 0.01;
      s.nextLeap = s.elapsed + 9;
    }
    if (f.jump > 0) {
      f.jump += dt;
      if (f.jump >= 1) {
        splash(f.p.x, f.p.z, 0.82);
        f.jump = -5;
      }
    } else if (f.jump < 0) f.jump = Math.min(0, f.jump + dt);
    if (!flee && f.p.distanceToSquared(patch.p) < 8) {
      if (patch.remaining > 0.12) {
        s.consumed++;
        patch.remaining -= 0.12;
      }
      f.patch = (f.patch + 1 + (i % 4)) % s.food.length;
    }
    const home = f.p.distanceToSquared(s.center) > 80 ** 2;
    const goal = home ? s.center : patch.p;
    let tx = flee && !home ? awayX : goal.x - f.p.x,
      tz = flee && !home ? awayZ : goal.z - f.p.z;
    // Separate neighbors within a body length. Only compare this small local school.
    if (s.hunter !== "raptor" || coast) {
      for (const other of s.prey) {
        if (other === f || other.absent) continue;
        const x = f.p.x - other.p.x,
          z = f.p.z - other.p.z;
        const d2 = x * x + z * z;
        if (d2 >= 12) continue;
        const repulsion = ((12 - d2) * 2) / (0.4 + d2);
        tx += repulsion * x;
        tz += repulsion * z;
      }
    }
    f.heading = turn(f.heading, tx, tz, dt * (flee ? 5.2 : 2.3)) + 0.34 * dt * Math.sin(i * 2.7 + s.elapsed * 2.5);
    const v = f.speed * (flee ? 10 : coast ? 4.8 : 2.7);
    f.p.x += v * dt * Math.sin(f.heading);
    f.p.z += v * dt * Math.cos(f.heading);
  }
}
