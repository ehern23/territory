import * as THREE from "three";
import { FEATHERS, featherGeometry, featherMaterial, layFeathers, makeJoints, poseWing } from "./feathers";
import { NECK, bodyGeometry, bodyMaterial, eyeGeometry, faceGeometry, footGeometry, glintGeometry, plainMaterial, thighGeometry } from "./plumage";
import { HABITS, type GuideBody } from "./body";
import { restPose, type FalconPose } from "./pose";

/**
 * The falcon as one object: give it a pose, a body attitude and somewhere to
 * look, and call `update`. It knows nothing about the forest or the story.
 */

/** Height of the body's centre above whatever it stands on. */
export const STAND_HEIGHT = HABITS.falcon.stand;

const HIP = new THREE.Vector3(0.095, -0.13, -0.13);
const ANKLE = 0.15;

const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const qi = new THREE.Quaternion();
const ql = new THREE.Quaternion();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const m1 = new THREE.Matrix4();

export class FalconModel implements GuideBody {
  readonly root = new THREE.Group();
  readonly pose: FalconPose = restPose();
  /** Which way the head faces, in the world. */
  readonly gaze = new THREE.Quaternion();
  /** Where a letter hangs, in the talons. */
  readonly grip = new THREE.Group();
  breath = 0;
  onStone = false;
  compression = 0;
  private branchFoot: THREE.BufferGeometry;
  private stoneFoot: THREE.BufferGeometry;

  private head = { value: new THREE.Vector4(0, 0, 0, 1) };
  private breathU = { value: 0 };
  private tuck = { value: new THREE.Vector3() };
  private load = { value: 0 };
  private joints = makeJoints();
  private feathers: THREE.InstancedMesh;
  private face = new THREE.Group();
  private arms: THREE.Mesh[] = [];
  private thighs: THREE.Mesh[] = [];
  private feet: THREE.Mesh[] = [];
  private disposables: { dispose(): void }[] = [];

