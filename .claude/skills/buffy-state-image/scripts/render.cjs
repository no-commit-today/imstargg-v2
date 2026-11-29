// Rasterizer: draws the draw items of scene.py (triangle strips with texture coordinates, a colour transform
// and a blend) onto a premultiplied float canvas and writes the result as a lossless WebP.
// A canvas is {W, H, data: Float32Array(W*H*4)}: rgb premultiplied 0..255, alpha 0..1.
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const sharp = require('./sharp.cjs');

// The atlas PNGs hold premultiplied RGBA as-is. ignoreIcc keeps sharp from converting the bytes with an embedded colour profile, and nothing is un-premultiplied.
async function loadAtlas(pngPath) {
  const { data, info } = await sharp(pngPath, { limitInputPixels: false, ignoreIcc: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data };
}

// Edge function of a->b at p, always evaluated from the same endpoint order, so the two triangles that share
// an edge get exactly opposite values for every pixel centre.
function edge(ax, ay, bx, by, px, py) {
  if (ay > by || (ay === by && ax > bx)) return -((ax - bx) * (py - by) - (ay - by) * (px - bx));
  return (bx - ax) * (py - ay) - (by - ay) * (px - ax);
}

function leafItems(items) {
  return items.flatMap((item) => (item.mask ? [...item.mask, ...item.content] : [item]));
}

// Bilinear sample of a premultiplied atlas at texel coordinates: texel centres at +0.5, edges clamped.
function sampler(atlas, out) {
  const { width: aw, height: ah, data: at } = atlas;
  return (u, v) => {
    const fx = u - 0.5;
    const fy = v - 0.5;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const xa = Math.min(aw - 1, Math.max(0, x0));
    const xb = Math.min(aw - 1, Math.max(0, x0 + 1));
    const ya = Math.min(ah - 1, Math.max(0, y0));
    const yb = Math.min(ah - 1, Math.max(0, y0 + 1));
    const q00 = (ya * aw + xa) * 4;
    const q10 = (ya * aw + xb) * 4;
    const q01 = (yb * aw + xa) * 4;
    const q11 = (yb * aw + xb) * 4;
    const w00 = (1 - tx) * (1 - ty);
    const w10 = tx * (1 - ty);
    const w01 = (1 - tx) * ty;
    const w11 = tx * ty;
    for (let c = 0; c < 4; c++) out[c] = at[q00 + c] * w00 + at[q10 + c] * w10 + at[q01 + c] * w01 + at[q11 + c] * w11;
  };
}

// Draws one item. target is the canvas to blend into; with maskAlpha (Float32Array of W*H) the item's alpha is
// multiplied by the mask, and with asMask the item only marks its coverage in maskAlpha (the plane to paint).
function drawItem(item, atlases, view, { maskAlpha = null, asMask = false } = {}) {
  const key = `${item.atlas}:${item.texture}`;
  const atlas = atlases[key];
  if (!atlas) throw new Error(`No atlas ${key}`);
  if (item.blend !== 0 && item.blend !== 8) throw new Error(`Unsupported blend ${item.blend}`);
  const { W, H, data: D, ox, oy, scale } = view;
  const texel = [0, 0, 0, 0];
  const sample = sampler(atlas, texel);
  const [rm, gm, bm, am, ra, ga, ba] = item.color;
  const P = item.points.map(([x, y, u, v]) => [x * scale - ox, y * scale - oy, u * atlas.width, v * atlas.height]);
  // The points are a triangle strip: triangles (i, i+1, i+2), four-point commands included.
  for (let i = 0; i + 2 < P.length; i++) {
    const p0 = P[i];
    const p1 = P[i + 1];
    const p2 = P[i + 2];
    const area = edge(p0[0], p0[1], p1[0], p1[1], p2[0], p2[1]);
    if (area === 0) continue;
    // Orient every edge so the inside is positive. A pixel centre exactly on an edge is drawn only when that
    // edge is a top edge (horizontal, inside below) or a left edge (inside to the right).
    const s = area > 0 ? 1 : -1;
    const topLeft = (a, b) => {
      const dx = s * (b[0] - a[0]);
      const dy = s * (b[1] - a[1]);
      return dy < 0 || (dy === 0 && dx > 0);
    };
    const tl12 = topLeft(p1, p2);
    const tl20 = topLeft(p2, p0);
    const tl01 = topLeft(p0, p1);
    const size = Math.abs(area);
    const X0 = Math.max(0, Math.floor(Math.min(p0[0], p1[0], p2[0])));
    const X1 = Math.min(W - 1, Math.ceil(Math.max(p0[0], p1[0], p2[0])));
    const Y0 = Math.max(0, Math.floor(Math.min(p0[1], p1[1], p2[1])));
    const Y1 = Math.min(H - 1, Math.ceil(Math.max(p0[1], p1[1], p2[1])));
    for (let py = Y0; py <= Y1; py++) {
      const cy = py + 0.5;
      for (let px = X0; px <= X1; px++) {
        const cx = px + 0.5;
        const w0 = s * edge(p1[0], p1[1], p2[0], p2[1], cx, cy);
        if (w0 < 0 || (w0 === 0 && !tl12)) continue;
        const w1 = s * edge(p2[0], p2[1], p0[0], p0[1], cx, cy);
        if (w1 < 0 || (w1 === 0 && !tl20)) continue;
        const w2 = s * edge(p0[0], p0[1], p1[0], p1[1], cx, cy);
        if (w2 < 0 || (w2 === 0 && !tl01)) continue;
        sample((w0 * p0[2] + w1 * p1[2] + w2 * p2[2]) / size, (w0 * p0[3] + w1 * p1[3] + w2 * p2[3]) / size);
        const ta = texel[3] / 255;
        if (ta <= 0) continue;
        // Colour transform on the straight colour, then premultiply again.
        const a = ta * am / 255 * (maskAlpha && !asMask ? maskAlpha[py * W + px] : 1);
        if (a <= 0) continue;
        if (asMask) {
          // A mask clips by coverage, like a stencil: wherever its texture has any alpha, the content shows in full.
          // The masks of the star power buffy border are about 10% alpha; clipping by that alpha left its ring faint.
          maskAlpha[py * W + px] = 1;
          continue;
        }
        const r = Math.min(1, texel[0] / 255 / ta * rm / 255 + ra / 255) * 255 * a;
        const g = Math.min(1, texel[1] / 255 / ta * gm / 255 + ga / 255) * 255 * a;
        const b = Math.min(1, texel[2] / 255 / ta * bm / 255 + ba / 255) * 255 * a;
        const j = (py * W + px) * 4;
        if (item.blend === 8) {
          // Add the premultiplied colour and leave the alpha: adding over nothing stays invisible.
          D[j] = Math.min(255, D[j] + r);
          D[j + 1] = Math.min(255, D[j + 1] + g);
          D[j + 2] = Math.min(255, D[j + 2] + b);
        } else {
          D[j] = r + D[j] * (1 - a);
          D[j + 1] = g + D[j + 1] * (1 - a);
          D[j + 2] = b + D[j + 2] * (1 - a);
          D[j + 3] = a + D[j + 3] * (1 - a);
        }
      }
    }
  }
}

// Draw items (paint order, first = bottom, mask groups allowed) -> straight RGBA8 with the transparent edge cut.
// atlases: {"atlas:texture": {width, height, data}}.
function renderItems(items, atlases, { scale = 2 } = {}) {
  const leaves = leafItems(items);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const { points } of leaves) {
    for (const [x, y] of points) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  if (!leaves.length || !Number.isFinite(minX)) throw new Error('Drew nothing: no shapes');
  const ox = Math.floor(minX * scale);
  const oy = Math.floor(minY * scale);
  const W = Math.ceil(maxX * scale) - ox + 1;
  const H = Math.ceil(maxY * scale) - oy + 1;
  const view = { W, H, data: new Float32Array(W * H * 4), ox, oy, scale };
  for (const item of items) {
    if (item.mask) {
      const mask = new Float32Array(W * H);
      for (const m of item.mask) drawItem(m, atlases, view, { maskAlpha: mask, asMask: true });
      for (const c of item.content) drawItem(c, atlases, view, { maskAlpha: mask });
    } else {
      drawItem(item, atlases, view);
    }
  }
  return toRGBA8(view);
}

// Straight RGBA8 of a premultiplied float canvas, cut to the box of its non-transparent pixels.
function toRGBA8({ W, H, data: D }) {
  const px = Buffer.alloc(W * H * 4);
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const j = (y * W + x) * 4;
      const alpha = Math.round(Math.min(1, D[j + 3]) * 255);
      px[j + 3] = alpha;
      if (alpha === 0) continue;
      const a = Math.min(1, D[j + 3]);
      for (let c = 0; c < 3; c++) px[j + c] = Math.min(255, Math.round(D[j + c] / a));
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  if (x1 < 0) throw new Error('Drew nothing: every pixel is transparent');
  return cropRGBA8({ width: W, height: H, data: px }, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
}

function cropRGBA8(image, left, top, width, height) {
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    image.data.copy(data, y * width * 4, ((top + y) * image.width + left) * 4, ((top + y) * image.width + left + width) * 4);
  }
  return { width, height, data };
}

async function writeWebp(image, outPath) {
  const buffer = await sharp(image.data, { raw: { width: image.width, height: image.height, channels: 4 } })
    .webp({ lossless: true }).toBuffer();
  fs.writeFileSync(outPath, buffer);
  return { width: image.width, height: image.height, bytes: buffer.length, sha256: crypto.createHash('sha256').update(buffer).digest('hex') };
}

// A picture read back, cut to the box of its non-transparent pixels; null when every pixel is transparent.
async function readTrimmed(imagePath) {
  const { data, info } = await sharp(imagePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width;
  let y0 = info.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3] === 0) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  if (x1 < 0) return null;
  return cropRGBA8({ width: info.width, height: info.height, data }, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
}

// Each picture is cut, fitted keeping its ratio onto a transparent size x size box, and premultiplied. The
// result is the mean absolute difference over the four channels of the premultiplied RGBA (0..255), so a missing
// or extra shape counts. A fully transparent picture is an empty box.
async function difference(pathA, pathB, size = 64) {
  const fitted = async (imagePath) => {
    const t = await readTrimmed(imagePath);
    if (!t) return Buffer.alloc(size * size * 4);
    const { data } = await sharp(t.data, { raw: { width: t.width, height: t.height, channels: 4 } })
      .resize({ width: size, height: size, fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .raw().toBuffer({ resolveWithObject: true });
    return data;
  };
  const [a, b] = [await fitted(pathA), await fitted(pathB)];
  let total = 0;
  for (let i = 0; i < size * size; i++) {
    for (let c = 0; c < 3; c++) total += Math.abs(a[i * 4 + c] * a[i * 4 + 3] / 255 - b[i * 4 + c] * b[i * 4 + 3] / 255);
    total += Math.abs(a[i * 4 + 3] - b[i * 4 + 3]);
  }
  return total / (size * size * 4);
}

async function main(jobPath) {
  const job = JSON.parse(fs.readFileSync(jobPath, 'utf8'));
  const atlases = {};
  for (const [key, file] of Object.entries(job.atlases || {})) atlases[key] = await loadAtlas(file);
  const result = { jobs: [], compare: [] };
  for (const { id, items, out } of job.jobs || []) {
    try {
      const info = await writeWebp(renderItems(items, atlases), out);
      result.jobs.push({ id, ...info });
    } catch (error) {
      result.jobs.push({ id, error: error.message });
    }
  }
  for (const { id, a, b } of job.compare || []) {
    try {
      result.compare.push({ id, difference: await difference(a, b) });
    } catch (error) {
      result.compare.push({ id, error: error.message });
    }
  }
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

module.exports = { loadAtlas, renderItems, writeWebp, difference };

if (require.main === module) {
  if (process.argv.length !== 3) {
    process.stderr.write('usage: node render.cjs <job.json>\n');
    process.exit(2);
  }
  main(process.argv[2]).catch((error) => {
    process.stderr.write(`${error.stack}\n`);
    process.exit(1);
  });
}
