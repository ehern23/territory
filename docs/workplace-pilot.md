# Territory at work

The first question for a pilot is simple. Can a seller choose the next account, explain why it matters today and prepare for the conversation without opening five tabs?

## What you can use today

Use fictional data on the public site and in the personal checkout. A normal visit saves activity for the same browser, site, seller and roster. A valid seller link such as `/?seller=vercel&settle=1` starts a temporary sample. A URL flag controls the experience. It provides no access control.

Try the normal workspace with Vercel selected. Open Starbucks, choose **Mobile Ordering Experience Platform**, then **Mark won**. Watch the quota change, refresh, and check the closed deal in the overview. Reopen it and confirm the credit disappears. Simulate an executive meeting, reload and check **Review stakeholder**. Try the same company in a temporary sample. The sample should start clean.

### How the code works

1. `src/domain/history.ts` defines the actions. A win stores its opportunity ID, amount, event ID and time. The journal excludes message bodies and raw CRM records. Other browser stores can still contain imported data.
2. `src/store/sellerHistory.ts` checks the saved version and roster before writing. `replayJournal` in `src/store/useTerritoryStore.ts` rebuilds the view in memory. It publishes the result once, so opening yesterday’s work never celebrates the same win or resends a message.
3. `src/store/selectors.ts` calculates what the seller sees. The canopy, opportunity list, recommendations and quota depend on the same activity. `src/domain/quota.ts` adds wins to a fictional baseline for the current calendar quarter.
4. `src/__tests__/sellerHistory.test.ts` contains examples you can change. Try changing the booking date to the first day of the next quarter and predicting the effect on pipeline and quota before you run the test.

The journal is limited to 2,000 actions and has no server backup. A second tab can detect a changed copy before saving. This cannot guarantee safety for simultaneous writers. Browser storage can disappear. Keep the authoritative activity history in approved work systems.

## First private deployment

Use an employer-approved private repository, environment, credentials and devices. Keep the portfolio deployment separate. Start with fictional fixtures and disable outbound messages, external research and CRM writes until each has an approved purpose. Agree on who may view the data, which providers may process it, and how deletion, revocation and retention will work. Keep secrets, transcripts, names and export files out of commits, public previews, test fixtures and diagnostic logs.

Build one read-only account brief first. Put the next meeting, the last substantive conversation, any outstanding commitment and one next step in the existing account panel. Show who owns it, when it was last verified and a link to the original. If a source is down or stale, show its age. An unavailable source must never make a healthy account look neglected.

| Source | First useful fact | Boundary to enforce |
| --- | --- | --- |
| Salesforce | Assigned account, opportunity, owner, stage and last activity | Start with read-only access. Map by organization and record ID. Reconcile unknown mappings before displaying totals. |
| Calendar | Confirmed meeting and later cancellation | Keep requests, bookings and held meetings distinct. Deduplicate reschedules. |
| Gong | Customer commitment and timestamped call link | Start with links and approved excerpts. Check the viewer’s permission to open the call. |
| Slack | Agreed next step and message permalink | Limit to approved channels and current membership. Revoke derived summaries when access changes. |
| Exa | Public company change, date and source | Use approved public search terms. Keep internal notes and deal details out of searches. |

The existing Salesforce reader and CSV import are useful prototypes. Direct Slack and Gong sync, a private identity system and a shared database are still future work. Keep simulated values separate from real totals. Replace the sample quota formula with the organization’s actual quota period, currency, splits and credit rules before reporting attainment.

## From one seller to two

Start with an SDR and an AE who share one account. Save the owner, next step and due date on the server. Verify workspace membership and account access on every read and write. Apply each source change once using its organization, source, record ID and revision. If two people edit the same next step, show the newer change and let them resolve it. A reopened deal reverses its credit once. Keep an audit trail of who changed what.

Before inviting anyone, test with two users who have different access. Check a pasted link, search results, cached summaries, offline recovery, source revocation, duplicate events, conflicting edits and restoring a backup. Measure the experience on a realistic book and both devices. In `?perf`, compare the same camera path and weather after loading, using the 95th percentile frame time and stalls over 50 ms. Measure cold starts separately.

## A learning loop worth keeping

For five mornings, record time to the first useful action, app switches and the reason each recommendation was accepted or dismissed. Compare with the previous workflow. Keep one fixed set of fictional accounts with known outcomes. When a recommendation fails, add that example, change one rule and rerun the whole set. Review results before shipping. Exa can supply evidence. The loop tests whether the product used it well.

For the next engineering session, ask the work assistant to trace one approved Salesforce sandbox account from read-only import to a source-linked brief, show missing and stale states, and prove a second unauthorized user cannot retrieve it. Keep all sending disabled throughout that test.