  constructor() {
    const keep = <T extends { dispose(): void }>(d: T) => {
      this.disposables.push(d);
      return d;
    };
    const bodyMat = keep(bodyMaterial({ uHead: this.head, uBreath: this.breathU, uTuck: this.tuck }));
    const skin = keep(plainMaterial("skin", 0.42));
    const down = keep(plainMaterial("down", 0.86));
    const eyeMat = keep(new THREE.MeshPhysicalMaterial({ color: "#0c0806", roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.6 }));
    const glintMat = keep(new THREE.MeshBasicMaterial({ color: "#fffaf0" }));

    this.root.add(new THREE.Mesh(keep(bodyGeometry()), bodyMat));
    this.face.position.copy(NECK);
    const offset = new THREE.Group();
    offset.position.copy(NECK).negate();
    offset.add(new THREE.Mesh(keep(faceGeometry()), skin), new THREE.Mesh(keep(eyeGeometry()), eyeMat), new THREE.Mesh(keep(glintGeometry()), glintMat));
    this.face.add(offset);
    this.root.add(this.face);

    this.feathers = new THREE.InstancedMesh(keep(featherGeometry()), keep(featherMaterial({ uLoad: this.load })), FEATHERS.length);
    this.feathers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.root.add(this.feathers);

    const armGeo = keep(armGeometry());
    const thigh = keep(thighGeometry());
    const foot = this.branchFoot = keep(footGeometry());
    this.stoneFoot = keep(footGeometry(true));
    const band = keep(new THREE.TorusGeometry(0.024, 0.0075, 10, 28));
    band.rotateX(Math.PI / 2);
    band.translate(0, 0.1, -0.015);
    const gold = keep(new THREE.MeshStandardMaterial({ color: "#e2b95c", metalness: 1, roughness: 0.22, envMapIntensity: 1.5 }));
    for (const side of [1, -1]) {
      for (let b = 0; b < 3; b++) {
        const arm = new THREE.Mesh(armGeo, down);
        arm.userData = { side, b };
        arm.matrixAutoUpdate = false;
        this.arms.push(arm);
        this.root.add(arm);
      }
      const t = new THREE.Mesh(thigh, down);
      const f = new THREE.Mesh(foot, skin);
      // One leg wears a gold band, as a falconer's bird does.
      if (side < 0) f.add(new THREE.Mesh(band, gold));
      this.thighs.push(t);
      this.feet.push(f);
      this.root.add(t, f);
    }
    this.root.add(this.grip);
    this.root.traverse((o) => {
      o.frustumCulled = false;
      o.raycast = () => undefined;
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = false;
      }
    });
  }

  update() {
    const p = this.pose;
    this.load.value = p.load;
    this.breathU.value = this.breath;

    poseWing(p, this.joints);
    layFeathers(this.feathers, p, this.joints);
    for (const arm of this.arms) {
      const { side, b } = arm.userData as { side: number; b: number };
      const { points, frames } = this.joints;
      v1.copy(points[b + 1]).sub(points[b]);
      const len = v1.length();
      v1.divideScalar(len);
      v2.copy(frames[b].up);
      v3.crossVectors(v1, v2).normalize();
      v2.crossVectors(v3, v1);
      // The unit arm: long axis Y, thickness Z, chord X.
      // Closed, the arm sinks into the flank and the feathers cover it.
      const slim = 1 - 0.85 * THREE.MathUtils.smoothstep(p.fold, 0.5, 1);
      const thick = [0.05, 0.036, 0.02][b] * slim;
      const chord = [0.1, 0.085, 0.055][b] * slim;
      m1.makeBasis(v3.multiplyScalar(chord), v1.multiplyScalar(len), v2.multiplyScalar(thick));
      v1.copy(points[b]);
      v1.x *= 0.35 + 0.65 * slim;
      m1.setPosition(v1);
      if (side < 0) {
        // Mirror across the body, keeping the winding by flipping the chord too.
        const e = m1.elements;
        e[4] = -e[4];
        e[8] = -e[8];
        e[12] = -e[12];
        e[1] = -e[1];
        e[2] = -e[2];
      }
      arm.matrix.copy(m1);
      arm.matrixWorldNeedsUpdate = true;
    }

    // The head keeps its own counsel: level and steady whatever the body does.
    qi.copy(this.root.quaternion).invert();
    q1.copy(qi).multiply(this.gaze);
    // …within what a neck can do.
    const angle = 2 * Math.acos(Math.min(1, Math.abs(q1.w)));
    const limit = 2.1;
    if (angle > limit) q1.slerp(q2.identity(), 1 - limit / angle);
    if (q1.w < 0) q1.set(-q1.x, -q1.y, -q1.z, -q1.w);
    this.head.value.set(q1.x, q1.y, q1.z, q1.w);
    this.face.quaternion.copy(q1);
    // The further the neck has to bend, the closer the head is drawn in over the shoulders.
    const drawn = THREE.MathUtils.smoothstep(2 * Math.acos(q1.w), 0.35, 1.3);
    v1.set(0, 0, 1).applyQuaternion(q1);
    this.tuck.value.copy(v1).multiplyScalar(-0.13 * drawn).add(v2.set(0, 0, 0.035 * drawn));
    this.face.position.copy(NECK).add(this.tuck.value);

    // Its feet are set square to the way it faces, side by side along the branch.
    v1.set(0, 0, 1).applyQuaternion(this.root.quaternion);
    ql.setFromAxisAngle(UP, Math.atan2(v1.x, v1.z)).premultiply(qi);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1;
      const hip = v1.set(HIP.x * side, HIP.y, HIP.z);
      // Where the foot goes, in body space: under the body in the world's terms, thrown forward, or tucked.
      const ground = v2.set(0.085 * side, -STAND_HEIGHT, 0).applyQuaternion(ql);
      const lunge = v3.set(0.11 * side, -0.4, 0.3);
      ground.lerp(lunge, p.reach);
      const foot = this.feet[i];
      foot.geometry = this.onStone ? this.stoneFoot : this.branchFoot;
      // Absorb the landing with the legs. Both planted toes stay at the
      // stone surface even when the breast dips.
      if (this.onStone) ground.addScaledVector(v3.copy(UP).applyQuaternion(qi), this.compression);
      foot.position.set(0.07 * side, -0.17, -0.42).lerp(ground, p.stand);
      q2.setFromAxisAngle(v3.set(1, 0, 0), 1.25);
      q1.copy(ql);
      q1.slerp(new THREE.Quaternion().setFromAxisAngle(v3.set(1, 0, 0), -0.75), p.reach);
      foot.quaternion.copy(q2).slerp(q1, p.stand);
      v3.set(0, ANKLE, -0.02).applyQuaternion(foot.quaternion).add(foot.position);
      const thigh = this.thighs[i];
      thigh.position.copy(hip);
      v3.sub(hip);
      const len = v3.length();
      thigh.quaternion.setFromUnitVectors(UP, v3.divideScalar(len));
      thigh.scale.set(1, len, 1);
    }
    this.grip.position.copy(this.feet[0].position).add(this.feet[1].position).multiplyScalar(0.5);
    this.grip.quaternion.copy(this.feet[0].quaternion);
  }

  dispose() {
    this.feathers.dispose();
    for (const d of this.disposables) d.dispose();
  }
}

/** A soft, feathered limb one unit long up +Y, half a unit across. */
function armGeometry() {
  const g = new THREE.SphereGeometry(1, 16, 14);
  g.scale(1, 0.56, 1);
  g.translate(0, 0.5, 0);
  const n = g.attributes.position.count;
  const c = new THREE.Color("#f3efe6");
  g.setAttribute("color", new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
  return g;
}
