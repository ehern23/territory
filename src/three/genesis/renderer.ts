import {
  BANG_AT, COSMOS_OCEAN, COSMOS_SECONDS, COSMOS_UNIFORMS, EARTH_PLACE, THEIA_HITS, cosmosCamera, cosmosFrame,
  type CosmosFrame, type V3,
} from "./cosmos";
import {
  CLOUD_FRAG, DEBRIS_POINTS, DISK_POINTS, DOWN_FRAG, LAY_FRAG, SOFT_FRAG, EARTH_FRAG, FULL_VERT, GALAXY_FRAG, GALAXY_POINTS, GRADE_FRAG,
  JET_POINTS, NOISE_FRAG, POINT_FRAG, SKY_POINTS, SPACE_FRAG, UP_FRAG, WEB_FRAG, WEB_POINTS,
} from "./cosmosShader";

/**
 * Draws the prologue. Each frame, back to front: the gas (at a lower
 * resolution, because it is soft and dear), space and the planets, the
 * Earth, the particles, then the lens (glow, grade). Only what can be seen
 * at that moment is drawn, so most frames are three or four passes.
 *
 * It keeps itself quick: if frames run long, it draws the picture smaller
 * and never larger again (the change is hidden by the lens).
 */

const hexRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export type Size = { width: number; height: number };
export type Start = Size & { canvas: OffscreenCanvas; hold: number | null; trace: boolean };
export type Cue = { kind: "sea" | "tick"; t: number; now: number };

export function filmSize(width: number, height: number, dpr: number): Size {
  const scale = Math.min(dpr || 1, 2, Math.sqrt(1750000 / Math.max(1, width * height)));
  return { width: Math.max(2, Math.round(width * scale)), height: Math.max(2, Math.round(height * scale)) };
}

/** Frames longer than this, on average, and the picture is drawn smaller. */
const SLOW_MS = 21;
const SMALLEST = 0.45;

/** The next size to draw at, given how long frames have been taking. */
export function easedScale(scale: number, averageMs: number): number {
  return averageMs > SLOW_MS ? Math.max(SMALLEST, scale * Math.max(0.75, Math.sqrt(16 / averageMs))) : scale;
}

/** How wide the lens is, by the picture's shape: wider on a phone held upright, so that the Moon stays in the frame. */
export function lensFor(width: number, height: number): number {
  return 0.4142 + 0.12 * Math.min(1, Math.max(0, (height / width - 1) / 0.8));
}

const NOISE_SIZE = 128;
/** Earth radii up, where the fall is drawn at half size. */
const PLUNGE_BELOW = 0.55;
/** The gas is drawn at half the picture's size, and never at more than this many pixels. */
const GAS_PIXELS = 300_000;
const GLOW_SIZES = 6;

type Values = Record<string, number | readonly number[]>;
interface Pass {
  program: WebGLProgram;
  slots: Map<string, { at: WebGLUniformLocation; type: number; size: number }>;
}
interface Target {
  texture: WebGLTexture;
  buffer: WebGLFramebuffer;
  width: number;
  height: number;
}

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => {
  const d = Math.hypot(...a) || 1;
  return [a[0] / d, a[1] / d, a[2] / d];
};

/** Where Theia lands on the Earth: on the Sun's side of the picture. */
const SUNWARD = unit([-EARTH_PLACE[0], -EARTH_PLACE[1], -EARTH_PLACE[2]]);
const CAMERA_AT_HIT = unit(cosmosCamera(THEIA_HITS).earth);
/** The camera's right at the impact, to stage it where it can be seen. */
const STAGE_RIGHT = cosmosCamera(THEIA_HITS).right;
const STAGE_UP = cosmosCamera(THEIA_HITS).up;
const sum = (...parts: [V3, number][]): V3 => {
  const out: V3 = [0, 0, 0];
  for (const [v, k] of parts) for (let i = 0; i < 3; i++) out[i] += v[i] * k;
  return out;
};
const SUN_SIDE = Math.sign(dot(SUNWARD, STAGE_RIGHT)) || 1;
export const HIT_AT = unit(sum([STAGE_RIGHT, 0.62 * SUN_SIDE], [STAGE_UP, 0.5], [CAMERA_AT_HIT, 0.62]));
/**
 * Theia's centre. It is already on its way when it is first seen: it comes in past the edge of the picture, on every
 * shape of screen, nearer to the camera than the Earth is, and bends in to strike a glancing blow at speed.
 */
