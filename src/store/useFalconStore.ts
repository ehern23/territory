import { create } from "zustand";

/**
 * Where the falcon has been asked to go. The story (the opening, the tour,
 * Start my day) and, between stories, its own routine write one flight at a
 * time here; three/falcon/Messenger.tsx flies it. Business state never
 * depends on the bird: it only shows what the story is doing.
 *
 * "The falcon" is whoever carries the letters: in the Cretaceous it is a
 * Quetzalcoatlus, in the alien forest a drifting medusa. They answer to the
 * same calls, each in its own way (one that can't hold a branch circles the
 * tree instead).
 */

export type Perch =
  /** Off over the ridge, out of sight. */
  | { at: "away" }
  /** At its lookout: the mouth of the cave on the cliff, where the viewer is brought to talk to it. */
  | { at: "lookout" }
  /** On a branch high in an account's crown. `spot` picks another of its good branches. */
  | { at: "tree"; accountId: string; spot?: number }
  /** The branch of one business unit. */
  | { at: "limb"; accountId: string; unitId: string | null }
  /** Beside one deal's fruit. */
  | { at: "fruit"; accountId: string; dealId: string | null }
  /** Circling over a tree, or over the whole territory. */
  | { at: "soar"; accountId: string | null }
  /** Where it sleeps. */
  | { at: "home" }
  /** A dive at something on the ground or in the water, and up again with it. */
  | { at: "strike"; x: number; y: number; z: number; prey: Prey };

export type Prey = "fish" | "rabbit" | "raptor" | "motes";

export interface FalconFlight {
  to: Perch;
  /** How long it takes to get there; worked out from the distance when absent. */
  seconds?: number;
  /** It carries the letter on this flight. To a limb it delivers it; anywhere else it is bringing it to show, and keeps hold of it. */
  letter?: boolean;
  /** Once there: looks at the viewer (when they are near), or keeps watch over the forest. */
  eyes?: "viewer" | "forest" | "asleep";
  /** In no hurry: it crosses the valley at a living animal's pace instead of the story's. */
  easy?: boolean;
}

interface FalconStore {
  flight: FalconFlight;
  /** Goes up with every flight, so asking for the same place twice still counts. */
  trip: number;
  /** The last trip that has arrived. */
  arrived: number;
  fly: (flight: FalconFlight) => void;
  land: (trip: number) => void;
}

const same = (a: FalconFlight, b: FalconFlight) => JSON.stringify(a) === JSON.stringify(b);

export const useFalconStore = create<FalconStore>((set) => ({
  flight: { to: { at: "away" } },
  trip: 0,
  arrived: 0,
  fly: (flight) => set((s) => (same(s.flight, flight) ? {} : { flight, trip: s.trip + 1 })),
  land: (trip) => set((s) => (trip === s.trip ? { arrived: trip } : {})),
}));

// Development only: lets a test or the console send the falcon somewhere.
if (process.env.NODE_ENV !== "production" && typeof window !== "undefined") {
  (window as unknown as { __falcon?: unknown }).__falcon = useFalconStore;
}
