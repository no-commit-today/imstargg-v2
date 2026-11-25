const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const sharp = require('../scripts/sharp.cjs');
const { rgbaSha256 } = require('../scripts/atlas.cjs');
const {
  loadLibrary, loadAtlas, flatten, bounds, newCanvas, render, toRGBA8, toRGB8, canvasFromRGB,
} = require('../scripts/compose.cjs');

const NONE = 0xFFFF;
const EPS = 1e-3;

// A w×1 atlas of premultiplied RGBA texels.
function atlasOf(...texels) {
  return { w: texels.length, h: 1, data: Uint8Array.from(texels.flat()) };
}

// The centre of texel k: bilinear sampling there returns exactly that texel.
function uvOf(atlas, k) {
  return [(k + 0.5) / atlas.w, 0.5 / atlas.h];
}

// Vertices in strip order (top-left, top-right, bottom-left, bottom-right), all sampling one point.
function quad(x0, y0, x1, y1, [u, v]) {
  return { tex: 0, v: [[x0, y0, u, v], [x1, y0, u, v], [x0, y1, u, v], [x1, y1, u, v]] };
}

// Each name is a one-frame movie clip whose only child is its shape, drawn with the given blend and
// colour transform ([rm, gm, bm, am, ra, ga, ba], 0..255).
function library(entries) {
  const L = { fe: [], banks: [{ matrices: [], colors: [] }], exports: {}, shapes: {}, movies: {}, textFields: [] };
  let id = 1;
  for (const [name, { commands, blend = 0, color = null }] of Object.entries(entries)) {
    const shape = id++;
    const movie = id++;
    L.shapes[shape] = commands;
    let colorIndex = NONE;
    if (color) {
      colorIndex = L.banks[0].colors.length;
      L.banks[0].colors.push(color);
    }
    L.movies[movie] = { children: [shape], blend: [blend], counts: [1], feo: L.fe.length, bank: 0 };
    L.fe.push(0, NONE, colorIndex);
    L.exports[name] = movie;
  }
  return L;
}

function item(name, extra = {}) {
  return { name, m: [1, 0, 0, 1, 0, 0], kind: 'tile', x: 0, y: 0, code: 'M', how: 'own', ...extra };
}

function scene(w, h, items, { floor = null, palette = [{ bg: [100, 50, 0] }] } = {}) {
  return { w, h, palette, ocean: [31, 151, 223], floor: floor || Array(h).fill('x'.repeat(w)), items };
}

function pixel(canvas, x, y) {
  return [...canvas.data.subarray((y * canvas.W + x) * 4, (y * canvas.W + x) * 4 + 4)];
}

function near(actual, expected, message) {
  assert.equal(actual.length, expected.length, message);
  actual.forEach((value, k) => assert.ok(Math.abs(value - expected[k]) <= EPS,
    `${message}: channel ${k} is ${value}, expected ${expected[k]}`));
}

// A canvas filled with one opaque colour.
function solid(W, H, rgb) {
  return canvasFromRGB(Buffer.from(Array(W * H).fill(rgb).flat()), W, H);
}

// Pixels (as "x,y") whose alpha is above zero.
function covered(canvas) {
  const out = [];
  for (let y = 0; y < canvas.H; y++) for (let x = 0; x < canvas.W; x++) {
    if (canvas.data[(y * canvas.W + x) * 4 + 3] > 0) out.push(`${x},${y}`);
  }
  return out;
}

function rect(x0, y0, x1, y1) {
  const out = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) out.push(`${x},${y}`);
  return out;
}

test('blend formulas on an opaque floor', () => {
  const atlas = atlasOf([60, 30, 0, 102]);
  const uv = uvOf(atlas, 0);
  const L = library({
    normal: { commands: [quad(0, 0, 20, 20, uv)], blend: 0 },
    multiply: { commands: [quad(0, 0, 20, 20, uv)], blend: 3 },
    add: { commands: [quad(0, 0, 20, 20, uv)], blend: 8 },
  });
  const expected = { normal: [180, 90, 30, 1], multiply: [167.0588, 71.7647, 30, 1], add: [255, 130, 50, 1] };
  for (const [name, value] of Object.entries(expected)) {
    const { canvas } = render(L, atlas, scene(1, 1, [item(name)]), { canvas: solid(20, 20, [200, 100, 50]), floor: false });
    near(pixel(canvas, 5, 5), value, name);
  }
});

