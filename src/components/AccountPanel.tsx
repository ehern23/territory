"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useLiquidGlass } from "./glass/Glass";
import { LensGroup } from "./glass/Lens";
import { useTerritoryStore, type PanelTab } from "@/store/useTerritoryStore";
import { useGuided } from "@/store/useGuideStore";
import { outreachCounts, useAccountView, type AccountView } from "@/store/selectors";
import { HEALTH_HEX, HEALTH_LABEL, healthInk } from "@/domain/health";
import { STAGE_BY_MATURITY, TIER_LABEL, formatDaysAgo, formatDeal, formatMoney } from "@/domain/commercial";
import { MATURITY_LABEL } from "@/domain/opportunity";
import { STATUS_LABEL } from "@/domain/relationship";
import { formatPercent } from "@/domain/penetration";
import { computeStrategicScore, scoreContribution } from "@/domain/score";
import { FRUIT_HEX, SEASON_HEX } from "@/three/palette";
import { EvidenceTag, Meter, StatusDot } from "./ui";
import { MorningBrief } from "./MorningBrief";
import { Handoff } from "./Handoff";
import { IntelStatus } from "./IntelStatus";
import { PeopleFinder } from "./PeopleFinder";
import type { Signal } from "@/domain/types";
import { BranchPanel } from "./panels/BranchPanel";
import { CountUp } from "./CountUp";
import { SheetGrip } from "./SheetGrip";
import { ProspectPanel } from "./panels/ProspectPanel";
import { OpportunityPanel } from "./panels/OpportunityPanel";

/**
 * Account intelligence. Desktop: a right-hand glass panel. Compact: a bottom
 * sheet that opens at a summary height and expands for detail. The tree stays
 * visible either way.
 */
