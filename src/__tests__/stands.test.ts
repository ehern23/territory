import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { fronds, garden, stilts } from "@/three/biomes/garden";
import { sortStand, STEP, TURN, ViewWatch, type Reach } from "@/three/biomes/stands";

const reach: Reach = { detail: 300, limit: 1990, middle: 0.5, radius: 0.85 };
const camera = () => {
  const c = new THREE.PerspectiveCamera(38, 16 / 9, 1, 9000);
  c.updateMatrixWorld();
  return c;
};
const frustum = (c: THREE.Camera) => new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
const at = (x: number, z: number, h = 40) => ({ x, y: 0, z, h });
const sort = (spots: ReturnType<typeof at>[], c = camera(), r = reach) => {
  const near: number[] = [];
  const far: number[] = [];
  sortStand(spots, c.position, frustum(c), r, STEP, near, far);
  return { near, far };
};

describe("tidal stands", () => {
  it("draws what is ahead, closest first, and simplifies what is far", () => {
    // The camera looks down -z.
    expect(sort([at(0, -200), at(0, 200), at(0, -900), at(0, -80), at(0, -500)])).toEqual({ near: [3, 0], far: [4, 2] });
  });

  it("drops what the water hides, unless there is no limit", () => {
    expect(sort([at(0, -2100)]).far).toEqual([]);
    expect(sort([at(0, -2100)], camera(), { ...reach, limit: Infinity }).far).toEqual([0]);
  });

  it("keeps every plant with any part on screen", () => {
    for (const kelp of [true, false]) {
      const plants = garden(kelp);
      const c = camera();
      c.position.set(-60, 16, 150);
      c.lookAt(40, 34, -120);
      c.updateMatrixWorld();
      const view = frustum(c);
      const { near, far } = sort(plants, c, { ...reach, limit: Infinity });
      const drawn = new Set([...near, ...far]);
      const p = new THREE.Vector3();
      plants.forEach(({ x, y, z, h }, i) => {
        const seen = [0, 0.25, 0.5, 0.75, 1].some((f) => view.containsPoint(p.set(x, y + h * f, z)));
        if (seen) expect(drawn.has(i)).toBe(true);
      });
      expect(drawn.size).toBeLessThan(plants.length * 0.6);
    }
  });

  it("sorts again only once the view has really changed", () => {
    const c = camera();
    const watch = new ViewWatch();
    expect(watch.moved(c)).toBe(true);
    expect(watch.moved(c)).toBe(false);
    c.position.x += STEP * 0.5;
    expect(watch.moved(c)).toBe(false);
    c.position.x += STEP;
    expect(watch.moved(c)).toBe(true);
    c.rotateY(TURN * 1.5);
    expect(watch.moved(c)).toBe(true);
    c.fov = 30;
    c.updateProjectionMatrix();
    expect(watch.moved(c)).toBe(true);
  });

  it("builds the far plants on the same lines, for much less", () => {
    const box = (g: THREE.BufferGeometry) => {
      g.computeBoundingBox();
      return g.boundingBox!;
    };
    const cases = [
      [fronds(202, 4, 15), fronds(202, 4, 15, 3, false), 0.06],
      [stilts(904), stilts(904, 4, 5), 1],
    ] as const;
    for (const [fine, plain, slack] of cases) {
      expect(plain.index!.count).toBeLessThan(fine.index!.count * 0.56);
      expect(box(plain).min.distanceTo(box(fine).min)).toBeLessThan(slack);
      expect(box(plain).max.distanceTo(box(fine).max)).toBeLessThan(slack);
    }
  });
});