test('a shadow over transparency stays as alpha 0.2 black', () => {
  const atlas = atlasOf([0, 0, 0, 51]);
  const L = library({ shadow: { commands: [quad(0, 0, 20, 20, uvOf(atlas, 0))], blend: 3 } });
  const { canvas } = render(L, atlas, scene(1, 1, [item('shadow')]), { canvas: newCanvas(20, 20) });
  near(pixel(canvas, 10, 10), [0, 0, 0, 0.2], 'shadow');
});

test('colour transform multiplies then adds, scaled by alpha', () => {
  const atlas = atlasOf([100, 0, 0, 255]);
  const L = library({ tinted: { commands: [quad(0, 0, 20, 20, uvOf(atlas, 0))], color: [127.5, 255, 255, 127.5, 20, 0, 0] } });
  const { canvas } = render(L, atlas, scene(1, 1, [item('tinted')]), { canvas: newCanvas(20, 20) });
  near(pixel(canvas, 3, 3), [35, 0, 0, 0.5], 'tinted');
});

test('fragments are not clamped to 255·a', () => {
  const atlas = atlasOf([51, 0, 0, 51]);
  const L = library({ glow: { commands: [quad(0, 0, 20, 20, uvOf(atlas, 0))], color: [255, 255, 255, 255, 255, 0, 0] } });
  const { canvas, items } = render(L, atlas, scene(1, 1, [item('glow')]), { canvas: newCanvas(20, 20) });
  near(pixel(canvas, 7, 7), [102, 0, 0, 0.2], 'glow');
  // The overflow comes from the colour transform's add, so it is counted.
  assert.ok(items[0].ctOverflowPx > 0);
  assert.equal(items[0].ctOverflowPx, 400);
});

test('a texel with colour but no alpha adds its colour', () => {
  const atlas = atlasOf([40, 20, 0, 0]);
  const L = library({
    normal: { commands: [quad(0, 0, 20, 20, uvOf(atlas, 0))] },
    multiply: { commands: [quad(0, 0, 20, 20, uvOf(atlas, 0))], blend: 3 },
    add: { commands: [quad(0, 0, 20, 20, uvOf(atlas, 0))], blend: 8 },
    faded: { commands: [quad(0, 0, 20, 20, uvOf(atlas, 0))], color: [255, 255, 255, 0, 90, 0, 0] },
  });
  const expected = { normal: [240, 120, 50, 1], multiply: [231.3725, 107.8431, 50, 1], add: [240, 120, 50, 1], faded: [200, 100, 50, 1] };
  for (const [name, value] of Object.entries(expected)) {
    const { canvas } = render(L, atlas, scene(1, 1, [item(name)]), { canvas: solid(20, 20, [200, 100, 50]), floor: false });
    near(pixel(canvas, 5, 5), value, name);
  }
  // Over transparency it has no alpha to show through.
  const { canvas } = render(L, atlas, scene(1, 1, [item('normal')]), { canvas: newCanvas(20, 20) });
  near(pixel(canvas, 5, 5), [40, 20, 0, 0], 'transparent');
  assert.ok(toRGBA8(canvas).every((value) => value === 0));
});

