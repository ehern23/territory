#!/usr/bin/env node
/**
 * Researches what a real forest of each biome contains, with Exa, and writes
 * a structured, sourced profile to src/data/ecology/profiles.json.
 *
 * Ecology changes slowly, so this runs by hand (once per biome, or when a
 * biome is added), and the app reads the committed JSON. It never calls Exa
 * at run time.
 *
 *   EXA_API_KEY=… node scripts/research-ecology.mjs            # all biomes
 *   EXA_API_KEY=… node scripts/research-ecology.mjs redwood    # one biome
 *
 * Each biome is asked three questions through Exa's /answer endpoint with a
 * JSON schema: which animals live there, which behaviours and seasonal
 * events happen there (and in which months), and which plants make up each
 * layer. Exa answers from web sources and returns its citations, which are
 * stored with each answer. Animals and behaviours are asked about by fixed
 * keys, so the scene can map answers to the creatures it knows how to draw.
 */

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "src/data/ecology/profiles.json");
const KEY = process.env.EXA_API_KEY;
if (!KEY) {
  console.error("Set EXA_API_KEY to run the ecology research.");
  process.exit(1);
}

/** The real places each biome stands for. */
const BIOMES = {
  mountain: {
    place: "montane mixed forest of the Northern Rocky Mountains (Idaho and western Montana)",
    short: "Northern Rockies montane forest",
  },
  redwood: {
    place: "coast redwood forest of far-northern California (Redwood National and State Parks)",
    short: "Northern California coast redwoods",
  },
};

/** Animals the scene can draw (or nearly), by key. */
const ANIMALS = {
  deer: "deer (mule deer, white-tailed deer or black-tailed deer)",
  elk: "elk (Rocky Mountain elk or Roosevelt elk)",
  moose: "moose",
  bison: "American bison",
  "black-bear": "American black bear",
  "grizzly-bear": "grizzly bear",
  wolf: "gray wolf",
  "mountain-lion": "mountain lion (cougar)",
  rabbit: "rabbits or hares (snowshoe hare, brush rabbit, cottontail)",
  squirrel: "tree squirrels (red squirrel, Douglas squirrel, western gray squirrel)",
  "bald-eagle": "bald eagle",
  osprey: "osprey",
  songbirds: "forest songbirds (e.g. thrushes, warblers, jays, chickadees)",
  owl: "owls (e.g. northern spotted owl, great horned owl)",
  salmon: "Pacific salmon (chinook, coho, sockeye or steelhead) in the rivers",
};

/** Behaviours and seasonal events the scene can show, by key. */
const BEHAVIOURS = {
  "salmon-run": "salmon migrating upstream to spawn in the forest's rivers (a salmon run)",
  "bear-fishing": "bears catching and eating salmon in the rivers",
  "eagle-nesting": "bald eagles nesting in tall trees near rivers",
  "elk-rut": "the elk rut, with bulls bugling",
  "seasonal-migration": "large mammals migrating between high summer range and low winter range",
  "songbird-migration": "migratory songbirds arriving in spring and leaving in autumn",
  "wolf-pack-hunting": "gray wolf packs hunting elk or deer",
};

const ABUNDANCE = ["common", "uncommon", "rare", "absent"];

/**
 * Reviewed corrections. The first pass is machine-researched; where an answer
 * looked wrong on review, a targeted follow-up question was put to Exa and the
 * profile corrected to match it. Each correction is re-asked on every run and
 * stored with the follow-up answer and its sources, so it stays checkable.
 */
const CORRECTIONS = {
  mountain: [
    {
      target: { animal: "grizzly-bear" },
      set: { abundance: "rare" },
      reason: "Grizzlies live only in a few ecosystems here, at low density; black bears far outnumber them.",
      verify: "How common are grizzly bears in the forests of north-central Idaho and western Montana today, compared with black bears?",
    },
    {
      target: { behaviour: "salmon-run" },
      set: { months: [4, 5, 6, 7, 8, 9, 10, 11] },
      reason: "Idaho has spring, summer and fall Chinook runs, from April through late autumn.",
      verify: "Do salmon still run up rivers in central Idaho, such as the Salmon River, and in which months?",
    },
  ],
  redwood: [
    {
      target: { behaviour: "eagle-nesting" },
      set: { occurs: true, months: [2, 3, 4, 5, 6, 7] },
      reason: "Bald eagles in northern California nest from late winter to mid-summer, peaking March to June.",
      verify: "In which months do bald eagles nest and raise chicks in northern California's Redwood National and State Parks area?",
    },
    {
      target: { behaviour: "songbird-migration" },
      set: { occurs: true, months: [4, 5, 8, 9, 10] },
      reason: "Swainson's thrush and Wilson's warbler breed in the redwoods in summer and migrate south in autumn.",
      verify: "Do migratory songbirds such as Swainson's thrush and Wilson's warbler breed in coast redwood forests in summer and migrate south in autumn?",
    },
  ],
};

function animalQuestion(b) {
  return {
    query: `For the ${b.place}: for each of these animals, say whether it lives there today and how common it is: ${Object.entries(ANIMALS)
      .map(([k, v]) => `${k} = ${v}`)
      .join("; ")}. Answer for this specific forest, not the wider region.`,
    schema: {
      type: "object",
      properties: {
        animals: {
          type: "array",
          items: {
            type: "object",
            properties: {
              key: { type: "string", enum: Object.keys(ANIMALS) },
              abundance: { type: "string", enum: ABUNDANCE },
              note: { type: "string", description: "One sentence: where and how it lives in this forest." },
            },
            required: ["key", "abundance", "note"],
          },
        },
      },
      required: ["animals"],
    },
  };
}

