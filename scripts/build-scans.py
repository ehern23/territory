#!/usr/bin/env python3
"""Turn CC0 scans (Poly Haven, ambientCG) into the compact textures the scene loads.

    pip install pillow numpy scipy
    python3 scripts/build-scans.py [cache-dir]

Output goes to public/assets/scans/. Downloads are kept in the cache dir
(default .scan-cache, gitignored), so a rebuild is offline. Runtime code never
hotlinks a third-party host.

  bark-<name>.webp / bark-<name>-n.webp   colour (occlusion baked in) / normal xy + height
  ground-<n>.webp / ground-<n>-n.webp     the same, for the terrain's layers
  leaf-<kind>.webp / leaf-<kind>-a.webp   sprays of scanned leaves / their coverage
"""
import io
import json
import math
import random
import sys
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/assets/scans"
CACHE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / ".scan-cache"
UA = {"User-Agent": "Mozilla/5.0 (territory asset build; github.com/ehern23/territory)"}

BARK = {
    "oak": "bark_willow_02",
    "redwood": "metasequoia_bark",
    "pine": "pine_bark",
    "pale": "japanese_sycamore",
}
# Order matters: it is the layer index in the terrain shader (GROUND in src/three/scans.ts).
GROUND = ["forest_leaves_03", "brown_mud_leaves_01", "forrest_ground_01", "ganges_river_pebbles", "marble_cliff_05", "coast_sand_01", "mud_forest"]
LEAVES = ["LeafSet014", "LeafSet024", "LeafSet016", "LeafSet019", "LeafSet022", "Leaf003"]


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read()


def fetch_texture(name):
    want = {"diff": "Diffuse", "nor": "nor_gl", "ao": "AO", "disp": "Displacement"}
    if all(list(CACHE.glob(f"{name}_{k}.*")) for k in want):
        return
    files = json.loads(get(f"https://api.polyhaven.com/files/{name}"))
    for k, key in want.items():
        entry = files[key]["1k"]
        entry = entry.get("jpg") or entry["png"]
        (CACHE / f"{name}_{k}.{entry['url'].rsplit('.', 1)[-1]}").write_bytes(get(entry["url"]))


def fetch_leaves(name):
    if not (CACHE / name).is_dir():
        zipfile.ZipFile(io.BytesIO(get(f"https://ambientcg.com/get?file={name}_1K-JPG.zip"))).extractall(CACHE / name)


def load(name, kind, mode="RGB"):
    return Image.open(next(CACHE.glob(f"{name}_{kind}.*"))).convert(mode)


def gray(name, kind):
    im = Image.open(next(CACHE.glob(f"{name}_{kind}.*")))
    a = np.asarray(im).astype(np.float32)
    if a.ndim == 3:
        a = a[..., 0]
    return a / (65535 if a.max() > 255 else 255)