test('texture-only overflow without a colour transform is not counted', () => {
  // A texel whose rgb exceeds its alpha (texture compression error), drawn with no colour transform and
  // with an alpha-only one: src.r = 60 > 255·a, still drawn unclamped, but neither counts as overflow.
  const atlas = atlasOf([60, 0, 0, 51]);
  const L = library({
    plain: { commands: [quad(0, 0, 20, 20, uvOf(atlas, 0))] },
    faded: { commands: [quad(0, 0, 20, 20, uvOf(atlas, 0))], color: [255, 255, 255, 127.5, 0, 0, 0] },
  });
  const plain = render(L, atlas, scene(1, 1, [item('plain')]), { canvas: newCanvas(20, 20) });
  near(pixel(plain.canvas, 7, 7), [60, 0, 0, 0.2], 'plain');
  assert.equal(plain.items[0].ctOverflowPx, 0);
  const faded = render(L, atlas, scene(1, 1, [item('faded')]), { canvas: newCanvas(20, 20) });
  near(pixel(faded.canvas, 7, 7), [30, 0, 0, 0.1], 'faded');
  assert.equal(faded.items[0].ctOverflowPx, 0);
});

test('canvas channels clamp to 0..255 after each operation', () => {
  const atlas = atlasOf([60, 30, 0, 102], [0, 0, 0, 255]);
  const L = library({
    add: { commands: [quad(0, 0, 20, 20, uvOf(atlas, 0))], blend: 8 },
    halfBlack: { commands: [quad(0, 0, 20, 20, uvOf(atlas, 1))], color: [255, 255, 255, 127.5, 0, 0, 0] },
  });
  const once = render(L, atlas, scene(1, 1, [item('add')]), { canvas: solid(20, 20, [200, 100, 50]), floor: false });
  near(pixel(once.canvas, 0, 0), [255, 130, 50, 1], 'after the add');
  // Clamped after the add: 255·0.5 = 127.5. Clamped only at the end it would be 260·0.5 = 130.
  const twice = render(L, atlas, scene(1, 1, [item('add'), item('halfBlack')]), { canvas: solid(20, 20, [200, 100, 50]), floor: false });
  near(pixel(twice.canvas, 0, 0), [127.5, 65, 25, 1], 'after the add and the half black');
});

test('a six-point command draws as a strip', () => {
  const atlas = atlasOf([255, 255, 255, 255]);
  const [u, v] = uvOf(atlas, 0);
  // Triangles (0,1,2), (1,2,3), (2,3,4), (3,4,5) tile the rectangle [0,8]×[0,4]; a fan from vertex 0 or the
  // first quad alone would cover a different set or cover some pixels twice.
  const strip = { tex: 0, v: [[0, 0], [0, 4], [4, 0], [4, 4], [8, 0], [8, 4]].map(([x, y]) => [x, y, u, v]) };
  const L = library({ strip: { commands: [strip], color: [255, 255, 255, 127.5, 0, 0, 0] } });
  const { canvas } = render(L, atlas, scene(1, 1, [item('strip')]), { canvas: newCanvas(20, 20) });
  assert.deepEqual(covered(canvas), rect(0, 0, 8, 4));
  for (const key of rect(0, 0, 8, 4)) {
    const [x, y] = key.split(',').map(Number);
    assert.equal(pixel(canvas, x, y)[3], 0.5, `pixel ${key} is drawn exactly once`);
  }
});

test('top-left fill rule draws shared edges once', () => {
  const atlas = atlasOf([255, 255, 255, 255]);
  const [u, v] = uvOf(atlas, 0);
  // Every vertex sits on a pixel centre, so the outer edges and the shared diagonal x + y = 4 pass through
  // pixel centres; (2,1) and (1,2) lie on the diagonal. The same two triangles in three vertex orders (both
  // windings) must cover the same pixels, each once.
  const orders = {
    forward: [[0.5, 0.5], [3.5, 0.5], [0.5, 3.5], [3.5, 3.5]],
    reversed: [[3.5, 3.5], [0.5, 3.5], [3.5, 0.5], [0.5, 0.5]],
    transposed: [[0.5, 0.5], [0.5, 3.5], [3.5, 0.5], [3.5, 3.5]],
  };
  for (const [order, points] of Object.entries(orders)) {
    const L = library({ square: { commands: [{ tex: 0, v: points.map(([x, y]) => [x, y, u, v]) }], color: [255, 255, 255, 127.5, 0, 0, 0] } });
    const { canvas } = render(L, atlas, scene(1, 1, [item('square')]), { canvas: newCanvas(20, 20) });
    assert.deepEqual(covered(canvas), rect(0, 0, 3, 3), order);
    for (const key of rect(0, 0, 3, 3)) {
      const [x, y] = key.split(',').map(Number);
      assert.equal(pixel(canvas, x, y)[3], 0.5, `${order}: pixel ${key} is drawn exactly once`);
    }
  }
});

