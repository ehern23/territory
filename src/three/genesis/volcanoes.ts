import * as THREE from "three";
import { terrainHeight } from "../layout";

/** Peaks that erupt. Three of the tallest in the ranges behind the valley, well apart. */
export const VOLCANO_COUNT = 3;
let volcanoCache: THREE.Vector3[] | null = null;
export function getVolcanoes(): THREE.Vector3[] {
  if (volcanoCache) return volcanoCache;
  const peaks: THREE.Vector3[] = [];
  for (let z = -1700; z <= -650; z += 50) {
    for (let x = -1500; x <= 1500; x += 50) {
      const y = terrainHeight(x, z);
      if (y < 260) continue;
      let top = true;
      for (const [dx, dz] of [
        [60, 0],
        [-60, 0],
        [0, 60],
        [0, -60],
        [45, 45],
        [-45, 45],
        [45, -45],
        [-45, -45],
      ]) {
        if (terrainHeight(x + dx, z + dz) > y) {
          top = false;
          break;
        }
      }
      if (top) peaks.push(new THREE.Vector3(x, y, z));
    }
  }
  // Tall and near enough to read from the valley, then keep them apart.
  peaks.sort((a, b) => b.y - Math.abs(b.z + 1000) * 0.25 - (a.y - Math.abs(a.z + 1000) * 0.25));
  const picked: THREE.Vector3[] = [];
  for (const p of peaks) {
    if (picked.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 620)) picked.push(p);
    if (picked.length === VOLCANO_COUNT) break;
  }
  // A territory without ranges still gets its fire, from the far side of the valley.
  const fallback = [
    [-700, -1150],
    [150, -1300],
    [900, -1100],
  ];
  while (picked.length < VOLCANO_COUNT) {
    const [x, z] = fallback[picked.length];
    picked.push(new THREE.Vector3(x, terrainHeight(x, z), z));
  }
  volcanoCache = picked;
  return picked;
}

