"use client";
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { MathUtils, Vector4 } from "three";
import { useExploreStore } from "@/store/useExploreStore";
import { SeasonDrift } from "./SeasonDrift";
import { seasonMix, useSeasonStore } from "@/store/useSeasonStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useBiomeStore } from "@/store/useBiomeStore";
import { floraDebug, floraGlobals } from "../flora/floraMaterials";
import { Eruption } from "../genesis/Eruption";
import { genesis } from "../genesis/genesisState";
export function Seasons() {
  const surprises = useSeasonStore((s) => s.surprises);
  const eruption = useSeasonStore((s) => s.eruption);
  const biome = useBiomeStore((s) => s.biome);
  const calm = useTerritoryStore((s) => s.reducedMotion);
  const ready = !calm && (biome === "mountain" || biome === "redwood");
  const exploring = useExploreStore((s) => s.active);
  useEffect(() => {
    if (!exploring || !surprises || !ready) return;
    const timer = setTimeout(
      () => {
        if (!document.hidden && !genesis.running) useSeasonStore.setState({ eruption: true });
      },
      (3 + Math.random() * 9) * 60000,
    );
    return () => clearTimeout(timer);
  }, [exploring, surprises, ready]);
  const event = useMemo(() => ({ value: new Vector4() }), []);
  useEffect(() => {
    if (!ready || !eruption) {
      event.value.set(0, 0, 0, 0);
      if (eruption) useSeasonStore.setState({ eruption: false });
      return;
    }
    const end = setTimeout(() => useSeasonStore.setState({ eruption: false }), 16000);
    return () => clearTimeout(end);
  }, [ready, eruption, event]);
  useFrame((_, dt) => {
    const season = seasonMix(useSeasonStore.getState().phase);
    const t = floraGlobals.uSeasons.value;
    const k = calm || floraDebug.settle ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 5);
    const forest = biome === "mountain" || biome === "redwood";
    t.x += ((forest ? season.autumn : 0) - t.x) * k;
    t.y += ((forest ? season.winter : 0) - t.y) * k;
    t.z += ((forest ? season.spring : 0) - t.z) * k;
    if (eruption && ready) {
      const a = (event.value.z = Math.min(1, event.value.z + dt / 15));
      event.value.y = MathUtils.smoothstep(a, 0, 0.12) * (1 - MathUtils.smoothstep(a, 0.48, 0.88));
    }
  });
  return ready ? (
    <>
      {!genesis.running && eruption && <Eruption event={event} />}
      <SeasonDrift />
    </>
  ) : null;
}
