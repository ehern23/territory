// npm run review -- 3497 ../../work/review 3496
// Chrome only. The app server must be a local, secret-free production build.
import { chromium } from "playwright-core";
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
const [port = "3000", dir = ".review", base] = process.argv.slice(2);
for (const p of [port, base].filter(Boolean)) if (!/^\d{1,5}$/.test(p)) throw Error("Expected a loopback port");
const folder = resolve(dir);
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  args: [
    "--enable-gpu",
    ...(process.platform === "darwin" ? ["--use-angle=metal"] : []),
    "--enable-unsafe-swiftshader",
  ],
});
const cases = [
  ["Valley", "time=17.35"],
  ["Autumn", "time=17.35&season=autumn"],
  ["Winter", "time=11&season=winter"],
  ["Redwoods", "time=10&biome=redwood"],
  ["Kelp", "time=11&biome=kelp"],
  ["Kelp at sunset", "time=17.35&biome=kelp"],
  ["Kelp at night", "time=23&biome=kelp&aurora=always"],
  ["Mangroves", "time=17.35&biome=mangrove"],
  ["Mangroves at night", "time=23&biome=mangrove&aurora=always"],
  ["Aurora", "time=23&aurora=always"],
  ["Phone", "time=11"],
  ["Reduced motion", "time=11&genesis=full"],
];
const results = [];
let html = `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1"><meta charset="utf-8"><title>Territory · Field review</title>
<style>body{background:#101916;color:#f2f2e4;font:16px/1.5 system-ui;max-width:1200px;margin:6vw auto;padding:0 4vw}h1,h2{font:normal clamp(2em,5vw,4.4em) Georgia;margin:.2em 0}h2{font-size:2em}p{color:#c8d4cb;max-width:72ch}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:24px}article{background:#172420;border-radius:20px;overflow:hidden}article:first-child{grid-column:1/-1}img{width:100%;display:block;max-height:630px;object-fit:contain}section{padding:20px}small,a{color:#dadfb3;letter-spacing:.05em}a{text-underline-offset:4px}summary{cursor:pointer;padding:12px 20px}</style>
<small>TERRITORY &nbsp; / &nbsp; LOCAL REVIEW</small><h1>One book, four habitats</h1><p>Each image opens a local sample. Frame intervals cover a short settled Chrome run. The phone view uses touch emulation. Visual differences include animation and are prompts for review.</p><main>`;
// Exercise one continuous session. A correct first render alone won't catch
// a stale weather menu, selection or label overlay after a biome change.
async function controls(p, errors) {
  p.setDefaultTimeout(10000);
  await p
    .getByRole("button", { name: /Change time and weather/i })
    .first()
    .click();
  await p.waitForTimeout(700);
  if (await p.locator(".tree-label").evaluateAll((nodes) => nodes.some((n) => getComputedStyle(n).opacity > 0.01)))
    errors.push("Account label visible through sky controls");
  const slider = p.getByRole("slider", { name: "Season", exact: true });
  await slider.fill("2.45");
  if ((await slider.getAttribute("aria-valuetext")) !== "Autumn to Winter") errors.push("Intermediate season missing");
  await slider.press("End");
  await slider.press("ArrowLeft");
  if ((await slider.inputValue()) !== "2") errors.push("Season keyboard stop missed");
  for (const name of ["Mangrove", "Kelp forest", "Redwood grove", "Mountain forest"]) {
    const radio = p.getByRole("radio", { name, exact: true });
    await radio.click();
    await p.waitForTimeout(650);
    const land = name === "Redwood grove" || name === "Mountain forest";
    const hasGroup = async (label) => p.getByRole("radiogroup", { name: label, exact: true }).isVisible();
    if (
      (await radio.getAttribute("aria-checked")) !== "true" ||
      (await hasGroup("Northern lights")) !== land ||
      (await hasGroup("Weather")) !== (name !== "Kelp forest") ||
      (await slider.isVisible()) !== land
    )
      errors.push("Incorrect controls in " + name);
  }
  if ((await slider.inputValue()) !== "2") errors.push("Lost season after leaving water");
  await p.keyboard.press("Escape");
}

// Look for broad horizontal discontinuities and a white solar disc over kelp.
// Sample the scene without HUD text and measure activity in a second frame.
// These catch gross regressions. The gallery still needs a human visual pass.
async function inspectWater(p, kelp, metric, errors) {
  await p.keyboard.press("h");
  await p.waitForTimeout(950);
  const frame = async () =>
    sharp(await p.screenshot())
      .resize(640, 360, { fit: "fill" })
      .greyscale()
      .raw()
      .toBuffer();
  const a = await frame();
  await p.waitForTimeout(900);
  const b = await frame();
  let seam = 0,
    whites = 0,
    motion = 0;
  for (let y = 2; y < 150; y++) {
    let line = 0;
    for (let x = 0; x < 640; x++) {
      const i = y * 640 + x;
      if (Math.abs(a[i] - a[i - 1280]) > 12) line++;
      if (a[i] > 225) whites++;
    }
    seam = Math.max(seam, line);
  }
  for (let i = 190 * 640; i < a.length; i++) motion += Math.abs(a[i] - b[i]);
  metric.horizonEdge = +(seam / 640).toFixed(3);
  metric.waterChange = +(motion / (170 * 640)).toFixed(3);
  if (seam > 512) errors.push("Hard horizontal edge across the sky");
  if (kelp && whites > 220) errors.push("Unexpected bright light above the kelp");
  if (metric.waterChange < 0.15) errors.push("Coastal view appears static");
}

