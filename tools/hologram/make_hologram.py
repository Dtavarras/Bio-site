#!/usr/bin/env python3
"""Turn a portrait photo into hologram data for the site's hologram module.

Writes two small PNGs into the person's site folder:
  color.png  RGBA, alpha = subject mask (background removed)
  depth.png  grayscale, white = closer to the camera

Runs fully offline after the first run (downloads the MiDaS v2.1 small depth
model, ~67 MB, from GitHub into ~/.cache/site-hologram/).

Usage:
  pip install onnxruntime pillow numpy
  python3 tools/hologram/make_hologram.py photo.jpg site/public/hologram \
      --crop 535,90,990 [--res 112] [--cut 0.38] [--erase 930,0,160,130]

--crop   x,y,size of a square around head and shoulders (pixels in the photo)
--res    voxel grid size (112 = 12,544 points; keep <= 160 for phones)
--cut    depth threshold 0..1 for removing the background (raise if room shows)
--erase  x,y,w,h rectangle in photo pixels to force-remove (repeatable)
--mask   depth (default; real photos) or color (art on a flat background:
         removes everything connected to the border that matches the corner colour)
--tol    colour distance for --mask color (default 40)
--toon   N  cel-shade: flatten brightness into N bands and darken edges (cartoon look; try 5)
"""
import argparse, os, sys, urllib.request
import numpy as np
import onnxruntime as ort
from PIL import Image, ImageDraw, ImageFilter

MODEL_URL = 'https://github.com/isl-org/MiDaS/releases/download/v2_1/model-small.onnx'
CACHE = os.path.expanduser('~/.cache/site-hologram/midas-small.onnx')


def model_path():
    if not os.path.exists(CACHE):
        os.makedirs(os.path.dirname(CACHE), exist_ok=True)
        print('downloading depth model (~67 MB)...')
        urllib.request.urlretrieve(MODEL_URL, CACHE)
    return CACHE


