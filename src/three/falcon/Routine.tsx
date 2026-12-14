"use client";

import { useEffect } from "react";
import { createRng } from "@/lib/random";
import { useFalconStore, type FalconFlight } from "@/store/useFalconStore";
import { useGenesisStore } from "@/store/useGenesisStore";
import { useGuideStore, useGuided } from "@/store/useGuideStore";
import { useSkyStore } from "@/store/useSkyStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useWaiting } from "@/store/useWaiting";
import { accountApproachAzimuth, accountIds, accountPosition, lakeDistance, LAKE, mountainFactor, riverAt, terrainHeight } from "../layout";
import {tidal} from "../biomes/level";
import {useBiomeStore} from "@/store/useBiomeStore";
import { salmonSites } from "../wildlife/salmon";
import { HABITS, type GuideKind } from "./body";
import { moodAt, nextAct, type Act, type Ground } from "./life";

/** Called for, it gives up whatever it was doing within this long (ms). */
const CALL = 700;

function hunting(kind: GuideKind): Pick<Ground, "water" | "land" | "accounts"> {
  const accounts = accountIds();
  const over = HABITS[kind].wild * (kind === "quetzal" ? 1.1 : 0.55);
  if(tidal(useBiomeStore.getState().biome)){
    const water=accounts.map(id=>{const p=accountPosition(id);return {x:p.x+49,y:over+1,z:p.z+33}})
    return {water,land:[],accounts}
  }
  const water = salmonSites(accounts.map(accountPosition), 7).map(({ x, y, z }) => ({ x, y: y + over, z }));
  for (const [dx, dz] of [[-28, 20], [24, 6], [0, -30]]) {
    if (lakeDistance(LAKE.x + dx, LAKE.z + dz) < 0.7) water.push({ x: LAKE.x + dx, y: LAKE.level + over, z: LAKE.z + dz });
  }
  // In the open, out from the trees on the side they are usually seen from.
  const land: Ground["land"] = [];
  for (const id of accounts) {
    const p = accountPosition(id);
    const a = accountApproachAzimuth(id) + 0.35;
    for (const d of [62, 84]) {
      const x = p.x + Math.sin(a) * d;
      const z = p.z + Math.cos(a) * d;
      if (riverAt(x, z).d > 16 && lakeDistance(x, z) > 1.1 && mountainFactor(x, z) < 0.05) {
        land.push({ x, y: terrainHeight(x, z) + over, z });
        break;
      }
    }
  }
  return { water, land, accounts };
}

/**
 * The messenger's own time. A seller coming back finds it circling the valley
 * for the hello. After that, whenever nobody is being led, it gets on with its day,
 * and breaks off to come to any account that is opened with something waiting.
 */
export function Routine({ kind }: { kind: GuideKind }) {
  const leading = useGuided();
  const arrival = useGuideStore((s) => s.stage === "arrival");
  const introDone = useTerritoryStore((s) => s.introDone);
  const still = useTerritoryStore((s) => s.reducedMotion);
  const greeting = useGenesisStore((s) => s.beat === "greeting");
  const open = useTerritoryStore((s) => (s.mode === "account" ? s.activeAccountId : null));
  const forest = useTerritoryStore((s) => s.accounts.map((a) => a.id).join());
  const wanted = [...new Set(useWaiting().map((c) => c.accountId))].join();
  const called = open && wanted.split(",").includes(open) ? open : null;

  useEffect(() => {
    // Over the valley as the forest finishes, where the hello can see it.
    if (!introDone && greeting && !arrival) useFalconStore.getState().fly({ to: { at: "soar", accountId: null }, seconds: 4 });
  }, [introDone, greeting, arrival]);

  useEffect(() => {
    if (leading || !introDone || !forest) return;
    const bird = useFalconStore.getState;
    if (called) {
      const t = setTimeout(() => bird().fly({ to: { at: "tree", accountId: called }, eyes: "viewer", easy: true }), CALL);
      return () => clearTimeout(t);
    }
    const rng = createRng((Math.random() * 2 ** 32) >>> 0);
    const ground: Ground = { ...hunting(kind), wanted: wanted ? wanted.split(",") : [] };
    // Earlier or later than yesterday.
    const off = rng.gauss() * 0.5;
    let mood = moodAt(kind, useSkyStore.getState().readout.hours, off);
    let last: FalconFlight | null = null;
    let left = 0;
    const go = (act: Act) => {
      last = act.flight;
      left = act.stay;
      bird().fly(act.flight);
    };
    const start = setTimeout(() => go(nextAct(kind, mood, ground, rng, null, still)), CALL);
    const tick = setInterval(() => {
      if (!last) return;
      const now = moodAt(kind, useSkyStore.getState().readout.hours, off);
      const there = bird().arrived === bird().trip;
      if (there) left -= 1;
      if (now !== mood || left <= 0) {
        // Never out of a dive.
        if (!there && last.to.at === "strike") return;
        mood = now;
        go(nextAct(kind, mood, ground, rng, last, still));
      }
    }, 1000);
    return () => {
      clearTimeout(start);
      clearInterval(tick);
    };
  }, [leading, introDone, forest, wanted, called, kind, still]);
  return null;
}
