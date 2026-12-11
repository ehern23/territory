import { LAKE, lakeRadiusAt, terrainHeight } from "../layout";

/**
 * The lake as a quarter: how full it stands for a share of quota booked. The
 * basin is a shallow bowl, so a few metres of water move the shoreline a long
 * way, and at 100% it is the lake the territory has always had.
 */

/** Metres below full when nothing is booked. */
const EMPTY = 4.6;

/** Metres the surface stands below its full level. */
export function lakeDrop(share: number) {
  const s = Math.min(1, Math.max(0, share));
  return EMPTY * (1 - s);
}

/**
 * Where the water's edge would be for a share of quota: for each direction
 * from the middle of the lake, the first place the bed comes up to that level.
 */
export function shoreline(share: number, steps = 160): { x: number; y: number; z: number }[] {
  const level = LAKE.level - lakeDrop(share);
  const radii: number[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const far = lakeRadiusAt(a) * 1.04;
    let r = far;
    for (let k = 0.1; k <= 1; k += 0.01) {
      if (terrainHeight(LAKE.x + Math.cos(a) * far * k, LAKE.z + Math.sin(a) * far * k) >= level) {
        r = far * k;
        break;
      }
    }
    radii.push(r);
  }
  // A river's channel runs out past the shore: hold the line across its mouth.
  const smooth = radii.map((_, i) => {
    let sum = 0;
    let least = Infinity;
    for (let d = -5; d <= 5; d++) {
      const r = radii[(i + d + steps) % steps];
      sum += r;
      least = Math.min(least, r);
    }
    return Math.min(sum / 11, least * 1.16);
  });
  return smooth.map((r, i) => {
    const a = (i / steps) * Math.PI * 2;
    return { x: LAKE.x + Math.cos(a) * r, y: level, z: LAKE.z + Math.sin(a) * r };
  });
}
