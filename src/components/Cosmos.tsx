"use client";

import { useEffect, useRef, useState } from "react";
import { useGenesisStore } from "@/store/useGenesisStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { genesis } from "@/three/genesis/genesisState";
import { COSMOS_SECONDS, COSMOS_VOID, cosmosFlags } from "@/three/genesis/cosmos";
import { filmSize, project, type Cue } from "@/three/genesis/renderer";

/** Fade into the film, and out on a skip, in ms. */
const FADE_MS = 900;
const SKIP_FADE_MS = 350;

/**
 * The prologue: from the Big Bang to the young Earth, before the territory
 * builds itself (three/genesis/cosmos.ts). A first visit only. It plays on
 * its own small canvas over the page from the first moment, so the forest
 * loads behind it; if the forest is not ready when it reaches the sea, it
 * waits there. Any click or key skips it along with the rest of the opening.
 */
export function Cosmos() {
  const mode = useGenesisStore((s) => s.mode);
  const cosmosDone = useGenesisStore((s) => s.cosmosDone);
  const introDone = useTerritoryStore((s) => s.introDone);
  const host = useRef<HTMLDivElement>(null);
  const curtain = useGenesisStore((s) => s.curtainUp);
  const [atSea, setAtSea] = useState(false);
  const [gone, setGone] = useState(false);
  const [fade, setFade] = useState<number | null>(null);
  const playing = mode === "full" && !gone;

  useEffect(() => {
    if (!playing) return;
    const stage = host.current;
    if (!stage) return;
    const { off, hold } = cosmosFlags(location.search);
    const trace = new URLSearchParams(location.search).has("trace");
    const close = () => {
      useGenesisStore.getState().endCosmos();
      setGone(true);
    };
    if (off) return close();
    let worker: Worker | undefined;
    let local: ReturnType<typeof project> | undefined;
    let stopped = false;
    const size = () => filmSize(stage.clientWidth, stage.clientHeight, devicePixelRatio);
    const canvas = () => {
      const el = document.createElement("canvas");
      el.className = "absolute inset-0 w-full h-full";
      stage.replaceChildren(el);
      return el;
    };
    const cue = (message: Cue) => {
      if (message.kind === "sea") {
        genesis.swellEpoch = hold === null ? message.now - (message.t - COSMOS_SECONDS) * 1000 : null;
        setAtSea(true);
      }
    };
    function fallback() {
      if (stopped || local) return;
      worker?.terminate();
      worker = undefined;
      try {
        local = project(canvas(), size(), hold, trace, cue);
      } catch {
        close();
      }
    }
    const resize = () => {
      if (worker) worker.postMessage(size());
      else local?.resize(size());
    };
    try {
      const surface = canvas().transferControlToOffscreen();
      worker = new Worker(new URL("../three/genesis/cosmos.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }: MessageEvent<Cue>) => cue(data);
      worker.onerror = worker.onmessageerror = fallback;
      worker.postMessage({ canvas: surface, ...size(), hold, trace }, [surface]);
    } catch {
      fallback();
    }
    window.addEventListener("resize", resize);
    return () => {
      stopped = true;
      window.removeEventListener("resize", resize);
      worker?.terminate();
      local?.dispose();
    };
  }, [playing]);

  useEffect(() => {
    if (!playing || !curtain || !atSea || introDone) return;
    useGenesisStore.getState().endCosmos();
    setFade(FADE_MS);
  }, [playing, curtain, atSea, introDone]);

  // A skip ends it at once (the film then plays its remainder in about a second).
  useEffect(() => {
    if (!playing || !introDone) return;
    useGenesisStore.getState().endCosmos();
    setFade((f) => f ?? SKIP_FADE_MS);
  }, [playing, introDone]);

  useEffect(() => {
    if (fade === null) return;
    const t = setTimeout(() => setGone(true), fade + 50);
    return () => clearTimeout(t);
  }, [fade]);

  if (!playing) return null;
  return (
    <div
      className="cosmos absolute inset-0 z-[60]"
      style={{
        pointerEvents: cosmosDone ? "none" : "auto",
        background: COSMOS_VOID,
        opacity: fade === null ? 1 : 0,
        transition: fade === null ? undefined : `opacity ${fade}ms ease`,
      }}
      aria-hidden={cosmosDone}
    >
      <div
        ref={host}
        className="absolute inset-0 w-full h-full"
        aria-label="The opening: from the beginning of the universe to the young Earth"
        role="img"
      />
      {!cosmosDone && !introDone && (
        <button type="button" className="genesis-skip" onClick={() => useTerritoryStore.getState().setIntroDone()}>
          Skip intro
        </button>
      )}
    </div>
  );
}
