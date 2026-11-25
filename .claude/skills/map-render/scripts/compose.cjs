// Compositor: draws a scene's items from the decoded level library onto a premultiplied-alpha float canvas,
// the way the game's map preview does.
// A canvas is {W, H, data: Float32Array(W*H*4)}: rgb premultiplied 0..255, alpha 0..1.
// Units: one cell = 20 units; unitX/unitY give pixels per cell.
'use strict';
const fs = require('node:fs');
const { atlasPixels, rgbaSha256 } = require('./atlas.cjs');

const IDENTITY = [1, 0, 0, 1, 0, 0];
const NONE = 0xFFFF;
const NO_OFFSET = 0xFFFFFFFF;
const ALTERNATIVES = new Set(['clip_right', 'clip_bottom', 'ct_clamp', 'blend8']);

function loadLibrary(path) {
  const L = JSON.parse(fs.readFileSync(path, 'utf8'));
  L._cache = new Map();
  return L;
}

async function loadAtlas(sharp, path, expectedSha256 = null) {
  const { width, height, data } = await atlasPixels(sharp, path);
  if (expectedSha256 !== null) {
    const actual = rgbaSha256(data);
    if (actual !== expectedSha256) {
      throw new Error(`Atlas ${path} has pixel sha256 ${actual}, expected ${expectedSha256}`);
    }
  }
  return { w: width, h: height, data };
}

// p applied after q: x' = p(q(x)).
function compose(p, q) {
  const [a, b, c, d, tx, ty] = p;
  const [e, f, g, h, ux, uy] = q;
  return [a * e + c * f, b * e + d * f, a * g + c * h, b * g + d * h, a * ux + c * uy + tx, b * ux + d * uy + ty];
}

// [child index, matrix index, colour index] triples of one frame; the frame is taken mod the clip's frame count.
function frameElements(L, movie, frame) {
  const n = movie.counts.length;
  if (!n || movie.feo === NO_OFFSET) return [];
  const f = ((frame % n) + n) % n;
  let start = movie.feo;
  for (let k = 0; k < f; k++) start += 3 * movie.counts[k];
  const out = [];
  for (let k = 0; k < movie.counts[f]; k++) {
    out.push([L.fe[start + 3 * k], L.fe[start + 3 * k + 1], L.fe[start + 3 * k + 2]]);
  }
  return out;
}

// Export name -> drawing commands in units from the name's origin, or null when the name is not exported.
// cmd = {tex, v: [[x, y, u, v]] (u, v in 0..1, vertices in strip order), mul: [r, g, b, a] (0..1),
//        add: [r, g, b] (0..255), blend: 0 | 3 | 8}.
// Every movie clip uses frame mod its own frame count. The array's textFields property counts the
// text field children that were skipped.
function flatten(L, name, frame = 0) {
  const cache = L._cache || (L._cache = new Map());
  const key = `${name}|${frame}`;
  if (cache.has(key)) return cache.get(key);
  if (!Object.hasOwn(L.exports, name)) {
    cache.set(key, null);
    return null;
  }
  const texts = new Set((L.textFields || []).map(String));
  const out = [];
  let textFields = 0;
  const walk = (id, m, mul, add, blend) => {
    const sid = String(id);
    const shape = L.shapes[sid];
    if (shape) {
      for (const c of shape) {
        out.push({
          tex: c.tex,
          v: c.v.map(([x, y, u, v]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5], u, v]),
          mul,
          add,
          blend,
        });
      }
      return;
    }
    const movie = L.movies[sid];
    if (movie) {
      const bank = L.banks[movie.bank];
      for (const [child, matrix, color] of frameElements(L, movie, frame)) {
        let childMul = mul;
        let childAdd = add;
        if (color !== NONE) {
          // The element's transform applies first, then the accumulated parent: c' = (c·cm + ca)·mul + add.
          const [rm, gm, bm, am, ra, ga, ba] = bank.colors[color];
          childMul = [rm / 255 * mul[0], gm / 255 * mul[1], bm / 255 * mul[2], am / 255 * mul[3]];
          childAdd = [ra * mul[0] + add[0], ga * mul[1] + add[1], ba * mul[2] + add[2]];
        }
        const childBlend = child < movie.blend.length ? movie.blend[child] : 0;
        walk(movie.children[child], compose(m, matrix === NONE ? IDENTITY : bank.matrices[matrix]),
          childMul, childAdd, childBlend || blend);
      }
      return;
    }
    if (texts.has(sid)) {
      textFields++;
      return;
    }
    throw new Error(`Unknown child id ${sid} in ${name}`);
  };
  walk(L.exports[name], IDENTITY, [1, 1, 1, 1], [0, 0, 0], 0);
  out.textFields = textFields;
  cache.set(key, out);
  return out;
}

