import * as THREE from "three";
import { WORLD_CENTER } from "./layout";

/**
 * Where the territory rests on an upright phone. The valley is far wider than
 * the screen. Backing away until all eight accounts fit was tried: the crowns
 * became too small to read on land, and vanished in the mangrove's haze and
 * the kelp's water. So the camera keeps its distance and turns to look along
 * the valley instead of across it, which has six in frame rather than four.
 * The row of logos above the territory sheet reaches the rest.
 */
const PORTRAIT = { x: 200, y: 70, z: 150, distance: 1560, polar: 1.27, azimuth: 0.3 };

export const isPortrait = (aspect: number) => aspect < 0.9;

export function portraitOverview() {
  return {
    target: new THREE.Vector3(WORLD_CENTER.x + PORTRAIT.x, PORTRAIT.y, WORLD_CENTER.z + PORTRAIT.z),
    distance: PORTRAIT.distance,
    polar: PORTRAIT.polar,
    azimuth: PORTRAIT.azimuth,
  };
}
