# Designing Territory

The forest should look alive when the seller does nothing. When they act, the change should be easy to find and easy to explain. Use the [product vision](VISION.md) to resolve tradeoffs.

## What the seller reads

| Visual cue | Commercial meaning | Check |
| --- | --- | --- |
| Tree height and girth | Potential and company scale | A cooling account keeps its stature. |
| Scaffold limb and leaves | Business unit and its stakeholders | A dormant branch stays distinct from a neglected account. Every person is reachable in the organization view. |
| Canopy density and colour | Relationship health | Compare the score, drivers and tree. Include text for anyone who cannot distinguish the colours. |
| Fruit size and ripeness | Deal value and maturity | A person is never a deal. Count open opportunities using the same rule as the pipeline. |
| New growth and wildlife cues | A qualifying change or momentum | Keep evidence one action away. Ambient animal sightings alone cannot establish buying intent. |

Keep weather, time of day and viewing preferences independent of customer facts. A foggy morning must leave the same account as valuable and healthy as it was at noon.

## Interface decisions to preserve

- **Hierarchy.** First read the forest, then the selected company, then its next action. Reserve the serif face for expressive headings. Use the sans face for controls, tabular figures for changing amounts, and small monospaced labels sparingly. Use [shared tokens](src/app/globals.css) and the [scene palette](src/three/palette.ts).
- **Glass.** Give the text a quiet backdrop and keep edge highlights subtle. Inspect it against bright foam, moving leaves and dark sky. Preserve the frosted fallback. Avoid stacking multiple refractive layers beneath a single line of text.
- **Top bar.** Keep the resting clock to its day or night icon and local time. Put weather detail inside the control. Keep quota recognizable as a progress bar with a separate pace tick. Health and attainment are different measures.
- **Overview.** Keep the same health ring when folded. Put values and marks below their headings on aligned baselines. Show the companies that need attention, with an accessible count and names. Use counts when marks no longer fit. The dock already shows the book. Avoid a duplicate logo row. (An upright phone has no dock, so its row of logos stands above the sheet.)
- **Account.** Tiny gold marks record known touches for Contacted prospects. Retain a readable count. The next action should name the person or purpose and explain why now. A review action only opens context.
- **Progress.** A meeting merits a short acknowledgment and a preparation task. A win can expand the existing quota meter, show the company and exact credit, then settle. Keep the percentage readable past 100%. Dismiss without moving the camera or taking focus. A correction reverses credit. Reloading must never replay the celebration.
- **Upright phones.** Keep the resting camera close enough to read a crown. Pulling back until all eight accounts fit makes them specks, and hides them completely in mangrove haze and kelp. The logo row reaches the accounts the camera leaves out.

## Art direction in motion

**From the ridge.** Give the near canopy, valley and distant peaks distinct contrast and colour. Break repeated silhouettes and evenly spaced tree lines. Anchor trunks, stones and animals with contact shadows. Keep account trees easy to find without permanent spotlights.

**At the river.** Follow a streak of foam from upstream through a bend. Its path should follow slope and channel direction. Let fast, narrow sections streak and break around rocks, then relax into wider pools. Check both banks at eye level for gaps and floating vegetation. Preserve the continuity of the waterfall, lake and valley when changing one reach.

**Under the canopy.** Watch a full cycle of wind, leaf movement and animal motion. Let nearby plants respond coherently. Check foot contact, wingbeats and turns. Vary timing by individual. Transitions to simpler distant models should pass unnoticed while walking and flying.

**Into a deal.** The zoom is one move from the whole book to one fruit. Keep it unbroken, and keep the next subject on screen before the camera reaches it. Each stop gets one caption drawn from live data. Blur belongs to close-ups only: from any distance where accounts are compared, everything stays sharp, because a soft crown reads as poor health.

**Light under the trees.** Beams need a low sun, a clear sky and something to cut them. Leave noon plain. Gaps in the wild forest let light reach the floor; keep them small enough that the valley still reads as one forest from the ridge.

**During Genesis.** Follow a single landmark or light source across each cut. Maintain direction, exposure and momentum through the handoff from the cosmos to the ocean and into the valley. Test the cold load, skip and return visit separately. Keep the guided sales tour independently pausable and skippable.

## Review a change

Use the [README flags](README.md#run-it) on a local production build with fictional data. Reuse the same device, viewport, camera, quality settings and scene for both runs. Keep a record of anything you could not hold constant.

| Pass | How to reproduce | What to inspect |
| --- | --- | --- |
| Clear daylight | `/?seller=vercel&settle=1&time=10&weather=clear` | Label overlap, canopy shapes, bank edges, glass and text |
| Golden hour | `/?seller=vercel&settle=1&time=17.35&weather=clear` | Highlight clipping, haze, contact shadows, colour separation |
| Night | `/?seller=vercel&settle=1&time=23&aurora=always` | Exposure, silhouettes, readable controls over moving sky |
| Movement | `/?seller=vercel&genesis=off&perf` | Dismiss onboarding if shown. Open a tree, return, walk the bank, fly up, fold and restore panels. Watch for hitches and lost context. |
| Opening | `/?genesis=full&perf` then `/?genesis=short` | Cold start, scene handoff, skip, first usable input and return visit |

Repeat affected workflows at desktop size and 360 CSS pixels wide. Test keyboard and touch access, text and focus visibility, dismissal, reduced motion and the lighter rendering tier. Check phone layouts on a real device when available. A settled screenshot can establish composition. It cannot establish smoothness.

For review, show a matched pair, describe the most visible remaining defect, and record frame timing using the [measurement method](ARCHITECTURE.md#measuring-performance). The [earlier comparisons](docs/visual-polish/) are historical references. Capture a new baseline from the revision under test.
