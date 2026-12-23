/**
 * Download the CC0 Poly Haven HDRI behind the image-based fill light.
 * Run: node scripts/fetch-polyhaven.mjs
 *
 * Scanned surfaces and models have their own scripts: build-scans.py and
 * build-props.mjs.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const UA = "Territory/2.0 (CC0 asset fetch; https://github.com/ehern23/territory)";
const ROOT = fileURLToPath(new URL("../public/assets/", import.meta.url));

async function api(id) {
  const r = await fetch(`https://api.polyhaven.com/files/${id}`, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`${id} ${r.status}`);
  return r.json();
}

async function save(url, dest) {
  await mkdir(dirname(dest), { recursive: true });
  const r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  await writeFile(dest, buf);
  console.log("wrote", dest.replace(ROOT, "public/assets/"), `${(buf.length / 1e6).toFixed(2)}MB`);
}

const hdri = await api("noon_grass");
await save(hdri.hdri["1k"].hdr.url, join(ROOT, "hdri/noon_grass_1k.hdr"));

console.log("assets done");
