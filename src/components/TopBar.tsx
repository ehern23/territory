"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LensGroup } from "./glass/Lens";
import { useLiquidGlass } from "./glass/Glass";
import { AnimatePresence, motion } from "motion/react";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useGuided } from "@/store/useGuideStore";
import { useGenesisStore } from "@/store/useGenesisStore";
import { isImmersive, useUiStore } from "@/store/useUiStore";
import { useSoundStore } from "@/audio/sound";
import { useAccountView } from "@/store/selectors";
import { Legend } from "./Legend";
import { STARTER_ID } from "@/data/profiles";
import { CommandButton } from "./command/CommandBar";
import { QuotaBar } from "./QuotaBar";
import { SettingsButton, SettingsMenu } from "./SettingsMenu";

export function TopBar() {
  const mode = useTerritoryStore((s) => s.mode);
  const activeAccountId = useTerritoryStore((s) => s.activeAccountId);
  const returnToForest = useTerritoryStore((s) => s.returnToForest);
  const demoActive = useGuided();
  const isCompact = useTerritoryStore((s) => s.isCompact);
  const introDone = useTerritoryStore((s) => s.introDone);
  const setIntroDone = useTerritoryStore((s) => s.setIntroDone);
  // By the greeting there is nothing left to skip.
  const greeting = useGenesisStore((s) => s.beat === "greeting");
  const covered = useGenesisStore((s) => !s.cosmosDone || (s.mode === "full" && s.paper));
  const skippable = !introDone && !greeting && !covered;
  const view = useAccountView(mode === "account" ? activeAccountId : null);
  const legend = useUiStore((s) => s.legend);
  const setLegend = useUiStore((s) => s.setLegend);
  const [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  useEffect(() => {
    if (demoActive) setMenu(false);
  }, [demoActive]);
  const capsuleRef = useRef<HTMLDivElement>(null);
  useLiquidGlass(capsuleRef, { radius: 999, strength: 22, blur: 6, saturate: 1.6, bevel: 12 });
  const skipRef = useRef<HTMLButtonElement>(null);
  useLiquidGlass(skipRef, { radius: 999, strength: 22, blur: 6, saturate: 1.6, bevel: 12, enabled: skippable && isCompact });
  // On a phone the seller sits under the wordmark (where the desktop tagline
  // goes), so the capsule holds only icons and the demo, and nothing overlaps
  // down to 360px.
  const sellerUnderMark = isCompact && mode === "forest" && !demoActive;
  const icon = isCompact ? "topbar-icon" : "";
  const immersive = useUiStore(isImmersive);
  // The quarter sits under the wordmark once the opening is over, out of the way of the tour and the forest alone.
  const latestWin = useTerritoryStore((s) => s.latestWin);
  useEffect(() => {
    if (!latestWin) return;
    const timer = setTimeout(() => useTerritoryStore.setState({ latestWin: null }), 4500);
    return () => clearTimeout(timer);
  }, [latestWin]);
  // On a phone the open card or menu starts where the quota sits, so the quota steps aside.
  const onboarding = useTerritoryStore((s) => s.onboardingOpen);
  const covering = isCompact && (onboarding || menu || legend);
  const showQuota = introDone && !covering && !demoActive && (latestWin || (!immersive && !(isCompact && mode === "account")));

  return (
    <header
      data-topbar
      className={`absolute top-[max(14px,env(safe-area-inset-top))] z-40 flex items-center justify-between gap-2 sm:gap-3 pointer-events-none ${
        isCompact ? "left-3 right-3" : "topbar-wide left-4"
      } ${mode === "account" && !isCompact && !demoActive ? "right-[432px]" : isCompact ? "" : "right-4"}`}
    >
      <div data-topbar-mark className="relative flex items-center gap-3 pointer-events-auto min-w-0">
        {showQuota && (
          <div className="absolute top-full left-0 mt-2">
            <QuotaBar compact={isCompact} />
          </div>
        )}
        {sellerUnderMark ? (
          <div className="flex items-center gap-2.5 min-w-0">
            <Mark />
            <span className="flex flex-col items-start leading-none min-w-0">
              <span className="wordmark max-[379px]:!text-[13px] max-[379px]:!tracking-normal">Territory</span>
              <SellerChip compact variant="subtitle" />
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={mode === "account" && !demoActive ? returnToForest : undefined}
            className="flex items-center gap-2.5 min-w-0"
            aria-label={mode === "account" ? "Back to territory" : "Territory"}
          >
            <Mark />
            <span className="flex flex-col items-start leading-none min-w-0">
              <span className={`wordmark topbar-wordmark ${isCompact ? (mode === "account" ? "max-[479px]:hidden" : "max-[379px]:hidden") : ""}`}>Territory</span>
              {!isCompact && mode === "forest" && <span className="text-[11.5px] text-paper-60 mt-1">A living map of a book of business</span>}
            </span>
          </button>
        )}
        <AnimatePresence>
          {view && !isCompact && (
            <motion.span
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              className="topbar-account flex items-center gap-2 text-[13px] min-w-0"
            >
              <span className="text-paper-40">/</span>
              <span className="truncate font-medium">{view.account.name}</span>
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      <div className="flex flex-none items-center gap-1.5 pointer-events-auto relative">
        {skippable && !isCompact && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={setIntroDone}>
            Skip intro
          </button>
        )}
        <LensGroup ref={capsuleRef} data-topbar-capsule className="glass glass-pill flex items-center gap-0.5 p-1" radius={999}>
          {/* Inside an account the bar is 430px narrower (the panel) and the sky pill shares it: the seller chip waits in the territory view. */}
          {!demoActive && !isCompact && mode === "forest" && <SellerChip compact={false} />}
          {mode === "account" && !demoActive && (
            <button type="button" data-lens className="btn btn-sm btn-pill btn-ghost !text-paper" onClick={returnToForest}>
              ← {isCompact ? "Forest" : "Territory"}
            </button>
          )}
          {!demoActive && <CommandButton className={icon} />}
          {mode === "forest" && !demoActive && <ImmerseToggle className={icon} />}
          <SoundToggle className={icon} />
          {!demoActive && (
            <SettingsButton
              className={icon}
              open={menu}
              onToggle={() => {
                if (!menu) setLegend(false);
                setMenu(!menu);
              }}
            />
          )}
        </LensGroup>
        <AnimatePresence>{menu && !demoActive && <SettingsMenu key="settings" onClose={closeMenu} />}</AnimatePresence>
        <AnimatePresence>{legend && !demoActive && <Legend onClose={() => setLegend(false)} />}</AnimatePresence>
      </div>

      {/* On a phone, Skip intro waits at the foot of the screen, clear of the bar. */}
      <AnimatePresence>
        {skippable && isCompact && (
          <motion.button
            type="button"
            key="skip-intro"
            ref={skipRef}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.3 }}
            className="glass glass-pill btn btn-sm btn-pill !text-paper fixed left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+22px)] pointer-events-auto px-5"
            onClick={setIntroDone}
          >
            Skip intro
          </motion.button>
        )}
      </AnimatePresence>
    </header>
  );
}

