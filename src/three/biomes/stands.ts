import * as T from "three";

/**
 * Which plants of a tidal stand to draw, and how finely.
 *
 * A stand used to be one draw of every plant in the bay at full detail,
 * including those behind the camera: 5 million triangles a frame under the
 * kelp and 11 million in the mangroves. Now a plant is drawn only if it can be
 * in the picture, and past `detail` metres it is a simpler build of the same
 * plant, chosen where the parts left out are about a pixel wide.
 */

export interface Spot {
  x: number;
  y: number;
  z: number;
  h: number;
}

export interface Reach {
  /** Metres at which the simpler build takes over. */
  detail: number;
  /** Nothing farther than this is visible. */
  limit: number;
  /** A sphere round the plant: its centre above the foot and its radius, both in plant heights. */
  middle: number;
  radius: number;
}

const sphere = new T.Sphere();

/**
 * Sort the visible plants into `near` and `far`, closest first, so the front
 * ones hide what is behind them before it is shaded. `slack` widens the view
 * by that many metres, for a caller that does not re-sort on every frame.
 */
export function sortStand(spots: readonly Spot[], eye: T.Vector3, view: T.Frustum, reach: Reach, slack: number, near: number[], far: number[]) {
  near.length = far.length = 0;
  const range = new Map<number, number>();
  spots.forEach(({ x, y, z, h }, i) => {
    sphere.center.set(x, y + h * reach.middle, z);
    const d = sphere.center.distanceTo(eye);
    sphere.radius = h * reach.radius + slack + d * TURN;
    if (d - sphere.radius > reach.limit || !view.intersectsSphere(sphere)) return;
    range.set(i, d);
    (d < reach.detail ? near : far).push(i);
  });
  const closest = (a: number, b: number) => range.get(a)! - range.get(b)!;
  near.sort(closest);
  far.sort(closest);
}

/** The view may turn this far, in radians, and move this many metres before a stand is sorted again. */
export const TURN = 0.03;
export const STEP = 3;

/** Remembers the view a stand was last sorted for. */
export class ViewWatch {
  private readonly at = new T.Vector3(Infinity, 0, 0);
  private readonly facing = new T.Quaternion();
  private readonly lens = new T.Matrix4();

  /** True, once, when the view has changed enough to sort again. */
  moved(camera: T.Camera) {
    const same =
      camera.position.distanceToSquared(this.at) < STEP * STEP &&
      camera.quaternion.angleTo(this.facing) < TURN &&
      camera.projectionMatrix.equals(this.lens);
    if (same) return false;
    this.at.copy(camera.position);
    this.facing.copy(camera.quaternion);
    this.lens.copy(camera.projectionMatrix);
    return true;
  }
}