const CAME = unit(sum([STAGE_RIGHT, 1.05 * SUN_SIDE], [STAGE_UP, 0.2], [CAMERA_AT_HIT, 0.1]));
export function theiaAt(t: number): V3 {
  const left = THEIA_HITS - t;
  const touch = sum([HIT_AT, 1.5]);
  if (left > 0) return sum([touch, 1], [CAME, 1.9 * left], [STAGE_UP, 0.3 * left * left], [CAMERA_AT_HIT, 0.8 * left * left]);
  const into = 1 - Math.exp(left * 1.6);
  return sum([touch, 1 - 0.55 * into], [CAME, -0.675 * into]);
}
/** The plane the debris goes round in: tipped toward the camera, so the ring reads as a ring. */
const RING_POLE = unit(sum([STAGE_UP, 0.9], [CAMERA_AT_HIT, 0.36], [STAGE_RIGHT, -0.3 * SUN_SIDE]));
const RING_X = unit(cross(RING_POLE, CAMERA_AT_HIT));
const RING_Z = cross(RING_X, RING_POLE);
export function moonAt(t: number, orbit: number): V3 {
  const a = -0.62 + (t - 25) * 0.1;
  return sum([RING_X, -SUN_SIDE * Math.cos(a) * orbit], [RING_Z, Math.sin(a) * orbit]);
}

/** The planets: distance from the Sun, where round it (radians), size. The third is the Earth, which is drawn on its own up close. */
const PLANETS: [number, number, number][] = [
  [0.42, 0.5, 0.006],
  [0.7, 2.6, 0.011],
  [1, 0, 0],
  [1.3, -3.1, 0.008],
  [1.6, 1.08, 0.08],
  [2.6, 0.2, 0.05],
];

