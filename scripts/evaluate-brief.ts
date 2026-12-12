// Fixed fixtures for changing a recommendation rule. The second set uses accounts
// outside brief.test.ts. No network, CRM operations, mail or clock-dependent inputs.
import { examples, planBrief, type Fact } from "@/domain/brief";
import { useTerritoryStore } from "@/store/useTerritoryStore";
import { buildAccountView } from "@/store/selectors";
import { presetById } from "@/data/profiles";
import type { Signal } from "@/domain/types";
import { writeFileSync } from "node:fs";
const now = Date.parse("2026-10-21T16:00:00Z");
useTerritoryStore.getState().loadProfile(presetById("vercel")!.profile, null, { persist: false, announce: false });
const state = useTerritoryStore.getState();
const report: Array<{ ok: boolean; [field: string]: unknown }> = [];
for (const accountId of ["starbucks", "ford", "disney", "walmart"]) {
  const view = buildAccountView(state, accountId)!;
  const [, promise, meeting] = examples(view.account, new Date(now));
  const fresh: Signal = {
    ...view.signals[0],
    accountId,
    id: "appointment",
    title: "Sample appointment",
    sourceUrl: "https://example.org/sample",
    date: "2026-10-20",
    strength: "strong",
    evidenceType: "live",
  };
  const run = (
    name: string,
    rows: Fact[],
    signals: Signal[],
    check: (result: ReturnType<typeof planBrief>) => boolean,
    ignored: string[] = [],
  ) => {
    const t = performance.now();
    const result = planBrief({ ...view, signals }, rows, ignored, now);
    const elapsed = performance.now() - t;
    const ok = check(result);
    report.push({
      set: ["starbucks", "ford"].includes(accountId) ? "development" : "comparison",
      accountId,
      name,
      action: result.action,
      evidence: result.signal?.sourceUrl ?? result.promise?.id ?? result.meeting?.id ?? null,
      conflicts: result.conflicts,
      rejected: result.rejected,
      stale: result.stale,
      elapsedMs: +elapsed.toFixed(3),
      ok,
    });
  };
  run("public claim", [], [fresh], (r) => r.kind === "signal" && !r.meeting && r.signal?.id === fresh.id);
  run("stale claim", [], [{ ...fresh, date: "2025-10-20" }], (r) => !r.signal);
  run("future claim", [], [{ ...fresh, date: "2026-10-26" }], (r) => !r.signal);
  run("weak evidence", [], [{ ...fresh, strength: "weak" }], (r) => !r.signal);
  run(
    "wrong company",
    [{ ...promise, company: view.account.name + " Holdings" }],
    [],
    (r) => r.rejected === 1 && !r.promise,
  );
  run(
    "cancelled",
    [{ ...meeting, status: "cancelled", updated: new Date(now).toISOString() }, meeting],
    [],
    (r) => !r.meeting,
  );
  run(
    "conflict",
    [meeting, { ...meeting, when: "2026-10-28" }],
    [],
    (r) => !r.meeting && r.conflicts === 1 && r.disputed.length === 2,
  );
  run("missing owner", [{ ...promise, owner: undefined }], [], (r) => r.action.startsWith("Assign"));
  run(
    "late update",
    [{ ...promise, updated: "2025-10-20T00:00:00Z" }],
    [],
    (r) => r.stale && r.action.startsWith("Verify"),
  );
  run("exclude and replan", [meeting, promise], [fresh], (r) => r.kind === "meeting" && !r.promise, ["Slack|02"]);
  run("outage", [], [], (r) => !!r.action && !r.signal && !r.meeting && !r.promise);
}
const failures = report.filter((r) => !r.ok);
console.log(
  report.length - failures.length,
  "of",
  report.length,
  "brief checks passed · 0 provider calls · $0 provider cost",
);
if (process.env.BRIEF_REPORT)
  writeFileSync(process.env.BRIEF_REPORT, JSON.stringify({ providerCalls: 0, report }, null, 2));
if (failures.length) {
  console.error(failures);
  process.exitCode = 1;
}
