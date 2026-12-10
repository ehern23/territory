"use client";

import { useEffect, useRef, useState } from "react";
import { useAnimationFrame, useReducedMotion } from "motion/react";
import { CompanyLogo } from "../logo/CompanyLogo";
import { companyLogo } from "@/data/logos";

export interface PickerCompany {
  id: string;
  name: string;
  title?: string;
}

/* Quaternions [x, y, z, w], in CSS's frame (x right, y down, z toward you). */
type Quat = [number, number, number, number];
type Vec = [number, number, number];

function fromAxisAngle(ax: number, ay: number, az: number, angle: number): Quat {
  const len = Math.hypot(ax, ay, az);
  if (len < 1e-9 || Math.abs(angle) < 1e-9) return [0, 0, 0, 1];
  const s = Math.sin(angle / 2) / len;
  return [ax * s, ay * s, az * s, Math.cos(angle / 2)];
}

/** a ⊗ b: apply b, then a. */
function mul(a: Quat, b: Quat): Quat {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

function normalize(q: Quat): Quat {
  const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}

function rotate(q: Quat, v: Vec): Vec {
  const [x, y, z, w] = q;
  // v + 2w(q×v) + 2 q×(q×v)
  const cx = y * v[2] - z * v[1];
  const cy = z * v[0] - x * v[2];
  const cz = x * v[1] - y * v[0];
  return [
    v[0] + 2 * (w * cx + y * cz - z * cy),
    v[1] + 2 * (w * cy + z * cx - x * cz),
    v[2] + 2 * (w * cz + x * cy - y * cx),
  ];
}

function toCss(q: Quat): string {
  const w = Math.max(-1, Math.min(1, q[3]));
  const angle = 2 * Math.acos(w);
  const s = Math.sqrt(1 - w * w);
  if (s < 1e-6) return "none";
  return `rotate3d(${(q[0] / s).toFixed(5)}, ${(q[1] / s).toFixed(5)}, ${(q[2] / s).toFixed(5)}, ${angle.toFixed(5)}rad)`;
}

/** The six faces: how each is placed, its outward normal, and its own right and down. */
const FACES: { place: string; normal: Vec; u: Vec; v: Vec }[] = [
  { place: "", normal: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { place: "rotateY(90deg)", normal: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  { place: "rotateY(180deg)", normal: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
  { place: "rotateY(-90deg)", normal: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { place: "rotateX(90deg)", normal: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { place: "rotateX(-90deg)", normal: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
];

function unit(v: Vec): Vec {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Key light from the upper left, toward the viewer. */
const LIGHT: Vec = unit([-0.35, -0.6, 0.72]);
/** Halfway between the light and the eye: where a glossy face glints. */
const HALF: Vec = unit([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);

/** How wide the softened edges are, as a share of the cube's size. */
const BEVEL = 0.13;

/**
 * The twelve edges, each a narrow strip leaning 45° between its two faces and
 * shaded across its width, so the cube reads as a solid with softened edges.
 * `along` says which of the strip's own axes runs down the edge.
 */
const EDGES: { place: string; normal: Vec; along: "x" | "y" }[] = [
  // Upright edges, around the cube.
  ...[45, 135, -135, -45].map((a) => {
    const r = (a * Math.PI) / 180;
    return { place: `rotateY(${a}deg)`, normal: [Math.sin(r), 0, Math.cos(r)] as Vec, along: "y" as const };
  }),
  // Edges across the top and bottom, front and back.
  ...[45, 135, -135, -45].map((a) => {
    const r = (a * Math.PI) / 180;
    return { place: `rotateX(${a}deg)`, normal: [0, -Math.sin(r), Math.cos(r)] as Vec, along: "x" as const };
  }),
  // Edges running front to back, at the four side corners.
  ...[45, 135, -135, -45].map((a) => {
    const r = (a * Math.PI) / 180;
    return { place: `rotateZ(${a}deg) rotateY(90deg)`, normal: [Math.cos(r), Math.sin(r), 0] as Vec, along: "x" as const };
  }),
];

const CORNER_SIGNS: Vec[] = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x, y, z] as Vec)));

/**
 * The small triangle that closes each corner where three bevels meet, as a
 * matrix3d that maps a 100×100 box (clipped to its top-left half) onto it.
 */
function cornerTransform(sign: Vec, half: number, bevel: number): string {
  const [sx, sy, sz] = sign;
  const i = half - bevel;
  let a: Vec = [sx * half, sy * i, sz * i];
  let b: Vec = [sx * i, sy * half, sz * i];
  const c: Vec = [sx * i, sy * i, sz * half];
  const e1 = (p: Vec, q: Vec): Vec => [(q[0] - p[0]) / 100, (q[1] - p[1]) / 100, (q[2] - p[2]) / 100];
  // Wind it so the triangle faces outward; its back is hidden.
  let u = e1(a, b);
  let v = e1(a, c);
  const n: Vec = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  if (dot(n, sign) < 0) {
    [a, b] = [b, a];
    u = e1(a, b);
    v = e1(a, c);
  }
  const m = unit([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
  const cols = [...u, 0, ...v, 0, ...m, 0, a[0] + half, a[1] + half, a[2], 1];
  return `matrix3d(${cols.map((x) => +x.toFixed(5)).join(",")})`;
}

/**
 * The colour around a logo's mark, read from the edges of its image (corners
 * skipped, since some icons have them rounded off), so a cube's bevelled
 * edges and corners are the logo's own colour rather than a seam.
 */
const edgeCache = new Map<string, string>();
function useEdgeColor(name: string): string {
  const logo = companyLogo(name);
  const key = "src" in logo ? logo.src : logo.color;
  const [color, setColor] = useState(() => ("src" in logo ? (edgeCache.get(key) ?? "#ffffff") : logo.color));
  useEffect(() => {
    if (!("src" in logo)) return setColor(logo.color);
    const hit = edgeCache.get(key);
    if (hit) return setColor(hit);
    let live = true;
    const img = new Image();
    img.src = key;
    img
      .decode()
      .then(() => {
        const n = 32;
        const c = document.createElement("canvas");
        c.width = c.height = n;
        const g = c.getContext("2d", { willReadFrequently: true });
        if (!g) return;
        g.drawImage(img, 0, 0, n, n);
        const d = g.getImageData(0, 0, n, n).data;
        let r = 0, gr = 0, b = 0, w = 0;
        for (let y = 0; y < n; y++)
          for (let x = 0; x < n; x++) {
            const edge = x < 2 || y < 2 || x >= n - 2 || y >= n - 2;
            const corner = (x < 6 || x >= n - 6) && (y < 6 || y >= n - 6);
            if (!edge || corner) continue;
            const i = (y * n + x) * 4;
            const a = d[i + 3] / 255;
            // Transparent edges sit on the white tile behind the image.
            r += d[i] * a + 255 * (1 - a);
            gr += d[i + 1] * a + 255 * (1 - a);
            b += d[i + 2] * a + 255 * (1 - a);
            w++;
          }
        const hex = "#" + [r, gr, b].map((v) => Math.round(v / w).toString(16).padStart(2, "0")).join("");
        edgeCache.set(key, hex);
        if (live) setColor(hex);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return color;
}

/** Radians per pixel dragged. */
const DRAG = 0.018;
/** Radians per second when left alone. */
const IDLE_SPEED = 0.55;
/** Movement past this many pixels makes a press a drag rather than a click. */
const CLICK_SLOP = 5;

interface Spin {
  q: Quat;
  /** Angular velocity, rad/s, about a screen-space axis. */
  w: Vec;
  idle: Vec;
  hovered: boolean;
  drag: { id: number; x: number; y: number; moved: number; t: number } | null;
  body: HTMLElement | null;
  faces: (HTMLElement | null)[];
  corners: (HTMLElement | null)[];
  edges: (HTMLElement | null)[];
}

function seeded(i: number): Spin {
  // Every cube starts at its own angle and tumbles about its own axis.
  const a = i * 2.399963;
  const idleAxis: Vec = [Math.cos(a) * 0.8, 0.9 + 0.3 * Math.sin(a * 1.7), Math.sin(a) * 0.5];
  const l = Math.hypot(...idleAxis);
  const idle: Vec = [(idleAxis[0] / l) * IDLE_SPEED, (idleAxis[1] / l) * IDLE_SPEED, (idleAxis[2] / l) * IDLE_SPEED];
  const q = mul(fromAxisAngle(1, 0, 0, -0.45 + 0.2 * Math.sin(a)), fromAxisAngle(0, 1, 0, 0.6 + a));
  return { q, w: [...idle], idle, hovered: false, drag: null, body: null, faces: [], corners: [], edges: [] };
}

/**
 * Companies as little cubes with the company's logo on every face, tumbling
 * slowly over their names. Grab one and turn it any way you like: drag in any
 * direction, flick it and it keeps spinning, the way you'd turn a puzzle cube
 * in your hand. Hovering steadies it; a click (or Enter) chooses it, and the
 * arrow keys turn it a quarter at a time.
 */
export function CompanyPicker({
  companies,
  activeId,
  onPick,
  size = 38,
}: {
  companies: PickerCompany[];
  activeId: string | null;
  onPick: (id: string) => void;
  size?: number;
}) {
  const reduce = useReducedMotion();
  const spins = useRef<Spin[]>([]);
  if (spins.current.length !== companies.length) spins.current = companies.map((_, i) => seeded(i));

  useAnimationFrame((_, delta) => {
    const dt = Math.min(delta, 50) / 1000;
    for (const s of spins.current) {
      if (!s.drag) {
        // Let go: a flick coasts and settles back into the idle tumble; a hovered cube steadies.
        const target: Vec = s.hovered || reduce ? [0, 0, 0] : s.idle;
        const k = 1 - Math.exp(-dt * (s.hovered ? 5 : 1.6));
        s.w = [s.w[0] + (target[0] - s.w[0]) * k, s.w[1] + (target[1] - s.w[1]) * k, s.w[2] + (target[2] - s.w[2]) * k];
        const speed = Math.hypot(...s.w);
        if (speed > 1e-4) s.q = normalize(mul(fromAxisAngle(s.w[0], s.w[1], s.w[2], speed * dt), s.q));
      }
      paint(s);
    }
  });

  return (
    <div className="logo-picker" role="group" aria-label="Example sellers">
      {companies.map((c, i) => (
        <Cube key={c.id} company={c} spin={spins.current[i]} size={size} active={c.id === activeId} onPick={() => onPick(c.id)} />
      ))}
    </div>
  );
}

function paint(s: Spin) {
  if (!s.body) return;
  s.body.style.transform = toCss(s.q);
  FACES.forEach((f, i) => {
    const el = s.faces[i];
    if (!el) return;
    const n = rotate(s.q, f.normal);
    // Lit by how squarely it faces the light, so the cube reads as solid…
    const shade = (0.4 * (1 - Math.max(0, dot(n, LIGHT)))).toFixed(3);
    el.style.setProperty("--shade", shade);
    // …and glossy: a glint that slides across each face as it turns toward the eye.
    const h = Math.max(0, dot(n, HALF));
    el.style.setProperty("--spec", (0.85 * h ** 18 + 0.22 * h ** 3).toFixed(3));
    const u = rotate(s.q, f.u);
    const v = rotate(s.q, f.v);
    el.style.setProperty("--gx", `${(50 + 70 * dot(HALF, u)).toFixed(1)}%`);
    el.style.setProperty("--gy", `${(50 + 70 * dot(HALF, v)).toFixed(1)}%`);
  });
  // The softened edges catch the light most of all: that glint is what makes the cube look polished.
  EDGES.forEach((e, i) => {
    const el = s.edges[i];
    if (!el) return;
    const n = rotate(s.q, e.normal);
    el.style.setProperty("--shade", (0.4 * (1 - Math.max(0, dot(n, LIGHT)))).toFixed(3));
    const h = Math.max(0, dot(n, HALF));
    el.style.setProperty("--spec", (0.9 * h ** 14 + 0.18 * h ** 3).toFixed(3));
  });
  CORNER_SIGNS.forEach((sign, i) => {
    const el = s.corners[i];
    if (!el) return;
    const n = rotate(s.q, unit(sign));
    el.style.setProperty("--shade", (0.4 * (1 - Math.max(0, dot(n, LIGHT)))).toFixed(3));
    const h = Math.max(0, dot(n, HALF));
    el.style.setProperty("--spec", (0.9 * h ** 14 + 0.18 * h ** 3).toFixed(3));
  });
}

function Cube({ company, spin, size, active, onPick }: { company: PickerCompany; spin: Spin; size: number; active: boolean; onPick: () => void }) {
  const half = size / 2;
  const bevel = Math.max(3, Math.round(size * BEVEL));
  const face = size - 2 * bevel;
  // Neighbouring pieces overlap by a hair, so no seam of background shows between them.
  const lap = 0.6;
  const along = face + 2 * lap;
  const across = bevel * Math.SQRT2 + 2 * lap;
  const edge = useEdgeColor(company.name);

  useEffect(() => () => {
    spin.body = null;
    spin.faces = [];
    spin.corners = [];
    spin.edges = [];
  }, [spin]);

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    spin.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, t: performance.now() };
    spin.w = [0, 0, 0];
  };
  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = spin.drag;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!dx && !dy) return;
    const now = performance.now();
    const dt = Math.max(8, now - d.t) / 1000;
    d.x = e.clientX;
    d.y = e.clientY;
    d.t = now;
    d.moved += Math.hypot(dx, dy);
    // Turn about the axis at right angles to the drag, so the face under the pointer follows it.
    const angle = Math.hypot(dx, dy) * DRAG;
    const ax: Vec = [-dy, dx, 0];
    spin.q = normalize(mul(fromAxisAngle(ax[0], ax[1], ax[2], angle), spin.q));
    // Remember how fast it was turning, smoothed, so a flick keeps going.
    const l = Math.hypot(dx, dy);
    const v: Vec = [(-dy / l) * (angle / dt), (dx / l) * (angle / dt), 0];
    spin.w = [spin.w[0] * 0.5 + v[0] * 0.5, spin.w[1] * 0.5 + v[1] * 0.5, 0];
  };
  const onPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = spin.drag;
    if (!d || d.id !== e.pointerId) return;
    spin.drag = null;
    // A pause before letting go means no flick.
    if (performance.now() - d.t > 90) spin.w = [0, 0, 0];
    const cap = 14;
    const speed = Math.hypot(...spin.w);
    if (speed > cap) spin.w = spin.w.map((c) => (c / speed) * cap) as Vec;
    if (d.moved < CLICK_SLOP) onPick();
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const turn: Record<string, Vec> = { ArrowLeft: [0, -1, 0], ArrowRight: [0, 1, 0], ArrowUp: [1, 0, 0], ArrowDown: [-1, 0, 0] };
    const axis = turn[e.key];
    if (!axis) return;
    e.preventDefault();
    // A quarter turn, carried by the coasting spin: about π/2 once it settles.
    spin.w = [axis[0] * 6.2, axis[1] * 6.2, 0];
  };

  return (
    <button
      type="button"
      className={`logo-cube ${active ? "is-active" : ""}`}
      onPointerEnter={() => (spin.hovered = true)}
      onPointerLeave={() => (spin.hovered = false)}
      onFocus={() => (spin.hovered = true)}
      onBlur={() => (spin.hovered = false)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (spin.drag = null)}
      onClick={(e) => {
        // Pointer clicks are handled on release (so a drag never chooses); this is Enter and Space.
        if (e.detail === 0) onPick();
      }}
      onKeyDown={onKeyDown}
      title={company.title}
      aria-label={`Sell for ${company.name}`}
      aria-pressed={active}
    >
      <span className="logo-cube__stage" style={{ width: size, height: size }}>
        <span
          ref={(el) => void (spin.body = el)}
          className="logo-cube__body"
          style={{ width: size, height: size, ["--edge" as string]: edge }}
        >
          {CORNER_SIGNS.map((sign, i) => (
            <span
              key={`corner${i}`}
              ref={(el) => void (spin.corners[i] = el)}
              className="logo-cube__corner"
              style={{ transform: cornerTransform(sign, half, bevel) }}
            />
          ))}
          {EDGES.map((e, i) => (
            <span
              key={`edge${i}`}
              ref={(el) => void (spin.edges[i] = el)}
              className={`logo-cube__edge logo-cube__edge--${e.along}`}
              style={{
                width: e.along === "x" ? along : across,
                height: e.along === "x" ? across : along,
                left: (size - (e.along === "x" ? along : across)) / 2,
                top: (size - (e.along === "x" ? across : along)) / 2,
                transform: `${e.place} translateZ(${(half - bevel / 2) * Math.SQRT2}px)`,
              }}
            />
          ))}
          {FACES.map((f, i) => (
            <span
              key={i}
              ref={(el) => void (spin.faces[i] = el)}
              className="logo-cube__face"
              style={{ inset: bevel - lap, transform: `${f.place} translateZ(${half}px)` }}
            >
              <CompanyLogo name={company.name} size={face + 2 * lap} radius={1} />
            </span>
          ))}
        </span>
      </span>
      <span className="logo-cube__shadow" aria-hidden />
      <span className="logo-cube__name">{company.name}</span>
    </button>
  );
}
