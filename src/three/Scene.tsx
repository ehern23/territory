"use client";

import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { Atmosphere, ImageBasedLight } from "./world/Atmosphere";
import { Precipitation } from "./sky/Precipitation";
import { ExploreController } from "./explore/ExploreController";
import { useBiomeStore } from "@/store/useBiomeStore";
import { Waterfall } from "./world/Waterfall";
import { TidalWorld } from "./biomes/TidalWorld";
import {tidal} from "./biomes/level";
import { Terrain } from "./world/Terrain";
import { GroundCover } from "./world/GroundCover";
import { Stream } from "./world/Stream";
import { Rocks } from "./world/Rocks";
import { WildForest } from "./world/WildForest";
import {Feeding} from "./wildlife/Feeding";
import { Wildlife } from "./wildlife/Wildlife";
import { Messenger } from "./falcon/Messenger";
import { Effects } from "./world/Effects";
import { GlassLayer } from "./world/GlassLayer";
import { Forest } from "./Forest";
import { CameraDirector } from "./CameraDirector";
import { OptionalScenePart } from "./SceneBoundary";
import { installSoftShadows } from "./world/softShadows";
import { createTimerClock } from "./timerClock";
import { frameBounds } from "./perf/pacing";
import { FULL, heldAt, keep, placeKey, recall, scaleOf, startAt, steppedDown, type Quality } from "./perf/remembered";
import { PerfProbe } from "./perf/PerfProbe";
import { useUiStore } from "@/store/useUiStore";
import { useGenesisStore } from "@/store/useGenesisStore";
import {Milestones} from "./world/Milestones";
import { Seasons } from "./world/Seasons";
import { GenesisDirector } from "./genesis/GenesisDirector";
import { genesis } from "./genesis/genesisState";

// Before anything compiles: wider, smoother PCF shadow filtering.
installSoftShadows();

/** QA aid: `?off=forest,cover,…` disables scene parts to isolate render cost. */
const OFF = new Set(
  typeof window === "undefined" ? [] : (new URLSearchParams(window.location.search).get("off") ?? "").split(","),
);

/**
 * How many pixels a frame may shade. The scene is fragment-bound, so cost
 * follows pixel count, not window size: a fixed device-pixel-ratio cap is too
 * heavy on a large 2x window and needlessly soft on a small one. With 4x MSAA
 * on top, 1.5x on a laptop panel is hard to tell from native.
 */
const PIXEL_BUDGET = 3_300_000;
const PIXEL_BUDGET_TOUCH = 1_150_000;

function budgetDpr(width: number, height: number, touch: boolean) {
  const device = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const fit = Math.sqrt((touch ? PIXEL_BUDGET_TOUCH : PIXEL_BUDGET) / Math.max(1, width * height));
  // Never below 1x (text-sharp edges matter more than the last few ms), never above the panel.
  return Math.max(1, Math.min(device, touch ? 1.5 : 2, Math.round(fit * 20) / 20));
}

/** Seconds without a step down before a level counts as holding. */
const HELD = 45;

/**
 * Resolution follows the pixel budget as the window changes size. On top of
 * that sits the frame-rate governor: if the device still can't hold its frame
 * rate, the resolution steps down, and as a last resort the ground cover
 * thins. It only ever steps down: changing resolution reallocates every
 * render target, so hunting up and down would itself cause the hitches it is
 * meant to prevent. Where it settles is remembered for the next visit, which
 * is also when one step sharper is tried again (see perf/remembered.ts).
 */