export function AccountPanel() {
  const mode = useTerritoryStore((s) => s.mode);
  const activeAccountId = useTerritoryStore((s) => s.activeAccountId);
  const isCompact = useTerritoryStore((s) => s.isCompact);
  const demoActive = useGuided();
  const view = useAccountView(mode === "account" ? activeAccountId : null);
  const reduce = useReducedMotion();
  const asideRef = useRef<HTMLElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  // Every account opens at its summary, with its tree in view above.
  const [tall, setTall] = useState(false);
  useEffect(() => setTall(false), [activeAccountId]);
  useLiquidGlass(asideRef, { radius: 22, strength: 64, blur: 9, saturate: 1.5, enabled: !!view && !isCompact && !demoActive });
  useLiquidGlass(sheetRef, { radius: 22, strength: 48, blur: 9, saturate: 1.5, enabled: !!view && isCompact && !demoActive });
  // The demo film has the whole screen: its captions carry the story.
  if (demoActive) return null;

  return (
    <AnimatePresence>
      {view &&
        (isCompact ? (
          <motion.section
            ref={sheetRef}
            key="sheet"
            initial={reduce ? false : { y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { y: 60, opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
            data-under="sheet"
            className="glass glass-strong absolute inset-x-2 bottom-[max(8px,env(safe-area-inset-bottom))] z-30 account-sheet flex flex-col overflow-hidden"
            data-tall={tall}
            aria-label={`${view.account.name} account intelligence`}
          >
            <div className="relative flex justify-center pt-2">
              <SheetGrip open={tall} onChange={setTall} label="account details" />
            </div>
            <div className="scroll flex-1 px-4 pb-5 pt-2">
              <PanelBody view={view} />
            </div>
          </motion.section>
        ) : (
          <motion.aside
            ref={asideRef}
            key="side"
            initial={reduce ? false : { x: 24, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { x: 24, opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
            data-under="sheet"
            className="glass absolute right-4 top-4 bottom-4 w-[400px] z-30 flex flex-col overflow-hidden"
            aria-label={`${view.account.name} account intelligence`}
          >
            <div className="scroll flex-1 p-5">
              <PanelBody view={view} />
            </div>
          </motion.aside>
        ))}
    </AnimatePresence>
  );
}

const TABS: { id: PanelTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "organization", label: "Organization" },
  { id: "intelligence", label: "Intel" },
  { id: "activity", label: "Activity" },
];

function PanelBody({ view }: { view: AccountView }) {
  const tab = useTerritoryStore((s) => s.panelTab);
  const setTab = useTerritoryStore((s) => s.setPanelTab);
  const returnToForest = useTerritoryStore((s) => s.returnToForest);
  const selectedOpportunityId = useTerritoryStore((s) => s.selectedOpportunityId);
  const selectedProspectId = useTerritoryStore((s) => s.selectedProspectId);
  const focusBusinessUnitId = useTerritoryStore((s) => s.focusBusinessUnitId);
  const focusTeamId = useTerritoryStore((s) => s.focusTeamId);
  const { account, commercial, health } = view;

  let body: React.ReactNode;
  if (tab === "overview") {
    body = selectedOpportunityId ? <OpportunityPanel view={view} opportunityId={selectedOpportunityId} /> : <Overview view={view} />;
  } else if (tab === "organization") {
    body = selectedProspectId ? (
      <ProspectPanel view={view} prospectId={selectedProspectId} />
    ) : focusBusinessUnitId ? (
      <BranchPanel view={view} businessUnitId={focusBusinessUnitId} teamId={focusTeamId} />
    ) : (
      <Organization view={view} />
    );
  } else if (tab === "intelligence") {
    body = <Intelligence view={view} />;
  } else {
    body = <ActivityTimeline view={view} />;
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="eyebrow">{account.sector}</div>
            <h2 className="display text-[30px] mt-1.5">{account.name}</h2>
            <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
              <span className="tag">{TIER_LABEL[commercial.tier]}</span>
              <span className="tag" style={{ color: healthInk(health.band) }}>
                <span className="dot" style={{ width: 6, height: 6, background: HEALTH_HEX[health.band] }} aria-hidden />
                {HEALTH_LABEL[health.band]}
              </span>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm -mr-2 -mt-1" onClick={returnToForest} aria-label="Back to territory">
            ✕
          </button>
        </div>
        <LensGroup className="tabs" radius={9} role="tablist" aria-label="Account sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              data-lens
              className={`tab ${tab === t.id ? "is-active" : ""}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </LensGroup>
      </header>
      {body}
    </div>
  );
}

function Overview({ view }: { view: AccountView }) {
  const profile = useTerritoryStore(s=>s.profile.id);
  const scope = JSON.stringify([profile,view.account.id,view.account.name]);
  const runActivity = useTerritoryStore((s) => s.runActivity);
  const simulateNeglect = useTerritoryStore((s) => s.simulateNeglect);
  const selectOpportunity = useTerritoryStore((s) => s.selectOpportunity);
  const selectProspect = useTerritoryStore((s) => s.selectProspect);
  const demoActive = useGuided();
  const { account, commercial, health, pipeline, opportunities, keyPeople, next } = view;
  const touches = outreachCounts(account, useTerritoryStore((s) => s.activities));
  const live = opportunities.filter((o) => o.maturity);
  const bookings = useTerritoryStore((s) => s.bookings);
  const setTab = useTerritoryStore((s) => s.setPanelTab);
  const won = account.opportunities.filter((o) => bookings[o.id]);
  const setWon = useTerritoryStore((s) => s.setWon);

  return (
    <div className="flex flex-col gap-6">
      {/* Health */}
      <section className="flex items-end gap-5 max-sm:gap-3">
        <div className="flex flex-col shrink-0 max-sm:w-[96px]">
          <span className="eyebrow">Account health</span>
          <span className="flex items-baseline gap-1.5 mt-1">
            <CountUp key={account.id} value={health.score} className="display num text-[44px] max-sm:text-[36px]" />
            <span className="text-paper-40 text-[13px] whitespace-nowrap max-sm:text-[11px]">/ 100</span>
          </span>
        </div>
        <ul className="min-w-0 flex-1 flex flex-col gap-1 pb-1.5">
          {health.drivers.map((d) => (
            <li key={d.label} className="flex items-center gap-2 text-[12px] text-paper-80">
              <span
                aria-hidden
                className="dot"
                style={{
                  width: 6,
                  height: 6,
                  background: d.tone === "positive" ? "var(--color-thriving)" : d.tone === "negative" ? "var(--color-risk)" : "var(--color-paper-40)",
                }}
              />
              <span className="min-w-0 leading-snug [overflow-wrap:anywhere]">{d.label}</span>
            </li>
          ))}
        </ul>
      </section>
      <div className="meter -mt-3" aria-hidden>
        <span style={{ width: `${health.score}%`, background: HEALTH_HEX[health.band] }} />
      </div>
      {view.cues.reasons.length > 0 && (
        <p className="-mt-3 text-[11.5px] text-paper-40 leading-relaxed">
          <span className="text-paper-60">In the forest · </span>
          {view.cues.reasons.join(" · ")}
        </p>
      )}

      {/* Commercial */}
      <section className="grid grid-cols-3 gap-3">
        <Figure label="Potential" value={<CountUp key={account.id} value={commercial.potentialArr} format={formatMoney} />} sub="ARR" />
        <Figure
          label="Pipeline"
          value={pipeline.open > 0 ? <CountUp key={account.id} value={pipeline.open} format={formatDeal} /> : "—"} sub={`${formatMoney(pipeline.weighted)} weighted`} />
        <Figure
          label="Last touch"
          value={view.daysSince <= 1 ? (view.daysSince === 0 ? "Today" : "1 day") : `${view.daysSince} days`}
          sub={`${view.daysSince > 30 ? "Going cold" : view.daysSince > 14 ? "Cooling" : "Recent"}${view.crm?.lastTouch ? " · from your tools" : ""}`}
          warn={view.daysSince > 14}
        />
      </section>

      <MorningBrief view={view}>
        {next.trigger && <SourceLine signal={next.trigger} />}
        {!demoActive && (
          <button type="button" className="btn btn-accent self-start mt-1" onClick={() => {
            if (next.activity === "review-meeting") return selectProspect(next.prepareFor ?? null);
            if (next.activity === "review-handoff") return setTab("activity");
            runActivity(account.id, next.activity);
          }}>
            {next.cta}
          </button>
        )}
      </MorningBrief>
      {process.env.NEXT_PUBLIC_TERRITORY_PILOT==="1" && <Handoff key={scope} scope={scope} />}

      {view.crm && <FromYourTools view={view} />}

      {/* Opportunities */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="eyebrow">Opportunities · fruit</span>
          <span className="text-[11.5px] text-paper-40">{pipeline.count} active</span>
        </div>
        {live.length === 0 ? (
          <p className="text-[12.5px] text-paper-40">{won.length ? "No open opportunities." : "No qualified pipeline yet. Engage a second stakeholder to grow fruit."}</p>
        ) : (
          <LensGroup as="ul" radius={12} className="flex flex-col -mx-2">
            {live.map((o) => (
              <li key={o.opportunity.id}>
                <button type="button" data-lens className="row-btn" onClick={() => selectOpportunity(o.opportunity.id)}>
                  <span className="dot" style={{ background: FRUIT_HEX[o.maturity!], width: 10, height: 10 }} aria-hidden />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[13px] truncate">{o.opportunity.name}</span>
                    <span className="block text-[11.5px] text-paper-40">
                      {STAGE_BY_MATURITY[o.maturity!]} · {MATURITY_LABEL[o.maturity!].toLowerCase()} fruit
                    </span>
                  </span>
                  <span className="num text-[13px] font-medium">{formatDeal(commercial.dealValues[o.opportunity.id] ?? 0)}</span>
                </button>
              </li>
            ))}
          </LensGroup>
        )}
        {won.map((o) => (
          <div key={o.id} className="flex items-center gap-2 border-t border-line pt-2">
            <div className="min-w-0 flex-1">
              <span className="block text-[13px] truncate" title={o.name}>{o.name}</span>
              <span className="text-[11.5px] text-[#c4ed9e]">Closed won · {formatMoney(bookings[o.id].amount, { precise: true })} · Demo</span>
            </div>
            <button type="button" className="btn btn-sm" aria-label={`Reopen ${o.name}`} onClick={() => setWon(o.id, false)}>Reopen</button>
          </div>
        ))}
      </section>

      {/* Stakeholders */}
      <section className="flex flex-col gap-2">
        <span className="eyebrow">Key stakeholders</span>
        <LensGroup as="ul" radius={12} className="flex flex-col -mx-2">
          {keyPeople.map((p) => (
            <li key={p.id}>
              <button type="button" data-lens className="row-btn" onClick={() => selectProspect(p.id)}>
                <StatusDot status={p.relationshipStatus} />
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] truncate">{p.name}</span>
                  <span className="block text-[11.5px] text-paper-40 truncate">{p.title}</span>
                </span>
                <span className="flex flex-col items-end gap-1 text-[11px] text-paper-60 whitespace-nowrap">
                  {STATUS_LABEL[p.relationshipStatus]}
                  {p.relationshipStatus === "contacted" && <TouchDots count={touches.get(p.id) ?? 1} />}
                </span>
              </button>
            </li>
          ))}
        </LensGroup>
      </section>

      {/* Simulation */}
      {!demoActive && (
        <section className="flex flex-col gap-2.5">
          <div>
            <span className="eyebrow">Simulate sales activity</span>
            <p className="text-[11.5px] text-paper-40 mt-1">Run a sample action and watch the tree respond.</p>
          </div>
          <LensGroup radius={10} className="grid grid-cols-2 gap-2">
            <button type="button" data-lens className="btn" onClick={() => runActivity(account.id, "discovery-call")}>
              Discovery call
            </button>
            <button type="button" data-lens className="btn" onClick={() => runActivity(account.id, "exec-meeting")}>
              Executive meeting
            </button>
            <button type="button" data-lens className="btn" onClick={() => runActivity(account.id, "multithread")}>
              Multithread deal
            </button>
            <button type="button" data-lens className="btn" onClick={() => simulateNeglect(account.id, 60)}>
              Skip 60 days
            </button>
          </LensGroup>
        </section>
      )}

      <p className="text-[11px] text-paper-40 leading-relaxed">
        {commercial.motion}. Illustrative account: the mapped people are fictional and CRM activity and dollar values are demo data, except what is
        tagged Live (found on the web today) or comes from your connected tools.
      </p>
    </div>
  );
}

function TouchDots({ count }: { count: number }) {
  const label = count === 1 ? "1 outreach touch" : `${count} outreach touches`;
  return (
    <span className="touch-dots" role="img" aria-label={label} title={label}>
      {Array.from({ length: Math.min(count, 7) }, (_, i) => <i key={i} />)}
      {count > 7 && <span>+{count - 7}</span>}
    </span>
  );
}

function Figure({ label, value, sub, warn }: { label: string; value: React.ReactNode; sub?: string; warn?: boolean }) {
  return (
    <div className="flex flex-col min-w-0">
      <span className="eyebrow truncate">{label}</span>
      <span className="num text-[18px] font-semibold leading-tight mt-1 truncate">{value}</span>
      {sub && (
        <span className="text-[11px] truncate mt-0.5" style={{ color: warn ? healthInk("at-risk") : "var(--color-paper-40)" }}>
          {sub}
        </span>
      )}
    </div>
  );
}

function Organization({ view }: { view: AccountView }) {
  const focusBusinessUnit = useTerritoryStore((s) => s.focusBusinessUnit);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[12.5px] text-paper-60 leading-relaxed">
        Each limb is a business unit. Fullness follows engagement; a bare limb is dormant by choice; fresh green is a
        branch reactivated by a new signal.
      </p>
      <LensGroup as="ul" radius={12} className="flex flex-col -mx-2">
        {view.units.map(({ unit, coverage }) => {
          const season = unit.status === "dormant" ? "winter" : unit.status === "reactivating" ? "spring" : "summer";
          return (
            <li key={unit.id}>
              <button type="button" data-lens className="row-btn" onClick={() => focusBusinessUnit(unit.id)}>
                <span className="dot" style={{ background: SEASON_HEX[season] }} aria-hidden />
                <span className="flex-1 min-w-0">
                  <span className="block text-[13px] truncate">{unit.name}</span>
                  <span className="block text-[11.5px] text-paper-40">
                    {unit.status === "dormant"
                      ? "Dormant · bare limb"
                      : unit.status === "reactivating"
                        ? "Reactivated · new growth"
                        : `${coverage.mapped} mapped · ${coverage.engaged} engaged`}
                  </span>
                </span>
                <span className="w-14 flex flex-col items-end gap-1">
                  <span className="num text-[12px] text-paper-60">{formatPercent(coverage.penetration)}</span>
                  <span className="w-full">
                    <Meter value={coverage.penetration} />
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </LensGroup>
      <PeopleFinder view={view} />
    </div>
  );
}

function Intelligence({ view }: { view: AccountView }) {
  const { account } = view;
  const score = computeStrategicScore(account.strategicScore);
  const signals = view.signals.filter((x) => x.evidenceType !== "live");
  const live = view.signals.filter((x) => x.evidenceType === "live");
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="eyebrow">Live signals · the web today</span>
          {live.length > 0 && <span className="text-[11px] text-paper-40">{live.length} found</span>}
        </div>
        <IntelStatus accountId={account.id} />
        {live.length > 0 && (
          <ul className="flex flex-col gap-2 mt-1">
            {live.map((s) => (
              <SignalCard key={s.id} signal={s} />
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <span className="eyebrow">Thesis</span>
        <p className="text-[12.5px] text-paper-80 leading-relaxed">{account.thesis}</p>
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <span className="eyebrow">Strategic fit</span>
          <span className="num text-[13px] font-medium">{score} / 100</span>
        </div>
        <ul className="flex flex-col gap-2">
          {account.strategicScore.components.map((c) => (
            <li key={c.key} className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-paper-80">{c.label}</span>
                <span className="num text-paper-40">+{scoreContribution(c, account.strategicScore)}</span>
              </div>
              <Meter value={(c.key === "competitive-friction" ? 10 - c.value : c.value) / 10} color="rgba(242,238,229,0.55)" />
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <span className="eyebrow">Territory signals</span>
        <ul className="flex flex-col gap-2">
          {[...signals].reverse().map((s) => (
            <SignalCard key={s.id} signal={s} />
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <span className="eyebrow">Roots · account research</span>
        <ul className="flex flex-col gap-2">
          {account.intelligence.map((item) => (
            <li key={item.id} className="flex flex-col gap-1 pb-2 border-b border-line last:border-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="block text-[10.5px] text-paper-40 uppercase tracking-wider">{item.category}</span>
                  <span className="block text-[12.5px] font-medium leading-snug mt-0.5">{item.title}</span>
                </div>
                <EvidenceTag type={item.evidenceType} />
              </div>
              <p className="text-[12px] text-paper-60 leading-relaxed">{item.summary}</p>
              {item.sourceUrl && (
                <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="text-[11px] text-paper-40 underline decoration-paper-20 hover:text-paper">
                  {item.sourceLabel ?? "Source"}
                </a>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function ActivityTimeline({ view }: { view: AccountView }) {
  const mode = useTerritoryStore((s) => s.historyMode);
  const own = useTerritoryStore((s) => s.activities).filter((a) => a.accountId === view.account.id);
  // Calls from a connected call recorder join the timeline at their real dates.
  const calls = (view.crm?.calls ?? []).slice(0, 12).map((c, i) => ({
    id: `call-${i}-${c.date}`,
    accountId: view.account.id,
    kind: "meeting" as const,
    message: `Call: ${c.title}${c.participants ? ` · ${c.participants}` : ""}`,
    timestamp: Date.parse(`${c.date}T12:00:00Z`),
  }));
  const activities = [...own, ...calls].sort((a, b) => a.timestamp - b.timestamp);
  const now = Date.now();
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[11.5px] text-paper-60">
        {mode === "local" ? "Demo activity is saved in this browser for this territory."
          : mode === "preview" ? "Shared preview · Changes last for this visit."
          : "Storage unavailable or changed · New activity is temporary."}
      </p>
      <ol className="flex flex-col">
      {[...activities].reverse().map((a, i) => {
        const days = Math.max(0, Math.floor((now - a.timestamp) / 86_400_000));
        const source = a.id.startsWith("call-") ? "Call import" : a.id.startsWith("act-seed-") ? "Sample" : "Activity";
        return (
          <li key={a.id} className="flex gap-3">
            <span className="flex flex-col items-center pt-1.5">
              <span className="dot" style={{ width: 7, height: 7, background: a.kind === "opportunity" ? FRUIT_HEX.young : "var(--color-paper-40)" }} />
              {i < activities.length - 1 && <span className="w-px flex-1 bg-line my-1" />}
            </span>
            <span className="flex-1 pb-4">
              <span className="block text-[12.5px] leading-snug">{a.message}</span>
              <span className="block text-[11px] text-paper-40 mt-0.5">{source} · {days === 0 ? new Date(a.timestamp).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : formatDaysAgo(days)}</span>
            </span>
          </li>
        );
      })}
      </ol>
    </div>
  );
}

const LANE_LABEL = { buying: "Buying signal", hiring: "Hiring", leaders: "Leader post" } as const;
const SENTIMENT_HEX = { positive: "var(--color-thriving)", negative: "var(--color-risk)", neutral: "var(--color-paper-40)" } as const;

/** One signal with its evidence, and every source behind it as a link. */
function SignalCard({ signal: s }: { signal: Signal }) {
  const sources = s.sources?.length ? s.sources : s.sourceUrl ? [{ url: s.sourceUrl, label: s.sourceLabel ?? "Source" }] : [];
  return (
    <li className="surface-quiet p-3 flex flex-col gap-1.5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12.5px] font-medium leading-snug">{s.title}</span>
        <EvidenceTag type={s.evidenceType} />
      </div>
      {s.description && s.description !== s.title && <p className="text-[12px] text-paper-60 leading-relaxed line-clamp-3">{s.description}</p>}
      <span className="text-[11px] text-paper-40 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
        {s.lane && (
          <>
            <span className="inline-flex items-center gap-1">
              <span aria-hidden className="dot" style={{ width: 5, height: 5, background: SENTIMENT_HEX[s.sentiment ?? "positive"] }} />
              {LANE_LABEL[s.lane]}
              {s.sentiment === "negative" ? " · headwind" : ""}
            </span>
            <span aria-hidden>·</span>
          </>
        )}
        <span>{s.date}</span>
        {sources.slice(0, 3).map((x) => (
          <span key={x.url} className="inline-flex items-center gap-1.5 min-w-0">
            <span aria-hidden>·</span>
            <a href={x.url} target="_blank" rel="noreferrer" className="underline decoration-paper-20 hover:text-paper truncate max-w-[180px]">
              {x.label}
            </a>
          </span>
        ))}
        {sources.length > 3 && <span>+{sources.length - 3} more</span>}
      </span>
    </li>
  );
}

/** The source behind a recommendation, so the seller can check it before acting. */
function SourceLine({ signal: s }: { signal: Signal }) {
  if (!s.sourceUrl) return null;
  return (
    <p className="text-[11px] text-paper-40 flex items-center gap-1.5 -mt-1">
      <EvidenceTag type={s.evidenceType} />
      <span>{s.date} ·</span>
      <a href={s.sourceUrl} target="_blank" rel="noreferrer" className="underline decoration-paper-20 hover:text-paper truncate">
        {s.sourceLabel ?? "Source"}
      </a>
    </p>
  );
}

/** What the seller's own tools know: owner, last touch, open opportunities, contacts, recent calls. */
function FromYourTools({ view }: { view: AccountView }) {
  const c = view.crm!;
  const NAMES = { salesforce: "Salesforce", hubspot: "HubSpot", gong: "Gong", csv: "imported report" } as const;
  const open = c.opportunities.slice(0, 4);
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="eyebrow">From your tools</span>
        <span className="text-[11px] text-paper-40 truncate">{c.sources.map((x) => NAMES[x]).join(" · ")}</span>
      </div>
      <ul className="flex flex-col gap-1 text-[12px] text-paper-80">
        {c.lastTouch && (
          <li>
            Last touch {c.lastTouch}
            {c.owner ? ` · owner ${c.owner}` : ""}
          </li>
        )}
        {open.map((o) => (
          <li key={o.name} className="flex justify-between gap-2">
            <span className="truncate">
              {o.name}
              {o.stage ? <span className="text-paper-40"> · {o.stage}</span> : null}
            </span>
            {o.amount ? <span className="num shrink-0">{formatMoney(o.amount)}</span> : null}
          </li>
        ))}
        {c.contacts.length > 0 && (
          <li className="text-paper-60">
            {c.contacts.length} contact{c.contacts.length === 1 ? "" : "s"}:{" "}
            {c.contacts
              .slice(0, 3)
              .map((p) => (p.title ? `${p.name} (${p.title})` : p.name))
              .join(", ")}
            {c.contacts.length > 3 ? "…" : ""}
          </li>
        )}
        {c.calls[0] && (
          <li className="text-paper-60">
            Last call {c.calls[0].date}: {c.calls[0].url ? (
              <a href={c.calls[0].url} target="_blank" rel="noreferrer" className="underline decoration-paper-20 hover:text-paper">
                {c.calls[0].title}
              </a>
            ) : (
              c.calls[0].title
            )}
          </li>
        )}
      </ul>
    </section>
  );
}
