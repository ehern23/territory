import { mkdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { sampleMaps } from "../src/three/world/worldMaps";
import { sampleRock } from "../src/three/world/rockTexture";
import { sampleNoise } from "../src/three/world/noiseTexture";

const folder = "public/baked";
mkdirSync(folder, { recursive: true });
const digest = createHash("sha256");
const rock = sampleRock();
const noise = sampleNoise(1024);
for (const lite of [true, false]) {
  const { heights, cover, size } = sampleMaps(lite);
  const bytes = Buffer.concat([new Uint8Array(heights.buffer), cover, rock.color, rock.normal, noise]);
  digest.update(bytes);
  const packed = gzipSync(bytes);
  writeFileSync(`${folder}/${size}.bin`, packed);
  console.log(`World ${size} · ${packed.length} bytes`);
}
writeFileSync(`${folder}/version.txt`, digest.digest("hex").slice(0, 16));