def estimate_depth(img):
    sess = ort.InferenceSession(model_path())
    x = np.asarray(img.resize((256, 256), Image.BICUBIC), dtype=np.float32) / 255.0
    x = (x - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    x = x.transpose(2, 0, 1)[None].astype(np.float32)
    d = sess.run(None, {sess.get_inputs()[0].name: x})[0].squeeze()
    d = (d - d.min()) / (d.max() - d.min() + 1e-8)
    return Image.fromarray((d * 255).astype(np.uint8)).resize(img.size, Image.BICUBIC)


def color_mask(img, tol):
    """1 = subject, 0 = background connected to the image border."""
    small = img.resize((256, 256), Image.BOX)
    a = np.asarray(small, dtype=np.float32)
    # Background colour = median of the top row (portraits usually touch the bottom edge).
    bg = np.median(a[1], axis=0)
    near = (np.linalg.norm(a - bg, axis=2) < tol).astype(np.uint8) * 255
    fill = Image.fromarray(near).copy()  # copy: floodfill can't write to an array-backed image
    for xy in [(x, 0) for x in range(0, 256, 8)] + [(x, 255) for x in range(0, 256, 8)] + \
              [(0, y) for y in range(0, 256, 8)] + [(255, y) for y in range(0, 256, 8)]:
        if fill.getpixel(xy) == 255:
            ImageDraw.floodfill(fill, xy, 128)
    m = (np.asarray(fill) != 128).astype(np.float32)
    return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize(img.size, Image.BILINEAR), dtype=np.float32) / 255


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('photo')
    ap.add_argument('out_dir')
    ap.add_argument('--crop', required=True)
    ap.add_argument('--res', type=int, default=112)
    ap.add_argument('--cut', type=float, default=0.38)
    ap.add_argument('--erase', action='append', default=[])
    ap.add_argument('--mask', choices=['depth', 'color'], default='depth')
    ap.add_argument('--tol', type=float, default=40)
    ap.add_argument('--toon', type=int, default=0)
    a = ap.parse_args()

    x, y, s = map(int, a.crop.split(','))
    photo = Image.open(a.photo).convert('RGB')
    crop = photo.crop((x, y, x + s, y + s))
    depth = np.asarray(estimate_depth(crop), dtype=np.float32) / 255.0

    # Subject mask: near pixels, soft edge, minus forced erase rectangles.
    if a.mask == 'color':
        mask = color_mask(crop, a.tol)
    else:
        mask = np.clip((depth - a.cut) / 0.08, 0, 1)
    for r in a.erase:
        ex, ey, ew, eh = map(int, r.split(','))
        ex, ey = ex - x, ey - y
        mask[max(ey, 0):max(ey + eh, 0), max(ex, 0):max(ex + ew, 0)] = 0
    # Shrink the mask slightly so wall pixels at the edge don't leave a bright halo.
    k = max(3, int(s / 90) | 1)
    m = (Image.fromarray((mask * 255).astype(np.uint8))
         .filter(ImageFilter.MinFilter(k))
         .filter(ImageFilter.GaussianBlur(s / 250)))

    # Near-white pixels inside the mask are almost always wall showing through hair.
    raw_lum = np.asarray(crop, dtype=np.float32).mean(axis=2)
    wall = np.clip((raw_lum - 200) / 30, 0, 1) if a.mask == 'depth' else 0
    m = Image.fromarray((np.asarray(m, dtype=np.float32) * (1 - wall)).astype(np.uint8))

    # Depth only matters inside the subject; rescale it there to use the full range.
    inside = depth[mask > 0.5]
    lo, hi = (np.percentile(inside, 2), np.percentile(inside, 99.5)) if inside.size else (0, 1)
    dn = np.clip((depth - lo) / (hi - lo + 1e-8), 0, 1)
    d_img = Image.fromarray((dn * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(s / 300))

    # Colour: equalize brightness inside the subject so eyes, nose and mouth
    # still read on a dark or backlit photo, then keep the original hue.
    rgb = np.asarray(crop, dtype=np.float32)
    lum = rgb.mean(axis=2)
    sel = np.asarray(m) > 128
    if sel.any():
        hist, edges = np.histogram(lum[sel], bins=256, range=(0, 255))
        cdf = hist.cumsum() / hist.sum()
        eq = np.interp(lum, edges[:-1], cdf) * 255
        lum_out = 0.25 * lum + 0.75 * eq
        rgb = np.clip(rgb * (lum_out / (lum + 1))[..., None], 0, 255)

    n = a.res
    color = Image.fromarray(rgb.astype(np.uint8))
    if a.toon > 1:
        # Cel-shade at 4x the grid size (smoothed first), then shrink, so bands stay clean.
        big = color.resize((n * 4, n * 4), Image.BOX).filter(ImageFilter.MedianFilter(5))
        c = np.asarray(big, dtype=np.float32)
        lum_c = c.mean(axis=2) + 1
        bands = np.round(lum_c / 255 * (a.toon - 1)) / (a.toon - 1) * 255 + 1
        c = c * (bands / lum_c)[..., None]
        edges = np.asarray(big.convert('L').filter(ImageFilter.FIND_EDGES), dtype=np.float32)
        c *= (1 - np.clip((edges - 30) / 60, 0, 0.8))[..., None]
        color = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8))
    color = color.resize((n, n), Image.BOX)
    alpha = m.resize((n, n), Image.BOX)
    color.putalpha(alpha)
    os.makedirs(a.out_dir, exist_ok=True)
    color.save(os.path.join(a.out_dir, 'color.png'), optimize=True)
    d_img.resize((n, n), Image.BOX).save(os.path.join(a.out_dir, 'depth.png'), optimize=True)
    kept = (np.asarray(alpha) > 40).mean() * 100
    print(f'wrote {n}x{n} hologram to {a.out_dir} ({kept:.0f}% of grid is subject)')


if __name__ == '__main__':
    sys.exit(main())
