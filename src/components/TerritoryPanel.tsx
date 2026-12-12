"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { GlassMorph, FoldButton } from "./glass/GlassMorph";
import { useUiStore } from "@/store/useUiStore";
import { LensGroup } from "./glass/Lens";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { useGuided } from "@/store/useGuideStore";
import { useExploreStore } from "@/store/useExploreStore";
import { IntelStatus } from "./IntelStatus";
import { FILTER_LABEL, overviewCompanies, summarize, useAccountViews, type TerritorySummary } from "@/store/selectors";
import { formatMoney } from "@/domain/commercial";
import { HEALTH_HEX, healthBand, healthInk } from "@/domain/health";
import { CompanyLogo } from "./logo/CompanyLogo";
import { CountUp } from "./CountUp";

/**
 * Territory overview: the handful of numbers a seller checks first, filters
 * that re-light the forest, and a ranked list of where to go next.
 */

const FILTERS = ["pipeline", "tier1"] as const;

export function TerritoryPanel() {
  const mode = useTerritoryStore((s) => s.mode);
  const isCompact = useTerritoryStore((s) => s.isCompact);
  const introDone = useTerritoryStore((s) => s.introDone);
  const overviewOpen = useTerritoryStore((s) => s.overviewOpen);
  const setOverviewOpen = useTerritoryStore((s) => s.setOverviewOpen);
  const demoActive = useGuided();
  // On phones the onboarding card needs the screen to itself.
  const onboardingOpen = useTerritoryStore((s) => s.onboardingOpen);
  const reduce = useReducedMotion();
  // Explore mode clears the screen for the world.
  const exploring = useExploreStore((s) => s.active);
  // The demo film has the screen to itself; the panel comes back when it ends.
  const visible = mode === "forest" && introDone && !exploring && !demoActive;
  const panelOpen = useUiStore((s) => s.overview);
  const setPanel = useUiStore((s) => s.setPanel);
  const views = useAccountViews();
  const sum = summarize(views);
  const companies = overviewCompanies(views);
  const cooling = companies.attention;
  const bubbleDescription = `Health ${sum.health} out of 100. ` +
    (cooling.length ? `Needs attention: ${cooling.join(", ")}.` : "No accounts need attention.");
  const bubble = (
    <>
      <HealthRing score={sum.health} small />
      {cooling.length > 0 && (
        <>
          <span className="attention-beacon motion-safe:animate-pulse" aria-hidden />
          {cooling.length > 10 ? <span className="num">{cooling.length}</span> :
            <CompanyMarks names={cooling} total={cooling.length} compact={false} />}
        </>
      )}
    </>
  );

  if (isCompact) {
    return (
      <AnimatePresence>
        {visible && !demoActive && !onboardingOpen && (
          <motion.div
            key="territory-sheet"
            data-under="side"
            // The sheet slides; the glass inside fades itself (GLASS_PRESENCE).
            variants={{ hidden: { y: 40 }, shown: { y: 0 } }}
            initial={reduce ? false : "hidden"}
            animate="shown"
            exit="hidden"
            transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
            className="absolute inset-x-2 bottom-[max(8px,env(safe-area-inset-bottom))] z-30 flex justify-center pointer-events-none"
          >
            <GlassMorph
              as="section"
              open={panelOpen}
              onOpen={() => setPanel("overview", true)}
              label="Territory overview"
              className="pointer-events-auto flex flex-col"
              panelClassName="glass-strong w-full max-h-[62vh]"
              strength={48}
              bubble={bubble}
              bubbleDescription={bubbleDescription}
            >
              <div className="relative flex items-center justify-center pt-2 pb-1 w-full">
                <button
                  type="button"
                  className="flex flex-col items-center w-full"
                  onClick={() => setOverviewOpen(!overviewOpen)}
                  aria-expanded={overviewOpen}
                  aria-label={overviewOpen ? "Collapse territory overview" : "Expand territory overview"}
                >
                  <span className="block h-1 w-9 rounded-full bg-paper-20" aria-hidden />
                </button>
                <span className="absolute right-3 top-2">
                  <FoldButton onClick={() => setPanel("overview", false)} label="Hide the territory overview" />
                </span>
              </div>
              <div className="scroll px-4 pb-4">
                <Summary compact summary={sum} companies={companies} showFilters={overviewOpen} />
                {overviewOpen && (
                  <div className="mt-4 flex flex-col gap-4">
                    <Priorities />
                  </div>
                )}
              </div>
            </GlassMorph>
          </motion.div>
        )}
      </AnimatePresence>
    );
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="territory-panel"
          // No filter or opacity here: the glass fades itself (GLASS_PRESENCE).
          initial={reduce ? false : "hidden"}
          animate="shown"
          exit="hidden"
          data-under="side"
          className="absolute left-4 top-[98px] z-30 max-h-[calc(100%-192px)] flex"
        >
          <GlassMorph
            open={panelOpen}
            onOpen={() => setPanel("overview", true)}
            label="Territory overview"
            className="flex flex-col max-h-full"
            panelClassName="w-[340px]"
            bubble={bubble}
            bubbleDescription={bubbleDescription}
          >
            <div className="scroll p-5 flex flex-col gap-5 relative">
              <span className="absolute right-4 top-4 z-10">
                <FoldButton onClick={() => setPanel("overview", false)} label="Hide the territory overview (H hides everything)" />
              </span>
              <Summary summary={sum} companies={companies} showFilters />
              <IntelStatus />
              {!demoActive && <Priorities />}
            </div>
          </GlassMorph>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Summary({ compact = false, summary: s, companies, showFilters }: {
  compact?: boolean;
  summary: TerritorySummary;
  companies: ReturnType<typeof overviewCompanies>;
  showFilters: boolean;
}) {
  const filter = useTerritoryStore((s) => s.filter);
  const setFilter = useTerritoryStore((s) => s.setFilter);
  const marks = (names: string[], fallback: string | number) =>
    s.accounts > 10 || !names.length || names.length > 10 ? fallback :
      <CompanyMarks names={names} total={fallback} compact={compact} />;
  const ring = <HealthRing score={s.health} />;
  return (
    <div className={`grid gap-x-4 gap-y-3 ${compact ? "grid-cols-3" : "grid-cols-2"}`}>
      {compact ? (
        <div className="col-span-3 flex items-center gap-3 pr-7">
          {ring}
          <div className="flex-1">
            <div className="eyebrow">Territory health</div>
            <div className="text-[11px] text-paper-40">weighted by potential</div>
          </div>
          <HealthStrip />
        </div>
      ) : (
        <Kpi label="Territory health" large value={
          <span className="flex items-center gap-3">{ring}<HealthStrip /></span>
        } sub="weighted by potential" />
      )}
      <Kpi label={compact ? "Pipeline" : "Open pipeline"} large={!compact}
        value={<CountUp value={s.pipeline} format={formatMoney} />} sub={`${formatMoney(s.weighted)} weighted`} />
      <Kpi label={compact ? "Attention" : "Needs attention"} value={marks(companies.attention, `${s.attention} of ${s.accounts}`)} sub="accounts cooling" />
      <Kpi label="Active opps" value={marks(companies.opportunities, s.activeOpportunities)} sub={`${formatMoney(s.potential)} potential`} />
      {showFilters && (
        <div className="col-span-full grid grid-cols-2 gap-x-4 gap-y-2" role="group" aria-label="Filter accounts">
          {FILTERS.map((id) => (
            <button
              key={id}
              type="button"
              className="overview-filter"
              aria-pressed={filter === id}
              title={filter === id ? "Clear filter" : `Highlight ${FILTER_LABEL[id]} accounts`}
              onClick={() => setFilter(id)}
            >
              <Kpi label={FILTER_LABEL[id]} value={marks(companies[id], companies[id].length)} />
            </button>
          ))}
          {(filter === "attention" || filter === "growth") && (
            <button type="button" className="col-span-full text-left text-xs" onClick={() => setFilter("all")}>
              Clear filter · {FILTER_LABEL[filter]} ×
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function HealthRing({ score, small = false }: { score: number; small?: boolean }) {
  const band = healthBand(score);
  return (
    <span
      role="meter"
      aria-label="Territory health weighted by potential"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={score}
      aria-valuetext={`${score} out of 100`}
      className={`relative grid shrink-0 place-items-center ${small ? "size-[30px]" : "size-[46px]"}`}
    >
      <svg viewBox="0 0 46 46" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="3.5" aria-hidden>
        <circle cx="23" cy="23" r="20.5" stroke="rgba(255,255,255,.15)" />
        <circle cx="23" cy="23" r="20.5" pathLength="100" stroke={HEALTH_HEX[band]}
          strokeLinecap={score ? "round" : "butt"} strokeDasharray="100" strokeDashoffset={100 - score}
          className="motion-safe:transition-[stroke-dashoffset,stroke] motion-safe:duration-500" />
      </svg>
      <CountUp value={score} className={`num font-semibold leading-none ${small ? "text-[12px]" : "text-[17px]"}`} style={{ color: healthInk(band) }} />
    </span>
  );
}

function CompanyMarks({ names, total, compact }: { names: string[]; total: number | string; compact: boolean }) {
  const label = `${total} · ${names.join(", ")}`;
  const size = compact ? 14 : 16;
  return (
    <span className="company-marks" role="img" aria-label={label} title={label}>
      {names.map((name, i) => (
        <span key={i} title={name}>
          <CompanyLogo name={name} size={size} radius={compact ? 4 : 5} />
        </span>
      ))}
    </span>
  );
}

/** One mark per account, coloured by health: the forest in a line. */
function HealthStrip() {
  const views = useAccountViews();
  const setHovered = useTerritoryStore((s) => s.setHovered);
  const hovered = useTerritoryStore((s) => s.hoveredAccountId);
  return (
    <span className="flex items-end gap-1" aria-hidden>
      {views.map((v) => (
        <span
          key={v.account.id}
          onPointerEnter={() => setHovered(v.account.id)}
          onPointerLeave={() => setHovered(null)}
          className="block w-[5px] rounded-full transition-all duration-500"
          style={{
            height: 8 + v.health.score * 0.22,
            background: HEALTH_HEX[v.health.band],
            opacity: hovered && hovered !== v.account.id ? 0.35 : 1,
          }}
        />
      ))}
    </span>
  );
}

function Kpi({ label, value, sub, large }: { label: string; value: React.ReactNode; sub?: string; large?: boolean }) {
  return (
    <span className="flex min-w-0 flex-col gap-1">
      <span className="eyebrow truncate">{label}</span>
      <span className={`num flex items-center font-semibold leading-none ${large ? "h-[46px] text-[27px]" : "h-[25px] text-[20px]"}`}>
        {value}
      </span>
      {sub && <span className="text-[11px] text-paper-40 truncate">{sub}</span>}
    </span>
  );
}

function Priorities() {
  const views = useAccountViews();
  const s = summarize(views);
  const enterAccount = useTerritoryStore((st) => st.enterAccount);
  const setHovered = useTerritoryStore((st) => st.setHovered);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <span className="eyebrow">Where to focus next</span>
        <span className="text-[10.5px] text-paper-40">health × dollars at stake</span>
      </div>
      <LensGroup as="ol" radius={12} className="flex flex-col -mx-2">
        {s.priorities.slice(0, 3).map((p, i) => {
          const v = views.find((x) => x.account.id === p.accountId);
          return (
            <li key={p.accountId}>
              <button
                type="button"
                data-lens
                className="row-btn items-start"
                onClick={() => enterAccount(p.accountId)}
                onPointerEnter={() => setHovered(p.accountId)}
                onPointerLeave={() => setHovered(null)}
              >
                <span className="num text-[11px] text-paper-40 w-3 pt-0.5">{i + 1}</span>
                <span className="flex-1 min-w-0">
                  <span className="flex items-center gap-2">
                    {v && <span className="dot" style={{ background: HEALTH_HEX[v.health.band] }} aria-hidden />}
                    <span className="text-[13px] font-medium truncate">{p.accountName}</span>
                    <span className="num text-[11px] text-paper-40 ml-auto">{formatMoney(p.atStake)}</span>
                  </span>
                  <span className="block text-[12px] text-paper-60 mt-0.5 leading-snug">{p.title}</span>
                </span>
              </button>
            </li>
          );
        })}
      </LensGroup>
    </div>
  );
}