/** "Selling for Stripe ▾" (or "Choose your company ▾" on the starter territory); reopens onboarding. */
function SellerChip({ compact, variant = "chip" }: { compact: boolean; variant?: "chip" | "subtitle" }) {
  const profile = useTerritoryStore((s) => s.profile);
  const research = useTerritoryStore((s) => s.research);
  const open = useTerritoryStore((s) => s.onboardingOpen);
  const researching = research.status === "researching" && research.company === profile.company;
  const starter = profile.id === STARTER_ID;
  const label = researching ? `Researching ${profile.company}'s ICP. Change seller` : starter ? "Choose your company" : `Selling for ${profile.company}. Change seller`;
  const toggle = () => {
    const s = useTerritoryStore.getState();
    if (s.mode === "account") s.returnToForest();
    s.setOnboardingOpen(!(open && s.mode === "forest"));
    if (!s.introDone) s.setIntroDone();
  };
  if (variant === "subtitle") {
    // Under the wordmark on a phone: "Selling for Stripe ▾", or just "Stripe ▾" below 420px.
    return (
      <button
        type="button"
        className="seller-subtitle"
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        title={`${profile.product} · ${profile.role}`}
      >
        {researching && <span className="research-dot" aria-hidden />}
        <span className="truncate">
          {starter && !researching ? (
            <>
              <span className="max-[419px]:hidden">Choose your company</span>
              <span className="min-[420px]:hidden">Your company</span>
            </>
          ) : (
            <>
              <span className="text-paper-60 max-[419px]:hidden">{researching ? "Researching " : "Selling for "}</span>
              {profile.company}
            </>
          )}
        </span>
        <span aria-hidden className="text-paper-40 text-[9px]">▾</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      data-lens
      className="btn btn-sm btn-pill btn-ghost !text-paper min-w-0"
      onClick={toggle}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={label}
      title={`${profile.product} · ${profile.role}`}
    >
      {researching && <span className="research-dot" aria-hidden />}
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={researching ? "researching" : profile.id}
          initial={{ opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -3 }}
          transition={{ duration: 0.2 }}
          className="truncate leading-[1.4] max-w-[150px] sm:max-w-[260px]"
        >
          {starter && !researching ? (
            compact ? "Your company" : "Choose your company"
          ) : compact ? (
            profile.company
          ) : researching ? (
            <>Researching {profile.company}&rsquo;s ICP…</>
          ) : (
            <>
              <span className="text-paper-60">Selling for</span> {profile.company}
            </>
          )}
        </motion.span>
      </AnimatePresence>
      <span aria-hidden className="text-paper-40 text-[10px] -ml-0.5">▾</span>
    </button>
  );
}

function Mark() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden className="flex-none">
      <circle cx="14" cy="14" r="13.25" fill="rgba(13,16,14,0.55)" stroke="rgba(242,238,229,0.18)" strokeWidth="1" />
      <path d="M14 21.5v-6.2" stroke="#f2eee5" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M14 15.6c-3.9 0-6-2.4-6-5.3 0-2.9 2.6-4.8 6-4.8s6 1.9 6 4.8c0 2.9-2.1 5.3-6 5.3Z" fill="#9fcf6e" />
      <circle cx="17.2" cy="12.4" r="1.5" fill="#e2a843" />
    </svg>
  );
}

