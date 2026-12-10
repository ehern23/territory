"use client";

import { useEffect } from "react";
import { useSkyStore } from "@/store/useSkyStore";
import { useWildlifeStore } from "@/store/useWildlifeStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import type { WeatherKind } from "@/three/sky/weather";
import { playChime, playTap, restoreSound, setAmbience } from "./sound";

const WIND: Record<WeatherKind, number> = { clear: 0.15, fair: 0.2, cloudy: 0.35, overcast: 0.45, rain: 0.55, storm: 1, mist: 0.08 };
const RAIN: Partial<Record<WeatherKind, number>> = { rain: 0.6, storm: 1 };

/** Keeps the soundscape in step with the sky, the wildlife and the accounts. Renders nothing. */
export function SoundDirector() {
  useEffect(() => {
    restoreSound();

    const sky = (r = useSkyStore.getState().readout) =>
      setAmbience({ night: r.night, wind: WIND[r.weather] ?? 0.2, rain: RAIN[r.weather] ?? 0 });
    sky();
    const unSky = useSkyStore.subscribe((s) => sky(s.readout));

    setAmbience({ life: useWildlifeStore.getState().abundance });
    const unLife = useWildlifeStore.subscribe((s) => setAmbience({ life: s.abundance }));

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
      unSky();
      unLife();
      unPulse();
      window.removeEventListener("click", onClick, true);
    };
  }, []);
  return null;
}
