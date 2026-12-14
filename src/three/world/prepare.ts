import { installRelief, segments, unpackRelief } from "./relief";
import { installMaps } from "./worldMaps";
import { installRock, ROCK_SIZE } from "./rockTexture";
import { installNoise } from "./noiseTexture";

export function unpack(data: ArrayBuffer, size: number) {
  const n = size * size;
  const rock = ROCK_SIZE * ROCK_SIZE * 4;
  const noise = 1024 * 1024;
  const offset = 6 * n + 2 * rock + noise;
  const seg = segments(size === 384);
  // Previous builds served the same maps without the optional mesh elevations.
  if (data.byteLength !== offset && data.byteLength !== offset + 2 * (seg + 1) ** 2) throw new Error("Incomplete world data");
  return {
    relief: data.byteLength === offset ? null : unpackRelief(new Uint16Array(data, offset)),
    maps: { size, heights: new Uint16Array(data, 0, n), cover: new Uint8Array(data, 2 * n, 4 * n) },
    rock: { color: new Uint8Array(data, 6 * n, rock), normal: new Uint8Array(data, 6 * n + rock, rock) },
    noise: new Uint8Array(data, 6 * n + 2 * rock, noise),
  };
}

/** Only deterministic world data travels in this file. The palette, weather,
 * wildlife, guides and the seller's trees stay live. */
export async function prepareWorld() {
  const version = process.env.NEXT_PUBLIC_WORLD;
  if (!version || typeof DecompressionStream === "undefined" || process.env.NEXT_PUBLIC_TERRITORY_STATIC) return;
  const size = matchMedia("(pointer: coarse)").matches || new URLSearchParams(location.search).has("lite") ? 384 : 640;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2800);
  try {
    const response = await fetch(`/baked/${size}.bin?v=${version}`, { signal: controller.signal });
    if (!response.ok || !response.body) return;
    const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
    const data = unpack(await new Response(stream).arrayBuffer(), size);
    if (data.relief) installRelief(segments(size === 384), data.relief);
    installMaps(data.maps);
    installRock(data.rock);
    installNoise(data.noise, 1024);
    performance.mark("territory:world-decoded");
  } catch {
    // Missing or slow file, blocked streams, or invalid gzip: the ordinary
    // lazy getters sample the same landscape using local JS.
  } finally {
    clearTimeout(timeout);
  }
}
