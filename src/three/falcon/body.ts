import type * as THREE from "three";
import type { FaunaId } from "@/store/useWildlifeStore";
import type { FalconPose } from "./pose";

/**
 * What the messenger is, as far as the flying is concerned. Messenger.tsx
 * decides where it goes and how it moves; a body turns that into an animal.
 */

export type GuideKind = "falcon" | "quetzal" | "medusa";

/** Each world has its own messenger. It does the same job in all of them. */
export const GUIDE_OF: Record<FaunaId, GuideKind> = { modern: "falcon", cretaceous: "quetzal", alien: "medusa" };

export function guideFor(biome: import("../biomes/biomes").BiomeId, fauna:FaunaId):GuideKind {
 return biome==="kelp"?"medusa":biome==="mangrove"?"falcon":GUIDE_OF[fauna]
}

export interface GuideMotion {
  dt: number;
  /** Where it is in its wingbeat (or its pulse), and how hard it is working, 0 to 1. */
  beat: number;
  power: number;
  /** How fast it is going, in its own lengths a second. */
  speed: number;
}

export interface GuideBody {
  readonly root: THREE.Group;
  readonly pose: FalconPose;
  /** Which way the head faces, in the world. */
  readonly gaze: THREE.Quaternion;
  /** What it carries hangs here. */
  readonly grip: THREE.Group;
  breath: number;
  update(motion: GuideMotion): void;
  dispose(): void;
}

export interface GuideHabits {
  /**
   * Its one size, everywhere. It keeps the proportions of the other animals
   * in the forest, however near or far it is: an eagle's wings span 10.6
   * here, a songbird's 5.7.
   */
  wild: number;
  /** Wingspan (or bell) of the model at size 1. */
  span: number;
  /** Height of the body's centre over whatever it stands on, at size 1. */
  stand: number;
  /** Body pitch standing; level is 0. */
  upright: number;
  /** Stands on branches. One that doesn't circles the tree, or hangs beside it. */
  perches: boolean;
  floats: boolean;
  /** Beats a second, easy and hard. */
  beats: [number, number];
  /** Cruising speed, units a second: for its own errands, never the story's. */
  pace: number;
  /** Height of its long circles over the valley. */
  ceiling: number;
}

export const HABITS: Record<GuideKind, GuideHabits> = {
  falcon: {
    wild: 1.6,
    span: 4.5,
    stand: 0.5,
    upright: -1.07,
    perches: true,
    floats: false,
    beats: [2.1, 3.6],
    pace: 46,
    ceiling: 205,
  },
  // As tall as a giraffe, ten and a half metres across the wings: the largest thing that ever flew.
  quetzal: {
    wild: 2.7,
    span: 10.6,
    stand: 2.15,
    upright: -0.62,
    perches: false,
    floats: false,
    beats: [0.55, 1.05],
    pace: 52,
    ceiling: 230,
  },
  medusa: {
    wild: 5.2,
    span: 1.1,
    stand: 0,
    upright: 0,
    perches: false,
    floats: true,
    beats: [0.34, 0.8],
    pace: 15,
    ceiling: 150,
  },
};