def surface(name, out, size=1024, quality=74, ao=0.8):
    """Colour with occlusion baked in; normal xy in RG and normalised height in B."""
    d = np.asarray(load(name, "diff").resize((size, size), Image.LANCZOS)).astype(np.float32)
    o = np.asarray(Image.fromarray((gray(name, "ao") * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)).astype(np.float32) / 255
    d *= (1 - ao + ao * o)[..., None]
    Image.fromarray(d.clip(0, 255).astype(np.uint8)).save(OUT / f"{out}.webp", quality=quality, method=6)
    n = np.asarray(load(name, "nor").resize((size, size), Image.LANCZOS)).astype(np.float32)
    h = gray(name, "disp")
    lo, hi = np.percentile(h, [1, 99])
    h = ((h - lo) / max(hi - lo, 1e-4)).clip(0, 1)
    n[..., 2] = np.asarray(Image.fromarray((h * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS))
    Image.fromarray(n.astype(np.uint8)).save(OUT / f"{out}-n.webp", quality=quality, method=6)


def sprites(name, min_area=900):
    """Cut a scanned sheet into single leaves, each turned stem-down."""
    colour = np.asarray(Image.open(next((CACHE / name).glob("*_Color.jpg"))).convert("RGB")).astype(np.float32)
    alpha = np.asarray(Image.open(next((CACHE / name).glob("*_Opacity.jpg"))).convert("L")).astype(np.float32) / 255
    lab, n = ndimage.label(alpha > 0.5)
    out = []
    for i, box in enumerate(ndimage.find_objects(lab)):
        m = lab[box] == i + 1
        if m.sum() < min_area:
            continue
        a = np.where(ndimage.binary_dilation(m, iterations=2), alpha[box], 0)
        out.append(Image.fromarray(np.dstack([colour[box], a * 255]).clip(0, 255).astype(np.uint8), "RGBA"))
    return out


def neutral(im, target, keep=0.35):
    """Pull a scan toward the atlas green the shader tints from, keeping its veins and a little of its own hue."""
    a = np.asarray(im).astype(np.float32)
    rgb, al = a[..., :3], a[..., 3]
    m = al > 128
    lum = rgb @ np.array([0.3, 0.55, 0.15], np.float32)
    mean = lum[m].mean()
    l = (lum / mean) ** 1.25
    flat = np.array(target, np.float32) * l[..., None]
    own = rgb / rgb[m].mean(0) * np.array(target, np.float32)
    a[..., :3] = (flat * (1 - keep) + own * keep).clip(0, 255)
    return Image.fromarray(a.astype(np.uint8), "RGBA")


def bleed(rgba):
    """Colour carried past the leaf edge, so mip levels never pull in a dark fringe. Returns opaque colour and coverage."""
    a = np.asarray(rgba).astype(np.float32)
    al = a[..., 3]
    idx = ndimage.distance_transform_edt(al < 96, return_distances=False, return_indices=True)
    rgb = a[..., :3][idx[0], idx[1]]
    return Image.fromarray(rgb.clip(0, 255).astype(np.uint8)), Image.fromarray(al.astype(np.uint8))


def place(cell, leaf, x, y, angle, length, value):
    """Paste a leaf with its base at (x, y), pointing along `angle`."""
    s = length / max(leaf.height, leaf.width)
    w, h = max(2, int(leaf.width * s)), max(2, int(leaf.height * s))
    im = leaf.resize((w, h), Image.LANCZOS)
    pad = Image.new("RGBA", (2 * h, 2 * h), (0, 0, 0, 0))
    pad.paste(im, (h - w // 2, 0))
    arr = np.asarray(pad).astype(np.float32)
    arr[..., :3] *= value
    pad = Image.fromarray(arr.clip(0, 255).astype(np.uint8), "RGBA").rotate(-math.degrees(angle) - 90, Image.BICUBIC)
    m = cell.width
    big = Image.new("RGBA", (m + 4 * h, m + 4 * h), (0, 0, 0, 0))
    big.paste(pad, (int(x + h), int(y + h)))
    cell.alpha_composite(big.crop((2 * h, 2 * h, 2 * h + m, 2 * h + m)))


def fit(C, x, y, angle, length):
    """Shorten a leaf that would cross out of its cell (mip levels must not bleed between cells)."""
    for _ in range(6):
        tx, ty = x + math.cos(angle) * length, y + math.sin(angle) * length
        if min(tx, ty) > C * 0.03 and max(tx, ty) < C * 0.97:
            return length
        length *= 0.75
    return length


def spray(rng, leaves, C, leaf_len, twigs, per):
    """One card: a few twigs from the middle, each carrying alternate leaves, painted back to front."""
    cell = Image.new("RGBA", (C, C), (0, 0, 0, 0))
    d = ImageDraw.Draw(cell)
    items = []
    for t in range(twigs):
        a = t / twigs * math.tau + rng.gauss(0, 0.3)
        reach = C * rng.uniform(0.3, 0.44)
        bend = rng.gauss(0, 0.35)
        pts = []
        for i in range(13):
            f = i / 12
            b = a + bend * f
            pts.append((C / 2 + math.cos(b) * reach * f, C / 2 + math.sin(b) * reach * f))
        d.line(pts, fill=(96, 84, 60, 255), width=max(2, C // 230), joint="curve")
        for i in range(per):
            f = 0.16 + 0.84 * i / (per - 1)
            k = f * 12
            j = min(11, int(k))
            x = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * (k - j)
            y = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * (k - j)
            side = 1 if i % 2 else -1
            turn = side * rng.uniform(0.55, 1.05) * (1 - 0.75 * max(0, f - 0.75) * 4 * 0.6)
            items.append((rng.random() * 0.8 + f * 0.2, x, y, a + bend * f + turn, leaf_len * C * rng.uniform(0.75, 1.15) * (1.08 - 0.3 * f)))
    for _ in range(int(twigs * 6)):
        a, r = rng.uniform(0, math.tau), C * math.sqrt(rng.random()) * 0.33
        items.append((rng.random() * 0.55, C / 2 + math.cos(a) * r, C / 2 + math.sin(a) * r, rng.uniform(0, math.tau), leaf_len * C * rng.uniform(0.75, 1.05)))
    items.sort()
    for depth, x, y, a, l in items:
        # Leaves underneath sit in the shade of the ones above.
        place(cell, rng.choice(leaves), x, y, a, fit(C, x, y, a, l), 0.5 + 0.52 * depth)
    return cell


def leaf_atlas(kind, sets, target, C, leaf_len, twigs, per, seed):
    rng = random.Random(seed)
    pools = [[neutral(s, target) for s in sprites(n)] for n in sets]
    sheet = Image.new("RGBA", (2 * C, 2 * C), (0, 0, 0, 0))
    for i in range(4):
        sheet.paste(spray(rng, pools[i % len(pools)], C, leaf_len, twigs, per), ((i % 2) * C, (i // 2) * C))
    save_leaf(kind, sheet)


def save_leaf(kind, sheet):
    rgb, al = bleed(sheet)
    rgb.save(OUT / f"leaf-{kind}.webp", quality=80, method=6)
    al.save(OUT / f"leaf-{kind}-a.webp", quality=80, method=6)
    m = np.asarray(al) > 128
    print(kind, "coverage %.2f mean" % m.mean(), np.asarray(rgb)[m].mean(0).round())


def slim(leaf, k):
    return leaf.resize((max(2, int(leaf.width * k)), leaf.height), Image.LANCZOS)


def needle_atlas(C, seed):
    """Scanned fir sprays, laid as flat branchlets rather than radiating stars."""
    rng = random.Random(seed)
    sp = [neutral(s.transpose(Image.ROTATE_90), (98, 116, 92), 0.35) for s in sprites("LeafSet019")]
    sheet = Image.new("RGBA", (2 * C, 2 * C), (0, 0, 0, 0))
    for i in range(4):
        cell = Image.new("RGBA", (C, C), (0, 0, 0, 0))
        d = ImageDraw.Draw(cell)
        # A leading shoot across the card with side shoots swept forward, alternating.
        x0, x1, y = C * 0.05, C * 0.68, C * 0.5
        bend = rng.gauss(0, C * 0.03)
        at = lambda f: (x0 + (x1 - x0) * f, y + math.sin(f * math.pi) * bend)
        d.line([at(k / 12) for k in range(13)], fill=(84, 66, 46, 255), width=max(3, C // 110))
        items = []
        # Few enough, and slim enough, that sky shows between them: packed together they read as one solid leaf.
        for k in range(7):
            f = 0.05 + 0.92 * k / 6
            for side in (-1, 1):
                x, yy = at(min(1, f + side * 0.035 + rng.gauss(0, 0.012)))
                items.append((rng.random(), x, yy, side * rng.uniform(0.74, 0.92), C * (0.47 - 0.25 * f) * rng.uniform(0.8, 1.1)))
        items.append((2, *at(1.0), rng.gauss(0, 0.06), C * 0.34))
        items.sort()
        for depth, x, yy, a, l in items:
            place(cell, slim(rng.choice(sp), 0.62), x, yy, a, fit(C, x, yy, a, l), 0.66 + 0.4 * min(1, depth))
        sheet.paste(cell, ((i % 2) * C, (i // 2) * C))
    save_leaf("needle", sheet)


def fetch_blades():
    f = CACHE / "grass_blades.jpg"
    if not f.exists():
        inc = json.loads(get("https://api.polyhaven.com/files/grass_bermuda_01"))["gltf"]["1k"]["gltf"]["include"]
        f.write_bytes(get(next(v["url"] for k, v in inc.items() if "diff" in k)))


def grass_atlas(W, H, seed):
    """One wide tuft of scanned blades and shoots, roots along the bottom edge."""
    rng = random.Random(seed)
    im = np.asarray(Image.open(CACHE / "grass_blades.jpg").convert("RGB")).astype(np.float32)
    im = im[:, : int(im.shape[1] * 0.93)]
    al = np.clip((im.max(-1) - 14) / 26, 0, 1)
    lab, _ = ndimage.label(al > 0.5)
    blades = []
    for i, box in enumerate(ndimage.find_objects(lab)):
        m = lab[box] == i + 1
        if m.sum() < 1200 or m.shape[0] < 90:
            continue
        # The scan sits on black: step inside the edge, or every blade keeps a dark outline.
        core = ndimage.binary_erosion(np.pad(m, 2), iterations=2)[2:-2, 2:-2]
        a = ndimage.gaussian_filter(core.astype(np.float32), 0.6) * 255
        blades.append(neutral(Image.fromarray(np.dstack([im[box], a]).clip(0, 255).astype(np.uint8), "RGBA"), (176, 196, 118), 0.5))
    sheet = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    items = sorted((rng.random(), rng.uniform(-1, 1)) for _ in range(120))
    for depth, root in items:
        b = rng.choice(blades)
        h = H * rng.uniform(0.42, 0.97) * (1 - 0.34 * root * root)
        s = h / b.height
        im = b.resize((max(3, int(b.width * s * rng.uniform(0.42, 0.7))), int(h)), Image.LANCZOS)
        if rng.random() < 0.5:
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        pad = Image.new("RGBA", (im.width + 2 * im.height, 2 * im.height), (0, 0, 0, 0))
        pad.paste(im, (im.height, 0))
        arr = np.asarray(pad).astype(np.float32)
        arr[..., :3] *= (0.56 + 0.5 * depth) * np.linspace(1.08, 0.62, 2 * im.height).reshape(-1, 1, 1).clip(0.62, 1.08)
        pad = Image.fromarray(arr.clip(0, 255).astype(np.uint8), "RGBA").rotate(-root * 22 + rng.gauss(0, 7), Image.BICUBIC)
        big = Image.new("RGBA", (W + 2 * pad.width, H + 2 * pad.height), (0, 0, 0, 0))
        big.paste(pad, (int(pad.width + W * (0.5 + root * 0.33) - pad.width / 2), pad.height + H - pad.height // 2))
        sheet.alpha_composite(big.crop((pad.width, pad.height, pad.width + W, pad.height + H)))
    save_leaf("grass", sheet)


def fern_frond(W, H, seed):
    """A sword fern frond, base at the bottom: scanned leaves drawn slim, as pinnae in two close ranks up the stem."""
    rng = random.Random(seed)

    def sound(leaf):
        """Heal burnt tips and spots: nothing darker than a leaf's own shade."""
        a = np.asarray(leaf).astype(np.float32)
        lum = a[..., :3].mean(-1, keepdims=True)
        mid = np.median(lum[a[..., 3] > 128])
        green = np.median(a[a[..., 3] > 128][:, :3], axis=0)
        a[..., :3] = np.where(lum < mid * 0.72, green * 0.86, a[..., :3])
        return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")

    pool = [slim(sound(neutral(s, (106, 142, 66), 0.25)), 0.5) for s in sprites("LeafSet022")]
    side = max(W, H)
    sheet = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    d = ImageDraw.Draw(sheet)
    cx = side / 2
    d.line([(cx, side), (cx, side * 0.02)], fill=(122, 112, 62, 255), width=max(3, W // 60))
    n = 52
    for k in range(n):
        f = k / (n - 1)
        y = side * (0.93 - 0.905 * f)
        # Widest a third of the way up, drawn out to a point.
        half = W * 0.47 * min(1, 0.55 + 1.7 * f) * (1 - f**2.6) ** 0.8 + W * 0.03
        for sgn in (-1, 1):
            up = 0.2 + 0.75 * f**3 + rng.gauss(0, 0.05)
            ang = -math.pi / 2 + sgn * (math.pi / 2 - up)
            place(sheet, rng.choice(pool), cx, y + sgn * side * 0.004, ang, half * rng.uniform(0.9, 1.05), rng.uniform(0.74, 1.08))
    save_leaf("fern", sheet.crop(((side - W) // 2, 0, (side + W) // 2, H)))


def main():
    only = sys.argv[2] if len(sys.argv) > 2 else ""
    CACHE.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(6) as ex:
        list(ex.map(fetch_texture, [*BARK.values(), *GROUND]))
        list(ex.map(fetch_leaves, LEAVES))
    fetch_blades()
    if only != "leaves":
        for name, src in BARK.items():
            surface(src, f"bark-{name}", quality=70)
        for i, src in enumerate(GROUND):
            surface(src, f"ground-{i}", quality=62)
    leaf_atlas("broad", ["LeafSet014", "LeafSet024", "LeafSet016", "LeafSet014"], (160, 170, 136), 1024, 0.082, 18, 18, 41)
    leaf_atlas("laurel", ["LeafSet022"], (158, 170, 134), 512, 0.155, 10, 8, 43)
    needle_atlas(768, 47)
    grass_atlas(1024, 512, 53)
    fern_frond(256, 1024, 59)
    print("total %.2f MB" % (sum(f.stat().st_size for f in OUT.glob("*.webp")) / 1e6))


if __name__ == "__main__":
    main()
