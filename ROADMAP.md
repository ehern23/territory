# Territory roadmap

The first milestone is a seller who can return tomorrow and trust what changed. The second is an SDR and an AE who can work the same account without losing context. This is a proposed sequence. Each step has a way to decide whether to continue.

## Starting point

- **Baseline.** A working web forest, account panels, search, guided onboarding, optional research and revenue tools. Mountain forest and redwood grove are available.
- **Local prototype.** The seller-history work adds browser persistence and outcome feedback. Use the [revision check](ARCHITECTURE.md#what-exists) before testing. It still uses simulated quotas. No shared database or private team access is assumed.
- **First priority.** Validate the morning workflow and reduce the most disruptive rendering hitch. Keep the web app as the primary surface while those two questions are open.

## 1 · Make the morning reliable

**Seller workflow.** Use a fictional territory. Pick an account, log a touch, request a meeting, confirm a demo meeting, review the stakeholder, close the last open deal and review the handoff. Reload, reopen the deal and switch sellers twice. Run the guided tour and interrupt it. Repeat with storage blocked and an outdated tab.

**Ready when** each event changes the appropriate fact once, no review creates a touch, every view agrees on money and status, and a failed save is visible. A shared sample must leave the personal workspace intact. Use `src/__tests__/sellerHistory.test.ts` on the prototype and [store tests](src/__tests__/store.test.ts) for the tour.

**Rendering.** Record cold Genesis and normal account navigation on the same device. Find the largest visible stall. Isolate one cause at a time with [QA flags](README.md#run-it). Compare a matched pair at the same resolution before trying a quality reduction. Then refine one scene, starting with water motion, canopy depth or atmospheric light based on the observed defect.

**Ready when** the troublesome sequence improves on repeat runs and the [visual checks](DESIGN.md#review-a-change) still pass. A beautiful still cannot close a motion issue.

## 2 · Replace one daily lookup

Prototype a single account brief inside the existing panel. Show the last meaningful conversation, next meeting, outstanding promise, owner and one suggested action. Let the seller inspect the date and source of each assertion. Make uncertainty explicit.

Use fictional fixtures for a fresh public announcement, a stale article, two companies with similar names, conflicting dates, a cancelled meeting, a missing owner and a disconnected source. Ask a seller to choose a next step without opening a second app.

**Ready when** the seller can explain the recommendation, find the supporting record, correct a bad match and keep working during an outage. Track time, context switches and factual errors against the current workflow.

## 3 · Pilot privately

Start with an approved private deployment, first-party sign-in, a small read-only Salesforce sandbox and one seller. Keep external sending disabled. Establish workspace isolation, source permissions, stable IDs, deletion, recovery and audit history before using employer records. Add calendar confirmations, then approved Gong links and Slack context as specific gaps emerge.

**Ready when** an unauthorized test user cannot retrieve a record, its search result or a derived summary. Duplicate or out-of-order updates cannot inflate quota. Revoking access removes derived access too. Restore a backup and reconcile against the source.

## 4 · Learn from evidence

Start with a small evaluation loop. Exa provides public evidence. The loop measures whether the product used that evidence to help the seller.

1. Save a fictional example and the expected behavior. For instance, two articles repeat the same executive appointment. Expect one dated signal and no automatic meeting.
2. Run the current rules. Record the proposed action, evidence, uncertainty, latency and cost.
3. Review the miss with the seller. Distinguish wrong company, weak evidence, bad timing and an already completed task.
4. Change one rule or prompt. Compare on the original cases and a separate set of unseen accounts.
5. Keep improvements that reduce errors without introducing unsupported claims. Have a person review the diff and retain a rollback path.

A graph becomes useful when work branches, such as retrying a failed source, reconciling two claims or waiting for approval. Add one only after a recurring failure demonstrates the need. Give any agent a task limit, a bounded research budget and an explicit stop condition. Keep publishing, sending and CRM changes under human control.

Run ecological research separately. Record the source, habitat, season and confidence for a behavior, review it, then test local simulation with a repeatable seed. Public sales trends cannot establish a biological fact.

A first version of this loop runs in the app on the seller's own answers and results, with practice years as its fixed cases: see [How it learns](README.md#how-it-learns). It doesn't yet judge evidence, prompts or research.

## 5 · Add one collaborator

Pilot a single handoff between an SDR and an AE. Share the account, owner, promise and due date. Keep camera position, sound and personal drafts private. Test simultaneous edits, offline recovery and permission changes. Compare a realistic book with the eight-account demo before broadening access.

**Ready when** both see the same next step, can tell who changed it, can resolve a conflict and can resume after disconnection without duplicating activity.

## Experiments to earn later

| Idea | First experiment | Decision |
| --- | --- | --- |
| Play as wildlife | Start with one existing fish in the kelp forest. Let the player steer with a following camera. On release, resume foraging from the same location and restore the seller’s view. | Keep it optional. Check that leaving play always restores the selected account and that no movement or feeding event can trigger a sales action. |
| Mangroves and kelp | Compare the same fictional account across the two coastal scenes and the original forest. | Proceed if sellers can still read health and pipeline with identical underlying data and acceptable frame timing. |
| Rare natural events | Try a distant eruption or a reversible burn and regrowth sequence in an optional exploration session. | Keep it skippable and independent of quota. Reject it if it hides work or suggests false account loss. |
| iOS | Observe which seller tasks happen away from a desk. Test a touch-first web flow, then a native prototype for one measured limitation. | Invest if the prototype improves that task enough to justify another client and release cycle. |

[Vision](VISION.md) · [Design](DESIGN.md) · [Architecture](ARCHITECTURE.md) · [Working agreements](AGENTS.md)