function Governor({ onDpr }: { onDpr: (dpr: number) => void }) {
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);
  const isTouch = useTerritoryStore((s) => s.isTouch);
  const setLowPower = useTerritoryStore((s) => s.setLowPower);
  const biome = useBiomeStore((s) => s.biome);
  const [level, setLevel] = useState<Quality>(FULL);
  const trying = useRef(false);
  const place = useRef("");
  const scale = scaleOf(level);
  const sized = width > 0 && height > 0;
  // Start from what held here last time. A forest it hasn't seen keeps the level it is at.
  useEffect(() => {
    if (!sized) return;
    place.current = placeKey(biome, width, height, isTouch, window.devicePixelRatio || 1);
    const m = recall(place.current);
    if (!m) {
      trying.current = false;
      return;
    }
    const start = startAt(m, Date.now());
    trying.current = start.trying;
    setLevel({ steps: start.steps, low: start.low });
    setLowPower(start.low);
    // Only on arrival: a window being resized shouldn't jump between levels.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [biome, isTouch, sized, setLowPower]);
  // The Canvas owns the pixel ratio (it re-applies its prop on every render),
  // so the budget is reported up rather than set on the renderer here.
  useEffect(() => {
    onDpr(Math.max(1, budgetDpr(width, height, isTouch) * scale));
  }, [onDpr, width, height, isTouch, scale]);
  // Judge the device only once loading (shader compiles, impostor captures)
  // is over, or a slow first few seconds would cost resolution for good.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 8000);
    return () => window.clearTimeout(id);
  }, []);
  // It has held: say so, and the next visit may try for more.
  useEffect(() => {
    if (!ready || !sized) return;
    let id: number;
    const wait = () => {
      id = window.setTimeout(() => {
        if (document.hidden || genesis.running) return wait();
        keep(place.current, heldAt(recall(place.current), level));
        trying.current = false;
      }, HELD * 1000);
    };
    wait();
    return () => window.clearTimeout(id);
  }, [ready, sized, level, biome, isTouch]);
  if (!ready) return null;
  return (
    <PerformanceMonitor
      ms={500}
      iterations={6}
      bounds={(hz) => frameBounds(budgetDpr(width, height, isTouch) * scale, isTouch, hz)}
      onDecline={() => {
        if (document.hidden || genesis.running) return;
        const next = budgetDpr(width, height, isTouch) * scale > 1.01 ? { ...level, steps: level.steps + 1 } : { ...level, low: true };
        if (next.low && level.low) return;
        keep(place.current, steppedDown(recall(place.current), next, trying.current, Date.now()));
        trying.current = false;
        setLevel(next);
        if (next.low) setLowPower(true);
      }}
    />
  );
}

/**
 * Compile every shader the scene uses up front (in parallel where the driver
 * allows), so nothing stalls the first time it comes into view.
 */
function Precompile() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const biome = useBiomeStore((s) => s.biome);
  useEffect(() => {
    const offscreen = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    // Parts of the scene mount over the first second or two; sweep a few times.
    const ids = [400, 1500, 4000].map((ms) =>
      window.setTimeout(() => {
        // compile(), not compileAsync(): with parallel compilation it starts the same work without
        // blocking, and compileAsync's polling throws if a material is disposed before it is ready
        // (an account opened in the first seconds, say).
        //
        // three builds a different program for the screen than for a render target (colour space and tone
        // mapping are part of it), and the scene is always drawn into the composer's. Compiled for the screen,
        // every shader here was built twice and the one in use still stalled the first frame it appeared in.
        const drawn = gl.getRenderTarget();
        try {
          if (!OFF.has("fx")) gl.setRenderTarget(offscreen);
          gl.compile(scene, camera);
        } catch {
          // A sweep that fails only means a shader compiles on first use instead.
        } finally {
          gl.setRenderTarget(drawn);
        }
      }, ms),
    );
    return () => {
      ids.forEach((id) => window.clearTimeout(id));
      offscreen.dispose();
    };
  }, [gl, scene, camera, biome]);
  return null;
}

/**
 * Warm the shaders under the prologue. Then skip draw calls for layers
 * that have yet to emerge. Keep the components and their clocks mounted.
 */
function GenesisLayer({ stage, children }: { stage: "rocks" | "forest" | "wildlife"; children: ReactNode }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const show = !genesis.running || genesis.mode !== "full" || genesis.t === 0 || genesis.frame[stage] > 0;
    if (group.current && group.current.visible !== show) group.current.visible = show;
  });
  return <group ref={group}>{children}</group>;
}

