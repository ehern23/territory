# How Territory works

Use this map to trace a change through the checkout in front of you. [Run instructions and flags](README.md#run-it) live in the README. [Roadmap](ROADMAP.md) describes future work.

## What exists

| Scope | Implementation |
| --- | --- |
| Shared baseline, verified at `9daf9be` | Next.js and React web app, Zustand stores, React Three Fiber and Three.js. Generated sample accounts, browser preferences, optional revenue imports and public research, guided tour and sales simulation. |
| Seller history, introduced in `4a15931` | Browser activity journal, reversible demo wins, preparation and handoff recommendations, isolated seller previews and extra frame diagnostics. Check for `src/store/sellerHistory.ts` before relying on these features. |
| Proposed workplace edition | Private sign-in, team access controls, shared durable history, live Slack and Gong sync, and authoritative quota integration. Keep company data out of the portfolio deployment. |

A local commit is evidence of code in a checkout. Verify the deployed revision independently before describing a feature as live.

## Trace one account

```mermaid
flowchart TD
    A[Seller profile and roster] --> B[Territory store]
    C[Seller action] --> B
    D[Public signals] --> E[Account view selectors]
    F[CRM and call context] --> E
    B --> E
    G[Health, pipeline and strategy rules] --> E
    E --> H[Panels, search and overview]
    E --> I[Forest visual targets]
    J[Clock, weather and biome] --> K[Scene]
    I --> K
```

1. [TerritoryApp](src/components/TerritoryApp.tsx) coordinates startup, panels, the scene, research and guides. [Seller selection](src/components/onboarding/seller.ts) resolves a saved choice or a linked preset. [Profiles](src/data/profiles/) supply the roster and commercial assumptions.
2. [Territory actions](src/store/useTerritoryStore.ts) update business state. [Selectors](src/store/selectors.ts) join that state with public signals and optional revenue context. Start at `buildAccountView` when a tree and its panel disagree.
3. [Health](src/domain/health.ts) considers recency, stakeholder depth, executive access, momentum and timing. [Opportunity evaluation](src/domain/opportunity.ts) derives maturity. [Commercial rules](src/domain/commercial.ts) count open deals and weight their values. [Strategy](src/domain/strategy.ts) proposes a move. Selectors can prioritize a timely signal or a more specific next step.
4. [AccountPanel](src/components/AccountPanel.tsx) exposes reasons, people and actions. [Forest](src/three/Forest.tsx) eases toward the same view using [forest cues](src/domain/forestCues.ts). Keep scene animation independent of business writes. Finishing a camera flight cannot establish buyer intent or email delivery. The [zoom](src/store/useZoomStore.ts) is read-only: it chooses a deal from the same views, and its [path](src/three/zoomPath.ts) and [captions](src/domain/zoom.ts) follow from that.

**Example.** Simulate 60 days of neglect on a sample account without connected data. Check the elapsed days, health drivers, canopy and next action. Potential remains stable. A recent imported touch can change the result because the selector uses the more recent activity. Inspect the inputs before tuning the shader.

## Where data enters and leaves

| Path | Responsibility | What to check |
| --- | --- | --- |
| [Intel director](src/intel/IntelDirector.tsx) and [account research](src/app/api/intel/route.ts) | Exa searches for public changes. [People search](src/app/api/prospects/route.ts) finds possible contacts. | Match the company, date and source. Expose stale or unavailable results. A public signal cannot confirm a CRM stage. |
| [Ecology research](scripts/research-ecology.mjs) and [profiles](src/data/ecology/) | A separate, explicit research step writes reference data for local use. | Review provenance and uncertainty before regenerating. A frame or animal movement should never require a paid search. |
| [Seller research](src/app/api/territory/route.ts) and [follow-up](src/app/api/followup/route.ts) | Optional model calls for territory generation and drafting. | Validate model output. Keep deterministic samples available without keys. A draft grants no permission to send. |
| [Connections](src/intel/connections.ts) and [revenue store](src/store/useRevenueStore.ts) | Salesforce read-only sync and report imports including Gong and HubSpot. Browser storage can retain imported data. | Use fictional fixtures. A name match is tentative. Require stable organization and record IDs for a private integration. |
| [Day workflow](src/store/useDayStore.ts), [mail client](src/intel/mail.ts) and [mail route](src/app/api/mail/route.ts) | Gmail can send real email when configured. | Mock delivery during development. Separate approval, provider acceptance, delivery, reply and meeting confirmation. Never retry an uncertain send blindly. |

Server credentials belong in the deployment environment. Treat fetched text as untrusted evidence. Model output cannot grant access, authorize contact or modify a system of record.

## Seller history prototype

When present, `src/domain/history.ts` defines a versioned action log. A win records the opportunity, amount, time and unique event ID. The store derives open pipeline and current bookings, and [quota](src/domain/quota.ts) credits current-quarter wins on top of a simulated baseline. Reopening removes the credit. A request for a meeting records a touch. A confirmed demo meeting creates a preparation action without scheduling an external event.

The browser journal is scoped by seller and roster. Reload replays up to 2,000 actions in isolation, then publishes the result once. Replay must never send messages or replay rewards. Incompatible data, a full log, a changed copy or a failed write should preserve earlier history and warn the seller. Clearing site storage loses local data. The stale-copy check cannot coordinate simultaneous writers.

A valid seller preview skips personal stores on this revision. The tour sets activity aside and restores it on exit. Neither mechanism supplies authentication. Other browser stores can contain names and imports even though the journal omits raw messages. See `docs/workplace-pilot.md` in the seller-history checkout for the proposed migration.

## Learning from results

[rules](src/domain/rules.ts) holds the few choices about a morning that may change, with bounds. `planDay` reads them; without any it uses the built-in ones. [learning](src/domain/learning.ts) is pure: it takes the log and returns the rules in force, a verdict on each past change, how strict to be (`learner`) and at most one proposal. [useLearningStore](src/store/useLearningStore.ts) saves the log and is the only writer. A rule changes only through `answerProposal` or `takeBack`, both pressed by the seller.

The three follow-up wordings take turns by date rather than by how much is at stake, because otherwise the best accounts would always get the same wording and the comparison would mean nothing. Even a favourite leaves one letter in three to the others, so a change in what works can still be seen. The settings were chosen on practice years with low seeds and checked on others; rerun `npm run evaluate` after touching them.

Limits: it compares averages across accounts, so it can't tell that one buyer differs from another. A change in timing is judged against the weeks before it, which other events can also explain.

## Measuring performance

Use the [design passes](DESIGN.md#review-a-change) with a local production build. [Scene](src/three/Scene.tsx) budgets resolution, [PerfProbe](src/three/perf/PerfProbe.tsx) samples frames, and [PerfHud](src/components/PerfHud.tsx) displays the report under `?perf`. Keep the tab visible. Record the revision, hardware, browser, viewport, pixel ratio, power mode, flags and route through the scene.

Compare cold launch, warm return and a repeatable 30-second movement separately. Capture several five-second windows across the run. Record median and worst frame times, CPU and GPU time when available, and resolution changes. On the seller-history revision, include p95 frame time and stalls over 50 ms. P95 is the time within which 95% of sampled frames finished. Averages can hide a hitch at the exact moment the seller clicks.

Initial goals from Project Ascension are local feedback within 100 ms, cached search within 200 ms, usable returning controls in about two seconds and smooth 60 fps on a named desktop device. These are targets. Measure input and startup separately from the frame overlay. Report any tradeoff in sharpness, density or battery use and any untested hardware.