/** Sound is off until asked for; the choice is remembered. */
function SoundToggle({ className = "" }: { className?: string }) {
  const on = useSoundStore((s) => s.on);
  const toggle = useSoundStore((s) => s.toggle);
  return (
    <button
      type="button"
      data-lens
      className={`btn btn-sm btn-pill btn-ghost !text-paper !px-2.5 ${className}`}
      onClick={toggle}
      aria-pressed={on}
      aria-label={on ? "Turn sound off" : "Turn sound on"}
      title={on ? "Sound on" : "Sound off"}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor" fillOpacity={on ? 0.9 : 0} />
        <motion.path
          d="M15.5 9a4 4 0 0 1 0 6"
          initial={false}
          animate={{ pathLength: on ? 1 : 0, opacity: on ? 1 : 0 }}
          transition={{ duration: 0.25 }}
        />
        <motion.path
          d="M18 6.5a7.5 7.5 0 0 1 0 11"
          initial={false}
          animate={{ pathLength: on ? 1 : 0, opacity: on ? 1 : 0 }}
          transition={{ duration: 0.3, delay: on ? 0.08 : 0 }}
        />
        <motion.path
          d="M16 9.5l5 5M21 9.5l-5 5"
          initial={false}
          animate={{ pathLength: on ? 0 : 1, opacity: on ? 0 : 0.7 }}
          transition={{ duration: 0.22 }}
        />
      </svg>
    </button>
  );
}

/** Fold every panel away for the forest alone, or bring them back. H does the same. */
function ImmerseToggle({ className = "" }: { className?: string }) {
  const immersive = useUiStore(isImmersive);
  const toggle = useUiStore((s) => s.toggleImmersive);
  return (
    <button
      type="button"
      data-lens
      className={`btn btn-sm btn-pill btn-ghost !text-paper !px-2.5 ${className}`}
      onClick={toggle}
      aria-pressed={immersive}
      aria-label={immersive ? "Show panels (H)" : "Hide panels for the forest alone (H)"}
      title={immersive ? "Show panels (H)" : "Immerse: hide panels (H)"}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.svg
          key={immersive ? "on" : "off"}
          initial={{ opacity: 0, scale: 0.6, filter: "blur(3px)" }}
          animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
          exit={{ opacity: 0, scale: 0.6, filter: "blur(3px)" }}
          transition={{ duration: 0.2 }}
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          {immersive ? (
            <>
              <rect x="3.5" y="5" width="7" height="14" rx="2" />
              <rect x="13.5" y="12" width="7" height="7" rx="2" />
            </>
          ) : (
            <>
              <path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15" />
            </>
          )}
        </motion.svg>
      </AnimatePresence>
    </button>
  );
}
