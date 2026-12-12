import { COSMOS_OCEAN, COSMOS_SECONDS, COSMOS_UNIFORMS, cosmosFrame } from "./cosmos";
import { COSMOS_FRAG, COSMOS_VERT } from "./cosmosShader";

const hexRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
  return s;
}

export type Size = { width: number; height: number };
export type Start = Size & { canvas: OffscreenCanvas; hold: number | null; trace: boolean };
export type Cue = { kind: "sea" | "tick"; t: number; now: number };

export function filmSize(width: number, height: number, dpr: number): Size {
  const scale = Math.min(dpr || 1, 2, Math.sqrt(1750000 / Math.max(1, width * height)));
  return { width: Math.max(2, Math.round(width * scale)), height: Math.max(2, Math.round(height * scale)) };
}

export function project(el: HTMLCanvasElement | OffscreenCanvas, size: Size, hold: number | null, trace: boolean, cue: (message: Cue) => void) {
  const gl = el.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: "high-performance",
  }) as WebGLRenderingContext | null;
  if (!gl) throw new Error("WebGL unavailable");
  const program = gl.createProgram()!;
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, COSMOS_VERT));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, COSMOS_FRAG));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "link");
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

  const resize = ({ width, height }: Size) => {
    el.width = width;
    el.height = height;
    gl.viewport(0, 0, width, height);
  };
  resize(size);
  let t = 0;
  let last = 0;
  let swellEpoch: number | null = null;
  let raf = 0;
  const loop = (now: number) => {
    // Keep the first point, even on a cold shader cache or after tab suspension.
    if (hold !== null) t = hold;
    else if (swellEpoch !== null) t = COSMOS_SECONDS + (performance.timeOrigin + performance.now() - swellEpoch) / 1000;
    else if (last) t += Math.min(0.06, Math.max(0, now - last) / 1000);
    last = now;
    const f = cosmosFrame(Math.min(t, COSMOS_SECONDS));
    gl.uniform2f(uRes, el.width, el.height);
    gl.uniform1f(uT, t);
    for (const [loc, key] of slots) gl.uniform1f(loc, f[key]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const stamp = performance.timeOrigin + performance.now();
    if (trace) cue({ kind: "tick", now: stamp, t });
    if (swellEpoch === null && t >= COSMOS_SECONDS) {
      swellEpoch = stamp - (t - COSMOS_SECONDS) * 1000;
      cue({ kind: "sea", now: stamp, t });
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return {
    resize,
    dispose() {
      cancelAnimationFrame(raf);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
