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

On a first visit the world builds itself in a wordless time-lapse, and the camera crosses the valley to the guide's lookout on the cliff: a white gyrfalcon lands on the ledge there (in the Cretaceous a Quetzalcoatlus, in the alien world a medusa, both at the mouth of their cave) and welcomes you to your territory. It asks who you sell for, what you do there and what to call you, regrows the forest around that company's ideal customers, shows you round, and then leaves you at the controls. Name any company, or pick one of the example sellers such as Stripe, Anthropic or Vercel.

> Every territory is illustrative. Target companies are real; their organisations are researched and labelled, or generated and labelled as such. People, CRM activity and dollar values are fictional **demo** data.

---

## Project guides

Start with the [product vision](VISION.md). The [design guide](DESIGN.md) explains how the forest should look and feel. The [architecture map](ARCHITECTURE.md) traces the data behind each tree and distinguishes local prototypes from the shared baseline. The [roadmap](ROADMAP.md) sets priorities and acceptance criteria. Contributors and coding assistants share the [development workflow](AGENTS.md).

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

### Exploring the territory

The accounts are spread across a valley and up into the mountains, the way a real patch is spread across a region. Each is a giant that rises over the surrounding forest.

- **Territory map** (bottom right): click an account to fly to it, or click anywhere else to glide there. The cone shows where you are looking.
- **Immerse:** the territory overview and the map each fold into a small liquid-glass bubble (the − in their corner), and the frame icon in the top bar, or **H**, folds everything away for the forest alone. **M** toggles the map. Tap a bubble to bring its panel back; the choice is remembered.
- **Quota:** under the wordmark, a glass progress bar shows how much of this quarter's quota is booked, with a tick where an even quarter would stand today (gold behind pace, green ahead of it). Point at it, or tap it on a phone, for the dollars, the gap to pace and the days left. Quota and bookings are demo data worked out in `src/domain/quota.ts`: the quota is a round tenth of the book's potential, and a simulated baseline tracks the seller’s pace. Each closed demo deal adds its value once in the quarter it was won. The meter can pass 100%. Reopening reverses that credit.
- **Territory overview** shows a company logo for each cooling account and active opportunity. Two deals at the same company show its logo twice. Empty rows, rows with more than ten items and books above ten accounts use counts. Tap **$1M+ pipeline** or **Tier 1** to highlight the matching trees, then tap again to clear. The folded overview keeps the health ring and shows an amber dot beside companies needing attention.
- **Key stakeholders** shows a tiny gold dot for each known outreach to a Contacted prospect. A starting Contacted status counts as one. Additional dots come from person-specific outreach recorded in this territory, with a remainder after seven. This does not verify email delivery.
- **Top bar:** the seller, search (⌘K), the frame icon, sound and a gear. The gear holds the rest: **Guided tour**, **Zoom into a deal**, **Watch the opening again**, **How to read the forest**, **What I’ve learned**, **Connect my tools** and **Reset the demo data**. Arrow keys move through it and **Esc** closes it.
- **Command bar:** **⌘K** (**Ctrl K** on Windows, **/** anywhere, or the magnifying glass in the top bar) goes to any account, person or deal, does anything a button does ("sunset", "rain", "start my day", "sell for Stripe", "replay the intro"), and answers a few plain questions: *Who needs me today? Who has gone quiet? What are my biggest deals? What's closest to closing?* A question lights the trees it is about, and the one picked out with the arrows steps forward. Nothing typed there leaves the browser and no model is involved: `src/components/command/match.ts` matches words, and the answers come from the same account views as the panels. It waits while the falcon is leading.
- **Overview:** drag to orbit, scroll to zoom, **Q / E** to turn.
- **Zoom into a deal:** press **Z**, or choose it under the gear or in search. In about 19 seconds one camera move, with no cuts, goes from the whole territory to one account, one branch of it and a single deal's fruit, saying what you are looking at each time. From the territory it picks the most advanced open deal (the largest, if several are level); inside an account, one of that account's own. Scroll or pinch to go in and out by hand, **Space** plays and pauses, **← / →** step between the four stops and **Esc** leaves. **Open this deal** ends it on the deal's panel. The bar at the top left shows how much of the forest that length covers. It only looks: nothing in the territory changes. With reduced motion the four stops are stills you step through, and the play button turns to the next one.
- **Explore on foot:** press **W A S D** (or the *Explore on foot* button) to step into the world, game-style. The mouse looks around (click to capture the pointer, **Esc** to release, **Esc** again to leave). **Space** jumps and jumps again in mid-air; a **double tap of Space** takes off or lands; **W W** (tap, then hold) or **Shift** sprints, gathering speed the longer you hold it, on foot or in flight; in flight **Space** climbs and **C** descends, and forward follows your gaze. You walk over the ground and around trunks, and a soft boundary keeps you in the valley. Aim at an account giant and click to open it.
- **Account rail:** jump straight to any account. On an upright phone, where six of the eight trees fit the screen, the row of logos sits above the territory sheet.
- **Phone sheets:** tap the bar at the top of the territory or account sheet, or swipe it, to open it up and fold it back.
- **Where do you work?** On a first visit, as the opening ends, the falcon asks for your company, your role (AE, SDR or AM) and your first name, one tap each, and regrows the forest around that seller's ICP behind the next question. The X (or **Esc**) skips straight to the forest. Nine sellers are offered as logo cubes: Vercel, Anthropic, Stripe, Ramp, Exa, Datadog, Baseten, Databricks and OpenAI. Each has a hand-written territory, as do Cursor, Cognition and Snowflake, which open by name or link; any other company gets an archetype territory instantly (payments, spend, AI platform, data, observability, developer tools, security, HR or general B2B) and, when the server has an `ANTHROPIC_API_KEY`, a Claude-researched one shortly after. The "Selling for …" chip in the top bar opens a card to change seller later. To share a ready-made territory, link to `?seller=anthropic` (any preset id or alias, e.g. `openai`, `cursor`, `stripe`), optionally with `&role=SDR`: it opens straight into that territory, skips the questions, plays the tour the first time only, and doesn't overwrite the visitor's own remembered seller. Target companies are real; people, activity and dollars are always fictional.

The world is meant to feel alive. Rivers run through the valley. The forest floor has grass, ferns, wildflowers, pebbles, boulders and fallen logs.

### Wildlife and northern lights

The sky panel picks who lives in the forest (remembered per browser):

- **Today**: the animals the biome's real forest supports, from a researched ecology profile (below). Rabbits and squirrels in every glade, deer grazing, songbirds perched and flocking, bald eagles soaring, and visitors that take turns crossing the view. The mountain forest (modelled on the Northern Rockies of Idaho and western Montana) has moose, elk, wolves, black bears, an occasional grizzly and a seldom-seen mountain lion, but no bison; the redwood grove (Redwood National and State Parks) has Roosevelt elk and black bears, but no wolves or moose. In September, the month the scene is set, salmon run in both, a bear fishes the salmon pool, the elk rut is on (with sound on, a bull bugles now and then) and a bald eagle nest stands in the tallest crown by the river. The pair tends it from late winter to summer.
- **Cretaceous**: Hell Creek, about 66 million years ago. Triceratops graze in the glades with small dromaeosaurs darting between them, Tyrannosaurus and the titanosaur Alamosaurus cross, and pteranodons wheel overhead.
- **Alien**: glowing hoppers in the glades, jellyfish and octopi drifting through the air between the giants, a stilt-legged strider, and mantas rippling across the sky. Everything glows at night.

On clear nights the **northern lights** may come out: green curtains with violet tops, rippling over the northern sky and lighting the forest faintly green. **Rare** (the default) gives about one night in six, each with its own strength, so a display feels special; **Every clear night** and **Off** are the other choices.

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

**Checking it works.** `GET /api/intel` answers `{"configured": true}` when the key is set (it never shows the key). In the app, the territory panel reads "Live signals for N of 8 accounts via Exa", each account's Intel tab lists the Live signals with their links, and **Connect my tools** (under the gear in the top bar) shows each account's status, signal count and time, with a button to search again.

**Prospecting.** On an account's Organization tab, *Find the real people* runs Exa people search for the seller's buyer personas (`POST /api/prospects`). It keeps public LinkedIn profiles whose headline names the account as the person's current employer (former employees are dropped), and grades each person's seniority and buying role from the title. *Add to map* puts them on the matching limb as a researched prospect, remembered per seller. It returns names, titles, locations and profile links: it does the searching a sales-intelligence tool does, but it is not a contact-data provider (no emails or phone numbers).

**Your revenue tools (Connect).** The web says what an account is doing; your own tools say what you have done with it.
- **Salesforce:** direct, read-only sync over OAuth (PKCE; the session is sealed in an httpOnly cookie). It brings last activity and owner, contacts and open opportunities. It needs a Connected App: set `SALESFORCE_CLIENT_ID` and `SALESFORCE_CLIENT_SECRET` (optionally `SALESFORCE_LOGIN_URL` for a sandbox and `SALESFORCE_REDIRECT_URI`), with callback `https://<your-domain>/api/connect/salesforce/callback` and the `api refresh_token` scopes.
- **Gmail:** sends the letters you approve in **Start my day** from your own account, all together, after the last card. There is no button for it in the app: open `/api/connect/gmail` once in the browser you use and sign in with Google. It asks for permission to send and nothing else (it can't read mail), and the session is sealed in an httpOnly cookie, so nobody else who opens the site can send as you. A letter only goes out when its person is in your own CRM data, on that account, with an email address; the card then says where it is going. The demo has no addresses of its own. A unique name match on the account can supply a real address. Check the address on the card. If it changes after approval, the send is skipped. Only an accepted Gmail response adds a real send to activity. Acceptance does not guarantee delivery. A real email is always asked about, even for a kind of letter you have let the falcon handle. It needs a Google OAuth client with the Gmail API switched on: set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (optionally `GOOGLE_REDIRECT_URI`), with redirect address `https://<your-domain>/api/connect/gmail/callback` and the `gmail.send` scope. While the client is in Google's testing mode, only the test users you list can sign in.
- **Salesforce, HubSpot, Gong or any tool:** import a report as CSV. Files are read in the browser and kept only there. Columns are recognised by their usual export names, and account names are matched to the territory ("JPMorgan Chase & Co." → JPMorganChase).
- Fictional samples to try: `public/samples/`.
- The real last touch sets recency, and so health and the forest. Contacts, open opportunities and recent calls show in the account; calls also join its timeline.
- HubSpot and Gong direct sync aren't built yet: import their exports for now.

Ecology is researched once, not live: `node scripts/research-ecology.mjs` (with `EXA_API_KEY`) asks Exa's `/answer` endpoint, with a JSON schema, which animals live in each biome's real forest, which behaviours happen in which months, and which plants form each layer, and writes `src/data/ecology/profiles.json` with every citation. Answers that looked wrong on review get a recorded follow-up question and correction, with its own sources. `castPlan()` turns a profile into the cast, and the wildlife panel shows the place, what is happening this month, who is absent and the sources.

### Sky, weather and forests

Open the clock and choose a habitat by its icon. Mountain and redwood have a continuous season slider. Drag between the flower, sun, maple leaf and snowflake, tap a symbol or use the arrow keys to visit a season. Foliage, wind and cloud cover blend as you drag. Spring petals give way to summer pollen, falling leaves and winter snow. Reduced motion skips these particles. The slider leaves your sales data and the length of the solar day alone.

The default clock uses local time with a late September solar path. Land forests keep their harvest moon. On the coast, the moon follows an approximate date-based phase, including accelerated days in time-lapse. In mangroves the water rises and falls, and wakes glow after dark. Underwater, look up for shafts of filtered light and drifting plankton. Northern lights are limited to land. See [Habitat notes](docs/habitats.md) for sources, feeding behavior and how to check these scenes.

### Cinematic forest

Use `npm ci`, `npm run build` and `npm run start`. Open the root for onboarding, `/?genesis=full` for the opening, or `/?seller=anthropic&weather=clear&time=17.35&settle` for a stationary golden-hour comparison. The latter is a QA link. Omit `settle` for normal camera movement.

- **Opening** uses a dedicated WebGL worker where supported. The worker passes its sea timestamp to the 3D scene so wave reflections continue through the dissolve, even if loading takes longer than the prologue. The coast then takes over with depth-dependent foam. The prologue keeps moving until the world has rendered several frames. During the remaining opaque portion the world loop rests. After warmup, Genesis skips drawing the hidden ground cover, wild trees and animals until their respective stages. In the distant overview the local shadow map can be reused for about 50 ms while the light and focus hold steady. A regular canvas handles browsers without worker rendering. Tab reaches Skip without ending the film.
- **World data** is sampled by `scripts/bake-world.ts` before a production build. Each compressed file contains height, plant coverage, colour, normals, noise and the warped terrain grid. Grid elevations are delta encoded at 1/32 metre intervals. The terrain and distant canopy sample this grid toward the sun for soft ridge shadows. Its query key comes from the sampled bytes. Development, static previews, older browsers and failed or slow downloads use the same local samplers. Generated files are excluded from git. The eight views of each wild tree species share one orthographic atlas pass.
- **On foot** the walking camera runs after orbit controls and before vegetation, shadows and wildlife. Each ground layer follows the view by 30% of its own width. The flagship clearing has a [resident doe](docs/forest-encounter.md). Enable sound to hear footsteps, water and wingbeats.
- **Decisions** keep the company, business unit and stakeholder together. Use the question mark to review a draft's sources and any seller hypothesis. A delivery can be advanced after approval. Existing mail settings still apply. The tour and the ordinary offline demo use simulated outcomes.
- **Profiling** with `?trace&genesis=full` emits a worker tick immediately after each prologue draw submission. Compare its absolute timestamp with `performance.timeOrigin`. Performance entries named `territory:world-decoded` and `territory:first-scene` mark successful decompression and scene readiness. These measurements do not establish monitor presentation time.

### The opening: genesis

A first visit watches the universe make the territory, as one wordless time-lapse of about a minute, with nothing written over it. It opens on the void and a single point of light, and plays while the forest loads behind it.

**The prologue** (32 seconds; `src/three/genesis/cosmos.ts` for the timing and the camera, `cosmosShader.ts` for what is drawn, `renderer.ts` for how, on a canvas capped at roughly 1.75 million pixels by `src/components/Cosmos.tsx`) is one unbroken shot. There are no separate pictures to cut between: the web, the galaxy, the Sun's disk and the Earth sit inside one another in a single space, and one camera (`cosmosCamera`) flies through it along one smooth curve, from across the cosmic web down to the waves. It is always closing in and always turning a little, and the next thing is in sight before the last has gone. The scales are shortened: the real galaxy is far smaller beside the web, and the Earth beside the solar system, than they are here.

Gas and cloud are volumes the camera passes through, stars and dust are up to 160,000 points in depth, and the light is kept brighter than white until a lens glow and film-like grade at the end. This needs WebGL 2 with floating-point targets; without them the visit starts on the sea instead. Gas is drawn small and softened, and the fall through the clouds is drawn at half size. If frames still run long, the whole picture is drawn smaller, down to 45% of its width, rather than slower (`easedScale`).
- **The Big Bang (13.8 billion years ago).** The point becomes the whole sky: a nearly uniform plasma, white hot, that keeps expanding (every lump in it draws away from every other) and cools through yellow and orange to red. The point is a picture: the Big Bang was space itself expanding everywhere, not an explosion from one place.
- **Light runs free.** After about 380,000 years atoms form and the glowing fog clears. Its afterglow (the cosmic microwave background) reddens and fades out of sight.
- **The first stars and galaxies.** Through the dark ages gas and dark matter gather along the cosmic web. The first stars, hot and blue-white, are thought to have lit within 100–200 million years. Being huge, some died within a few million years as supernovae, scattering the first heavy elements. Small, clumpy galaxies gather at the web's knots soon after: the Webb telescope has confirmed bright galaxies only 280–300 million years after the Big Bang (MoM-z14, JADES-GS-z14-0).
- **The Milky Way.** The camera dives into one galaxy. It starts as a thick, clumpy, gas-rich disk and settles into a spiral as the camera goes in; our galaxy's disk began forming about 13 billion years ago.
- **The Sun and its planets.** On a spiral arm a dark, dusty cloud lies among young blue-white stars and the pink glow of the gas they light. Its core collapses and spins up into a protostar, which fires two jets out of its poles while a disk forms round it (4.57 billion years ago). Dust in the disk sticks into a swarm of planetesimals; the giant planets form first, within a few million years, while the gas is still there; the Sun shines out, and the rocky planets take tens of millions. The gas and dust clear, the sky goes black again, and the camera closes in on the third planet, still glowing.
- **Theia and the Moon.** Theia, about the size of Mars, strikes the molten Earth a glancing blow, about 4.5 billion years ago (70–120 million years after the Sun formed; 2025 work on lunar rocks favours the earlier end). Its iron isotopes suggest Theia formed nearer the Sun than the Earth did, so it comes in from the Sun's side of the picture, past the edge of the frame, already on its way. The debris rings the Earth inside the Roche limit (about 2.9 Earth radii), where tides would tear a moon apart, and the Moon gathers just outside it, close and huge, a little over a quarter of the Earth's width. The Earth is left spinning fast (a day of about five hours) and tipped well over. As the Moon draws away, the day lengthens and the tilt settles to today's 23.4°. The tilt right after the impact is not known (models give large values), and how it came to 23.4° is still being worked out; the giant impact is the leading explanation for the Moon and the young Earth's spin.
- **Crust and oceans.** The magma ocean crusts over into dark rock, steam rains out, and oceans spread (zircon crystals put liquid water on Earth by about 4.4 billion years ago). The early Earth was nearly all ocean, with little dry land.
- **To the sea.** The camera falls through the clouds to the open sea, and goes on falling as the film takes over: both draw the same waves from the same clock.

Dates and the order of events were checked with Exa (a research run covering the whole span, from the Big Bang to the first land plants) against NASA and ESA (the cosmic eras, Planck 2018 parameters), Webb results (Carniani et al., Nature 2024; Naidu et al., 2026), meteorite dating of the solar system (Connelly et al., Science 2012), the Moon's age and origin (Halliday & Canup, Nature Reviews 2022; Hopp et al., Science 2025; Science news, March 2025), the Hadean Earth (Cawood et al., Reviews of Geophysics 2022; Valley et al., Nature 2026), and the plant record (Princeton Guide to Evolution; British Geological Survey).

**The film** then builds the territory on that sea, in about 28 seconds. It opens over the open sea, seen through scraps of low cloud, with the land still on the sea floor. Plates converge beneath the water, their seams glowing through it and boiling it to steam where it is shallow. The collision crumples and thickens the crust; being thick and light, it floats higher, so the ranges along the seams break the surface first, as chains of dark basalt islands with surf at their edges. Then the whole block rises, the sea is left in the basin between the ranges, and it drains away as the land keeps coming up (when plate tectonics began is still debated; zircons hold signs of subduction by about 4 billion years ago, and the modern style was established by about 3 billion, with land rising from island chains to lasting continents between about 3.3 and 2.5 billion years ago). The guide's cave rises with its cliff. Three peaks erupt, and the ash darkens the bare crust into soil. Life comes ashore in the order the fossil record gives it: a green film over the ground first (mosses and their kin, about 470 million years ago), then ferns, then the first forests (about 385 million). Flowers follow (about 130 million), then grass (grasses appeared late in the age of dinosaurs and spread over the last 60 million years or so), while rivers and the lake fill. Last come the account trees: the flagship first, then the rest across the valley, each shooting up and coming into leaf. The camera follows one unbroken path, from high over the sea down into the first glade and out again. Its last leg is the establishing shot: level with the treetops, looking at the flagship from the far side of the sun (or moon) so the giant stands rim-lit against a glowing sky, then craning up and round to the overview, where the app rests. The world is built in daylight and the sky turns to the visitor's own hour as the forest grows. When it ends, the camera crosses the valley to the guide's lookout and the guide says only "Welcome to your territory." Someone coming back gets the seven-second version and is greeted the way Claude or ChatGPT would, by the hour and the day: "Good morning, Sam", "Happy Friday, Sam", "Hello, night owl" (`src/domain/greeting.ts`, read from their own clock), with the one thing waiting for them underneath if there is one. While the falcon is leading (the questions, the tour, your day) the sky is held in slanting sun, mid-morning or mid-afternoon (whichever is nearer the visitor's clock), because leaf colour can't be read at night and midday light is flat; it turns to the visitor's hour as they take over. An hour picked in the sky control is left alone.

A click, an action key, scrolling or **Skip intro** fast-forwards the film. The world must finish loading before the seller can enter. Returning visitors get a seven-second version (the forest and accounts growing in); **Watch the opening again** (under the gear, or in the command bar) reloads the page into the full film (your data and seller stay as they are), and with reduced motion there is no prologue: the finished territory simply clears from white while the greeting reads. Everything runs from one clock through shared shader uniforms (`src/three/genesis`), so nothing extra is built and the end state is exactly the normal scene.

Weather comes from a deterministic forecast in three-hour blocks: clear, fair, cloudy, overcast, rain, thunderstorms with lightning and storm wind, and morning mist. Everyone opening the territory at the same hour shares the same sky.

The clock shows the time and a sun or moon. Tap it to:
- scrub to any hour, or run the day as a two-minute time-lapse;
- pin the weather;
- switch forests: **Mountain forest** (mixed woodland, two rivers that fall off the ranges and meet in a lake, a river that comes and goes under the canopy) or **Redwood grove** (foggy coast redwoods, Douglas fir, deep ferns). The same accounts also grow in **Mangrove** with stilt roots and tidal channels and **Kelp forest** with drifting blades and shoals. Use the clock to change habitats or to choose a season and trigger a short eruption in a land forest.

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

## The guided tour (≈80 seconds)

It starts by itself after the first visit's questions, and **Guided tour**, under the gear in the top bar, plays it again. The falcon leads: it flies to each tree the camera visits, carries the letter, and lets go at the end with the panels back in place. No presenter needed.

| # | Scene | What the falcon and the forest do | What it shows |
| --- | --- | --- | --- |
| 1 | Your accounts | The falcon circles the territory | **Every tree is an account** |
| 2 | Height | It lands on top of the flagship | **Height is potential** (tallest against shortest) |
| 3 | Branches | It moves to the fullest limb, which is picked out | **Branches are parts of the company**; a bare one is untouched |
| 4 | Leaves | It lands on an account that has gone quiet | **Leaves are the relationship** |
| 5 | The letter | It waits on that tree with a follow-up already written. **Waits for your answer** | One decision, with every fact in the letter underlined and sourced |
| 6 | Delivered | On a yes it flies the letter to the branch where that person works; the leaves come back and health counts up. On a no, nothing is sent | Nothing goes out unless you say so |
| 7 | Fruit | Everyone on a deal has been met: the fruit ripens | **Fruit is a deal** |
| 8 | Trust | Up at its lookout on the cliff, it asks whether to handle follow-ups like that one. **Waits for your answer** | Autonomy is given, one kind of task at a time |
| 9 | Receipts | Each account written to answers with a pulse of growth | Everything done alone is listed |
| 10 | Your day | Back to your own territory, with the accounts that need you lit | Where to start |

**Controls.** Play or pause (**Space**), previous and next scene (**← / →**), a timeline with one segment per scene, and an X (**Esc**) to leave. The controls fade while nobody is using them. Dragging the forest pauses the tour so you can look around; in the last scene it simply hands over. Jumping to any scene replays the story from a clean territory, so it reads the same however it is scrubbed.

**Guarantees.** The tour plays on the territory's starting data. Whatever you had changed is set aside when it starts and put back when it ends, however it ends, undo history included. With reduced motion the camera cuts between framings instead of travelling, the falcon appears in place instead of flying, and captions fade without sliding. On a phone the captions and controls sit at the foot of the screen and the subject is framed above them.

The scenes are data (`src/components/demo/script.ts`): a caption, a camera move named by its subject (`src/three/movieShots.ts` turns it into a pose, swinging round if another tree would be in the way), where the falcon flies, and at most one timed cue that changes the territory. `src/domain/tour.ts` picks the quiet account, the ripening deal and the follow-ups for any seller. With `ANTHROPIC_API_KEY` set, Claude writes the letter (`POST /api/followup`); without it, or if it is slow, the built-in letter is used. The tour never sends an email.

## The messenger's own day

Each kind of wildlife has its own messenger, and all three do the same job: a white gyrfalcon among the modern animals, a Quetzalcoatlus in the Cretaceous and a glowing, jellyfish-like medusa in the alien world (`src/three/falcon/`). It has one size everywhere, true to the other animals, so at a distance it is small, as it should be. It never comes to the camera: nothing is conjured for it to stand on in mid-air. To talk, you are taken to it, to its **lookout** on the cliff (`lair.ts`): the falcon stands on the real rock ledge beside the cave; the Quetzalcoatlus and the medusa wait at the cave's mouth, and the camera glides backwards into the cave so its arch frames them against the valley. The camera is in first and the guide flies in after, so it never crosses the lens. Greetings, the trust question, and Start my day's letters and receipts all happen there. After you approve a letter you watch it drop off the lip and away down into the forest, and the camera follows it to the tree.

When nobody needs a letter carried it gets on with its life (`life.ts` is the schedule, `Routine.tsx` runs it), on the valley's own clock and with enough chance that no two visits match. The falcon hunts in the morning and late afternoon, diving for fish and rabbits, and rests on branches between. The Quetzalcoatlus, far too big for a tree, lives in a cave on the cliff above the falls: it goes out fishing and hunting in the morning, comes home for a nap of a couple of hours, goes out again until dusk and sleeps there. The medusa drifts by day and is abroad at night. Open an account with a letter waiting and it comes to that tree. A bird only ever stands on real wood, a branch thick and level enough to grip (`perches.ts`), so it is sometimes half hidden by leaves. With reduced motion it only sits.

## Start my day

**Start my day** (the small **Actions** pill above the account dock, sized like the time pill at the top; also in the command bar) brings the falcon back with up to six decisions, one at a time: a follow-up, a meeting to ask for, an introduction, or something new at an account. Each comes with the letter written. The heart (or swipe right, or the right arrow) says yes; the X (or swipe left, or the left arrow) leaves it for another day; the question mark says why this one. Click anywhere in the letter to change the words. The next card comes up at once, and after the last one the falcon takes every approved letter in a single flight, tree to tree, and each tree answers through the store's ordinary actions as its letter lands.

- **Something new most mornings.** Live news comes first when Exa is connected. Otherwise, on about three mornings in four, a quiet part of one account stirs. Which one is drawn from the date, so it is the same all day and can't be guessed the night before (`src/domain/day.ts`).
- **Trust grows one kind at a time.** After three yeses to the same kind of letter, the falcon offers to handle that kind. From then on it does, and opens the day with a list of what it did and **Ask me first next time** (`src/store/useTrustStore.ts`, remembered on the device).

**Requesting a meeting** records outreach. Booking an executive meeting in the demo sets a sample date six local calendar days ahead and offers a stakeholder review. It creates no calendar event. Open a deal in active pipeline and choose **Mark won** to see it leave the pipeline and animate the quota meter. **Reopen** in the account overview reverses the win. Neither action writes to a CRM.

### How it learns

Territory improves its own suggestions in two loops (`src/domain/learning.ts`). Open **What I’ve learned** in the gear, or **Review the week** when that pill appears beside **Actions** (on Fridays, or when there is a change to consider).

1. **What works for this seller.** Each letter is remembered with the answer it got. You say who wrote back; silence never counts as a no by itself. When one kind of letter, wording or wait clearly gets more answers, and the pattern found in older results holds in the newest ones, it proposes one change. It also notices habits: letters you keep shortening, a greeting or sign-off you keep typing, a kind you keep skipping. Nothing changes until you press **Try it**.
2. **What works for itself.** Each change is checked against the results that follow. One that didn’t help is offered back. A miss makes it ask for stronger evidence next time (up to 99.95% sure) and promise less; a hit lets it speak up sooner, never below 95%. All of this is worked out from the log, so taking something back also takes back what was learned from it.

It can choose between three follow-up wordings, change how long to wait and how many of each kind to suggest, and write shorter letters in your own greeting and sign-off (`src/domain/rules.ts`). It can’t send anything, write new wordings or change its own code. **Copy notes for a developer** gives the counts, without names, to start that work from.

**Practice run**, in the same panel, plays a made-up year through the real code. `npm run evaluate` does it for many years with the answers known in advance. In 300 simulated years of each, letters answered per 100 went from 22.8 to 27.1 when some letters really did work better (26.9 with the first loop alone). When nothing mattered, it was fooled into a change in 18% of years. These are simulations, not sales results. With eight accounts, expect about three follow-ups a week, so a pattern in the wording takes months to show; habits take about eight letters.

The log is kept in this browser, apart for each seller and roster: up to 1,000 suggestions with roster IDs, dates and results, never the words of a letter. A shared `?seller=` link keeps it for the visit only, and the guided tour adds nothing to it.

### What survives a reload

The regular workspace saves up to 2,000 demo actions per seller and account roster in this browser. **Activity** shows the storage status. Changes to built-in stakeholders, touches, follow-ups, reactivations, simulated absences, wins and reversals rebuild the view on reload. Free text, email bodies, the undo stack and edits to people added through web search stay out of this journal. Imported records, tracked people and settings have their own browser storage.

A valid `?seller=vercel&settle=1` link opens a temporary sample. It skips the saved seller, activity, tracked people, CRM imports, research cache and email connection. The guided tour sets activity aside. **Reset the demo data** clears the active roster’s saved actions after confirmation when saving is available. A conflicting tab, full journal, invalid saved history or failed write leaves earlier data intact and warns that new work is temporary. Browser data can be cleared or lost. There is no account login, cloud backup or multi-user sync. See the [workplace pilot guide](docs/workplace-pilot.md) before using company data.

Outside the demo, every account panel has **Simulate sales activity** (discovery call, executive meeting, multithread, skip 60 days) and a one-click **recommended next action**. Dormant business units can be reactivated with **Simulate trigger**.

---

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # Vitest: health, pipeline, store actions, guided tour replay and restore, the day's decisions, trust, tree generation
npm run typecheck
npm run build && npm start
```

The sample works without a login, database or API keys. There are a few optional external calls, and the app never waits on any of them. `POST /api/territory` researches an unknown seller's ICP with Claude (`claude-opus-5-5`) when `ANTHROPIC_API_KEY` is set, and `POST /api/followup` writes the tour's letter with the same key. `POST /api/intel` and `POST /api/prospects` fetch live account signals and people from Exa when `EXA_API_KEY` is set. The Salesforce routes work once a Connected App is configured, and the Gmail ones (`/api/connect/gmail`, `/api/mail`) once a Google OAuth client is. Without their keys, these routes answer 501. The static preview build (`PREVIEW_EXPORT=1`) leaves the routes out.

QA URL flags (development):

| Flag | Effect |
| --- | --- |
| `?seller=anthropic` | Open straight into a seller preset and skip the questions; the tour plays on the first visit, unless `?settle` is set (`&role=AE\|SDR\|AM` optional; not saved) |
| `?zoom` | Start on the zoom into a deal, once the forest is ready |
| `?settle=1` | Snap eased visuals and camera moves to their targets (for screenshots in software-rendered browsers) |
| `?lite` | Touch-device budget on desktop: less ground cover and forest, no alpha-to-coverage |
| `?perf` | Turns on the frame-pacing overlay (also a switch at the bottom of the sky panel, or the **`** key): fps, 1% low, dropped frames, 95th percentile frame duration, stalls over 50 ms, CPU and GPU time per frame, draw calls, and a "Copy report" button |
| `?off=terrain,stream,cover,rocks,forest,accounts,wildlife,weather,fx,glass` | Drop layers to isolate rendering or performance issues (`glass` falls back to the CSS glass) |
| `?time=6.5` / `?time=lapse` | Start at a given hour, or in time-lapse |
| `?weather=storm` | Pin the weather (`clear`, `fair`, `cloudy`, `overcast`, `rain`, `storm`, `mist`) |
| `?biome=redwood` | Start in mountain, redwood, mangrove or kelp |
| `?season=autumn` | Choose spring, summer, autumn or winter in a land forest |
| `?fauna=cretaceous` | Start with a given wildlife cast (`modern`, `cretaceous`, `alien`) |
| `?genesis=full` | Which opening plays: `full` (the first-visit film), `short` (the returning-visitor version) or `off`. Without it, a first visit gets `full` and later visits `short` |
| `?genesisAt=12.5` | Hold the film at that second (with `?genesis=full`), for screenshots in slow browsers; leaves out the prologue |
| `?cosmosAt=13` | Hold the prologue (Big Bang to the young Earth, 0–32) at that second, for screenshots |
| `?cosmos=off` | Leave out the prologue: a first visit starts on the sea with the plates arriving |
| `?abundance=1` | How much wildlife, `0` (none) to `1` (abundant); `0.5` is the cast as designed. Also the slider under the chosen wildlife icon |
| `?aurora=always` | Northern lights mode (`rare`, `always`, `off`) |
| `?glass=frosted` / `?glass=clear` | Heavier frosted glass instead of the default clear glass; remembered on the device until switched back |
| `?visit` | The first visiting animal crosses the view almost at once |
| `?noscans` | Skip the photo-scanned surfaces and models and paint simpler ones, as happens when they can't be loaded |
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
                and selectors that build live account views; small stores for the tour, the zoom, the day,
                trust, what has been learned and where the falcon is
  three/
    flora/      Procedural tree and conifer generators, mesh builders, leaf atlas, wind/health shaders, fruit
    sky/        Sun and moon on the local clock, weather forecast, sky dome, rain, lightning, fireflies
    biomes/     Forest types as data: species and where they grow, floor cover, haze, account habit
    world/      GPU world maps, terrain, stream, ground cover, rocks and logs, wild forest
                (instanced trees + impostors), sky, light, post-processing
    wildlife/   Procedural creatures: rabbits, squirrels, a wolf, perched birds, flocks
    falcon/     The messengers (falcon, Quetzalcoatlus, medusa): models, poses, flight, perches, the cave, and their day
    layout.ts   The map: account sites, terrain and mountain noise, rivers, lake and falls, ground cover
    Forest.tsx  Account state → visual targets (one-way), tree and limb labels
    zoomPath.ts The unbroken zoom's camera path, from the territory to a deal's fruit
    CameraDirector.tsx  Intro, state-driven shots, free travel, terrain collision, idle drift
  components/   Territory panel, account intelligence panel, top bar, account rail, territory map,
                legend, guided tour (demo/), the zoom (zoom/), the falcon's questions and letters (guide/), liquid glass (glass/)
```

Business logic never touches Three.js. The scene reads account views from selectors and eases toward them, so the same model drives the panels and the trees.

### Rendering notes

- **Scanned surfaces.** Shapes are generated; the surfaces on them are CC0 photo-scans (`three/scans.ts`, prepared by `scripts/build-scans.py` and `build-props.mjs`): four barks, five leaf and grass sheets, seven kinds of ground, and boulders, a stump and a fallen trunk. They load once beside the baked world, before the scene mounts, so nothing swaps in view. Each is used relative to its own average colour, so a species, a season or an account's health still sets the tint. If they fail to load within 12 seconds the app paints simpler surfaces for itself; `?noscans` shows that version.
- **Procedural broadleaf trees.** A recursive generator grows a continuous trunk and leader, then scaffold limbs (one per business unit), then secondary and tertiary branches, ending in leaf-cluster cards. Each child branch leaves its parent along the parent's tangent, so the wood reads as one grown piece. Generation is deterministic per account seed. Fruit hangs on stems from real outer-crown branch tips.
- **Wild forest.** Each biome brings its own species, in its own green, and the green drifts from stand to stand. The mountain forest has nine: maple, columnar poplar, broad oak at clearing edges, birch groves with pale bark, weeping willows along the river (a `droop` parameter hangs the finest shoots as whips), and spruce, fir and pine up the slopes. Instanced detailed trees near the camera crossfade, through a dither, into 8-view impostors captured at load. Impostors store bare colour and surface direction, not light, so each mass of leaves is relit every frame on its own sunny side at any hour, and they take soft analytic shadows from the eight account giants, so a low sun rakes across the whole canopy. That keeps tens of thousands of trees on screen.
- **Water.** Three rivers, all in `layout.ts`. The main river leaves a hanging valley in the north over a 150 m falls. The east river comes off a high shelf on the north-east range over the great falls (about 280 m, twice the width), cascades again lower down, and the two meet in a lake mid-valley. A small creek steps down the western range in a staircase of falls and plunge pools. Below the lake the river widens, leaves through a gap in the southern range and runs on toward the coast. Water levels only ever fall downstream; any run steeper than it is long becomes a waterfall, with falling streaks, foam in the pool below, wet rock and mist scaled to its height and width. The mist glows toward a low sun and shows a rainbow at 42° when the sun is behind you. Water is clear in the shallows and darkens with real depth over a pebble bed. Its reflections come from walking the mirrored ray over the height and canopy maps, so banks and treeline stand upside-down in it without rendering the forest twice. In the open reaches the river widens and the canopy pulls back; elsewhere crowns close over it.
- **Sky.** A low-precision solar and lunar model places the sun and moon from the local time (the season is pinned to late September, `celestial.SEASON_DAY`). A keyframed palette by sun elevation drives sky, hemisphere and key light, and weather greys and dims it. The direct light has its own, paler colour ramp than the sky's glow: lighting is linear, where a sunset orange is nearly pure red and green leaves reflect none of it. One shadow-casting light hands over from sun to moon. Unlit shaders (water, mist, rain) read a shared `uShade` so they darken with the scene; impostors read it split into sky fill and direct light. On a clear day the sun is several times stronger than the sky's fill, so crowns have a bright side and a shaded one; cloud closes the gap. Sunlight also comes through leaves, yellow-green at midday and gold as the sun drops (`updateSunlitLeaf`). Account trees take under half of that shift, so their colour still reads as health.
- **Air.** There is no scene fog. One screen pass over the finished frame and its depth (`world/AerialEffect.tsx`) fades distant ground toward the colour the sky has in that direction (the same GLSL the dome uses), pools a thin mist on the valley floor at dawn, lays drifting cloud shadows over the valley, and at night lifts and cools the frame the way the eye does by moonlight.
- **World.** The terrain is a warped grid out to 5 km, coloured in-shader by meadow, forest floor, bank, rock and snow. Near the camera the valley floor is layered from the ground scans (litter, moss in damp hollows, turf in the open, river stone and silt on the banks), joined by height so leaves lie between stones, with each scan read at shifting offsets so it never shows a grid. Its fractal noise is baked once into a tiling, mip-mapped texture (`world/noiseTexture.ts`); summing it per pixel was most of the frame on a high-density display. Ridged-noise mountains are forested up to the treeline. Each river is a spline-carved channel with a flowing Fresnel water surface; the lake is a basin with a wandering shore. Ground cover (about 150k grass blades, plus ferns, flowers and pebbles) is placed entirely on the GPU from height and cover maps, in a field that wraps toroidally around the camera.
- **Canopy map.** `world/canopyMap.ts` paints every trunk, boulder and crown into one top-down texture when a forest is planted. The ground, plants and water read it for contact shadows, for the dim green light under a closed canopy (including past the edge of the shadow map), and for the treeline in reflections.
- **Liquid glass UI.** In Chromium, panels and the hover lens refract the scene through SVG displacement filters (a rounded-rect bevel plus lens magnification), with a cursor-following glare. A spring lens glides between options. Safari, iOS and Firefox get a layered frosted material in pure CSS: a deep saturated blur, a body lit from above, a soft corner caustic, fine grain against banding, and a gradient specular rim (with solid fallbacks for no backdrop-filter and for reduced transparency). The default glass is clear, with no shading of the scene behind it. The words carry their own contrast instead: quiet text is brighter on glass, with a close dark edge and a soft shade behind each line. Over bright sky and morning mist some small labels still fall below 4.5:1; `?glass=frosted` and the system's reduced-transparency setting give a more solid panel. Because it is see-through, two pieces never share a spot: a panel that opens (`data-over`) has whatever it covers (`data-under`) step aside. The sky pill finds its own place between the wordmark and the buttons (`components/skyPlace.ts`).
- **Foliage shader** (MeshStandardMaterial + `onBeforeCompile`): crown-volume normals for soft, volumetric shading; baked crown occlusion; sun translucency; wind sway and leaf flutter; and health-driven thinning and colour per card. Per-limb uniforms handle dormant, spring and focus states. A matching depth material keeps shadows consistent with wind and thinning.
- **Alpha-to-coverage** on the account trees, with the alpha ramp sharpened to one pixel around the cut (three's stock ramp halves coverage next to every gap, which turned distant crowns into a shimmering stipple). The wild forest uses a plain alpha cut so its dithered LOD hand-off lines up.
- **Lighting:** the sun (or moon) with 4K soft shadows (PCF over a 12-tap rotated Vogel disk, 8 on phones; the penumbra is set in metres and widens under cloud and a low sun; bark and leaf shadow depth sway with the wind and thin with health), hemisphere fill, HDRI image-based light scaled by daylight, and a procedural sky with two cloud layers.
- **Sunbeams and mist.** Each ray that goes under the trees is walked in 20 steps (10 on touch and on machines that are struggling), asking the sun's own shadow map whether each point is lit. That is what cuts the beams at trunks and crowns. The walk is a pass of its own at half size (`world/airPass.ts`), laid over the frame by depth so mist keeps to the edges of what it hangs behind; at full size it was the most expensive single effect. `world/airLight.ts` sets the strength: a low sun in a clear sky gives beams, dawn and rain fill the hollows with mist, noon has little of either. Under water the ripples send down shafts instead.
- **Close-ups.** `world/Lens.tsx` blurs what is behind a deal's fruit when the camera is near one. It is its own pass, switched off the rest of the time and on machines that are struggling. `three/focus.ts` holds what is in focus.
- **Post-processing:** the lens and the air pass, soft bloom, AgX tone mapping, a contrast curve with a toe (`world/GradeEffect.tsx`, so shade darkens without clipping to black) and vignette; 4x MSAA on desktop, FXAA on touch. No screen-space AO: it cost a third of the frame and mostly added murk over foliage.
- **Performance:** the shadow frustum follows the camera target, and distant trees are impostors. Resolution follows a pixel budget (about 3.3M pixels on desktop, 1.15M on touch) rather than a fixed device-pixel ratio; an adaptive governor scales that budget down, then halves ground cover, if frame rate drops. The level that held is remembered on the device for each forest and window size (`src/three/perf/remembered.ts`), so the next visit starts there; after a steady visit it tries one step sharper, and waits two weeks before trying again if that didn’t hold. Touch devices get a lighter budget. Measured numbers are in `HANDOFF.md`.

## Assets

Trees, terrain, water, flowers, wildlife, sky and fruit are generated at runtime. The bark, leaves, grass, ground, boulders and deadwood on them are CC0 photo-scans from Poly Haven and ambientCG (5.9 MB), and so is the fill-light HDRI. See [`public/assets/CREDITS.md`](public/assets/CREDITS.md).

Sound is off by default. The speaker button in the top bar turns it on and the device remembers the choice: a wind bed, rain in wet weather, birdsong by day and an owl at night (both follow the wildlife slider), soft taps on controls and a chime when an account grows, sets fruit or sends a signal. It is all synthesised with Web Audio in `src/audio/sound.ts`, so there are no audio files.

Headlines are set in Geist Serif, and everything else in Geist Sans and Geist Mono (all SIL Open Font License, from the [`geist`](https://github.com/vercel/geist-font) package). The falcon's letters are set in [Newsreader](https://fonts.google.com/specimen/Newsreader) (SIL Open Font License, in `src/app/fonts`).

Company logos in `public/logos` (the onboarding picker and the account rail) are trademarks of their owners, shown only to identify each company. They are the companies' own site icons, a few marks from [Simple Icons](https://simpleicons.org) (CC0) on a white tile (Databricks' is white on its brand red), and plain initials where neither was clean enough. `src/data/logos.ts` maps names to files; unknown companies get initials. The picker's cubes carry their logos inside the code (`src/data/cubeLogos.ts`), so a failed download can't leave one blank; after changing one of those files, run `node scripts/inline-cube-logos.mjs`.

## Product vision

Salesforce or HubSpot would become the system of record, Gong would supply conversation momentum, and a research agent would supply public-world signals. Territory stays the spatial reasoning layer: tree state, health and next best action. The strategy engine is a narrow interface (`src/domain/strategy.ts`), so an LLM-backed engine can replace the deterministic one without touching the UI or the scene.


## Local review

Use fictional records. Open Starbucks in the Vercel sample, then **Morning brief → Evidence & next steps → Load example**. Exclude the Slack commitment to see the calendar suggestion. Restore it and rate the suggestion. The latest rating reports subsequent activity for this account over seven days. Reopening a deal removes its credit. A rating does not establish causation. Public evidence comes through the optional Exa integration. The four example sources simulate read-only records. Import takes an array matching `packet` in `src/domain/brief.ts` and replaces this account’s brief. Personal visits save it in browser storage. A sample link keeps it in memory.

For an optional two-browser rehearsal on one Mac, build with `NEXT_PUBLIC_TERRITORY_PILOT=1 npm run build` and start with `TERRITORY_PILOT_DIR="$(mktemp -d)" npm run start -- -H 127.0.0.1 -p 3497`. In **Team handoff**, create an SDR workspace and issue an AE code. Enter it in the same seller and account in an independent browser session on the same origin. Keep both panels open for updates. The code grants access to a single handoff. Revoking it removes the AE’s access on the next server check. Each room retains up to 30 revisions, expires after seven days and is removed on access after expiry or explicit deletion. Closing the tab can discard the owner code. Run on loopback in one process with fictional data only. This pilot lacks identity verification, tenant administration and managed backups. See [the workplace pilot](docs/workplace-pilot.md).

### Repeatable checks

- `npm run evaluate` checks sales history, access, milestones and evidence against synthetic examples, then runs the learning loops through practice years with known answers (`YEARS=300` for steadier numbers). Set `BRIEF_REPORT` to an output filename to save decisions, evidence identifiers, uncertainty and latency. No live provider calls are needed.
- `npm run review -- 3497 ../review` captures local scenes and writes an HTML gallery and JSON metrics. Supply a final port to compare against an older valley. Use an isolated production server without credentials. Playwright Core drives an installed Chrome and blocks browser requests outside the preview. It is a development dependency. Missing Chrome affects the review command only. The check flags rendering errors, missing frames, page overflow and a p95 frame interval above 50 ms. It also switches habitats in one session, checks the slider and flags large horizon seams, unusual bright spots above kelp and apparently static coastal views. Set `REVIEW_P95_MS` for another budget. Inspect the gallery and run the opening separately before accepting animation changes.