test('an edge shared by two commands in opposite directions is drawn once', () => {
  const atlas = atlasOf([255, 255, 255, 255]);
  const [u, v] = uvOf(atlas, 0);
  // The pixel centre (371.5, 15.5) lies on a→b: evaluated from a the edge function is exactly 0, from b it is
  // 2.7e-12, so only an edge evaluated from one fixed endpoint order keeps the two triangles consistent.
  const a = [43.285745, 116.0985];
  const b = [413.6290361774175, 2.5873437660593623];
  const triangle = (...points) => ({ tex: 0, v: points.map(([x, y]) => [x, y, u, v]) });
  const L = library({
    pair: { commands: [triangle(a, b, [413.6, 116.1]), triangle(b, a, [43.3, 2.6])], color: [255, 255, 255, 127.5, 0, 0, 0] },
  });
  const { canvas } = render(L, atlas, scene(21, 6, [item('pair')]), { canvas: newCanvas(420, 120) });
  assert.equal(pixel(canvas, 371, 15)[3], 0.5);
  for (let j = 3; j < canvas.data.length; j += 4) assert.ok(canvas.data[j] <= 0.5, `pixel ${(j - 3) / 4} drawn twice`);
});

test('texture coordinates interpolate across the triangle and sample bilinearly', () => {
  // 2×2 atlas: red, green / blue, white. u runs along x and v along y over a 20×20 quad.
  const atlas = { w: 2, h: 2, data: Uint8Array.from([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255]) };
  const L = library({ gradient: { commands: [{ tex: 0, v: [[0, 0, 0, 0], [20, 0, 1, 0], [0, 20, 0, 1], [20, 20, 1, 1]] }] } });
  const { canvas } = render(L, atlas, scene(1, 1, [item('gradient')]), { canvas: newCanvas(20, 20) });
  // Corners sit within half a texel of the atlas edge, where sampling clamps to the corner texel.
  near(pixel(canvas, 0, 0), [255, 0, 0, 1], 'top left');
  near(pixel(canvas, 19, 0), [0, 255, 0, 1], 'top right');
  near(pixel(canvas, 0, 19), [0, 0, 255, 1], 'bottom left');
  near(pixel(canvas, 19, 19), [255, 255, 255, 1], 'bottom right');
  // Pixel (9,0): u·2 = 0.95, 0.45 past the first texel centre → 0.55 red + 0.45 green.
  near(pixel(canvas, 9, 0), [140.25, 114.75, 0, 1], 'between the top texels');
  near(pixel(canvas, 0, 9), [140.25, 0, 114.75, 1], 'between the left texels');
  // Pixel (9,9): weights 0.3025, 0.2475, 0.2475, 0.2025.
  near(pixel(canvas, 9, 9), [128.775, 114.75, 114.75, 1], 'between all four');
});

test('items scale with unitX and unitY and clipping follows the scaled grid edge', () => {
  const atlas = atlasOf([255, 255, 255, 255]);
  const L = library({ wide: { commands: [quad(0, 0, 30, 30, uvOf(atlas, 0))] } });
  const draw = (alternative) => covered(render(L, atlas, scene(1, 1, [item('wide')]),
    { canvas: newCanvas(80, 60), unitX: 40, unitY: 30, alternative }).canvas);
  assert.deepEqual(draw(null), rect(0, 0, 60, 45));
  assert.deepEqual(draw('clip_right'), rect(0, 0, 40, 45));
  assert.deepEqual(draw('clip_bottom'), rect(0, 0, 60, 30));
});

