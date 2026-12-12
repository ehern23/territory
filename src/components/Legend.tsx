"use client";

import { useRef } from "react";
import { motion } from "motion/react";
import { useLiquidGlass } from "./glass/Glass";
import { HEALTH_HEX } from "@/domain/health";
import { FRUIT_HEX } from "@/three/palette";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { ARCHETYPE_LABEL } from "@/data/profiles";
import type { SellerProfile } from "@/domain/profile";
import { IntelStatus } from "./IntelStatus";

/** The honesty line, per kind of territory. */
function provenance(p: SellerProfile): string {
  if (p.id === "vercel") {
    return "Company research is public and labelled; people, CRM activity and dollar values are fictional demo data.";
  }
  if (p.source === "researched") {
    return "Target companies and their context were researched by Claude and are unverified; people, CRM activity and dollar values are fictional demo data.";
  }
  if (p.source === "archetype") {
    return `Targets come from a ${ARCHETYPE_LABEL[p.archetype].toLowerCase()} archetype; organizations, people, CRM activity and dollar values are illustrative.`;
  }
  return "Target companies are real and their context is labelled seller inference; people, CRM activity and dollar values are fictional demo data.";
}

/** The visual language, in one card. */
export function Legend({ onClose }: { onClose: () => void }) {
  const profile = useTerritoryStore((s) => s.profile);
  const ref = useRef<HTMLDivElement>(null);
  useLiquidGlass(ref, { radius: 22, strength: 48, blur: 9, saturate: 1.5 });
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.2 }}
      className="glass glass-strong absolute right-0 top-[calc(100%+10px)] w-[min(340px,calc(100vw-32px))] max-h-[calc(100dvh-96px)] overflow-y-auto p-5 flex flex-col gap-4"
      data-over="corner"
      role="dialog"
      aria-label="How to read the forest"
    >
      <div className="flex items-center justify-between">
        <span className="eyebrow">How to read the forest</span>
        <button type="button" className="btn btn-ghost btn-sm -mr-2" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <Row title="Tree = account" body="Height is potential ARR. Girth is the size of the enterprise." />
      <Row title="Limbs = business units" body="A bare limb is dormant by choice. Fresh light green is a limb reactivated by a new signal.">
        <span className="dot" style={{ background: "#b5dc6e" }} />
      </Row>
      <Row title="Canopy = engagement health" body="Recency, stakeholder depth, executive access and deal momentum.">
        <span className="flex gap-1">
          {(["thriving", "healthy", "cooling", "at-risk", "withering"] as const).map((b) => (
            <span key={b} className="dot" style={{ background: HEALTH_HEX[b] }} />
          ))}
        </span>
      </Row>
      <Row
        title="New growth = fresh intent"
        body="Light-green tips across the crown: fresh buying intent in the last few weeks (funding, a vendor evaluation, a new executive, an acquisition, an AI or platform push, a hiring push). Brightest on the limb the news is about."
      >
        <span className="dot" style={{ background: "#b5dc6e", boxShadow: "0 0 6px #b5dc6e" }} />
      </Row>
      <Row
        title="Birds and birdsong = momentum"
        body="Songbirds gather in the crowns of accounts with fresh news, and sing more near them. Headwinds such as layoffs count against health, so that canopy yellows and thins."
      />
      <Row title="A quiet glade = going cold" body="A month or more without a touch and nothing new outside: the animals drift away and the birds fall silent." />
      <Row title="Fruit = pipeline" body="Size is deal value. Colour and glow ripen with stage: discovery → qualified → validation → commercial.">
        <span className="flex gap-1">
          {(["bud", "young", "growing", "ripe"] as const).map((m) => (
            <span key={m} className="dot" style={{ background: FRUIT_HEX[m] }} />
          ))}
        </span>
      </Row>
      <div className="flex flex-col gap-1.5">
        <IntelStatus />
        <p className="text-[11px] text-paper-40 leading-relaxed">
          Signals marked Live were found on the web today by Exa (news, careers pages and public LinkedIn posts) and link to their sources. Everything
          else is demo data. Illustrative {profile.territoryLabel} territory. {provenance(profile)}
        </p>
      </div>
    </motion.div>
  );
}

function Row({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium">{title}</span>
        {children}
      </div>
      <p className="text-[12px] text-paper-60 leading-relaxed">{body}</p>
    </div>
  );
}
