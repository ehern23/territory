// Writes src/data/cubeLogos.ts: the company picker's logos as data URIs, with
// the colour around each mark. Run it after changing one of those logos:
//   node scripts/inline-cube-logos.mjs
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const FILES = ["vercel.png", "anthropic.svg", "stripe.png", "ramp.png", "exa.svg", "datadog.png", "baseten.png", "databricks.svg", "openai.png"];

/** The average colour of the outermost pixels, corners skipped: some icons have them rounded off. */
async function edge(path) {
  const n = 32;
  const { data } = await sharp(path).resize(n, n).flatten({ background: "#fff" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const sum = [0, 0, 0];
  let count = 0;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const rim = x < 2 || y < 2 || x >= n - 2 || y >= n - 2;
      const corner = (x < 6 || x >= n - 6) && (y < 6 || y >= n - 6);
      if (!rim || corner) continue;
      for (let c = 0; c < 3; c++) sum[c] += data[(y * n + x) * 3 + c];
      count++;
    }
  return "#" + sum.map((s) => Math.round(s / count).toString(16).padStart(2, "0")).join("");
}

const rows = [];
for (const file of FILES) {
  const path = `public/logos/${file}`;
  const svg = file.endsWith(".svg");
  const bytes = svg ? readFileSync(path) : await sharp(path).webp({ nearLossless: true, quality: 70 }).toBuffer();
  const uri = `data:image/${svg ? "svg+xml" : "webp"};base64,${bytes.toString("base64")}`;
  rows.push(`  "/logos/${file}": { uri: "${uri}", edge: "${await edge(path)}" },`);
}

writeFileSync(
  "src/data/cubeLogos.ts",
  `/**
 * The company picker's logos, part of the page itself rather than nine more
 * requests, so a cube can never turn up without its logo. Written by
 * scripts/inline-cube-logos.mjs from public/logos; don't edit by hand.
 */
export const CUBE_LOGOS: Record<string, { uri: string; edge: string }> = {
${rows.join("\n")}
};
`,
);
