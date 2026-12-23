# Assets and attribution

Shapes and movement in Territory are generated at runtime; the surfaces they wear are photographs.

| Element | Source |
| --- | --- |
| Account trees and wild forest | Procedural shape (`src/three/flora/generateTree.ts`, `generateConifer.ts`), scanned bark and leaves |
| Terrain, mountains, streams, kelp, mangrove roots | Procedural geometry and shaders (`layout.ts`, `world/`, `biomes/`), scanned ground, cliff, sand and mud |
| Boulders, stumps, fallen trunks | Photo-scanned models, simplified |
| Wildflowers, wildlife, sky, clouds, fruit | Procedural |

If the scans can't be loaded the app paints its own simpler surfaces instead (`?noscans` shows this).

Everything below is **CC0 1.0 Universal** (public domain dedication). Credit is not required; it is recorded here for provenance. Runtime code never hotlinks third-party hosts.

| Use | Source and ID | Files |
| --- | --- | --- |
| Bark: broadleaf, redwood, pine, pale | Poly Haven [`bark_willow_02`](https://polyhaven.com/a/bark_willow_02), [`metasequoia_bark`](https://polyhaven.com/a/metasequoia_bark), [`pine_bark`](https://polyhaven.com/a/pine_bark), [`japanese_sycamore`](https://polyhaven.com/a/japanese_sycamore) | `scans/bark-*.webp` |
| Ground: litter, moss, turf, river stone, cliff, sand, mud | Poly Haven [`forest_leaves_03`](https://polyhaven.com/a/forest_leaves_03), [`brown_mud_leaves_01`](https://polyhaven.com/a/brown_mud_leaves_01), [`forrest_ground_01`](https://polyhaven.com/a/forrest_ground_01), [`ganges_river_pebbles`](https://polyhaven.com/a/ganges_river_pebbles), [`marble_cliff_05`](https://polyhaven.com/a/marble_cliff_05), [`coast_sand_01`](https://polyhaven.com/a/coast_sand_01), [`mud_forest`](https://polyhaven.com/a/mud_forest) | `scans/ground-*.webp` |
| Broadleaf canopy | ambientCG [LeafSet014](https://ambientcg.com/view?id=LeafSet014), [LeafSet016](https://ambientcg.com/view?id=LeafSet016), [LeafSet024](https://ambientcg.com/view?id=LeafSet024) | `scans/leaf-broad*.webp` |
| Mangrove, willow and shrub leaves | ambientCG [LeafSet022](https://ambientcg.com/view?id=LeafSet022) | `scans/leaf-laurel*.webp` |
| Conifer needles | ambientCG [LeafSet019](https://ambientcg.com/view?id=LeafSet019) | `scans/leaf-needle*.webp` |
| Fronds | ambientCG [Leaf003](https://ambientcg.com/view?id=Leaf003) | `scans/leaf-fern*.webp` |
| Grass | Poly Haven [`grass_bermuda_01`](https://polyhaven.com/a/grass_bermuda_01) | `scans/leaf-grass*.webp` |
| Boulders, stump, fallen trunk | Poly Haven [`rock_moss_set_01`](https://polyhaven.com/a/rock_moss_set_01), [`tree_stump_01`](https://polyhaven.com/a/tree_stump_01), [`dead_tree_trunk_02`](https://polyhaven.com/a/dead_tree_trunk_02) | `scans/props.glb` |
| Image-based fill light only (never the visible sky) | Poly Haven [`noon_grass`](https://polyhaven.com/a/noon_grass) | `hdri/noon_grass_1k.hdr` |

Typeface: [Geist and Geist Mono](https://vercel.com/font) (SIL Open Font License 1.1), served locally via the `geist` package.

Rebuild with `python3 scripts/build-scans.py` (surfaces and leaves), `node scripts/build-props.mjs` (models) and `node scripts/fetch-polyhaven.mjs` (the HDRI). The results are committed, so a normal build needs none of them.
