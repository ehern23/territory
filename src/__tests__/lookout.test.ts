import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { HABITS } from "@/three/falcon/body";
import { lairSite, lookout, sillRocks } from "@/three/falcon/lair";
import { moviePose } from "@/three/movieShots";

describe("the portrait at the lookout", () => {
  const { mouth, yaw } = lairSite();
  const { stand } = lookout("falcon", HABITS.falcon.wild);
  const feet = stand!.point;
  const stone = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const obstacles = sillRocks().map((g) => new THREE.Mesh(g, stone));
  const local = (point: THREE.Vector3) =>
    point
      .clone()
      .sub(mouth)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), -yaw);

  it.each([
    [1440, 900, 0],
    [768, 1024, 355],
    [390, 844, 268],
    [360, 740, 205],
    [360, 720, 180],
    [360, 640, 132],
  ])("keeps the crown and both feet visible at %i × %i", (w, h, top) => {
    const pose = moviePose({ on: "lookout" }, w / h, w < 768, top ? top / h : undefined)!;
    const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 5000);
    camera.position.setFromSphericalCoords(pose.distance, pose.polar, pose.azimuth).add(pose.target);
    camera.lookAt(pose.target);
    camera.updateMatrixWorld();
    const eye = local(camera.position);
    // Toe joints on either side of the model origin and the white crown.
    for (const [side, height] of [
      [-0.136, 0.032],
      [0.136, 0.032],
      [0, 1.55],
    ]) {
      const point = new THREE.Vector3(side, height, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), stand!.yaw).add(feet);
      const direction = local(point).sub(eye);
      const ray = new THREE.Raycaster(eye, direction.clone().normalize(), 0, direction.length());
      expect(ray.intersectObjects(obstacles, false)).toHaveLength(0);
      const screen = point.project(camera);
      expect(Math.abs(screen.x)).toBeLessThan(0.94);
      expect(screen.y).toBeLessThan(0.99);
      if (top) expect((1 - screen.y) * 0.5 * h).toBeLessThan(top);
      else expect(screen.x).toBeGreaterThan(0.23);
    }
  });
});
