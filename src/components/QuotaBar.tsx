"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useTerritorySummary } from "@/store/selectors";
import { formatMoney } from "@/domain/commercial";
import { useLiquidGlass } from "./glass/Glass";
import { quotaStanding } from "@/domain/quota";

/**
 * The seller's quarter under the wordmark: a glass meter that fills as quota is
 * booked, with a tick where an even quarter would stand today. It reads as a
 * percentage at rest; pointing at it (or tapping it) gives the dollars, the
 * days left and how that compares with pace. The figures are demo data.
 */
export function QuotaBar({ compact = false }: { compact?: boolean }) {
  const sellerId = useTerritoryStore((s) => s.profile.id);
  const { potential } = useTerritorySummary();
  const reduce = useReducedMotion();
  // The clock is read in the browser only, so the server's render and the first client render agree.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 60 * 60 * 1000);
    return () => clearInterval(id);
  }, []);
  const q = useMemo(() => (now ? quotaStanding({ sellerId, potential, now }) : null), [sellerId, potential, now]);
  const [open, setOpen] = useState(false);
  const bar = useRef<HTMLButtonElement>(null);
  useLiquidGlass(bar, { enabled: !!q, radius: 999, strength: 16, blur: 7, saturate: 1.5, bevel: 9 });
  if (!q) return null;

  const pct = Math.round(q.share * 100);
  const paceWord = Math.abs(q.vsPace) < q.target * 0.01 ? "on pace" : q.vsPace > 0 ? `${formatMoney(q.vsPace)} ahead of pace` : `${formatMoney(-q.vsPace)} behind pace`;
  const days = q.quarter.daysLeft === 1 ? "1 day left" : `${q.quarter.daysLeft} days left`;
  const money = `${formatMoney(q.booked, { precise: true })} of ${formatMoney(q.target, { precise: true })}`;
  const detail = `${money} · ${paceWord} · ${days}`;

  return (
    <button
      type="button"
      ref={bar}
      aria-pressed={open}
      className={`glass glass-pill quota ${compact ? "quota--compact" : ""}`}
      data-open={open || undefined}
      // On a phone the dollars run under the sky pill, which steps aside while they show.
      data-over={open && compact ? "sky" : undefined}
      data-ahead={q.vsPace >= 0 || undefined}
      onClick={() => setOpen((o) => !o)}
      onBlur={() => setOpen(false)}
      aria-label={`${pct}% of ${q.quarter.label} quota booked. ${detail}. Demo figures.`}
      onKeyDown={(e) => { if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(false); } }}
    >
      <span className="quota__face" aria-hidden>
        <span className="quota__label">{q.quarter.label}{!compact && " quota"}</span>
        <span className="quota__track">
          <motion.span
            className="quota__fill"
            initial={reduce ? false : { scaleX: 0 }}
            animate={{ scaleX: Math.min(1, q.share) }}
            transition={{ duration: reduce ? 0 : 0.9, ease: [0.2, 0.8, 0.2, 1] }}
          />
          <span className="quota__pace" style={{ left: `${q.pace * 100}%` }} />
        </span>
        <b>{pct}%</b>
      </span>
      <span className="quota__detail" aria-hidden>{detail}</span>
    </button>
  );
}
