"use client";

import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { DepthOfFieldEffect, EffectPass } from "postprocessing";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { focus, softness } from "../focus";

/**
 * Depth of field, for close-ups of a deal's fruit only. It is a pass of its
 * own at the head of the chain, switched off (and free) the rest of the time.
 * It works at half size, and a machine that is struggling goes without.
 */
export function Lens() {
  const camera = useThree((s) => s.camera);
  const { pass, effect } = useMemo(() => {
    const effect = new DepthOfFieldEffect(camera, { focusDistance: 50, focusRange: 30, bokehScale: 0, resolutionScale: 0.5 });
    const pass = new EffectPass(camera, effect);
    pass.enabled = false;
    return { pass, effect };
  }, [camera]);
  useEffect(() => () => pass.dispose(), [pass]);
  useFrame(({ camera, size }) => {
    const distance = focus.on ? camera.position.distanceTo(focus.on) : Infinity;
    const soft = useTerritoryStore.getState().lowPower ? 0 : softness(distance);
    pass.enabled = soft > 0.01;
    if (!pass.enabled) return;
    // The same blur on every screen, as a share of its height.
    effect.bokehScale = soft * 4.2 * Math.min(1.6, size.height / 800);
    effect.cocMaterial.focusDistance = distance;
    effect.cocMaterial.focusRange = focus.depth + distance * 0.75;
  });
  return <primitive object={pass} dispose={null} />;
}
