"use client";

import type { ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { GUIDE_EASE, unbroken } from "./motion";

/** The falcon's words, in the one place they always are: at the foot of the frame, on the left. */
export function Said({ id, line, sub, label, reading = false, brisk = false, children }: { id: string; line: string; sub?: ReactNode; label: string; reading?: boolean; /** The line gives way at once, for things that follow each other quickly. */ brisk?: boolean; children?: ReactNode }) {
  const reduce = useReducedMotion() ?? false;
  return (
    <>
      <div className={`movie-shade ${reading ? "is-reading" : ""}`} aria-hidden />
      <section role="region" aria-label={label} className="movie-words">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={id}
            className="movie-said"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, filter: "blur(8px)" }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8, filter: "blur(6px)" }}
            transition={{ duration: reduce ? 0.15 : 0.5, ease: GUIDE_EASE }}
          >
            <div aria-live="polite">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={line} initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10, filter: "blur(6px)" }} animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, transition: { duration: brisk ? 0.08 : 0.4 } }} transition={{ duration: reduce ? 0.15 : 0.4, ease: GUIDE_EASE }}>
                  <h2 className="movie-line display">{unbroken(line)}</h2>
                  {sub && <p className="movie-sub">{sub}</p>}
                </motion.div>
              </AnimatePresence>
            </div>
            {children}
          </motion.div>
        </AnimatePresence>
      </section>
    </>
  );
}
