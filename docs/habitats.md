# Field notes for the four habitats

## What to try

Use the clock to switch habitats. In mountain or redwood, drag slowly from autumn toward winter. Check the cloud cover, canopy and drifting leaves as snow starts to fall. Switch to mangrove and back. The slider should keep its position, even between seasons. The wildlife calendar uses the nearest season.

In mangrove, try 6 AM, 5:21 PM and 11 PM. Walk near the first account to see fish between the prop roots, watch their escape jumps and look up for macaques. Use time-lapse to see water rise against the bark. The guide perches on driftwood. In kelp, look up through the blades at sunset and check for shafts of light without a solar disc. The guide floats among the kelp. A first visit shows the guide before company selection. A settled sample skips that introduction.

## What runs locally

Each feeding site has six food patches. Foragers consume a patch, move on and scatter during a chase. A hunter selects a nearby target, follows it and rests after a catch. Caught animals leave the site and replacements arrive later. The modern land scenes use small mammals and raptors. Coastal sites use small fish and sharks, with crocodiles and diving birds in mangroves. Fish landings and catches disturb the water. Rays, offshore shoals and climbing monkeys have their own motion and do not participate in every feeding interaction.

A site limits neighbor checks to its own group. This keeps simulation cost predictable as the camera moves. The tradeoff is that adjacent groups can pass through each other. These are short, repeatable encounters. Population changes last for the scene and never update an account, prospect or quota. The wildlife abundance setting controls the cast.

## References and limits

The habitats combine elements from different regions. They illustrate relationships and motion. They do not model a surveyed site or predict local tides. The references below were reviewed during development. No live search runs in the render loop.

- The [Florida Museum guide to mangrove life](https://www.floridamuseum.ufl.edu/southflorida/habitats/mangroves/mangrove-life/) informed the use of shallow root shelter, fish and wading or fishing birds. The macaques are a separate tropical reference.
- The [Monterey Bay Aquarium kelp forest](https://www.montereybayaquarium.org/cams-videos/live-cams/kelp-forest-cam) informed the mix of schooling fish, larger predators and rays in the water column.
- The [National Park Service account of spotted owl feeding](https://www.nps.gov/muwo/learn/nature/life-of-spotted-owls.htm) informed the small mammal and raptor relationship. The shared bird model is an eagle.
- [NOAA on spring and neap tides](https://oceanservice.noaa.gov/facts/springtide.html) informed the two overlapping waves in `reconcileTide`. The range increases around new and full moons. The phase estimate uses the app clock. Heights, speeds and encounter intervals are artistic choices.

## Regression checks

Run `npm test` for deterministic feeding, model geometry, seasons, guide locations and tide ranges. The [local Chrome review](../README.md#local-review) exercises the habitat menu, samples a pair of coastal frames with the interface hidden and writes a gallery with timing and error data. A moving fish can affect the motion score, and a bright reflection can affect the light score. Check the pictures before interpreting a warning. The review reports problems and does not modify the app.