test('floor checker uses round(BG×242/255) on even cells', () => {
  const palette = [{ bg: [100, 50, 0] }, { bg: [200, 10, 255] }];
  const s = scene(4, 2, [], { floor: ['00x1', 'o0x1'], palette });
  const { canvas } = render({}, atlasOf([0, 0, 0, 0]), s, { canvas: newCanvas(80, 40) });
  const at = (cx, cy) => pixel(canvas, cx * 20 + 10, cy * 20 + 10);
  assert.deepEqual(at(0, 0), [95, 47, 0, 1]);
  assert.deepEqual(at(1, 0), [100, 50, 0, 1]);
  assert.deepEqual(at(2, 0), [0, 0, 0, 0]);
  assert.deepEqual(at(3, 0), [200, 10, 255, 1]);
  assert.deepEqual(at(0, 1), [31, 151, 223, 1]);
  assert.deepEqual(at(1, 1), [95, 47, 0, 1]);
  assert.deepEqual(at(3, 1), [190, 9, 242, 1]);
  // The floor boundary follows the cell that holds each pixel centre.
  const shifted = render({}, atlasOf([0, 0, 0, 0]), scene(1, 1, [], { floor: ['0'] }), { canvas: newCanvas(22, 1), ox: 0.6, unitY: 1 });
  assert.deepEqual(covered(shifted.canvas), rect(1, 0, 21, 1));
});

test('a floor code outside the palette or unknown is an error', () => {
  const atlas = atlasOf([0, 0, 0, 0]);
  assert.throws(() => render({}, atlas, scene(1, 1, [], { floor: ['1'] }), { canvas: newCanvas(20, 20) }), /palette/);
  assert.throws(() => render({}, atlas, scene(1, 1, [], { floor: ['f'] }), { canvas: newCanvas(20, 20) }), /Unknown floor code f/);
});

test('an ocean fill covers the shadow of the row above', () => {
  const atlas = atlasOf([0, 0, 0, 51]);
  const L = library({ wall: { commands: [quad(0, 0, 20, 30, uvOf(atlas, 0))], blend: 3 } });
  const ocean = { name: '__ocean__', kind: 'ocean', x: 0, y: 1, code: 'o', fill: [31, 151, 223] };
  const withFill = scene(1, 2, [item('wall'), ocean], { floor: ['0', 'o'] });
  const { canvas, items } = render(L, atlas, withFill, { canvas: newCanvas(20, 40) });
  for (let y = 20; y < 40; y++) assert.deepEqual(pixel(canvas, 5, y), [31, 151, 223, 1], `row ${y}`);
  near(pixel(canvas, 5, 5), [76, 37.6, 0, 1], 'the shadow stays on the row above');
  assert.deepEqual(items[1], { blend8: false, ctOverflowPx: 0, textFields: 0, bounds: null });
  // Without the fill the shadow shows on the ocean.
  const noFill = render(L, atlas, scene(1, 2, [item('wall')], { floor: ['0', 'o'] }), { canvas: newCanvas(20, 40) });
  near(pixel(noFill.canvas, 5, 25), [24.8, 120.8, 178.4, 1], 'the shadow on the ocean');
  // With the floor off the fill paints nothing.
  const off = render(L, atlas, withFill, { canvas: newCanvas(20, 40), floor: false });
  near(pixel(off.canvas, 5, 25), [0, 0, 0, 0.2], 'only the shadow');
  assert.deepEqual(pixel(off.canvas, 5, 35), [0, 0, 0, 0]);
});