// Unit bounds [x0, y0, x1, y1] of commands placed with matrix m. No commands give ±Infinity.
function bounds(cmds, m = IDENTITY) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const c of cmds) {
    for (const [x, y] of c.v) {
      const X = m[0] * x + m[2] * y + m[4];
      const Y = m[1] * x + m[3] * y + m[5];
      x0 = Math.min(x0, X);
      y0 = Math.min(y0, Y);
      x1 = Math.max(x1, X);
      y1 = Math.max(y1, Y);
    }
  }
  return [x0, y0, x1, y1];
}

function newCanvas(W, H) {
  return { W, H, data: new Float32Array(W * H * 4) };
}

// Edge function of a→b at p, always evaluated from the same endpoint order, so the two triangles that share
// an edge get exactly opposite values for every pixel centre.
function edge(ax, ay, bx, by, px, py) {
  if (ay > by || (ay === by && ax > bx)) return -((ax - bx) * (py - by) - (ay - by) * (px - bx));
  return (bx - ax) * (py - ay) - (by - ay) * (px - ax);
}

// Per cell of the floor: null (not painted) or the opaque [r, g, b].
// A digit k is palette[k]'s checker (cells with x + y even are round(BG×242/255)), 'o' the ocean, 'x' nothing.
function floorColours(scene) {
  const checker = scene.palette.map(({ bg }) => [bg.map((c) => Math.round(c * 242 / 255)), bg]);
  const out = [];
  for (let cy = 0; cy < scene.h; cy++) {
    const row = scene.floor[cy];
    if (typeof row !== 'string' || row.length !== scene.w) {
      throw new Error(`Floor row ${cy} must have ${scene.w} cells`);
    }
    out.push([...row].map((code, cx) => {
      if (code === 'x') return null;
      if (code === 'o') return scene.ocean;
      if (code >= '0' && code <= '9') {
        const entry = checker[Number(code)];
        if (!entry) throw new Error(`Floor code ${code} at (${cx}, ${cy}) has no palette entry`);
        return entry[(cx + cy) % 2];
      }
      throw new Error(`Unknown floor code ${code} at (${cx}, ${cy})`);
    }));
  }
  return out;
}

