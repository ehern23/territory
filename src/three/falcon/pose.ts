import * as THREE from "three";

/** Everything that shapes the falcon in one frame. Angles in radians. */
export interface FalconPose {
  /** 0 wings open … 1 folded away. */
  fold: number;
  /** Wing angle at the shoulder: up is positive. */
  flap: number;
  /** Extra angle at the wrist: the hand trails the arm. */
  hand: number;
  /** Wing pitch: positive raises the leading edge. */
  twist: number;
  /** Wings drawn back, 0 to 1: the stoop. */
  sweep: number;
  /** Load on the long feathers, -1 to 1. */
  load: number;
  /** Tail spread 0 to 1, and how far it is pressed down. */
  tail: number;
  tailPitch: number;
  /** 0 legs tucked away … 1 standing. */
  stand: number;
  /** Legs thrown forward to take hold, 0 to 1. */
  reach: number;
}

export const restPose = (): FalconPose => ({ fold: 1, flap: 0, hand: 0, twist: 0, sweep: 0, load: 0, tail: 0, tailPitch: 0, stand: 1, reach: 0 });
export const glidePose = (): FalconPose => ({ fold: 0, flap: 0.08, hand: -0.04, twist: 0.03, sweep: 0, load: 0.35, tail: 0.12, tailPitch: 0.02, stand: 0, reach: 0 });

/**
 * One wingbeat. `phase` runs 0 to 1; the downstroke takes a little longer
 * than the recovery, the wing half-closes on the way up, and the hand is
 * always a moment behind the arm. `power` is how hard the bird is working.
 */
export function wingbeat(phase: number, power: number, out: FalconPose): FalconPose {
  const p = phase - Math.floor(phase);
  // 0..0.55 down, 0.55..1 up.
  const down = p < 0.55;
  const k = down ? p / 0.55 : (p - 0.55) / 0.45;
  const swing = down ? Math.cos(k * Math.PI) : -Math.cos(k * Math.PI);
  const speed = down ? -Math.sin(k * Math.PI) : Math.sin(k * Math.PI);
  const amp = THREE.MathUtils.lerp(0.12, 0.92, power);
  out.flap = 0.1 + swing * amp;
  out.hand = -0.05 - speed * amp * 0.55;
  out.load = THREE.MathUtils.lerp(0.35, -speed * 1.3 + 0.15, Math.min(1, power * 1.6));
  out.twist = 0.04 + speed * 0.28 * power;
  out.fold = down ? 0 : Math.sin(k * Math.PI) * 0.3 * power;
  out.sweep = down ? 0 : Math.sin(k * Math.PI) * 0.25 * power;
  return out;
}

const KEYS = ["fold", "flap", "hand", "twist", "sweep", "load", "tail", "tailPitch", "stand", "reach"] as const;

export function mixPose(a: FalconPose, b: FalconPose, t: number, out: FalconPose): FalconPose {
  for (const k of KEYS) out[k] = THREE.MathUtils.lerp(a[k], b[k], t);
  return out;
}