test('flatten composes matrices parent×child and one colour layer', () => {
  const L = {
    // root (2) → mid (3) with matrix P and colour C1; mid → shape 1 with matrix Q and colour C2.
    fe: [0, 1, 1, 0, 0, 0],
    banks: [{
      matrices: [[2, 0, 0, 2, 10, 0], [0, 1, -1, 0, 5, 0]],
      colors: [[127.5, 255, 255, 255, 20, 10, 0], [255, 51, 255, 127.5, 0, 30, 40]],
    }],
    exports: { root: 2 },
    shapes: { 1: [{ tex: 0, v: [[1, 1, 0.25, 0.75], [3, 1, 0.5, 0.75], [1, 2, 0.25, 1]] }] },
    movies: {
      2: { children: [3], blend: [0], counts: [1], feo: 3, bank: 0 },
      3: { children: [1], blend: [0], counts: [1], feo: 0, bank: 0 },
    },
    textFields: [],
  };
  const cmds = flatten(L, 'root');
  assert.equal(cmds.length, 1);
  // Q first (rotate a quarter turn, shift 5), then P (scale 2, shift 10): (1,1) → (4,1) → (18,2).
  assert.deepEqual(cmds[0].v, [[18, 2, 0.25, 0.75], [18, 6, 0.5, 0.75], [16, 2, 0.25, 1]]);
  // c' = (c·C2 + a2)·C1 + a1: mul = C2·C1, add = a2·C1 + a1, alpha multiplies only.
  near(cmds[0].mul, [0.5, 0.2, 1, 0.5], 'mul');
  near(cmds[0].add, [20, 40, 40], 'add');
  assert.equal(cmds[0].blend, 0);
  assert.equal(cmds[0].tex, 0);
  assert.deepEqual(Object.keys(cmds[0]).sort(), ['add', 'blend', 'mul', 'tex', 'v']);
  assert.deepEqual(bounds(cmds, [1, 0, 0, 1, 100, 200]), [116, 202, 118, 206]);
  assert.equal(flatten(L, 'missing'), null);
  assert.equal(flatten(L, 'constructor'), null);
});

test('a child blend of 0 inherits the parent blend', () => {
  const L = {
    // root 10 → [11 with blend 3, 12 with blend 8]; 11 → shape 1 (0); 12 → [shape 1 (0), shape 2 (3)].
    fe: [0, NONE, NONE, 1, NONE, NONE, 0, NONE, NONE, 0, NONE, NONE, 1, NONE, NONE],
    banks: [{ matrices: [], colors: [] }],
    exports: { root: 10 },
    shapes: { 1: [{ tex: 0, v: [[0, 0, 0, 0], [1, 0, 0, 0], [0, 1, 0, 0]] }], 2: [{ tex: 0, v: [[5, 0, 0, 0], [6, 0, 0, 0], [5, 1, 0, 0]] }] },
    movies: {
      10: { children: [11, 12], blend: [3, 8], counts: [2], feo: 0, bank: 0 },
      11: { children: [1], blend: [0], counts: [1], feo: 6, bank: 0 },
      12: { children: [1, 2], blend: [0, 3], counts: [2], feo: 9, bank: 0 },
    },
    textFields: [],
  };
  assert.deepEqual(flatten(L, 'root').map((c) => c.blend), [3, 8, 3]);
});

test('frames use t mod each clip frame count', () => {
  const shapeAt = (x) => [{ tex: 0, v: [[x, 0, 0, 0], [x + 1, 0, 0, 0], [x, 1, 0, 0]] }];
  const L = {
    // root 20 has 2 frames: frame 0 → movie 21, frame 1 → shape 5. Movie 21 has 3 frames → shapes 6, 7, 8.
    fe: [0, NONE, NONE, 1, NONE, NONE, 0, NONE, NONE, 1, NONE, NONE, 2, NONE, NONE],
    banks: [{ matrices: [], colors: [] }],
    exports: { root: 20 },
    shapes: { 5: shapeAt(5), 6: shapeAt(6), 7: shapeAt(7), 8: shapeAt(8) },
    movies: {
      20: { children: [21, 5], blend: [], counts: [1, 1], feo: 0, bank: 0 },
      21: { children: [6, 7, 8], blend: [], counts: [1, 1, 1], feo: 6, bank: 0 },
    },
    textFields: [],
  };
  const drawn = (frame) => flatten(L, 'root', frame).map((c) => c.v[0][0]);
  assert.deepEqual(drawn(0), [6]);
  assert.deepEqual(drawn(1), [5]);
  assert.deepEqual(drawn(2), [8]);
  assert.deepEqual(drawn(4), [7]); // root 4 mod 2 = 0, child 4 mod 3 = 1 (not 0)
  assert.deepEqual(drawn(5), [5]);
  assert.equal(flatten(L, 'root', 4), flatten(L, 'root', 4));
});

