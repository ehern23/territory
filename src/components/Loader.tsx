"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useProgress } from "@react-three/drei";
import { useGenesisStore } from "@/store/useGenesisStore";

/**
 * Calm loading veil while textures compile. On a first visit it is the white
 * space the genesis opens on (see globals.css, .loader-veil), so the load and
 * the film are one continuous page; otherwise it is the dark veil it has
 * always been. Lifting it starts the film.
 */
export function Loader() {
  const { active, progress } = useProgress();
  const ready = useGenesisStore((s) => s.sceneReady);
  const [done, setDone] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (ready && !active) {
      const t = setTimeout(() => {
        setDone(true);
        useGenesisStore.getState().raiseCurtain();
      }, 80);
      return () => clearTimeout(t);
    }
  }, [active, ready]);
  return (
    <AnimatePresence>
      {!done && (
        <motion.div
          key="loader"
          initial={false}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.55, ease: "easeOut" }}
          className="loader-veil absolute inset-0 z-50 grid place-items-center"
        >
          <div className="flex flex-col items-center gap-5 w-[220px]">
            <span className="wordmark text-[18px]">Territory</span>
            <div className="loader-bar w-full" aria-hidden>
              <span style={{ width: `${mounted ? Math.max(6, progress) : 6}%` }} />
            </div>
            <span className="eyebrow">Growing the forest</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
