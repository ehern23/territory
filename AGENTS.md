<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Working on Territory

Territory is a portfolio piece: a 3D sales-territory dashboard where every account is a tree in a living forest. `main` is what is live at https://territory-beige.vercel.app, and recruiters see it without warning, so `main` only gets finished, checked work.

## Branches and pull requests

- Start every piece of work on a new branch from an up-to-date `main` (`git fetch origin main && git checkout -b <name> origin/main`). Never start from an older feature branch: it will be missing work.
- One purpose per branch, named for what it does, in lowercase with hyphens: `iphone-glass-fixes`, `wildlife-density`. If the name needs an "and", it is two branches.
- Keep branches short-lived. If `main` moves while yours is open, merge `main` into your branch and fix conflicts early.
- One session per branch. Sessions working in parallel each get their own branch; if two must change the same area (the camera in `src/three/CameraDirector.tsx` and the shared stylesheet `src/app/globals.css` are the usual ones), say so, and merge one before the other where possible.
- Changes reach `main` only through a pull request, never a direct push. The PR says what changed, why, how it was tested, and anything not verified.
- Only merge a pull request when the owner asks. Don't open one unless asked, or unless the task was to get the work into `main`.
- When resolving a merge conflict, keep both sides' intent and check that no line from either side was lost: `diff <(git show <branch>:<file>) <file>` for each side.

## Before you open or merge a pull request

All three must pass. CI (`.github/workflows/ci.yml`) runs them on every pull request, but run them yourself first:

```bash
npm run typecheck   # tsc --noEmit
npm test            # vitest run
npm run build       # next build
```

If the typecheck reports a missing module under `.next/types/`, that is a stale file from an earlier build of another branch: delete `.next/types` and run it again.

Add or update tests in `src/__tests__/` with the change. Report failures honestly; never skip, delete or weaken a test to get green.

## Checking it in a browser

- Playwright's Chromium works headless with `--enable-unsafe-swiftshader`. It renders at around 1 fps, so prefer DOM and state checks over timed screenshots, and say that motion and real-device feel were not verified.
- URL flags help (full list in the README): `?lite` (lighter rendering), `?settle` (snap camera moves and eased visuals, and skip the opening), `?genesis=off|short|full` (which opening plays), `?time=10` (fix the hour).
- In development builds the store is on `window.__territory` (`getState()`); production builds don't expose it.
- Vercel preview links need the owner's Vercel login and can't be opened by an agent. Test the production build locally instead (`npm run build && npx next start`). After a merge, the production site at the address above is public and can be checked.
- Set `localStorage['territory.onboarded.v1'] = '1'` to skip the first-visit company picker.

## How the product works (keep these true)

- The forest's vocabulary: every account is a tree; height is potential; branches are business units; the canopy is relationship health (full and green, thinning with autumn colours as it cools); fruit is pipeline, ripening as deals mature. A visual change must not break that reading.
- Business state flows one way: the store (`src/store/`) → account views (`src/store/selectors.ts`) → visual targets that the trees ease toward. Don't reach into the scene from the store.
- The guided demo film (`src/components/demo/`) plays on the territory's built-in data, sets the viewer's own data aside when it starts and restores it however it ends, and must stay roughly 45–90 seconds, pausable, skippable, phone-friendly and reduced-motion-safe. `src/__tests__/store.test.ts` guards this.
- The app must run with no secrets. Live data (`EXA_API_KEY`, `SALESFORCE_CLIENT_ID` / `SALESFORCE_CLIENT_SECRET`, `ANTHROPIC_API_KEY`) is optional and every route degrades to the built-in data with a plain message when a key is missing. Keys live in Vercel's environment variables, never in the repository.
- People, CRM activity and dollar values are fictional demo data, and are labelled so. Target companies are real.
- Respect reduced motion, and keep phone layouts working down to 360px wide.

## Writing

- Plain, specific language in the UI, commit messages and PR descriptions. Say what changed and why.
- Keep the README current when behaviour, controls, URL flags or the demo change.
