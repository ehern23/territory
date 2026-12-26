import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { accountIds, accountPosition } from "@/three/layout";
import { moviePose } from "@/three/movieShots";
import { portraitOverview } from "@/three/overviewFrame";

/** How many crowns are on screen, between the top bar and the territory sheet. */
function inFrame(frame: ReturnType<typeof portraitOverview>, aspect: number) {
  const camera = new THREE.PerspectiveCamera(38, aspect, 1, 9000);
  camera.position.setFromSphericalCoords(frame.distance, frame.polar, frame.azimuth).add(frame.target);
  camera.lookAt(frame.target);
  camera.updateMatrixWorld();
  return accountIds().filter((id) => {
    const p = accountPosition(id);
    const v = new THREE.Vector3(p.x, p.y + 110, p.z).project(camera);
    return Math.abs(v.x) < 0.9 && v.y > -0.35 && v.y < 0.7;
  }).length;
}

describe("the territory on an upright phone", () => {
  for (const [w, h] of [[360, 640], [360, 740], [390, 844], [430, 932]]) {
    it(`rests with at least six of the eight accounts in frame at ${w}x${h}`, () => {
      expect(inFrame(portraitOverview(), w / h)).toBeGreaterThanOrEqual(6);
    });
    it(`keeps at least five in the tour's opening move at ${w}x${h}`, () => {
      const pose = moviePose({ on: "territory", turn: -0.04, close: 0.84 }, w / h, true)!;
      expect(inFrame(pose, w / h)).toBeGreaterThanOrEqual(5);
    });
  }
});