// Draws the scene onto canvas; cell (0, 0)'s top-left corner is canvas pixel (ox, oy).
// Returns {canvas, items}: items[i] = {blend8, ctOverflowPx, textFields, bounds} for scene.items[i], counted
// from the item's own commands whatever the alternative.
// alternative: null, or one rule switched to a wrong variant for comparison:
//   clip_right / clip_bottom: do not draw pixels whose centre lies past x = w·20 / y = h·20 units,
//   ct_clamp: clamp fragment rgb to 255·a, blend8: draw blend 8 as blend 0.
function render(L, atlas, scene, { canvas, ox = 0, oy = 0, unitX = 20, unitY = 20, floor = true, alternative = null } = {}) {
  if (!canvas) throw new Error('render needs a canvas');
  if (alternative !== null && !ALTERNATIVES.has(alternative)) throw new Error(`Unknown alternative ${alternative}`);
  const { W, H, data: D } = canvas;
  const kx = unitX / 20;
  const ky = unitY / 20;

  // The floor follows the cell that holds each pixel centre.
  if (floor) {
    const colours = floorColours(scene);
    const px0 = Math.max(0, Math.floor(ox));
    const px1 = Math.min(W, Math.ceil(ox + scene.w * unitX));
    const py0 = Math.max(0, Math.floor(oy));
    const py1 = Math.min(H, Math.ceil(oy + scene.h * unitY));
    for (let py = py0; py < py1; py++) {
      const cy = Math.floor((py + 0.5 - oy) / unitY);
      if (cy < 0 || cy >= scene.h) continue;
      for (let px = px0; px < px1; px++) {
        const cx = Math.floor((px + 0.5 - ox) / unitX);
        if (cx < 0 || cx >= scene.w) continue;
        const c = colours[cy][cx];
        if (!c) continue;
        const j = (py * W + px) * 4;
        D[j] = c[0];
        D[j + 1] = c[1];
        D[j + 2] = c[2];
        D[j + 3] = 1;
      }
    }
  }

  // Bilinear sample of the premultiplied atlas at texel coordinates: texel centres at +0.5, edges clamped.
  const aw = atlas.w;
  const ah = atlas.h;
  const at = atlas.data;
  const T = [0, 0, 0, 0];
  const sample = (u, v) => {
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
    for (let c = 0; c < 4; c++) T[c] = at[q00 + c] * w00 + at[q10 + c] * w10 + at[q01 + c] * w01 + at[q11 + c] * w11;
  };

  const clipX = alternative === 'clip_right' ? ox + scene.w * unitX : Infinity;
  const clipY = alternative === 'clip_bottom' ? oy + scene.h * unitY : Infinity;
  const ctClamp = alternative === 'ct_clamp';

  // Fills one triangle by the top-left rule and blends it. Returns the pixels whose fragment rgb exceeded 255·a.
  const drawTriangle = (p0, p1, p2, mul, add, blend) => {
    const area = edge(p0[0], p0[1], p1[0], p1[1], p2[0], p2[1]);
    if (area === 0) return 0; // degenerate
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
    const X1 = Math.min(W - 1, Math.ceil(Math.max(p0[0], p1[0], p2[0])), Math.floor(clipX - 0.5));
    const Y0 = Math.max(0, Math.floor(Math.min(p0[1], p1[1], p2[1])));
    const Y1 = Math.min(H - 1, Math.ceil(Math.max(p0[1], p1[1], p2[1])), Math.floor(clipY - 0.5));
    const ma = mul[3];
    let overflow = 0;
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
        const atex = T[3] / 255;
        const a = atex * ma;
        let r = (T[0] * mul[0] + add[0] * atex) * ma;
        let g = (T[1] * mul[1] + add[1] * atex) * ma;
        let b = (T[2] * mul[2] + add[2] * atex) * ma;
        // Nothing to draw. A texel that keeps some colour under alpha 0 does add it (screens 18, 19 and 25).
        if (a === 0 && r === 0 && g === 0 && b === 0) continue;
        // 255·a without the /255 round trip, so a texel whose rgb equals its alpha is not counted through rounding.
        const limit = T[3] * ma;
        if (r > limit || g > limit || b > limit) {
          overflow++;
          if (ctClamp) {
            r = Math.min(r, limit);
            g = Math.min(g, limit);
            b = Math.min(b, limit);
          }
        }
        const j = (py * W + px) * 4;
        const da = D[j + 3];
        if (blend === 3) {
          D[j] = r * (1 - da) + D[j] * (1 - a) + r * D[j] / 255;
          D[j + 1] = g * (1 - da) + D[j + 1] * (1 - a) + g * D[j + 1] / 255;
          D[j + 2] = b * (1 - da) + D[j + 2] * (1 - a) + b * D[j + 2] / 255;
          D[j + 3] = a + da * (1 - a);
        } else if (blend === 8) {
          D[j] += r;
          D[j + 1] += g;
          D[j + 2] += b;
          D[j + 3] = Math.min(1, da + a);
        } else {
          D[j] = r + D[j] * (1 - a);
          D[j + 1] = g + D[j + 1] * (1 - a);
          D[j + 2] = b + D[j + 2] * (1 - a);
          D[j + 3] = a + da * (1 - a);
        }
        // Like an 8-bit render target, the canvas colour is clamped after every operation.
        for (let c = 0; c < 3; c++) {
          if (D[j + c] > 255) D[j + c] = 255;
          else if (D[j + c] < 0) D[j + c] = 0;
        }
      }
    }
    return overflow;
  };

  const items = scene.items.map((it, index) => {
    if (it.fill) {
      // An opaque cell (the ocean) drawn in item order, so it covers what the row above spilled onto it.
      if (floor) {
        const x0 = Math.max(0, Math.ceil(ox + it.x * unitX - 0.5));
        const x1 = Math.min(W, Math.ceil(ox + (it.x + 1) * unitX - 0.5));
        const y0 = Math.max(0, Math.ceil(oy + it.y * unitY - 0.5));
        const y1 = Math.min(H, Math.ceil(oy + (it.y + 1) * unitY - 0.5));
        for (let py = y0; py < y1; py++) {
          for (let px = x0; px < x1; px++) {
            const j = (py * W + px) * 4;
            D[j] = it.fill[0];
            D[j + 1] = it.fill[1];
            D[j + 2] = it.fill[2];
            D[j + 3] = 1;
          }
        }
      }
      return { blend8: false, ctOverflowPx: 0, textFields: 0, bounds: null };
    }
    const cmds = flatten(L, it.name, it.frame ?? 0);
    if (cmds === null) throw new Error(`Item ${index} (${it.name}) is not in the library`);
    const m = it.m;
    const fact = { blend8: false, ctOverflowPx: 0, textFields: cmds.textFields, bounds: cmds.length ? bounds(cmds, m) : null };
    for (const cmd of cmds) {
      if (cmd.tex !== 0) throw new Error(`Item ${index} (${it.name}) draws from texture ${cmd.tex}; only texture 0 is loaded`);
      if (cmd.blend === 8) fact.blend8 = true;
      const blend = alternative === 'blend8' && cmd.blend === 8 ? 0 : cmd.blend;
      const V = cmd.v.map(([x, y, u, v]) => [
        ox + (m[0] * x + m[2] * y + m[4]) * kx, oy + (m[1] * x + m[3] * y + m[5]) * ky, u * aw, v * ah,
      ]);
      // Only a colour transform counts as overflow: texels whose rgb exceeds their alpha (texture compression
      // error) overflow without one and are drawn the same way, but are not counted.
      const transformed = cmd.mul[0] !== 1 || cmd.mul[1] !== 1 || cmd.mul[2] !== 1 || cmd.add.some((c) => c !== 0);
      // Vertices form a triangle strip: (i, i+1, i+2).
      for (let i = 0; i + 2 < V.length; i++) {
        const overflow = drawTriangle(V[i], V[i + 1], V[i + 2], cmd.mul, cmd.add, blend);
        if (transformed) fact.ctOverflowPx += overflow;
      }
    }
    return fact;
  });
  return { canvas, items };
}

