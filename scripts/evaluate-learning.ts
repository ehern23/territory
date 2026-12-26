// Does it learn the right thing? Made-up years through the real learning code,
// with the answer known in advance. Seeds start at 5000 because the settings in
// learning.ts were chosen on lower ones. No network and no real data.
//
//   npm run evaluate            60 years of each
//   YEARS=300 npm run evaluate  steadier numbers
import { learner, NO_LEARNING } from "@/domain/learning";
import { MARKETS, practise, type Market, type PracticeOptions } from "@/domain/practice";

const YEARS = Math.max(10, Number(process.env.YEARS) || 60);
const patient: Market = { ...MARKETS.nothing, patience: 0.2 };
const moved: Market = { ...MARKETS.wording, openings: [0.16, -0.05, -0.05] };
const worlds: [string, Omit<PracticeOptions, "seed" | "weeks">][] = [
  ["Some letters work better", { market: MARKETS.wording }],
  ["What works changes mid-year", { market: MARKETS.wording, shift: { week: 26, market: moved } }],
  ["Waiting longer works better", { market: patient }],
  ["Nothing matters", { market: MARKETS.nothing }],
];
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const start = learner(NO_LEARNING);
let failed = false;
console.log(`Letters answered in every 100, mean of ${YEARS} practice years`);
for (const [name, world] of worlds) {
  const year = (seed: number, more: Partial<PracticeOptions> = {}) => {
    const r = practise({ seed, weeks: 52, ...world, ...more });
    return { rate: 100 * mean(r.weeks.map((w) => w.rate)), changed: r.changes.length > 0 };
  };
  const seeds = Array.from({ length: YEARS }, (_, i) => 5000 + i);
  const alone = mean(seeds.map((s) => year(s, { learn: false }).rate));
  const one = mean(seeds.map((s) => year(s, { fixed: start }).rate));
  const both = seeds.map((s) => year(s));
  const rate = mean(both.map((y) => y.rate));
  const changed = Math.round(100 * mean(both.map((y) => Number(y.changed))));
  console.log(`${name.padEnd(28)} left alone ${alone.toFixed(1)} · first loop ${one.toFixed(1)} · both loops ${rate.toFixed(1)} · rules changed in ${changed}% of years`);
  if (world.market === MARKETS.nothing ? changed > 35 : rate <= alone) failed = true;
}
if (failed) {
  console.error("Learning did worse than leaving the rules alone, or was fooled too often.");
  process.exitCode = 1;
}