function behaviourQuestion(b) {
  return {
    query: `In the ${b.place}: which of these happen, and in which months of the year? ${Object.entries(BEHAVIOURS)
      .map(([k, v]) => `${k} = ${v}`)
      .join("; ")}. Give months as numbers 1-12.`,
    schema: {
      type: "object",
      properties: {
        behaviours: {
          type: "array",
          items: {
            type: "object",
            properties: {
              key: { type: "string", enum: Object.keys(BEHAVIOURS) },
              occurs: { type: "boolean" },
              months: { type: "array", items: { type: "integer" } },
              note: { type: "string", description: "One sentence: what happens, where and which species." },
            },
            required: ["key", "occurs", "months", "note"],
          },
        },
      },
      required: ["behaviours"],
    },
  };
}

function plantQuestion(b) {
  return {
    query: `Which trees, shrubs and ground plants make up the ${b.place}? List the dominant canopy trees, the understorey trees and shrubs, and the ground layer (ferns, herbs, mosses).`,
    schema: {
      type: "object",
      properties: {
        plants: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              layer: { type: "string", enum: ["canopy", "understorey", "ground"] },
              note: { type: "string" },
            },
            required: ["name", "layer", "note"],
          },
        },
      },
      required: ["plants"],
    },
  };
}

async function answer({ query, schema }) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch("https://api.exa.ai/answer", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${KEY}` },
      body: JSON.stringify({ query, text: false, outputSchema: schema }),
    });
    if (res.ok) {
      const d = await res.json();
      const sources = (d.citations ?? []).map((c) => ({ url: c.url, title: c.title ?? null })).filter((c) => c.url);
      return { answer: d.answer, sources, cost: d.costDollars?.total ?? 0 };
    }
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      await new Promise((r) => setTimeout(r, 1500 * 2 ** attempt));
      continue;
    }
    throw new Error(`Exa /answer ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
}

const uniq = (xs, key) => [...new Map(xs.map((x) => [key(x), x])).values()];

async function research(id) {
  const b = BIOMES[id];
  console.log(`Researching ${id}: ${b.short}`);
  const [animals, behaviours, plants] = await Promise.all([answer(animalQuestion(b)), answer(behaviourQuestion(b)), answer(plantQuestion(b))]);
  let cost = animals.cost + behaviours.cost + plants.cost;
  const profile = {
    id,
    place: b.short,
    question: b.place,
    researchedAt: new Date().toISOString().slice(0, 10),
    provider: "Exa /answer (structured output, cited web sources)",
    costUsd: 0,
    animals: {
      items: uniq(animals.answer?.animals ?? [], (a) => a.key).filter((a) => ANIMALS[a.key]),
      sources: animals.sources,
    },
    behaviours: {
      items: uniq(behaviours.answer?.behaviours ?? [], (a) => a.key)
        .filter((a) => BEHAVIOURS[a.key])
        .map((a) => ({ ...a, months: [...new Set((a.months ?? []).filter((m) => m >= 1 && m <= 12))].sort((x, y) => x - y) })),
      sources: behaviours.sources,
    },
    plants: { items: uniq(plants.answer?.plants ?? [], (p) => p.name.toLowerCase()).slice(0, 24), sources: plants.sources },
    corrections: [],
  };
  for (const c of CORRECTIONS[id] ?? []) {
    const check = await answer({ query: c.verify, schema: { type: "object", properties: { answer: { type: "string" } }, required: ["answer"] } });
    cost += check.cost;
    const list = c.target.animal ? profile.animals.items : profile.behaviours.items;
    const key = c.target.animal ?? c.target.behaviour;
    const item = list.find((x) => x.key === key);
    const before = item ? { ...item } : null;
    if (item) Object.assign(item, c.set);
    else list.push({ key, note: c.reason, ...(c.target.animal ? { abundance: "uncommon" } : { occurs: true, months: [] }), ...c.set });
    profile.corrections.push({
      target: key,
      was: before ? Object.fromEntries(Object.keys(c.set).map((k) => [k, before[k]])) : null,
      set: c.set,
      reason: c.reason,
      question: c.verify,
      evidence: String(check.answer?.answer ?? "").slice(0, 600),
      sources: check.sources,
    });
  }
  profile.costUsd = Math.round(cost * 1000) / 1000;
  return profile;
}

const only = process.argv.slice(2);
const ids = only.length ? only : Object.keys(BIOMES);
let file = { _note: "", profiles: {} };
try {
  file = JSON.parse(await readFile(OUT, "utf8"));
} catch {
  // First run.
}
for (const id of ids) {
  if (!BIOMES[id]) throw new Error(`Unknown biome ${id}`);
  file.profiles[id] = await research(id);
}
file._note =
  "Generated by scripts/research-ecology.mjs from Exa /answer with cited sources. Edit by re-running the script, not by hand. The scene reads this file; it never calls Exa at run time.";
await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(file, null, 2) + "\n");
console.log(`Wrote ${OUT}`);
for (const id of ids) {
  const p = file.profiles[id];
  console.log(`\n${id}: $${p.costUsd}`);
  for (const a of p.animals.items) console.log(`  ${a.key.padEnd(14)} ${a.abundance}`);
  for (const x of p.behaviours.items) console.log(`  ${x.key.padEnd(20)} ${x.occurs ? "yes" : "no "} [${x.months.join(",")}]`);
  console.log(`  plants: ${p.plants.items.map((x) => x.name).join(", ")}`);
  console.log(`  sources: ${p.animals.sources.length + p.behaviours.sources.length + p.plants.sources.length}`);
  for (const c of p.corrections) console.log(`  corrected ${c.target}: ${JSON.stringify(c.was)} → ${JSON.stringify(c.set)} (${c.sources.length} sources)`);
}
