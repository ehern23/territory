/**
 * Pack scanned CC0 props (Poly Haven) into public/assets/scans/props.glb:
 * six mossy boulders, a stump and a fallen trunk, simplified to a game-sized
 * triangle count with their textures as WebP and geometry meshopt-packed.
 *
 *   npm i --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
 *   node scripts/build-props.mjs [cache-dir]
 */
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";

const require = createRequire(process.env.GLTF_TOOLS ? join(process.env.GLTF_TOOLS, "x.js") : import.meta.url);
const { NodeIO } = require("@gltf-transform/core");
const { ALL_EXTENSIONS } = require("@gltf-transform/extensions");
const { meshopt, mergeDocuments, prune, simplify, textureCompress, unpartition, weld } = require("@gltf-transform/functions");
const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = require("meshoptimizer");
const sharp = require("sharp");

const ROOT = resolve(import.meta.dirname, "..");
const CACHE = resolve(process.argv[2] ?? join(ROOT, ".scan-cache"), "models");
const PROPS = [
  { id: "rock_moss_set_01", triangles: 700, size: 1024 },
  { id: "tree_stump_01", triangles: 1500, size: 512 },
  { id: "dead_tree_trunk_02", triangles: 1400, size: 512 },
];
const get = async (url) => {
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (territory asset build)" } });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
};

async function download(id) {
  const dir = join(CACHE, id);
  const main = join(dir, `${id}.gltf`);
  if (existsSync(main)) return main;
  const { url, include } = JSON.parse(await get(`https://api.polyhaven.com/files/${id}`)).gltf["1k"].gltf;
  for (const [name, file] of Object.entries(include)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), await get(file.url));
  }
  writeFileSync(main, await get(url));
  return main;
}

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
let out = null;
for (const { id, triangles, size } of PROPS) {
  const doc = await io.read(await download(id));
  const meshes = doc.getRoot().listMeshes();
  const count = meshes.reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + p.getIndices().getCount() / 3, 0), 0) / meshes.length;
  for (const m of doc.getRoot().listMaterials()) m.setMetallicRoughnessTexture(null).setOcclusionTexture(null).setMetallicFactor(0).setRoughnessFactor(0.92);
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: triangles / count, error: 0.05 }), prune(), textureCompress({ encoder: sharp, targetFormat: "webp", resize: [size, size], quality: 72 }));
  if (out) mergeDocuments(out, doc);
  else out = doc;
}
const [scene, ...rest] = out.getRoot().listScenes();
for (const s of rest) {
  for (const n of s.listChildren()) scene.addChild(n);
  s.dispose();
}
await out.transform(unpartition(), prune(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
const file = join(ROOT, "public/assets/scans/props.glb");
await io.write(file, out);
for (const n of out.getRoot().listNodes()) if (n.getMesh()) console.log(n.getName(), n.getMesh().listPrimitives()[0].getIndices().getCount() / 3);
console.log(`${(statSync(file).size / 1e6).toFixed(2)} MB`);
