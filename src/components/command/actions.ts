import { requestDemoReset } from "@/store/sellerHistory";
import type { Entry } from "./entries";
import { applyDemoStep, MOVIE_SECONDS } from "../demo/script";
import { choosePreset } from "../onboarding/seller";
import { useConnectionsUi } from "../Connections";
import { useSoundStore } from "@/audio/sound";
import { PRESETS } from "@/data/profiles";
import { FILTER_LABEL } from "@/store/selectors";
import { startDay, waiting } from "@/store/useDayStore";
import { useBiomeStore } from "@/store/useBiomeStore";
import { replayOpening } from "@/store/useGenesisStore";
import { useExploreStore } from "@/store/useExploreStore";
import { useSkyStore } from "@/store/useSkyStore";
import { useTerritoryStore, type TerritoryFilter } from "@/store/useTerritoryStore";
import { isImmersive, useUiStore } from "@/store/useUiStore";
import { useWildlifeStore } from "@/store/useWildlifeStore";
import { BIOMES, BIOME_ORDER } from "@/three/biomes/biomes";
import { WEATHER_KINDS, WEATHER_LABEL } from "@/three/sky/weather";
import { ZOOM_SECONDS } from "@/domain/zoom";
import { zoomHere } from "@/store/zoomHere";
import { GENESIS_SECONDS } from "@/three/genesis/timeline";

/**
 * Everything the bar can do. Each one calls the same store action as its
 * button, so nothing here can do what the rest of the app can't.
 */

const T = () => useTerritoryStore.getState();

/** These are seen from above: leave the account first. */
function fromForest(run: () => void) {
  return () => {
    if (T().mode === "account") T().returnToForest();
    run();
  };
}

const HOURS: { title: string; hours: number; words: string }[] = [
  { title: "Sunrise", hours: 6.6, words: "dawn morning early light" },
  { title: "Midday", hours: 12, words: "noon day light" },
  { title: "Sunset", hours: 17.4, words: "dusk evening golden hour light" },
  { title: "Night", hours: 22.5, words: "dark stars moon evening" },
];

