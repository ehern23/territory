"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { TopBar } from "./TopBar";
import { TerritoryPanel } from "./TerritoryPanel";
import { AccountPanel } from "./AccountPanel";
import { AccountRail } from "./AccountRail";
import { Notices } from "./Notices";
import { Loader } from "./Loader";
import { IntroTitle } from "./IntroTitle";
import { DemoMovie } from "./demo/DemoMovie";
import { Minimap } from "./Minimap";
import { SkyControl } from "./SkyControl";
import { ExploreHud } from "./ExploreHud";
import { PerfHud } from "./PerfHud";
import { useUiStore } from "@/store/useUiStore";
import { useGlassGlare } from "./glass/Glass";
import { SellerOnboarding } from "./onboarding/SellerOnboarding";
import { applySellerDeepLink, flushPendingResearch, openedFromDeepLink, restoreSeller } from "./onboarding/seller";
import { hasOnboarded, loadViewerName } from "@/store/persistence";
import { glassLook } from "./glass/glassLook";
import { SoundDirector } from "@/audio/SoundDirector";
import { useGenesisStore } from "@/store/useGenesisStore";
import { IntelDirector } from "@/intel/IntelDirector";
import { Connections } from "./Connections";
import { RoundScreen } from "./round/RoundScreen";
import { roundRequested, startRound } from "./round/script";
import { useRoundStore } from "@/store/useRoundStore";

const Scene = dynamic(() => import("@/three/Scene").then((m) => m.Scene), { ssr: false });

export function TerritoryApp() {
  useGlassGlare();
  useSellerLifecycle();
  // Escape peels back one layer: selection → account → territory.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const s = useTerritoryStore.getState();
      if (s.demo.active) return;
      if (s.mode === "account") {
        if (s.selectedProspectId || s.selectedOpportunityId || s.focusTeamId || s.focusBusinessUnitId) {
          s.clearSelection();
          return;
        }
        s.returnToForest();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Any interaction ends the establishing shot.
  useEffect(() => {
    const skip = () => {
      const s = useTerritoryStore.getState();
      if (!s.introDone) s.setIntroDone();
    };
    const opts = { passive: true } as const;
    window.addEventListener("pointerdown", skip, opts);
    window.addEventListener("wheel", skip, opts);
    window.addEventListener("keydown", skip);
    return () => {
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("wheel", skip);
      window.removeEventListener("keydown", skip);
    };
  }, []);

  // While the genesis is still white space, the chrome (drawn for a dark forest) waits.
  const onPaper = useGenesisStore((s) => s.running && s.paper);
  // The morning round has the forest to itself: no panels, no bar, one line of text.
  const inRound = useRoundStore((s) => s.active);
  return (
    <div id="territory-root" className={onPaper ? "on-paper" : undefined}>
      <Scene />
      {!inRound && <div className="scrim" />}
      {!inRound && (
        <>
          <IntroTitle />
          <TopBar />
          <TerritoryPanel />
          <AccountRail />
          <AccountPanel />
          <Minimap />
          <SkyControl />
          <ExploreHud />
          <PanelKeys />
          <SellerOnboarding />
          <DemoMovie />
          <Notices />
        </>
      )}
      <RoundScreen />
      <PerfHud />
      <SoundDirector />
      <IntelDirector />
      <Connections />
      <Loader />
    </div>
  );
}

/**
 * Seller lifecycle: restore the remembered seller, offer onboarding once the
 * establishing shot ends on a first visit, and apply researched territories
 * that arrived while the user was inside an account.
 */
function useSellerLifecycle() {
  const introDone = useTerritoryStore((s) => s.introDone);

  useEffect(() => {
    useGenesisStore.getState().boot();
    glassLook();
    useTerritoryStore.getState().setViewerName(loadViewerName(), { persist: false });
    // A `?seller=` link wins over the remembered seller for this visit.
    if (!applySellerDeepLink()) restoreSeller();
    if (roundRequested()) startRound();
    return useTerritoryStore.subscribe((s, prev) => {
      if (s.mode === "forest" && prev.mode !== "forest") flushPendingResearch();
    });
  }, []);

  useEffect(() => {
    if (!introDone || hasOnboarded() || openedFromDeepLink()) return;
    const t = setTimeout(() => {
      const s = useTerritoryStore.getState();
      if (!s.demo.active && !hasOnboarded() && !openedFromDeepLink()) s.setOnboardingOpen(true);
    }, 900);
    return () => clearTimeout(t);
  }, [introDone]);
}

/** H folds every panel away (or brings them back); M does the same for the map. */
function PanelKeys() {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const t = e.target;
      if (t instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === "h") useUiStore.getState().toggleImmersive();
      if (k === "m") useUiStore.getState().togglePanel("map");
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);
  return null;
}