// Mounted inside the world suspense boundary. Wait through complete render passes
// (including the effects compositor) before revealing the sea or resting the GPU.
function FirstFrames() {
  const frames = useRef(0);
  useFrame(({ gl }) => {
    if (frames.current >= 6 || gl.getContext().isContextLost()) return;
    if (++frames.current === 6) {
      performance.mark("territory:first-scene");
      useGenesisStore.setState({ sceneReady: true });
    }
  });
  return null;
}

export function Scene() {
  const covered = useGenesisStore((s) => s.sceneReady && !s.cosmosDone);
  const biome = useBiomeStore((s) => s.biome);
  const perf = useUiStore((s) => s.perf);
  const [dpr, setDpr] = useState(1);
  const setIsTouch = useTerritoryStore((s) => s.setIsTouch);
  const setReducedMotion = useTerritoryStore((s) => s.setReducedMotion);
  const setIsCompact = useTerritoryStore((s) => s.setIsCompact);

  useEffect(() => {
    const touch = window.matchMedia("(pointer: coarse)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const compact = window.matchMedia("(max-width: 767px)");
    // `?lite` renders with phone-level density (used for software-rendered QA).
    const lite = new URLSearchParams(window.location.search).has("lite");
    const apply = () => {
      setIsTouch(touch.matches || lite);
      setReducedMotion(motion.matches);
      setIsCompact(compact.matches);
    };
    apply();
    for (const m of [touch, motion, compact]) m.addEventListener("change", apply);
    return () => {
      for (const m of [touch, motion, compact]) m.removeEventListener("change", apply);
    };
  }, [setIsTouch, setReducedMotion, setIsCompact]);

  return (
    <Canvas
      frameloop={covered ? "never" : "always"}
      className="territory-canvas"
      shadows={{ type: THREE.PCFShadowMap }}
      dpr={dpr}
      camera={{ fov: 38, near: 1, far: 9000, position: [-120, 120, 460] }}
      gl={{ antialias: false, alpha: false, powerPreference: "high-performance", stencil: false, logarithmicDepthBuffer: false }}
      onCreated={(state) => {
        (window as unknown as { __r3f?: unknown }).__r3f = state.get;
        // Run frames on THREE.Timer rather than R3F's deprecated THREE.Clock.
        state.set({ clock: createTimerClock() as unknown as THREE.Clock });
      }}
      style={{ touchAction: "none" }}
    >
      <GenesisDirector />
      <Governor onDpr={setDpr} />
      <Precompile />
      {perf && <PerfProbe />}
      <Atmosphere />
      <Seasons />
      <OptionalScenePart>
        <Suspense fallback={null}>
          <ImageBasedLight />
        </Suspense>
      </OptionalScenePart>
      <Suspense fallback={null}>
        {tidal(biome) ? <GenesisLayer stage="forest"><TidalWorld key={biome} kelp={biome==="kelp"} /></GenesisLayer> : <>
        {!OFF.has("terrain") && <Terrain />}
        {!OFF.has("stream") && <Stream />}
        {!OFF.has("stream") && <Waterfall />}
        <GenesisLayer stage="rocks">
          {!OFF.has("cover") && <GroundCover />}
          {!OFF.has("rocks") && <Rocks />}
        </GenesisLayer>
        <GenesisLayer stage="forest">
          {!OFF.has("forest") && <WildForest key={biome} />}
        </GenesisLayer>
        </>}
        {!OFF.has("accounts") && <Forest />}
        {!tidal(biome) && !OFF.has("wildlife") && (
          <GenesisLayer stage="wildlife">
            <Wildlife />
          </GenesisLayer>
        )}
        {biome!=="kelp" && !OFF.has("weather") && <Precipitation />}
        {!OFF.has("wildlife") && <Feeding/>}
        <Milestones />
        <FirstFrames />
        <CameraDirector />
        <Messenger />
        <ExploreController />
      </Suspense>
      {!OFF.has("fx") && <Effects />}
      {!OFF.has("glass") && (
        <OptionalScenePart>
          <GlassLayer renderScene={OFF.has("fx")} />
        </OptionalScenePart>
      )}
    </Canvas>
  );
}
