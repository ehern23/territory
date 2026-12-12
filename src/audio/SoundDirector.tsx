"use client";

import { useEffect } from "react";
import { useExploreStore } from "@/store/useExploreStore";
import { leaveTrail } from "./trail";
import { useSkyStore } from "@/store/useSkyStore";
import { useWildlifeStore } from "@/store/useWildlifeStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useAccountViews } from "@/store/selectors";
import { useBiomeStore } from "@/store/useBiomeStore";
import { castPlan, ecologyFor } from "@/data/ecology";
import {months,useSeasonStore} from "@/store/useSeasonStore";
import type { WeatherKind } from "@/three/sky/weather";
import { playChime, playTap, restoreSound, setAmbience } from "./sound";

const WIND: Record<WeatherKind, number> = { clear: 0.15, fair: 0.2, cloudy: 0.35, overcast: 0.45, rain: 0.55, storm: 1, mist: 0.08 };
const RAIN: Partial<Record<WeatherKind, number>> = { rain: 0.6, storm: 1 };

/** Keeps the soundscape in step with the sky, the wildlife and the accounts. Renders nothing. */
export function SoundDirector() {
  // Birdsong follows the account in view, or the whole territory from above.
  const views = useAccountViews();
  const mode = useTerritoryStore((s) => s.mode);
  const activeAccountId = useTerritoryStore((s) => s.activeAccountId);
  const inView = mode === "account" ? views.filter((v) => v.account.id === activeAccountId) : views;
  // About 0.4 for an ordinary account (birdsong as before), up to 1 for fresh news, near 0 when it has gone cold.
  const level = (v: (typeof views)[number]) => (0.35 + 0.65 * v.cues.chorus) * (1 - 0.9 * v.cues.hush);
  const chorus = inView.length ? inView.reduce((a, v) => a + level(v), 0) / inView.length : 0.5;
  const rounded = Math.round(chorus * 20) / 20;
  useEffect(() => setAmbience({ chorus: rounded }), [rounded]);
  // The elk rut, when this forest's ecology says it is on (and today's cast is showing).
  const biome = useBiomeStore((s) => s.biome);
  const season=useSeasonStore(s=>s.season);
  const fauna = useWildlifeStore((s) => s.fauna);
  useEffect(() => {
    const p = ecologyFor(biome);
    const rut = fauna === "modern" && !!p && castPlan(p, months[season]).elkRut;
    setAmbience({ rut });
  }, [biome, fauna,season]);

  useEffect(() => {
    restoreSound();
    const unTrail = useExploreStore.subscribe((s, prev) => {
      if (!s.active || s.nonce !== prev.nonce) leaveTrail();
    });

    const underwater=biome==="kelp";
    const sky = (r = useSkyStore.getState().readout) =>
      setAmbience({ night: r.night, wind: underwater?.42: WIND[r.weather] ?? 0.2, rain:underwater?0: RAIN[r.weather] ?? 0 });
    sky();
    const unSky = useSkyStore.subscribe((s) => sky(s.readout));

    setAmbience({ life:underwater?0: useWildlifeStore.getState().abundance });
    const unLife = useWildlifeStore.subscribe((s) => setAmbience({ life:underwater?0: s.abundance }));

    let lastPulse = useTerritoryStore.getState().pulses.at(-1)?.id ?? 0;
    const unPulse = useTerritoryStore.subscribe((s) => {
      const p = s.pulses.at(-1);
      if (!p || p.id === lastPulse) return;
      lastPulse = p.id;
      if (p.kind !== "wither") playChime(p.kind);
    });

    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.("button, [role=button], [role=radio], [role=tab], a[href]");
      if (el && !(el as HTMLButtonElement).disabled) playTap();
    };
    window.addEventListener("click", onClick, true);

    return () => {
      unTrail();
      leaveTrail();
      unSky();
      unLife();
      unPulse();
      window.removeEventListener("click", onClick, true);
    };
  }, [biome]);
  return null;
}