// Premultiplied canvas -> straight-alpha RGBA8 (for PNG/WebP). Alpha 0 stays black.
function toRGBA8(canvas) {
  const n = canvas.W * canvas.H;
  const out = Buffer.alloc(n * 4);
  const D = canvas.data;
  for (let i = 0; i < n; i++) {
    const a = D[i * 4 + 3];
    if (a <= 0) continue;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.max(0, Math.min(255, Math.round(D[i * 4 + c] / a)));
    out[i * 4 + 3] = Math.round(Math.min(1, a) * 255);
  }
  return out;
}

// Premultiplied canvas laid over an opaque background colour -> RGB8.
function toRGB8(canvas, bg = [0, 0, 0]) {
  const n = canvas.W * canvas.H;
  const out = Buffer.alloc(n * 3);
  const D = canvas.data;
  for (let i = 0; i < n; i++) {
    const a = D[i * 4 + 3];
    for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.max(0, Math.min(255, Math.round(D[i * 4 + c] + bg[c] * (1 - a))));
  }
  return out;
}

// An opaque CW×CH canvas copied from the window at (x0, y0) of a W×H RGB8 buffer (e.g. a game screen).
function canvasFromRGB(rgb, W, H, x0 = 0, y0 = 0, CW = W, CH = H) {
  const canvas = newCanvas(CW, CH);
  for (let y = 0; y < CH; y++) {
    for (let x = 0; x < CW; x++) {
      const q = ((y0 + y) * W + x0 + x) * 3;
      const j = (y * CW + x) * 4;
      canvas.data[j] = rgb[q];
      canvas.data[j + 1] = rgb[q + 1];
      canvas.data[j + 2] = rgb[q + 2];
      canvas.data[j + 3] = 1;
    }
  }
  return canvas;
}

module.exports = { loadLibrary, loadAtlas, flatten, bounds, newCanvas, render, toRGBA8, toRGB8, canvasFromRGB };