/** What can be done right now, worked out as the bar opens. */
export function actionEntries(): Entry[] {
  const t = T();
  const ui = useUiStore.getState();
  const out: Entry[] = [];
  const add = (id: string, title: string, run: () => void, extra: Partial<Entry> = {}) => out.push({ id: `do:${id}`, kind: "action", title, run, weight: 0.5, ...extra });

  if (t.mode === "account") add("forest", "Back to the forest", () => T().returnToForest(), { words: "territory home overview leave close account", meta: t.isTouch ? undefined : "esc" });
  const decisions = waiting().length;
  if (decisions) add("day", "Start my day", startDay, { words: "morning decisions letters follow up write email begin next", detail: `${decisions} ${decisions === 1 ? "decision" : "decisions"} waiting` });
  if (!t.isTouch && !useExploreStore.getState().active) add("explore", "Explore on foot", fromForest(() => useExploreStore.getState().enter("ground")), { words: "walk fly wander first person move", meta: t.mode === "forest" ? "W" : undefined });
  add("tour", "Take the guided tour", () => applyDemoStep(0), { words: "demo film movie watch show play intro", meta: `${Math.round(MOVIE_SECONDS / 5) * 5} sec` });
  add("zoom", "Zoom into a deal", zoomHere, { words: "unbroken zoom in out territory account branch fruit opportunity scale close up", meta: t.isTouch ? `${Math.round(ZOOM_SECONDS)} sec` : "Z" });
  add("opening", "Watch the opening again", replayOpening, { words: "intro genesis replay cinematic film beginning start over white space mountains volcano", meta: `${GENESIS_SECONDS} sec` });
  add("seller", "Change who I sell for", fromForest(() => T().setOnboardingOpen(true)), { words: "company seller switch selling name role", detail: `Now ${t.profile.company}` });
  add("connect", "Connect my tools", () => useConnectionsUi.getState().setOpen(true), { words: "connections salesforce hubspot gong exa crm import report csv data live" });
  add("learning", "What I’ve learned", () => useUiStore.getState().setLearning(true), { words: "learning improve review friday results replies rules change practice self improving" });
  add("legend", "How to read the forest", () => useUiStore.getState().setLegend(true), { words: "legend key help guide meaning colours colors fruit" });

  const filters: [TerritoryFilter, string][] = [
    ["attention", "cooling risk"],
    ["pipeline", "money million big"],
    ["tier1", "top strategic"],
    ["growth", "news signals fresh"],
  ];
  for (const [f, words] of filters)
    if (t.filter !== f) add(`filter:${f}`, `Light up: ${FILTER_LABEL[f]}`, fromForest(() => T().setFilter(f)), { words: `filter show only ${words}`, weight: -1 });
  if (t.filter !== "all") add("filter:all", "Light up every tree", fromForest(() => T().setFilter("all")), { words: "filter clear show all accounts", weight: 1 });

  const immersive = isImmersive(ui);
  add("immerse", immersive ? "Show the panels" : "Hide the panels", () => useUiStore.getState().toggleImmersive(), { words: "immerse immersive fullscreen forest alone clean screenshot", meta: t.isTouch ? undefined : "H" });
  add("map", ui.map ? "Hide the map" : "Show the map", () => useUiStore.getState().togglePanel("map"), { words: "minimap territory", meta: t.isTouch ? undefined : "M" });
  const sound = useSoundStore.getState().on;
  add("sound", sound ? "Turn sound off" : "Turn sound on", () => useSoundStore.getState().toggle(), { words: "audio mute unmute birds wind music" });

  for (const h of HOURS) add(`time:${h.hours}`, h.title, () => useSkyStore.getState().setManualHours(h.hours), { words: `time sky ${h.words}`, detail: "Time of day", weight: 0 });
  if (useSkyStore.getState().timeMode !== "live") add("time:live", "My own time", () => useSkyStore.getState().setTimeMode("live"), { words: "clock now real live time sky reset", detail: "Time of day" });
  for (const w of WEATHER_KINDS) add(`weather:${w}`, WEATHER_LABEL[w], () => useSkyStore.getState().setWeatherMode(w), { words: `weather sky ${w} ${w === "mist" ? "fog foggy" : w === "clear" ? "sunny sun" : ""}`, detail: "Weather", weight: 0 });
  if (useSkyStore.getState().weatherMode !== "auto") add("weather:auto", "Follow the forecast", () => useSkyStore.getState().setWeatherMode("auto"), { words: "weather auto reset", detail: "Weather" });
  add(
    "aurora",
    "Northern lights",
    fromForest(() => {
      useWildlifeStore.getState().setAurora("always");
      useSkyStore.getState().setWeatherMode("clear");
      useSkyStore.getState().setManualHours(22.5);
    }),
    { words: "aurora borealis night sky green", detail: "A clear night" },
  );
  const biome = useBiomeStore.getState().biome;
  for (const id of BIOME_ORDER) if (id !== biome && BIOMES[id].available) add(`biome:${id}`, BIOMES[id].name, () => useBiomeStore.getState().setBiome(id), { words: "biome forest world place change", detail: "Forest", weight: 0 });

  for (const { profile } of PRESETS)
    if (profile.id !== t.profile.id) add(`sell:${profile.id}`, `Sell for ${profile.company}`, () => choosePreset(profile.id, T().profile.role), { words: "switch seller company territory change", weight: -1 });

  if (t.undoStack.length) add("undo", "Undo the last change", () => T().undo(), { words: "revert back mistake" });
  add("reset", "Reset the demo data", requestDemoReset, { words: "restart clear start over", weight: -1 });
  return out;
}

/** The three worth offering before anything is typed. */
export function suggestedActions(actions: Entry[]): Entry[] {
  const want = ["do:forest", "do:day", "do:explore", "do:tour", "do:seller"];
  return want.map((id) => actions.find((a) => a.id === id)).filter((a): a is Entry => Boolean(a)).slice(0, 3);
}
