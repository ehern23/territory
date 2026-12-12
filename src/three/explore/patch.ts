import type { Camera, Vector3 } from "three";

// Drei's controls tick at -1. Set the walking lens before any world systems run at 0.
export const WALK_CAMERA_PRIORITY = -0.5;

/** Anchor the toroidal layer ahead of the active camera without moving any individual plant. */
export function patchCenter(camera: Camera, size: number, target: Vector3) {
  camera.getWorldDirection(target);
  target.y = 0;
  if (target.lengthSq() > 1e-4) target.normalize();
  else target.set(0, 0, 0);
  target.multiplyScalar(size * 0.3);
  target.x += camera.position.x;
  target.z += camera.position.z;
  return target;
}