async function capture(label, query, port, compareOnly = false) {
  const root = "http://127.0.0.1:" + port + "/",
    phone = label === "Phone",
    reduce = label === "Reduced motion";
  const url = root + "?seller=vercel&weather=clear&" + query + (reduce ? "" : "&settle=1");
  const p = await browser.newPage({
    viewport: phone ? { width: 360, height: 760 } : { width: 1374, height: 711 },
    hasTouch: phone,
    reducedMotion: reduce ? "reduce" : "no-preference",
  });
  const errors = [];
  try {
    p.on("pageerror", (e) => errors.push(e.message.slice(0, 350)));
    p.on("console", (m) => {
      if (/shader error|webgl.*lost|validate_status|shader failed|uncaught/i.test(m.text()))
        errors.push(m.text().slice(0, 600));
    });
    await p.route("**/*", (r) => (r.request().url().startsWith(root) ? r.continue() : r.abort()));
    await p.addInitScript(() => {
      for (const k of ["onboarded", "toured"]) localStorage.setItem("territory." + k + ".v1", "1");
    });
    await p.goto(url, { waitUntil: "domcontentloaded" });
    await p.waitForSelector(".tree-label", { state: "attached", timeout: 45000 });
    await p.waitForTimeout(2350);
    const metric = await p.evaluate(async () => {
      const d = [],
        t0 = performance.now();
      let last = 0;
      while (performance.now() - t0 < 2800) {
        const t = await new Promise((resolve) => requestAnimationFrame(resolve));
        if (last) d.push(t - last);
        last = t;
      }
      d.sort((a, b) => a - b);
      return {
        p95: +d[Math.ceil(d.length * 0.95) - 1]?.toFixed(1),
        samples: d.length,
        stalls: d.filter((t) => t > 50.5).length,
        overflow: document.documentElement.scrollWidth > innerWidth,
        calm: document.documentElement.dataset.genesis === "calm",
        firstScene: Math.round(performance.getEntriesByName("territory:first-scene")[0]?.startTime ?? 0),
      };
    });
    const shot = await p.screenshot({ type: "jpeg", quality: 92, scale: "css" });
    const pixels = await sharp(shot).resize(100, 60, { fit: "fill" }).greyscale().raw().toBuffer();
    const sky = await sharp(shot)
      .extract({ left: phone ? 90 : 500, top: 110, width: phone ? 180 : 400, height: 300 })
      .stats();
    if (
      !metric.firstScene ||
      !metric.samples ||
      metric.overflow ||
      (reduce && !metric.calm) ||
      sky.channels.every((c) => c.stdev < 5)
    )
      errors.push("Scene or layout check failed");
    if (!Number.isFinite(metric.p95) || metric.p95 > Number(process.env.REVIEW_P95_MS || 50))
      errors.push("Frame interval above budget");
    if (!compareOnly) {
      if (label === "Valley") await controls(p, errors);
      if (/biome=(kelp|mangrove)/.test(query)) await inspectWater(p, query.includes("biome=kelp"), metric, errors);
    }
    return { url, metric, shot, pixels, errors };
  } finally {
    await p.close();
  }
}
const picture = (img) => '<img alt="Territory scene" src="data:image/jpeg;base64,' + img.toString("base64") + '">';
try {
  for (const [label, query] of cases) {
    try {
      const previous = base && label === "Valley" ? await capture(label, query, base, true) : null;
      const { url, metric, shot, pixels, errors } = await capture(label, query, port);
      const change = previous
        ? Math.sqrt(pixels.reduce((sum, x, i) => sum + (x - previous.pixels[i]) ** 2, 0) / pixels.length)
        : null;
      const result = { label, ...metric, errors, previous: previous?.metric, change };
      results.push(result);
      console.log(label, metric.p95 + "ms", metric.stalls + " stalls", errors);
      html +=
        '<article><a href="' +
        url +
        '">' +
        picture(shot) +
        "</a><section><small>" +
        metric.p95 +
        " MS AT P95 &nbsp; · &nbsp; " +
        metric.stalls +
        " STALLS OVER 50 MS</small><h2>" +
        label +
        '</h2><a href="' +
        url +
        '">Open sample ↗</a> ' +
        (errors.length ? " · Check log" : "") +
        "</section>" +
        (previous
          ? "<details><summary>Earlier valley · " +
            previous.metric.p95 +
            " ms at p95 · " +
            change.toFixed(1) +
            " levels RMS change</summary>" +
            picture(previous.shot) +
            "</details>"
          : "") +
        "</article>";
    } catch (e) {
      results.push({ label, errors: [e.message.slice(0, 600)] });
      console.error(label, e.message.slice(0, 240));
    }
  }
} finally {
  await browser.close();
  await writeFile(resolve(folder, "results.json"), JSON.stringify(results, null, 2));
  await writeFile(resolve(folder, "review.html"), html + "</main></html>");
  if (results.some((r) => r.errors.length)) process.exitCode = 1;
}
