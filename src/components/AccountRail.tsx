"use client";

import { useEffect, useRef } from "react";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useGuided } from "@/store/useGuideStore";
import { useExploreStore } from "@/store/useExploreStore";
import { isImmersive, useUiStore } from "@/store/useUiStore";
import { LensGroup } from "./glass/Lens";
import { useLiquidGlass } from "./glass/Glass";
import { matchesFilter, useAccountViews } from "@/store/selectors";
import { HEALTH_HEX, HEALTH_LABEL } from "@/domain/health";
import { CompanyLogo } from "./logo/CompanyLogo";

/** The same row on a phone, above the territory sheet: not every tree fits the screen, but every account is one tap away. */
export function PhoneRail() {
  const views = useAccountViews();
  const filter = useTerritoryStore((s) => s.filter);
  const enterAccount = useTerritoryStore((s) => s.enterAccount);
  const ref = useRef<HTMLDivElement>(null);
  useLiquidGlass(ref, { radius: 999, strength: 22, blur: 6, saturate: 1.6, bevel: 12, webgl: { frost: 4 } });
  return (
    <nav aria-label="Accounts" className="phone-rail max-w-full pointer-events-auto">
      <LensGroup ref={ref} as="ul" radius={999} className="glass glass-pill scroll-x flex items-center max-w-full p-0.5">
        {views.map((v) => (
          <li key={v.account.id}>
            <button
              type="button"
              className={`rail__item rail__item--logo ${matchesFilter(v, filter) ? "" : "is-quiet"}`}
              onClick={() => enterAccount(v.account.id)}
              aria-label={`${v.account.name}, ${HEALTH_LABEL[v.health.band].toLowerCase()}`}
            >
              <CompanyLogo name={v.account.name} size={26} />
              <span className="rail__health" style={{ background: HEALTH_HEX[v.health.band] }} aria-hidden />
            </button>
          </li>
        ))}
      </LensGroup>
    </nav>
  );
}

/** Keyboard-reachable list of accounts, as their logos; mirrors the trees. */
export function AccountRail() {
  const views = useAccountViews();
  const mode = useTerritoryStore((s) => s.mode);
  const filter = useTerritoryStore((s) => s.filter);
  const hovered = useTerritoryStore((s) => s.hoveredAccountId);
  const introDone = useTerritoryStore((s) => s.introDone);
  const demoActive = useGuided();
  const isCompact = useTerritoryStore((s) => s.isCompact);
  const enterAccount = useTerritoryStore((s) => s.enterAccount);
  const setHovered = useTerritoryStore((s) => s.setHovered);
  const setRailHover = useUiStore((s) => s.setRailHover);
  const point = (id: string | null) => {
    setHovered(id);
    setRailHover(id);
  };
  const railRef = useRef<HTMLDivElement>(null);
  const exploring = useExploreStore((s) => s.active);
  const immersive = useUiStore(isImmersive);
  const mapOpen = useUiStore((s) => s.map);
  const show = mode === "forest" && introDone && !demoActive && !isCompact && !exploring && !immersive;
  // The rail folding away (immersive mode, an account opened) ends any spotlight it started.
  useEffect(() => {
    if (!show) useUiStore.getState().setRailHover(null);
  }, [show]);
  useLiquidGlass(railRef, { radius: 999, strength: 22, blur: 6, saturate: 1.6, bevel: 12, enabled: show, webgl: { frost: 4 } });
  if (!show) return null;
  return (
    <nav aria-label="Accounts" data-under="foot" className={`absolute bottom-5 left-[372px] z-30 flex justify-center pointer-events-none transition-[right] duration-500 ${mapOpen ? "right-[236px]" : "right-[120px]"}`}>
      <LensGroup ref={railRef} as="ul" radius={999} className="glass glass-pill scroll-x flex items-center gap-0.5 max-w-full pointer-events-auto p-1">
        {views.map((v) => (
          <li key={v.account.id}>
            <button
              type="button"
              data-lens
              className={`rail__item rail__item--logo ${hovered === v.account.id ? "is-active" : ""} ${matchesFilter(v, filter) ? "" : "is-quiet"}`}
              onClick={() => {
                setRailHover(null);
                enterAccount(v.account.id);
              }}
              onPointerEnter={() => point(v.account.id)}
              onPointerLeave={() => point(null)}
              onFocus={() => point(v.account.id)}
              onBlur={() => point(null)}
              aria-label={`${v.account.name}, ${HEALTH_LABEL[v.health.band].toLowerCase()}`}
              title={v.account.name}
            >
              <CompanyLogo name={v.account.name} size={28} />
              {/* Health stays readable at a glance: a small badge on the logo's corner. */}
              <span className="rail__health" style={{ background: HEALTH_HEX[v.health.band] }} aria-hidden />
            </button>
          </li>
        ))}
      </LensGroup>
    </nav>
  );
}
