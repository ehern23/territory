# Territory

**A living map of a book of business.**

![Territory at golden hour: eight accounts as giant trees, with territory health, pipeline and a map of the forest](docs/hero-golden-hour.jpg)

**[Open the live demo →](https://territory-beige.vercel.app)** Best in desktop Chrome. Add `?fauna=cretaceous&visit` to the address to meet the dinosaurs, or `?aurora=always&time=23` for the northern lights.

| Northern lights | Cretaceous |
| --- | --- |
| ![Green and violet aurora curtains over the mountains above the forest](docs/wildlife/northern-lights.jpg) | ![A Triceratops grazing in an account's glade](docs/wildlife/cretaceous.jpg) |
| **Alien forest** | **Today** |
| ![Glowing jellyfish and an octopus drifting between the giants at night](docs/wildlife/alien-forest.jpg) | ![A deer in an account's glade at golden hour](docs/wildlife/today.jpg) |

Pick the wildlife and the sky from the clock at the top of the screen (see [Wildlife and northern lights](#wildlife-and-northern-lights)).

Territory turns a seller's accounts into a forest you can read at a glance. Every tree is an account. Its height is commercial potential, its canopy is engagement health, and its fruit is pipeline. Neglect an account and you watch it fade; multithread a deal and you watch fruit form and ripen.

It is a working, data-driven 3D product rather than a mock-up. Every visual state is derived from a consistent account / stakeholder / opportunity model, and every sample sales action changes that model.

A first visit greets you, opens on a neutral example territory and asks where you sell; name any company (or pick one of the example sellers, such as Stripe, Anthropic or Vercel) and the forest regrows around that seller's ideal customers.

> Every territory is illustrative. Target companies are real; their organisations are researched and labelled, or generated and labelled as such. People, CRM activity and dollar values are fictional **demo** data.

---

## Reading the forest

| In the forest | In the territory |
| --- | --- |
| Forest | The book of business |
| Tree | Strategic account |
| Height · girth | Potential ARR · size of the enterprise |
| Scaffold limb | Business unit |
| Canopy fullness and colour | Engagement health: deep green (thriving) → olive → amber → rust (withering) |
| Bare limb | Business unit held dormant by choice |
| Fresh light-green growth | A dormant unit reactivated by a new external signal |
| Fruit | Opportunity. Cluster size follows deal value; colour and glow ripen with stage (discovery → qualified → validation → commercial) |
| Glow at the base | The account you are hovering or inside |

### The morning round (`?round`)

A prototype of how a seller would use Territory every day, in a little over a minute and three Mondays across one month. Open `?round`, optionally with a seller: `?round&seller=anthropic`.

- **Day 1.** A firefly leads to the account that most needs the seller and serves the one thing to do: a follow-up, already written, to the last person they spoke to. Approve, *Not today*, or *Why this one?*, which shows the reasons and the fact behind every underlined phrase.
- **Day 8.** Having had ten approved unchanged, it asks to handle follow-ups itself. *Keep asking me* is respected for the rest of the story.
- **Day 29.** The work is already done, with a receipt for each message. A deal has closed: its fruit is picked and carried to the lake, which stands for the quarter. The gold line on the shore is where the seller should be today. What is left is a meeting, with a briefing, because that is the part only a person can do.

The story is worked out from the active territory (`src/domain/round.ts`), so it reads true for any seller. The beats are data in `src/components/round/script.ts`. Like the demo film, it sets the viewer's own data aside and puts it back. With `ANTHROPIC_API_KEY` set, Claude writes the letter (`POST /api/followup`): the route accepts only a built-in seller's id, works out the recipient and facts itself, checks the answer, and keeps one letter per seller. Without a key, or if Claude is slow, the page shows its built-in example and says so. Nothing is ever sent to anyone. With reduced motion, no camera or sky moves and each beat waits for *Continue*.

### Exploring the territory

The accounts are spread across a valley and up into the mountains, the way a real patch is spread across a region. Each is a giant that rises over the surrounding forest.

- **Territory map** (bottom right): click an account to fly to it, or click anywhere else to glide there. The cone shows where you are looking.
- **Immerse:** the territory overview and the map each fold into a small liquid-glass bubble (the − in their corner), and the frame icon in the top bar, or **H**, folds everything away for the forest alone. **M** toggles the map. Tap a bubble to bring its panel back; the choice is remembered.
- **Overview:** drag to orbit, scroll to zoom, **Q / E** to turn.
- **Explore on foot:** press **W A S D** (or the *Explore on foot* button) to step into the world, game-style. The mouse looks around (click to capture the pointer, **Esc** to release, **Esc** again to leave). **Space** jumps and jumps again in mid-air; a **double tap of Space** takes off or lands; **W W** (tap, then hold) or **Shift** sprints, gathering speed the longer you hold it, on foot or in flight; in flight **Space** climbs and **C** descends, and forward follows your gaze. You walk over the ground and around trunks, and a soft boundary keeps you in the valley. Aim at an account giant and click to open it.
- **Account rail:** jump straight to any account.
- **Where do you sell?** On a first visit, after the establishing shot, a small card asks for your company and role (AE, SDR or AM) and regrows the forest around that seller's ICP. Nine sellers are offered as logo cubes: Vercel, Anthropic, Stripe, Ramp, Exa, Datadog, Baseten, Databricks and OpenAI. Each has a hand-written territory, as do Cursor, Cognition and Snowflake, which open by name or link; any other company gets an archetype territory instantly (payments, spend, AI platform, data, observability, developer tools, security, HR or general B2B) and, when the server has an `ANTHROPIC_API_KEY`, a Claude-researched one shortly after. The "Selling for …" chip in the top bar reopens it. To share a ready-made territory, link to `?seller=anthropic` (any preset id or alias, e.g. `openai`, `cursor`, `stripe`), optionally with `&role=SDR`: it opens straight into that territory, skips the card, and doesn't overwrite the visitor's own remembered seller. Target companies are real; people, activity and dollars are always fictional.

The world is meant to feel alive. Rivers run through the valley. The forest floor has grass, ferns, wildflowers, pebbles, boulders and fallen logs.

### Wildlife and northern lights

The sky panel picks who lives in the forest (remembered per browser):

- **Today**: the animals the biome's real forest supports, from a researched ecology profile (below). Rabbits and squirrels in every glade, deer grazing, songbirds perched and flocking, bald eagles soaring, and visitors that take turns crossing the view. The mountain forest (modelled on the Northern Rockies of Idaho and western Montana) has moose, elk, wolves, black bears, an occasional grizzly and a seldom-seen mountain lion, but no bison; the redwood grove (Redwood National and State Parks) has Roosevelt elk and black bears, but no wolves or moose. In September, the month the scene is set, salmon run in both, a bear fishes the salmon pool, the elk rut is on (with sound on, a bull bugles now and then) and a bald eagle nest stands in the tallest crown by the river. The pair tends it from late winter to summer.
- **Cretaceous**: Hell Creek, about 66 million years ago. Triceratops graze in the glades with small dromaeosaurs darting between them, Tyrannosaurus and the titanosaur Alamosaurus cross, and pteranodons wheel overhead.
- **Alien**: glowing hoppers in the glades, jellyfish and octopi drifting through the air between the giants, a stilt-legged strider, and mantas rippling across the sky. Everything glows at night.

On clear nights the **northern lights** may come out: green curtains with violet tops, rippling over the northern sky and lighting the forest faintly green. **Rare** (the default) gives about one night in six, each with its own strength, so a display feels special; **Every clear night** and **Off** are the other choices. The sky pill reads "Northern lights" while one is showing.

Every animal is procedural (`src/three/wildlife`): walkers share a small rig whose gait advances with distance travelled, so feet plant rather than slide, with tails and necks that lag the body; flocks and swarms are one instanced draw each, animated in the vertex shader. With reduced motion turned on, the curtains barely drift.

### Live account intelligence and ecology (Exa)

With `EXA_API_KEY` set on the server, each account's signals come from the live web as well as from the demo data. `POST /api/intel` runs three Exa searches per account: company news (buying signals such as funding, acquisitions, new executives, vendor evaluations and AI or platform initiatives, and headwinds such as layoffs), careers pages (open roles) and leaders' public LinkedIn posts. Exa cannot reach X/Twitter: it no longer offers a tweet category, and an x.com domain filter returns nothing. `src/domain/intel.ts` turns hits into the app's `Signal`s: it drops off-topic and stale results, classifies each signal and whether it helps or hurts, weighs it by recency, matches it to a business unit and merges duplicate stories. Live signals are tagged **Live**, link to every source, feed health (headwinds count against it) and the next best action (which then shows its source), and fold into the forest:

| In the forest | Means |
| --- | --- |
| Canopy colour and density | Account health (as before); headwinds pull it down |
| Light-green new growth at the crown tips | Fresh buying intent in the last few weeks; brightest on the limb the news is about. Routine hiring and press alone don't count |
| Songbirds in the crown, birdsong nearby | Momentum: fresh news on a healthy account |
| A quiet glade, animals gone, no birds | Going cold: a month or more without a touch and nothing new outside |
| A ripple at the trunk | That account's live news just arrived |

The mapping is `src/domain/forestCues.ts` and the legend ("How to read it") says the same. Cost and speed: at most four accounts per request and one request at a time from the browser; the open account goes first; results are cached per account for the day on the server (in memory) and in the browser; rate limits back off and retry; without a key the route answers 501 and the app labels everything as demo data. The forest never waits for any of it.

**Checking it works.** `GET /api/intel` answers `{"configured": true}` when the key is set (it never shows the key). In the app, the territory panel reads "Live signals for N of 8 accounts via Exa", each account's Intel tab lists the Live signals with their links, and **Connect** in the top bar shows each account's status, signal count and time, with a button to search again.

**Prospecting.** On an account's Organization tab, *Find the real people* runs Exa people search for the seller's buyer personas (`POST /api/prospects`). It keeps public LinkedIn profiles whose headline names the account as the person's current employer (former employees are dropped), and grades each person's seniority and buying role from the title. *Add to map* puts them on the matching limb as a researched prospect, remembered per seller. It returns names, titles, locations and profile links: it does the searching a sales-intelligence tool does, but it is not a contact-data provider (no emails or phone numbers).

**Your revenue tools (Connect).** The web says what an account is doing; your own tools say what you have done with it.
- **Salesforce:** direct, read-only sync over OAuth (PKCE; the session is sealed in an httpOnly cookie). It brings last activity and owner, contacts and open opportunities. It needs a Connected App: set `SALESFORCE_CLIENT_ID` and `SALESFORCE_CLIENT_SECRET` (optionally `SALESFORCE_LOGIN_URL` for a sandbox and `SALESFORCE_REDIRECT_URI`), with callback `https://<your-domain>/api/connect/salesforce/callback` and the `api refresh_token` scopes.
- **Salesforce, HubSpot, Gong or any tool:** import a report as CSV. Files are read in the browser and kept only there. Columns are recognised by their usual export names, and account names are matched to the territory ("JPMorgan Chase & Co." → JPMorganChase).
- Fictional samples to try: `public/samples/`.
- The real last touch sets recency, and so health and the forest. Contacts, open opportunities and recent calls show in the account; calls also join its timeline.
- HubSpot and Gong direct sync aren't built yet: import their exports for now.

Ecology is researched once, not live: `node scripts/research-ecology.mjs` (with `EXA_API_KEY`) asks Exa's `/answer` endpoint, with a JSON schema, which animals live in each biome's real forest, which behaviours happen in which months, and which plants form each layer, and writes `src/data/ecology/profiles.json` with every citation. Answers that looked wrong on review get a recorded follow-up question and correction, with its own sources. `castPlan()` turns a profile into the cast, and the wildlife panel shows the place, what is happening this month, who is absent and the sources.

### Sky, weather and forests

The territory keeps the seller's own clock. The sun rises in the east as their morning starts and sets in the west, the moon follows with its real phase, and at night the sky fills with stars and the Milky Way while fireflies drift over the clearings. The season is fixed at the equinox (twelve hours of daylight, golden hour around 5:30 pm all year), so an evening visit is golden in November and in June alike. The intro greets them for the sky they are looking at: open it at dawn and the territory is waking up with you.

### The opening: genesis

A first visit watches the territory build itself, in about 28 seconds. The page starts white. Tectonic plates slide in and lock together, and the ranges heave up along their seams, glowing with molten rock. Three peaks erupt, and the ash darkens the bare crust into soil. The first flowers open around the camera, a meadow follows, then grass and ferns, while rivers and the lake fill. Saplings spread out from the valley floor into a forest. Last come the account trees, the flagship first and then the rest across the valley, each shooting up and coming into leaf. The camera follows one unbroken path, from high over the white page down into the first glade and out again. Its last leg is the establishing shot: level with the treetops, looking at the flagship from the far side of the sun (or moon) so the giant stands rim-lit against a glowing sky, then craning up and round to the overview, where the app rests. The world is built in daylight and the sky turns to the visitor's own hour as the forest grows. The greeting arrives with the accounts.

Any click, key, scroll or **Skip intro** finishes the film in about a second. Returning visitors get a seven-second version (the forest and accounts growing in), and with reduced motion the finished territory simply clears from white while the greeting reads. Everything runs from one clock through shared shader uniforms (`src/three/genesis`), so nothing extra is built and the end state is exactly the normal scene.

Weather comes from a deterministic forecast in three-hour blocks: clear, fair, cloudy, overcast, rain, thunderstorms with lightning and storm wind, and morning mist. Everyone opening the territory at the same hour shares the same sky.

The sky pill at the top opens a panel to:
- scrub to any hour, or run the day as a two-minute time-lapse;
- pin the weather;
- switch forests: **Mountain forest** (mixed woodland, two rivers that fall off the ranges and meet in a lake, a river that comes and goes under the canopy) or **Redwood grove** (foggy coast redwoods, Douglas fir, deep ferns). Mangrove and kelp forest are listed as coming soon.

### How health is computed

`src/domain/health.ts`: an explainable 0–100 score, shown with its drivers in the account panel.

| Component | Weight | Notes |
| --- | --- | --- |
| Recency | 38% | Days since last seller activity; full credit within 4 days, none after ~60 |
| Stakeholder depth | 22% | Influence-weighted engaged stakeholders; meetings count extra |
| Executive access | 12% | An engaged influence-5 sponsor |
| Deal momentum | 20% | Strength of the most advanced opportunity |
| Timing signals | 8% | Public and demo signals on the account |

Neglect is modelled honestly: as days without activity grow, engagement, exec access and momentum are discounted too, so a once-healthy account fades. Bands: Thriving ≥72 · Healthy ≥55 · Cooling ≥40 · At risk ≥26 · Withering. Tree vitality is a direct function of the score.

Territory priorities rank accounts by `(1 − health) × dollars at stake` (open pipeline + a share of potential), with a boost for accounts that have gone dark.

---

## The demo film (≈80 seconds)

Press **Guided demo**. It plays by itself: a short film, shot in the real forest, that teaches how to read it and then hands the territory over. No presenter needed.

| # | Scene | What the camera does | What the forest does | What it teaches |
| --- | --- | --- | --- | --- |
| 1 | A sales territory | Slow push over the whole forest | | The premise: accounts and potential, grown instead of listed |
| 2 | Tree | Sweeps down to the flagship and round it | | **Every tree is an account** |
| 3 | Height | Rises from the treetops to above the crown | | **Height is potential** (tallest against shortest) |
| 4 | Branches | Moves in under the crown to one limb | The engaged business unit is picked out | **Branches are business units**; a bare one is untouched |
| 5 | Canopy | Drifts across the crown | | **The canopy is relationship health** |
| 6 | Going cold | Pulls back to the whole tree | 75 quiet days: the leaves turn autumn colours and thin, health counts down | Risk shows before a forecast says so |
| 7 | One meeting | Pushes in toward a branch | An executive meeting: the canopy recovers, a ground ripple, a new deal buds | Engagement grows the tree |
| 8 | Fruit | Close on the new fruit | Two more stakeholders join: the fruit ripens and glows, pipeline counts up | **Fruit is pipeline**, ripening as the deal matures |
| 9 | Signals | Close on the dormant limb | A buying signal lands and the bare branch buds | The forest answers outside signals too |
| 10 | The whole territory | Lifts back out over the forest | *Needs attention* dims everything but the accounts going quiet | Read the whole book at a glance |
| 11 | Your turn | Settles into the overview and lets go | The viewer's own territory is back | The key, complete; click any tree |

**Controls.** Play or pause (**Space**), previous and next scene (**← / →**), a scrubber with one segment per scene, and **Exit** (**Esc**). Dragging the forest pauses the film so you can look around; play picks the move back up. Jumping to any scene replays the story from a clean territory, so it reads the same however it is scrubbed.

**Guarantees.** The film plays on the territory's starting data. Whatever you had changed is set aside when it starts and put back when it ends, however it ends (the last scene, Exit, Esc), undo history included. With reduced motion the camera cuts between framings instead of travelling, and captions fade without sliding. On a phone the captions and player sit at the foot of the screen and the subject is framed above them.

The scenes are data (`src/components/demo/script.ts`): a caption, a camera move named by its subject (`src/three/movieShots.ts` turns it into a pose), and at most one timed cue that changes the territory.

Outside the demo, every account panel has **Simulate sales activity** (discovery call, executive meeting, multithread, skip 60 days) and a one-click **recommended next action**. Dormant business units can be reactivated with **Simulate trigger**.

---

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # Vitest: health, pipeline, store actions, demo film replay and restore, tree generation
npm run typecheck
npm run build && npm start
```

No login or database. Everything runs locally and deterministically. There are two optional external calls, and the app never waits on either. `POST /api/territory` researches an unknown seller's ICP with Claude (`claude-opus-5-5`) when `ANTHROPIC_API_KEY` is set. `POST /api/intel` and `POST /api/prospects` fetch live account signals and people from Exa when `EXA_API_KEY` is set. The Salesforce routes work once a Connected App is configured. Without their keys, these routes answer 501. The static preview build (`PREVIEW_EXPORT=1`) leaves both routes out.

QA URL flags (development):

| Flag | Effect |
| --- | --- |
| `?round` | Open on the morning round (see above); combine with `?seller=` |
| `?seller=anthropic` | Open straight into a seller preset and skip onboarding (`&role=AE\|SDR\|AM` optional; not saved) |
| `?settle=1` | Snap eased visuals and camera moves to their targets (for screenshots in software-rendered browsers) |
| `?lite` | Touch-device budget on desktop: less ground cover and forest, no alpha-to-coverage |
| `?perf` | Turns on the frame-pacing overlay (also a switch at the bottom of the sky panel, or the **`** key): fps, 1% low, dropped frames, CPU and GPU time per frame, draw calls, and a "Copy report" button |
| `?off=terrain,stream,cover,rocks,forest,accounts,wildlife,weather,fx,glass` | Drop layers to isolate rendering or performance issues (`glass` falls back to the CSS glass) |
| `?time=6.5` / `?time=lapse` | Start at a given hour, or in time-lapse |
| `?weather=storm` | Pin the weather (`clear`, `fair`, `cloudy`, `overcast`, `rain`, `storm`, `mist`) |
| `?biome=redwood` | Start in a given forest |
| `?fauna=cretaceous` | Start with a given wildlife cast (`modern`, `cretaceous`, `alien`) |
| `?genesis=full` | Which opening plays: `full` (the first-visit film), `short` (the returning-visitor version) or `off`. Without it, a first visit gets `full` and later visits `short` |
| `?genesisAt=12.5` | Hold the film at that second (with `?genesis=full`), for screenshots in slow browsers |
| `?abundance=1` | How much wildlife, `0` (none) to `1` (abundant); `0.5` is the cast as designed. Also the slider under the chosen wildlife icon |
| `?aurora=always` | Northern lights mode (`rare`, `always`, `off`) |
| `?glass=frosted` / `?glass=clear` | Heavier frosted glass instead of the default clear glass; remembered on the device until switched back |
| `?visit` | The first visiting animal crosses the view almost at once |
| `?noa2c` | Turn off alpha-to-coverage to isolate artifacts |

---

## Architecture

```
src/
  domain/       Types and pure business logic — health, pipeline, opportunity maturity, strategy engine
  data/         Deterministic demo territory (accounts, people, signals) + commercial overlay
    profiles/   Seller profiles: curated presets, the seed builder, the seller classifier and
                archetypes, and validation for researched territories
  store/        Zustand store (actions: sample activities, neglect, triggers, undo, reset, demo)
                and selectors that build live account views
  three/
    flora/      Procedural tree and conifer generators, mesh builders, leaf atlas, wind/health shaders, fruit
    sky/        Sun and moon on the local clock, weather forecast, sky dome, rain, lightning, fireflies
    biomes/     Forest types as data: species and where they grow, floor cover, haze, account habit
    world/      GPU world maps, terrain, stream, ground cover, rocks and logs, wild forest
                (instanced trees + impostors), sky, light, post-processing
    wildlife/   Procedural creatures: rabbits, squirrels, a wolf, perched birds, flocks
    layout.ts   The map: account sites, terrain and mountain noise, rivers, lake and falls, ground cover
    Forest.tsx  Account state → visual targets (one-way), tree and limb labels
    CameraDirector.tsx  Intro, state-driven shots, free travel, terrain collision, idle drift
  components/   Territory panel, account intelligence panel, top bar, account rail, territory map,
                legend, demo film (demo/), liquid glass (glass/)
```

Business logic never touches Three.js. The scene reads account views from selectors and eases toward them, so the same model drives the panels and the trees.

### Rendering notes

- **Procedural broadleaf trees.** A recursive generator grows a continuous trunk and leader, then scaffold limbs (one per business unit), then secondary and tertiary branches, ending in leaf-cluster cards. Each child branch leaves its parent along the parent's tangent, so the wood reads as one grown piece. Generation is deterministic per account seed. Fruit hangs on stems from real outer-crown branch tips.
- **Wild forest.** Each biome brings its own species. The mountain forest has nine: maple, columnar poplar, broad oak at clearing edges, birch groves with pale bark, weeping willows along the river (a `droop` parameter hangs the finest shoots as whips), and spruce, fir and pine up the slopes. Instanced detailed trees near the camera crossfade, through a dither, into 8-view impostors captured at load. Impostors are relit every frame as domes (lit from the light's side, filled from above by the sky) and take soft analytic shadows from the eight account giants, so a low sun rakes across the whole canopy. That keeps tens of thousands of trees on screen.
- **Water.** Three rivers, all in `layout.ts`. The main river leaves a hanging valley in the north over a 150 m falls. The east river comes off a high shelf on the north-east range over the great falls (about 280 m, twice the width), cascades again lower down, and the two meet in a lake mid-valley. A small creek steps down the western range in a staircase of falls and plunge pools. Below the lake the river widens, leaves through a gap in the southern range and runs on toward the coast. Water levels only ever fall downstream; any run steeper than it is long becomes a waterfall, with falling streaks, foam in the pool below, wet rock and mist scaled to its height and width. The mist glows toward a low sun and shows a rainbow at 42° when the sun is behind you. In the open reaches the river widens and the canopy pulls back; elsewhere crowns close over it.
- **Sky.** A low-precision solar and lunar model places the sun and moon from the local time (the season is pinned to the equinox, `celestial.SEASON_DAY`). A keyframed palette by sun elevation drives sky, hemisphere and key light, and weather greys and dims it. The direct light has its own, paler colour ramp than the sky's glow: lighting is linear, where a sunset orange is nearly pure red and green leaves reflect none of it. One shadow-casting light hands over from sun to moon. Unlit shaders (water, mist, rain) read a shared `uShade` so they darken with the scene; impostors read it split into sky fill and direct light.
- **Air.** There is no scene fog. One screen pass over the finished frame and its depth (`world/AerialEffect.tsx`) fades distant ground toward the colour the sky has in that direction (the same GLSL the dome uses), pools a thin mist on the valley floor at dawn, lays drifting cloud shadows over the valley, and at night lifts and cools the frame the way the eye does by moonlight.
- **World.** The terrain is a warped grid out to 5 km, coloured in-shader by meadow, forest floor, bank, rock and snow. Its fractal noise is baked once into a tiling, mip-mapped texture (`world/noiseTexture.ts`); summing it per pixel was most of the frame on a high-density display. Ridged-noise mountains are forested up to the treeline. Each river is a spline-carved channel with a flowing Fresnel water surface; the lake is a basin with a wandering shore. Ground cover (about 150k grass blades, plus ferns, flowers and pebbles) is placed entirely on the GPU from height and cover maps, in a field that wraps toroidally around the camera.
- **Liquid glass UI.** In Chromium, panels and the hover lens refract the scene through SVG displacement filters (a rounded-rect bevel plus lens magnification), with a cursor-following glare. A spring lens glides between options. Safari, iOS and Firefox get a layered frosted material in pure CSS: a deep saturated blur, a body lit from above, a soft corner caustic, fine grain against banding, and a gradient specular rim (with solid fallbacks for no backdrop-filter and for reduced transparency).
- **Foliage shader** (MeshStandardMaterial + `onBeforeCompile`): crown-volume normals for soft, volumetric shading; baked crown occlusion; sun translucency; wind sway and leaf flutter; and health-driven thinning and colour per card. Per-limb uniforms handle dormant, spring and focus states. A matching depth material keeps shadows consistent with wind and thinning.
- **Alpha-to-coverage** on the account trees, with the alpha ramp sharpened to one pixel around the cut (three's stock ramp halves coverage next to every gap, which turned distant crowns into a shimmering stipple). The wild forest uses a plain alpha cut so its dithered LOD hand-off lines up.
- **Lighting:** the sun (or moon) with 4K soft shadows (PCF over a 12-tap rotated Vogel disk, 8 on phones; the penumbra is set in metres and widens under cloud and a low sun; bark and leaf shadow depth sway with the wind and thin with health), hemisphere fill, HDRI image-based light scaled by daylight, and a procedural sky with two cloud layers.
- **Post-processing:** the air pass, soft bloom, ACES tone mapping, a gentle grade and vignette; 4x MSAA on desktop, FXAA on touch. No screen-space AO: it cost a third of the frame and mostly added murk over foliage.
- **Performance:** the shadow frustum follows the camera target, and distant trees are impostors. Resolution follows a pixel budget (about 3.3M pixels on desktop, 1.15M on touch) rather than a fixed device-pixel ratio; an adaptive governor scales that budget down, then halves ground cover, if frame rate drops. Touch devices get a lighter budget. Measured numbers are in `HANDOFF.md`.

## Assets

The trees, conifers, leaves, grass, ferns, flowers, rocks, wildlife, sky and fruit are all generated at runtime. Bark and ground detail textures and the fill-light HDRI are CC0 from Poly Haven. See [`public/assets/CREDITS.md`](public/assets/CREDITS.md).

Sound is off by default. The speaker button in the top bar turns it on and the device remembers the choice: a wind bed, rain in wet weather, birdsong by day and an owl at night (both follow the wildlife slider), soft taps on controls and a chime when an account grows, sets fruit or sends a signal. It is all synthesised with Web Audio in `src/audio/sound.ts`, so there are no audio files.

The serif used where Territory speaks in the morning round is [Newsreader](https://github.com/productiontype/Newsreader) (SIL Open Font License, `src/app/fonts`).

Company logos in `public/logos` (the onboarding picker and the account rail) are trademarks of their owners, shown only to identify each company. They are the companies' own site icons, a few marks from [Simple Icons](https://simpleicons.org) (CC0) on a white tile (Databricks' is white on its brand red), and plain initials where neither was clean enough. `src/data/logos.ts` maps names to files; unknown companies get initials.

## Product vision

Salesforce or HubSpot would become the system of record, Gong would supply conversation momentum, and a research agent would supply public-world signals. Territory stays the spatial reasoning layer: tree state, health and next best action. The strategy engine is a narrow interface (`src/domain/strategy.ts`), so an LLM-backed engine can replace the deterministic one without touching the UI or the scene.