test('unknown child id throws, a text field child is skipped and counted', () => {
  const L = {
    // withText 30 → [shape 1, text 9]; nested 31 → movie 30; broken 32 → id 99.
    fe: [0, NONE, NONE, 1, NONE, NONE, 0, NONE, NONE, 0, NONE, NONE],
    banks: [{ matrices: [], colors: [] }],
    exports: { withText: 30, nested: 31, broken: 32 },
    shapes: { 1: [{ tex: 0, v: [[0, 0, 0.5, 0.5], [4, 0, 0.5, 0.5], [0, 4, 0.5, 0.5], [4, 4, 0.5, 0.5]] }] },
    movies: {
      30: { children: [1, 9], blend: [], counts: [2], feo: 0, bank: 0 },
      31: { children: [30], blend: [], counts: [1], feo: 6, bank: 0 },
      32: { children: [99], blend: [], counts: [1], feo: 9, bank: 0 },
    },
    textFields: [9],
  };
  const withText = flatten(L, 'withText');
  assert.equal(withText.length, 1);
  assert.equal(withText.textFields, 1);
  assert.equal(flatten(L, 'nested').textFields, 1);
  assert.throws(() => flatten(L, 'broken'), /Unknown child id 99/);
  const { items } = render(L, atlasOf([255, 255, 255, 255]), scene(1, 1, [item('withText')]), { canvas: newCanvas(20, 20) });
  assert.equal(items[0].textFields, 1);
  assert.deepEqual(items[0].bounds, [0, 0, 4, 4]);
});

test('a name missing from the library or a second texture is an error', () => {
  const atlas = atlasOf([255, 255, 255, 255]);
  const L = library({ other: { commands: [{ ...quad(0, 0, 4, 4, uvOf(atlas, 0)), tex: 1 }] } });
  assert.throws(() => render(L, atlas, scene(1, 1, [item('nope')]), { canvas: newCanvas(20, 20) }), /Item 0 \(nope\) is not in the library/);
  assert.throws(() => render(L, atlas, scene(1, 1, [item('other')]), { canvas: newCanvas(20, 20) }), /texture 1/);
  assert.throws(() => render(L, atlas, scene(1, 1, []), {}), /canvas/);
});

test('toRGBA8 unpremultiplies with rounding and leaves alpha 0 black', () => {
  const canvas = newCanvas(4, 1);
  canvas.data.set([63.75, 25.25, 10, 0.5, 10, 0, 0, 0, 102, 0, 0, 0.2, 100, 50, 25, 1]);
  assert.deepEqual([...toRGBA8(canvas)], [128, 51, 20, 128, 0, 0, 0, 0, 255, 0, 0, 51, 100, 50, 25, 255]);
});

test('toRGB8 lays the canvas over the background', () => {
  const canvas = newCanvas(2, 1);
  canvas.data.set([63.75, 25.25, 10, 0.5, 0, 0, 0, 0]);
  assert.deepEqual([...toRGB8(canvas, [100, 0, 200])], [114, 25, 110, 100, 0, 200]);
});

test('canvasFromRGB copies an opaque window of an RGB buffer', () => {
  const rgb = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]); // 3×2
  const canvas = canvasFromRGB(rgb, 3, 2, 1, 0, 2, 2);
  assert.deepEqual([canvas.W, canvas.H], [2, 2]);
  assert.deepEqual([...canvas.data], [4, 5, 6, 1, 7, 8, 9, 1, 13, 14, 15, 1, 16, 17, 18, 1]);
});

test('loadAtlas refuses a pixel hash that differs', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'compose-atlas-'));
  const file = path.join(dir, 'atlas.png');
  const raw = Buffer.from([200, 40, 90, 255, 10, 20, 30, 40]);
  await sharp(raw, { raw: { width: 2, height: 1, channels: 4 } }).png().toFile(file);
  const atlas = await loadAtlas(sharp, file, rgbaSha256(raw));
  assert.deepEqual([atlas.w, atlas.h, [...atlas.data]], [2, 1, [...raw]]);
  assert.deepEqual((await loadAtlas(sharp, file)).w, 2);
  await assert.rejects(loadAtlas(sharp, file, '0'.repeat(64)), /sha256/);
  fs.rmSync(dir, { recursive: true });
});

