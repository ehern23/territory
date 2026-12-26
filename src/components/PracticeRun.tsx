"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { MARKETS, practise, type PracticeResult } from "@/domain/practice";

const WEEKS = 52;
type World = keyof typeof MARKETS;
interface Run {
  world: World;
  seed: number;
  learned: PracticeResult;
  /** Answers in 100 letters each week: with learning, and the year's average with the rules left alone. */
  line: number[];
  alone: number;
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

function run(world: World, seed: number): Run {
  const options = { seed, weeks: WEEKS, market: MARKETS[world] };
  const learned = practise(options);
  const left = practise({ ...options, learn: false });
  return { world, seed, learned, line: learned.weeks.map((w) => 100 * w.rate), alone: mean(left.weeks.map((w) => 100 * w.rate)) };
}

const WORLDS: [World, string][] = [
  ["wording", "Some letters work better"],
  ["nothing", "Nothing matters"],
];

/**
 * A year of made-up letters through the real learning code, so anyone can see
 * it find a pattern that is there, and mostly leave one alone that isn't.
 */
export function PracticeRun() {
  const [r, setRun] = useState<Run | null>(null);
  const start = (world: World) => setRun(run(world, r?.world === world ? r.seed + 1 : 1));
  const end = r ? mean(r.line.slice(-8)) : 0;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[12.5px] text-paper-60 leading-relaxed">
        A made-up year with made-up replies, to see whether I learn the right thing. It says yes to every change I suggest, and doesn’t touch yours.
      </p>
      <div className="flex flex-wrap gap-2">
        {WORLDS.map(([id, label]) => (
          <button key={id} type="button" className={`btn btn-sm !min-h-[36px] ${r?.world === id ? "is-active" : ""}`} aria-pressed={r?.world === id} onClick={() => start(id)}>
            {label}
          </button>
        ))}
        {r && (
          <button type="button" className="btn btn-ghost btn-sm !min-h-[36px]" onClick={() => start(r.world)}>
            Another year
          </button>
        )}
      </div>
      {r && (
        <div className="flex flex-col gap-2.5" data-practice={r.world} data-seed={r.seed}>
          <p className="text-[13px] leading-relaxed" role="status">
            {r.world === "nothing"
              ? r.learned.changes.length
                ? "Nothing made a difference this year, and I was fooled by luck. That happens about one year in six, which is why I check."
                : "Nothing made a difference this year, and I left the rules alone."
              : `By the end of the year, about ${Math.round(end)} in 100 letters were being answered. Left alone, it stayed at ${Math.round(r.alone)}.`}
          </p>
          <Chart run={r} />
          {r.learned.changes.length > 0 && (
            <ol className="flex flex-col gap-1 text-[12.5px]">
              {r.learned.changes.map((c, i) => (
                <li key={i} className="flex gap-3">
                  <span className="num text-paper-60 flex-none w-[58px]">Week {c.week}</span>
                  <span>{c.title}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}

const H = 156;
const PAD = { top: 12, right: 10, bottom: 22, left: 26 };

function Chart({ run: r }: { run: Run }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(480);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const top = 40;
  const x = (i: number) => PAD.left + (i / (WEEKS - 1)) * (w - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - v / top) * (H - PAD.top - PAD.bottom);
  const path = r.line.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(WEEKS - 1, Math.round(((e.clientX - rect.left - PAD.left) / (w - PAD.left - PAD.right)) * (WEEKS - 1)))));
  };
  const change = at === null ? [] : r.learned.changes.filter((c) => c.week === at + 1);
  return (
    <figure className="flex flex-col gap-1.5">
      <figcaption className="text-[11.5px] text-paper-60">Simulated. Letters answered in every 100, week by week</figcaption>
      <div ref={box} className="relative">
        <svg
          width={w}
          height={H}
          className="block touch-pan-y"
          role="img"
          aria-label={`Letters answered in every 100. With learning, from ${Math.round(r.line[0])} in the first week to ${Math.round(r.line[WEEKS - 1])} in the last. Rules left alone, ${Math.round(r.alone)}.`}
          onPointerMove={move}
          onPointerDown={move}
          onPointerLeave={() => setAt(null)}
        >
          {[0, 20, 40].map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={w - PAD.right} y1={y(v)} y2={y(v)} stroke="rgba(242,238,229,0.14)" />
              <text x={PAD.left - 7} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--color-paper-60)">
                {v}
              </text>
            </g>
          ))}
          {[1, 26, 52].map((v) => (
            <text key={v} x={x(v - 1)} y={H - 5} textAnchor={v === 1 ? "start" : v === WEEKS ? "end" : "middle"} fontSize="11" fill="var(--color-paper-60)">
              Week {v}
            </text>
          ))}
          <line x1={PAD.left} x2={w - PAD.right} y1={y(r.alone)} y2={y(r.alone)} stroke="var(--color-paper-60)" strokeWidth="1.5" strokeDasharray="6 4" />
          <text x={w - PAD.right} y={y(r.alone) + 16} textAnchor="end" fontSize="11" fill="var(--color-paper-80)">
            Rules left alone: {Math.round(r.alone)}
          </text>
          <path d={path} fill="none" stroke="var(--color-accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {r.learned.changes.map((c, i) => (
            <circle key={i} cx={x(c.week - 1)} cy={y(r.line[c.week - 1])} r="4.5" fill="var(--color-accent)" stroke="#141a17" strokeWidth="2" />
          ))}
          {at !== null && <line x1={x(at)} x2={x(at)} y1={PAD.top} y2={H - PAD.bottom} stroke="rgba(242,238,229,0.5)" />}
        </svg>
        {at !== null && (
          <div className="practice-tip" style={x(at) > w / 2 ? { right: w - x(at) + 8 } : { left: x(at) + 8 }}>
            <b className="num">{Math.round(r.line[at])} in 100</b>
            <span>Week {at + 1}</span>
            {change.map((c) => (
              <span key={c.title}>{c.title}</span>
            ))}
          </div>
        )}
      </div>
      <p className="text-[11.5px] text-paper-60">Each dot is a change to the rules.</p>
    </figure>
  );
}