export function project(el: HTMLCanvasElement | OffscreenCanvas, size: Size, hold: number | null, trace: boolean, cue: (message: Cue) => void) {
  const gl = el.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: "high-performance",
  }) as WebGL2RenderingContext | null;
  if (!gl) throw new Error("WebGL 2 unavailable");
  // Light brighter than white has to be kept until the lens has seen it.
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) throw new Error("no high-range targets");

  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  // All handed to the driver at once, then collected: it can build them side by side.
  const build = (sources: [string, string][]): Pass[] => {
    const made = sources.map(([v, f]) => {
      const program = gl.createProgram()!;
      const shaders = [compile(gl.VERTEX_SHADER, v), compile(gl.FRAGMENT_SHADER, f)];
      for (const s of shaders) gl.attachShader(program, s);
      gl.linkProgram(program);
      return { program, shaders };
    });
    return made.map(({ program, shaders }) => {
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error([gl.getProgramInfoLog(program), ...shaders.map((s) => gl.getShaderInfoLog(s))].filter(Boolean).join("\n") || "link");
      }
      const slots: Pass["slots"] = new Map();
      const n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
      for (let i = 0; i < n; i++) {
        const u = gl.getActiveUniform(program, i)!;
        slots.set(u.name.replace("[0]", ""), { at: gl.getUniformLocation(program, u.name)!, type: u.type, size: u.size });
      }
      return { program, slots };
    });
  };
  const [noise, webGas, galaxyGas, cloudGas, space, earth, webPoints, galaxyPoints, skyPoints, diskPoints, debrisPoints, jetPoints, soft, lay, down, up, grade] = build([
    [FULL_VERT, NOISE_FRAG],
    [FULL_VERT, WEB_FRAG],
    [FULL_VERT, GALAXY_FRAG],
    [FULL_VERT, CLOUD_FRAG],
    [FULL_VERT, SPACE_FRAG],
    [FULL_VERT, EARTH_FRAG],
    [WEB_POINTS, POINT_FRAG],
    [GALAXY_POINTS, POINT_FRAG],
    [SKY_POINTS, POINT_FRAG],
    [DISK_POINTS, POINT_FRAG],
    [DEBRIS_POINTS, POINT_FRAG],
    [JET_POINTS, POINT_FRAG],
    [FULL_VERT, SOFT_FRAG],
    [FULL_VERT, LAY_FRAG],
    [FULL_VERT, DOWN_FRAG],
    [FULL_VERT, UP_FRAG],
    [FULL_VERT, GRADE_FRAG],
  ]);
  gl.bindVertexArray(gl.createVertexArray());

  /** Every value set, whichever passes use it. */
  let values: Values = {};
  const run = (pass: Pass, own: Values, textures: Record<string, WebGLTexture>, count = 0) => {
    gl.useProgram(pass.program);
    let unit = 1;
    for (const [name, { at, type, size: many }] of pass.slots) {
      const v = own[name] ?? values[name];
      if (type === gl.SAMPLER_2D) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, textures[name]);
        gl.uniform1i(at, unit++);
      } else if (type === gl.SAMPLER_3D) gl.uniform1i(at, 0);
      else if (type === gl.FLOAT) gl.uniform1f(at, v as number);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(at, v as number[]);
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(at, v as number[]);
      else if (type === gl.FLOAT_VEC4 && many) gl.uniform4fv(at, v as number[]);
    }
    if (count) gl.drawArrays(gl.POINTS, 0, count);
    else gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  // The one noise volume, drawn slice by slice.
  const volume = gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_3D, volume);
  gl.texStorage3D(gl.TEXTURE_3D, 1 + Math.log2(NOISE_SIZE), gl.RGBA8, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_WRAP_R, gl.REPEAT]]) {
    gl.texParameteri(gl.TEXTURE_3D, k, v);
  }
  const slice = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, slice);
  gl.viewport(0, 0, NOISE_SIZE, NOISE_SIZE);
  for (let z = 0; z < NOISE_SIZE; z++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, volume, 0, z);
    run(noise, { uSlice: (z + 0.5) / NOISE_SIZE }, {});
  }
  gl.deleteFramebuffer(slice);
  gl.activeTexture(gl.TEXTURE0);
  gl.generateMipmap(gl.TEXTURE_3D);

  const target = (width: number, height: number): Target => {
    const texture = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, width, height);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) {
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    const buffer = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, buffer, width, height };
  };
  let scale = 1;
  let picture: Target;
  let gas: Target;
  let haze: Target;
  let plunge: Target;
  let glow: Target[] = [];
  const fit = () => {
    for (const old of [picture, gas, haze, plunge, ...glow]) {
      if (!old) continue;
      gl.deleteTexture(old.texture);
      gl.deleteFramebuffer(old.buffer);
    }
    const w = Math.max(2, Math.round(el.width * scale));
    const h = Math.max(2, Math.round(el.height * scale));
    picture = target(w, h);
    const coarse = Math.max(2, Math.sqrt((w * h) / GAS_PIXELS));
    gas = target(Math.ceil(w / coarse), Math.ceil(h / coarse));
    haze = target(gas.width, gas.height);
    plunge = target(Math.max(2, w >> 1), Math.max(2, h >> 1));
    glow = [];
    for (let i = 1; i <= GLOW_SIZES; i++) glow.push(target(Math.max(2, w >> i), Math.max(2, h >> i)));
  };
  const resize = ({ width, height }: Size) => {
    el.width = width;
    el.height = height;
    fit();
  };
  resize(size);

  const into = (t: Target | null) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.buffer : null);
    gl.viewport(0, 0, t ? t.width : el.width, t ? t.height : el.height);
  };
  const ocean = hexRgb(COSMOS_OCEAN);

  const draw = (t: number, everything = false) => {
    const at = Math.min(t, COSMOS_SECONDS);
    const f: CosmosFrame = cosmosFrame(at);
    const c = cosmosCamera(at);
    values = {
      uT: t, uRes: [picture.width, picture.height], uRight: c.right, uUp: c.up, uForward: c.forward,
      uWebAt: c.web, uGalaxyAt: c.galaxy, uSystemAt: c.system, uEarthAt: c.earth, uEarthPlace: EARTH_PLACE,
      uWebFar: c.webFar, uGalaxyFar: c.galaxyFar, uSystemFar: c.systemFar, uHeight: c.height,
      uTheiaAt: theiaAt(at), uHitAt: HIT_AT, uMoonAt: moonAt(at, f.moonOrbit), uRingX: RING_X, uRingZ: RING_Z,
      uOcean: ocean, uSlice: 0, uLens: lensFor(el.width, el.height),
      uPlanets: PLANETS.flatMap(([r, a, s], i) => {
        const turn = a + ((t - SUN_CLOCK) * 0.07) / Math.pow(r, 1.5);
        return [r * Math.cos(turn), 0, r * Math.sin(turn), s * (i > 3 ? f.giants : f.rocky)];
      }),
    };
    for (const [u, key] of Object.entries(COSMOS_UNIFORMS)) values[u] = f[key];
    const on = (x: number) => everything || x > 0.002;
    const sea = f.settle >= 1 && !everything;

    if (!sea) {
      into(gas);
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.ONE, gl.SRC_ALPHA, gl.ZERO, gl.SRC_ALPHA);
      if (on(f.web) && at >= BANG_AT - 0.05) run(webGas, {}, {});
      if (on(f.galaxyLight)) run(galaxyGas, {}, {});
      if (on(f.nursery)) run(cloudGas, {}, {});

      gl.disable(gl.BLEND);
      into(haze);
      run(soft, {}, { uGas: gas.texture });

      into(picture);
      run(space, {}, { uGas: haze.texture });
      gl.enable(gl.BLEND);
      // Points are light: they add to what is there.
      gl.blendFunc(gl.ONE, gl.ONE);
      if (on(f.web) && at > BANG_AT) run(webPoints, {}, {}, 130000);
      if (on(f.galaxyLight)) run(galaxyPoints, {}, {}, 160000);
      if (on(f.sky)) run(skyPoints, {}, {}, 9000);
      if (on(f.swarm)) run(diskPoints, {}, {}, 70000);
      if (on(f.jets)) run(jetPoints, {}, {}, 9000);
      if (everything || at > 19.8) {
        // Falling through the cloud it fills the picture, soft and rushing past: the dearest moment to draw, and the
        // one where half the size can't be told. So the fall costs no more than what comes before it.
        if (c.height < PLUNGE_BELOW || everything) {
          into(plunge);
          gl.disable(gl.BLEND);
          run(earth, { uRes: [plunge.width, plunge.height] }, {});
          into(picture);
          gl.enable(gl.BLEND);
        }
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        if (c.height < PLUNGE_BELOW) run(lay, {}, { uFrom: plunge.texture });
        else run(earth, {}, {});
        gl.blendFunc(gl.ONE, gl.ONE);
        if (on(f.ring) && (f.impact > 0 || everything)) run(debrisPoints, {}, {}, 140000);
      }

      gl.disable(gl.BLEND);
      let from: Target = picture;
      glow.forEach((to, i) => {
        into(to);
        run(down, { uTexel: [1 / from.width, 1 / from.height], uFirst: i === 0 ? 1 : 0 }, { uFrom: from.texture });
        from = to;
      });
      gl.enable(gl.BLEND);
      gl.blendColor(0, 0, 0, 0.62);
      gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE);
      for (let i = GLOW_SIZES - 1; i > 0; i--) {
        into(glow[i - 1]);
        run(up, { uTexel: [1 / glow[i].width, 1 / glow[i].height] }, { uFrom: glow[i].texture });
      }
    }
    gl.disable(gl.BLEND);
    into(null);
    run(grade, { uRes: [el.width, el.height] }, { uPicture: picture.texture, uGlow: glow[0].texture });
  };
  // Every pass once before the film starts, so none is met for the first time in the middle of it.
  draw(0, true);

  let t = 0;
  let last = 0;
  let slow = 0;
  let seen = 0;
  let swellEpoch: number | null = null;
  let raf = 0;
  const loop = (now: number) => {
    // Keep the first point, even on a cold shader cache or after tab suspension.
    if (hold !== null) t = hold;
    else if (swellEpoch !== null) t = COSMOS_SECONDS + (performance.timeOrigin + performance.now() - swellEpoch) / 1000;
    else if (last) {
      t += Math.min(0.06, Math.max(0, now - last) / 1000);
      // One long frame (the forest loading) is not a slow machine.
      slow += Math.min(now - last, 50);
      if (++seen === 24) {
        const next = easedScale(scale, slow / seen);
        if (next < scale) {
          scale = next;
          fit();
        }
        slow = seen = 0;
      }
    }
    last = now;
    draw(t);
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
    /** One moment of the film, for stills. */
    at: draw,
    dispose() {
      cancelAnimationFrame(raf);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

/** Where the planets stand on their orbits is reckoned from here. */
const SUN_CLOCK = 20;
