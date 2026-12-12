"use client";

import { useEffect, useRef, useState } from "react";
import { useGenesisStore } from "@/store/useGenesisStore";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { COSMOS_OCEAN, COSMOS_SECONDS, COSMOS_UNIFORMS, COSMOS_VOID, cosmosFlags, cosmosFrame } from "@/three/genesis/cosmos";
import { COSMOS_FRAG, COSMOS_VERT } from "@/three/genesis/cosmosShader";

/** Each frame value, by the uniform it feeds. */

const hexRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

/** Fade into the film, and out on a skip, in ms. */
const FADE_MS = 900;
const SKIP_FADE_MS = 350;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
  return s;
}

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
  const canvas = useRef<HTMLCanvasElement>(null);
  const [gone, setGone] = useState(false);
  const [fade, setFade] = useState<number | null>(null);
  const playing = mode === "full" && !gone;

  useEffect(() => {
    if (!playing) return;
    const el = canvas.current;
    if (!el) return;
    const flags = cosmosFlags(window.location.search);
    const end = () => useGenesisStore.getState().endCosmos();
    if (flags.off) {
      end();
      setGone(true);
      return;
    }
    const gl = el.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
    if (!gl) {
      end();
      setGone(true);
      return;
    }
    let program: WebGLProgram;
    try {
      program = gl.createProgram()!;
      gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, COSMOS_VERT));
      gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, COSMOS_FRAG));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "link");
    } catch (e) {
      console.warn("Territory: the opening prologue could not start", e);
      end();
      setGone(true);
      return;
    }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const at = (name: string) => gl.getUniformLocation(program, name);
    const uRes = at("uRes");
    const uT = at("uT");
    const slots = Object.entries(COSMOS_UNIFORMS).map(([u, key]) => [at(u), key] as const);
    gl.uniform3fv(at("uOcean"), hexRgb(COSMOS_OCEAN));

    // A soft picture needs few pixels: about two thirds of the screen's, at most.
    const size = () => {
      const scale = Math.min(window.devicePixelRatio || 1, 1.5) * 0.68;
      el.width = Math.max(2, Math.round(el.clientWidth * scale));
      el.height = Math.max(2, Math.round(el.clientHeight * scale));
      gl.viewport(0, 0, el.width, el.height);
    };
    size();
    window.addEventListener("resize", size);

    let t = 0;
    let last = performance.now();
    let raf = 0;
    let ended = false;
    const loop = (now: number) => {
      // Keeps to the wall clock while the forest loads behind it (which can stall the page for a moment), skipping ahead
      // rather than crawling; it waits at the sea for whatever is left to load.
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      t = flags.hold ?? Math.min(COSMOS_SECONDS, t + dt);
      const f = cosmosFrame(t);
      gl.uniform2f(uRes, el.width, el.height);
      gl.uniform1f(uT, t);
      for (const [loc, key] of slots) gl.uniform1f(loc, f[key]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // At the sea: hand over once the forest behind is ready.
      if (!ended && t >= COSMOS_SECONDS && useGenesisStore.getState().curtainUp) {
        ended = true;
        end();
        setFade(FADE_MS);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", size);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [playing]);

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
      style={{ background: COSMOS_VOID, opacity: fade === null ? 1 : 0, transition: fade === null ? undefined : `opacity ${fade}ms ease` }}
      aria-hidden={cosmosDone}
    >
      <canvas ref={canvas} className="absolute inset-0 w-full h-full" aria-label="The opening: from the beginning of the universe to the young Earth" role="img" />
      <button type="button" className="genesis-skip" onClick={() => useTerritoryStore.getState().setIntroDone()}>
        Skip intro
      </button>
    </div>
  );
}
