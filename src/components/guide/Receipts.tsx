"use client";

import { motion, useReducedMotion } from "motion/react";
import { CompanyLogo } from "../logo/CompanyLogo";
import { GUIDE_EASE } from "./motion";

export interface ReceiptRow {
  id: string;
  accountName: string;
  who: string;
  /** What was done, in a few words. */
  what: string;
  status: string;
  good?: boolean;
}

/** What was sent, to whom, and what came of it. */
export function Receipts({ rows, label }: { rows: ReceiptRow[]; label: string }) {
  const reduce = useReducedMotion() ?? false;
  return (
    <ul className="guide-receipts" aria-label={label}>
      {rows.map((r, i) => (
        <motion.li
          key={r.id}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: reduce ? 0 : 0.35 + i * 0.16, duration: 0.5, ease: GUIDE_EASE }}
        >
          <CompanyLogo name={r.accountName} size={30} />
          <span>
            <b>{r.who}</b>
            <small>
              {r.accountName} · {r.what}
            </small>
          </span>
          <em data-good={r.good || undefined}>{r.status}</em>
        </motion.li>
      ))}
    </ul>
  );
}