test('loadLibrary reads the JSON and adds a cache', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'compose-library-'));
  const file = path.join(dir, 'library.json');
  fs.writeFileSync(file, JSON.stringify(library({ dot: { commands: [quad(0, 0, 1, 1, [0.5, 0.5])] } })));
  const L = loadLibrary(file);
  assert.ok(L._cache instanceof Map);
  assert.equal(flatten(L, 'dot').length, 1);
  fs.rmSync(dir, { recursive: true });
});

test('each alternative switches exactly its rule', () => {
  const atlas = atlasOf([255, 255, 255, 255], [51, 0, 0, 51], [60, 30, 0, 102]);
  const L = library({
    right: { commands: [quad(30, 0, 50, 10, uvOf(atlas, 0))] },
    bottom: { commands: [quad(0, 30, 10, 50, uvOf(atlas, 0))] },
    glow: { commands: [quad(10, 10, 20, 20, uvOf(atlas, 1))], color: [255, 255, 255, 255, 255, 0, 0] },
    add: { commands: [quad(20, 10, 30, 20, uvOf(atlas, 2))], blend: 8 },
  });
  // A 2×2 grid with a 10 px margin on every side: cell (0,0) starts at canvas pixel (10,10).
  const s = scene(2, 2, ['right', 'bottom', 'glow', 'add'].map((name) => item(name)), { floor: ['00', '00'], palette: [{ bg: [100, 100, 100] }] });
  const draw = (alternative) => render(L, atlas, s, { canvas: newCanvas(60, 60), ox: 10, oy: 10, alternative });
  const base = draw(null);
  assert.deepEqual(base.items, [
    { blend8: false, ctOverflowPx: 0, textFields: 0, bounds: [30, 0, 50, 10] },
    { blend8: false, ctOverflowPx: 0, textFields: 0, bounds: [0, 30, 10, 50] },
    { blend8: false, ctOverflowPx: 100, textFields: 0, bounds: [10, 10, 20, 20] },
    { blend8: true, ctOverflowPx: 0, textFields: 0, bounds: [20, 10, 30, 20] },
  ]);
  const changed = (a, b) => {
    const out = [];
    for (let y = 0; y < a.H; y++) for (let x = 0; x < a.W; x++) {
      const j = (y * a.W + x) * 4;
      if ([0, 1, 2, 3].some((c) => Math.abs(a.data[j + c] - b.data[j + c]) > 1e-6)) out.push(`${x},${y}`);
    }
    return out;
  };
  const expected = {
    clip_right: rect(50, 10, 60, 20), // the part of 'right' past x = 40 units
    clip_bottom: rect(10, 50, 20, 60), // the part of 'bottom' past y = 40 units
    ct_clamp: rect(20, 20, 30, 30), // 'glow'
    blend8: rect(30, 20, 40, 30), // 'add'
  };
  for (const [alternative, pixels] of Object.entries(expected)) {
    const result = draw(alternative);
    assert.deepEqual(changed(base.canvas, result.canvas), pixels, alternative);
    assert.deepEqual(result.items, base.items, `${alternative} keeps the item facts`);
  }
  near(pixel(base.canvas, 25, 25), [178, 76, 76, 1], 'glow over the dark cell');
  near(pixel(draw('ct_clamp').canvas, 25, 25), [127, 76, 76, 1], 'glow clamped to 255·a');
  near(pixel(base.canvas, 35, 25), [160, 130, 100, 1], 'add over the light cell');
  near(pixel(draw('blend8').canvas, 35, 25), [120, 90, 60, 1], 'add drawn as normal');
  assert.deepEqual(pixel(draw('clip_right').canvas, 55, 15), [0, 0, 0, 0]);
  assert.throws(() => draw('nope'), /Unknown alternative nope/);
});
