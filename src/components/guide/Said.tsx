"use client";

import { type ReactNode, useLayoutEffect, useRef } from "react";
import { useGuideStore } from "@/store/useGuideStore";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { GUIDE_EASE, unbroken } from "./motion";

/** The falcon's words, in the one place they always are: at the foot of the frame, on the left. */
export function Said({ id, line, sub, label, reading = false, brisk = false, children }: { id: string; line: string; sub?: ReactNode; label: string; reading?: boolean; /** The line gives way at once, for things that follow each other quickly. */ brisk?: boolean; children?: ReactNode }) {
  // Each arrival question can mount a fresh section. Measure the stationary
  // wrapper so the title's entrance transform never steers the camera.
  const caption = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const section = caption.current;
    if (!section) return;
    const measure = () => {
      const top = section.getBoundingClientRect().top / window.innerHeight;
      if (top > 0) useGuideStore.getState().set({ captionTop: Math.floor(top * 100) / 100 });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(section);
    window.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      useGuideStore.getState().set({ captionTop: undefined });
    };
  }, []);
  const reduce = useReducedMotion() ?? false;
  return (
    <>
      <div className={`movie-shade ${reading ? "is-reading" : ""}`} aria-hidden />
      <section ref={caption} role="region" aria-label={label} className="movie-words">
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
