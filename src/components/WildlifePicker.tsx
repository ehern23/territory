"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { LensGroup } from "./glass/Lens";
import { FaunaIcon } from "./FaunaIcon";
import { FAUNA, FAUNA_ORDER, abundanceLabel, useWildlifeStore, type FaunaId } from "@/store/useWildlifeStore";
import { useBiomeStore } from "@/store/useBiomeStore";
import { absentAnimals, castPlan, ecologyFor, profileSources } from "@/data/ecology";
import { months, useSeasonStore } from "@/store/useSeasonStore";

/** On touch screens the slider stays this long after the last touch. */
const TOUCH_LINGER_MS = 4000;

/**
 * The wildlife eras as icons. The chosen one carries a small slider for how
 * much life the forest holds, from none to abundant; it shows only while the
 * pointer is on the chosen icon (or, on touch, for a moment after tapping it).
 */
export function WildlifePicker() {
  const fauna = useWildlifeStore((s) => s.fauna);
  const setFauna = useWildlifeStore((s) => s.setFauna);
  const abundance = useWildlifeStore((s) => s.abundance);
  const label = abundanceLabel(abundance);
  const biome=useBiomeStore(s=>s.biome)
  const setAbundance=useWildlifeStore(s=>s.setAbundance)
  if(biome==="mangrove"||biome==="kelp")return <label className="flex flex-col gap-2 text-xs"><span className="eyebrow">{biome==="kelp"?"Shoals":"Seabirds"} · {label}</span><input type="range" min="0" max="1" step=".05" value={abundance} onChange={e=>setAbundance(Number(e.target.value))}/></label>

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <span className="eyebrow">Wildlife</span>
        <span className="text-[11px] text-paper-40">
          {FAUNA[fauna].name}
          {label !== "Natural" && <> · {label}</>}
        </span>
      </div>
      <LensGroup className="grid grid-cols-3 gap-1.5 items-start" role="radiogroup" aria-label="Wildlife" radius={14}>
        {FAUNA_ORDER.map((id) => (
          <FaunaCell key={id} id={id} active={fauna === id} onChoose={() => setFauna(id)} />
        ))}
      </LensGroup>
      {fauna === "modern" && <EcologyNote />}
    </div>
  );
}

const ANIMAL_NAME: Record<string, string> = {
  deer: "deer",
  elk: "elk",
  moose: "moose",
  bison: "bison",
  "black-bear": "black bears",
  "grizzly-bear": "grizzlies",
  wolf: "wolves",
  "mountain-lion": "mountain lions",
  rabbit: "rabbits",
  squirrel: "squirrels",
  "bald-eagle": "bald eagles",
  osprey: "ospreys",
  songbirds: "songbirds",
  owl: "owls",
  salmon: "salmon",
};

/** What the researched ecology of this biome puts in the scene, with its sources. */
function EcologyNote() {
  const biome = useBiomeStore((s) => s.biome);
  const season = useSeasonStore(s=>s.season);
  const profile = ecologyFor(biome);
  if (!profile) return null;
  const plan = castPlan(profile, months[season]);
  const absent = absentAnimals(profile).map((k) => ANIMAL_NAME[k] ?? k);
  const sources = profileSources(profile);
  const canopy = profile.plants.items.filter((p) => p.layer === "canopy").map((p) => p.name.replace(/\s*\(.*?\)/g, ""));
  return (
    <details className="group text-[11.5px] text-paper-60 leading-relaxed">
      <summary className="cursor-pointer list-none flex items-baseline justify-between gap-2 text-paper-40 hover:text-paper-80">
        <span className="truncate">Modelled on the {profile.place}</span>
        <span className="shrink-0 text-[10.5px]">
          <span className="group-open:hidden">Who lives here ▾</span>
          <span className="hidden group-open:inline">Hide ▴</span>
        </span>
      </summary>
      <div className="flex flex-col gap-1.5 pt-2">
        {plan.happening.length > 0 && (
          <ul className="flex flex-col gap-0.5">
            {plan.happening.map((h) => (
              <li key={h}>· {h}</li>
            ))}
          </ul>
        )}
        {absent.length > 0 && <p>Not found here, so not shown: {absent.join(", ")}.</p>}
        {canopy.length > 0 && <p>Canopy: {canopy.slice(0, 5).join(", ")}.</p>}
        <p className="text-paper-40">
          Researched with Exa on {profile.researchedAt} from {sources.length} sources
          {profile.corrections.length > 0 ? `; ${profile.corrections.length} answers checked and corrected` : ""}:{" "}
          {sources.slice(0, 4).map((s, i) => (
            <span key={s.url}>
              {i > 0 && ", "}
              <a href={s.url} target="_blank" rel="noreferrer" className="underline decoration-paper-20 hover:text-paper">
                {hostOf(s.url)}
              </a>
            </span>
          ))}
          {sources.length > 4 && ` and ${sources.length - 4} more`}.
        </p>
      </div>
    </details>
  );
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "source";
  }
}

function FaunaCell({ id, active, onChoose }: { id: FaunaId; active: boolean; onChoose: () => void }) {
  const f = FAUNA[id];
  const abundance = useWildlifeStore((s) => s.abundance);
  const setAbundance = useWildlifeStore((s) => s.setAbundance);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [touched, setTouched] = useState(false);
  const linger = useRef<ReturnType<typeof setTimeout> | null>(null);

  const touchAgain = () => {
    setTouched(true);
    if (linger.current) clearTimeout(linger.current);
    linger.current = setTimeout(() => setTouched(false), TOUCH_LINGER_MS);
  };
  useEffect(() => () => {
    if (linger.current) clearTimeout(linger.current);
  }, []);
  // Another era chosen: this one's slider goes.
  useEffect(() => {
    if (!active) setTouched(false);
  }, [active]);

  const open = active && (hover || focus || touched);
  const pct = Math.round(abundance * 100);

  return (
    <div
      data-lens
      className={`fauna-cell ${open ? "has-slider" : ""}`}
      onPointerEnter={(e) => e.pointerType !== "touch" && setHover(true)}
      onPointerLeave={(e) => {
        if (e.pointerType === "touch") return;
        // The pointer leaving always closes it, even if dragging the slider left focus behind.
        setHover(false);
        setFocus(false);
      }}
      onPointerDown={(e) => e.pointerType === "touch" && touchAgain()}
      // Keyboard focus only: a mouse click leaves focus behind, and the slider should go with the pointer.
      onFocus={(e) => setFocus(e.target.matches(":focus-visible"))}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocus(false);
      }}
    >
      <button
        type="button"
        role="radio"
        aria-checked={active}
        aria-label={f.name}
        title={`${f.name}: ${f.tagline}`}
        className={`fauna-btn ${active ? "is-active" : ""}`}
        onClick={onChoose}
      >
        <FaunaIcon fauna={id} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            key="slider"
            className="fauna-slider"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ type: "spring", visualDuration: 0.28, bounce: 0.2 }}
          >
            <input
              type="range"
              className="mini-range"
              min={0}
              max={1}
              step={0.1}
              value={abundance}
              onChange={(e) => setAbundance(Number(e.target.value))}
              onPointerDown={(e) => e.pointerType === "touch" && touchAgain()}
              aria-label={`How much ${f.name.toLowerCase()} wildlife`}
              aria-valuetext={abundanceLabel(abundance)}
              style={{ "--fill": `${pct}%` } as React.CSSProperties}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
