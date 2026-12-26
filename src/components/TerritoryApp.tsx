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
import { Cosmos } from "./Cosmos";
import { IntroTitle } from "./IntroTitle";
import { DemoMovie } from "./demo/DemoMovie";
import { Zoom } from "./zoom/Zoom";
import { Minimap } from "./Minimap";
import { SkyControl } from "./SkyControl";
import { ExploreHud } from "./ExploreHud";
import { PerfHud } from "./PerfHud";
import { attachHistory } from "@/store/sellerHistory";
import { attachLearning } from "@/store/useLearningStore";
import { Learning } from "./Learning";
import { useUiStore, restorePanels } from "@/store/useUiStore";
import { useGlassGlare } from "./glass/Glass";
import { SellerOnboarding } from "./onboarding/SellerOnboarding";
import { applySellerDeepLink, flushPendingResearch, restoreSeller } from "./onboarding/seller";
import { loadViewerName } from "@/store/persistence";
import { glassLook } from "./glass/glassLook";
import { SoundDirector } from "@/audio/SoundDirector";
import { useGenesisStore } from "@/store/useGenesisStore";
import { IntelDirector } from "@/intel/IntelDirector";
import { Connections } from "./Connections";
import { CommandBar } from "./command/CommandBar";
import { Arrival, beginArrival } from "./guide/Arrival";
import { Day, DayPill } from "./guide/Day";
import { guided, useGuided } from "@/store/useGuideStore";

import { prepareWorld } from "@/three/world/prepare";
import { loadScans } from "@/three/scans";

const Scene = dynamic(async () => {
  const [scene] = await Promise.all([import("@/three/Scene"), prepareWorld(), loadScans()]);
  return scene.Scene;
}, { ssr: false });

export function TerritoryApp() {
  useGlassGlare();
  useSellerLifecycle();
  // Escape peels back one layer: selection → account → territory.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const s = useTerritoryStore.getState();
      if (guided()) return;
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
    const skip = (event: Event) => {
      if (event instanceof KeyboardEvent && ["Tab", "Shift", "Control", "Alt", "Meta"].includes(event.key)) return;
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
  const ready = useGenesisStore((s) => s.curtainUp);
  const onPaper = useGenesisStore((s) => s.running && s.paper);
  return (
    <div id="territory-root" className={onPaper ? "on-paper" : undefined}>
      <Scene />
      <div className="scrim" />
      <IntroTitle />
      <TopBar />
      <TerritoryPanel />
      <AccountRail />
      <AccountPanel />
      <Minimap />
      <SkyControl />
      <ExploreHud />
      <PerfHud />
      <PanelKeys />
      <SellerOnboarding />
      <DayPill />
      <Day />
      {ready && <Arrival />}
      <DemoMovie />
      <Zoom />
      <Notices />
      <SoundDirector />
      <IntelDirector />
      <Connections />
      <Learning />
      <CommandBar />
      <Loader />
      <Cosmos />
    </div>
  );
}

/**
 * Seller lifecycle: restore the remembered seller, hand a first visit to the
 * falcon (see guide/Arrival), and apply researched territories that arrived
 * while the user was inside an account or being shown around.
 */
function useSellerLifecycle() {
  const leading = useGuided();

  useEffect(() => {
    useGenesisStore.getState().boot();
    restorePanels();
    glassLook();
    useTerritoryStore.getState().setViewerName(loadViewerName(), { persist: false });
    // A `?seller=` link wins over the remembered seller for this visit.
    const preview = applySellerDeepLink();
    if (!preview) restoreSeller();
    const detachHistory = attachHistory(preview);
    const detachLearning = attachLearning(preview);
    beginArrival();
    const detachSeller = useTerritoryStore.subscribe((s, prev) => {
      if (s.mode === "forest" && prev.mode !== "forest") flushPendingResearch();
    });
    return () => { detachSeller(); detachLearning(); detachHistory(); };
  }, []);

  useEffect(() => {
    if (!leading) flushPendingResearch();
  }, [leading]);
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
