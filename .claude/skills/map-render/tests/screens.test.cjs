const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const sharp = require('../scripts/sharp.cjs');
const { canvasFromRGB, render, toRGB8 } = require('../scripts/compose.cjs');
const {
  assetsRoot, readScreen, calibrate, regress, judge, classifyCells, scoreGrids, matchGrids, worstCells,
} = require('../scripts/screens.cjs');

const SCREENS_CJS = path.resolve(__dirname, '../scripts/screens.cjs');
const NONE = 0xFFFF;
const BORDER = [11, 75, 190];
const BG = [100, 150, 200];
const dark = (bg) => bg.map((c) => Math.round(c * 242 / 255));
// Premultiplied atlas texels: opaque orange, opaque green, a shadow, a red glow.
const TEXELS = [[230, 120, 20, 255], [10, 200, 90, 255], [0, 0, 0, 51], [60, 10, 10, 60]];
const ATLAS = { w: TEXELS.length, h: 1, data: Uint8Array.from(TEXELS.flat()) };

// Vertices in strip order; the texture runs from texel k0 at the left edge to k1 at the right edge.
function quad(x0, y0, x1, y1, k0, k1 = k0) {
  const u = (k) => (k + 0.5) / TEXELS.length;
  return { tex: 0, v: [[x0, y0, u(k0), 0.5], [x1, y0, u(k1), 0.5], [x0, y1, u(k0), 0.5], [x1, y1, u(k1), 0.5]] };
}

// Each name is a clip whose frame k draws commands[k] with one blend mode.
function library(entries) {
  const L = { fe: [], banks: [{ matrices: [], colors: [] }], exports: {}, shapes: {}, movies: {}, textFields: [] };
  let id = 1;
  for (const [name, { frames, blend = 0 }] of Object.entries(entries)) {
    const movie = { children: [], blend: [], counts: [], feo: L.fe.length, bank: 0 };
    for (const command of frames) {
      L.shapes[id] = [command];
      L.fe.push(movie.children.length, NONE, NONE);
      movie.children.push(id++);
      movie.blend.push(blend);
      movie.counts.push(1);
    }
    L.movies[id] = movie;
    L.exports[name] = id++;
  }
  return L;
}

const LIBRARY = library({
  wall: { frames: [quad(0, 0, 20, 20, 0)] },
  tall: { frames: [quad(0, -12, 20, 20, 0, 1)] },
  bush: { frames: [quad(2, 2, 18, 18, 1), quad(2, 2, 18, 18, 0)] },
  grow: { frames: [quad(8, 8, 12, 12, 1), quad(0, -15, 20, 20, 1)] },
  shade: { frames: [quad(0, 0, 20, 20, 2)], blend: 3 },
  glow: { frames: [quad(0, 0, 20, 20, 3)], blend: 8 },
  ring: { frames: [quad(4, 4, 16, 16, 1)] },
  goal: { frames: [quad(0, 0, 40, 20, 0)] },
  nothing: { frames: [] },
});

function item(name, x, y, extra = {}) {
  return { name, m: [1, 0, 0, 1, 20 * x, 20 * y], kind: 'tile', x, y, code: 'M', how: 'own', ...extra };
}

function ocean(x, y) {
  return { name: '__ocean__', fill: [31, 151, 223], m: [1, 0, 0, 1, 20 * x, 20 * y], kind: 'ocean', x, y, code: '.' };
}

function scene(w, h, items, { floor = null, palette = [{ bg: BG }] } = {}) {
  return { id: 7, w, h, palette, ocean: [31, 151, 223], floor: floor || Array(h).fill('0'.repeat(w)), items };
}

// A screen of one colour.
function plain(width, height, rgb = BORDER) {
  return { width, height, data: Buffer.from(Array(width * height).fill(rgb).flat()) };
}

// A game screen showing the scene: the map on a screen of the border colour, saved as 8-bit colours.
function draw(S, calib, { width = 200, height = 150, alternative = null } = {}) {
  const canvas = canvasFromRGB(plain(width, height).data, width, height);
  render(LIBRARY, ATLAS, S, { canvas, ox: calib.ox, oy: calib.oy, unitX: calib.px, unitY: calib.py, alternative });
  return { width, height, data: toRGB8(canvas) };
}

function paint(screen, x0, y0, x1, y1, rgb) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) screen.data.set(rgb, (y * screen.width + x) * 3);
}

const CALIB = { ox: 31.37, oy: 18.64, px: 13.4, py: 12.7 };

// A judge input: the measured values and the baseline they are compared with (cells in tenths).
const measured = (change = {}) => ({ mapMean: 1, objective: { '1,0': 2 }, cells: [[0.1, 2, null]], ...change });
const recorded = (change = {}) => ({ mapMean: 1, objective: { '1,0': 2 }, cells: [[1, 20, null]], ...change });

test('judge passes at exactly +0.05 and +2 and fails just above them', () => {
  for (const base of [0, 0.068, 0.1, 0.35, 0.7, 1.1]) {
    const baseline = recorded({ mapMean: base, objective: { '1,2': base, '3,4': 5 } });
    const at = (mean, cell) => judge(measured({ mapMean: mean, objective: { '1,2': cell, '3,4': 5 } }), baseline);
    const exactMean = +(base + 0.05).toFixed(3);
    const exactCell = +(base + 2).toFixed(3);
    assert.deepEqual(at(exactMean, exactCell), { passed: true, reasons: [] });
    assert.deepEqual(at(base, base), { passed: true, reasons: [] });
    assert.deepEqual(at(0, 0), { passed: true, reasons: [] });
    const mean = at(+(base + 0.051).toFixed(3), base);
    assert.equal(mean.passed, false);
    assert.equal(mean.reasons.length, 1);
    assert.match(mean.reasons[0], /map mean/);
    const cell = at(base, +(base + 2.01).toFixed(3));
    assert.equal(cell.passed, false);
    assert.equal(cell.reasons.length, 1);
    assert.match(cell.reasons[0], /1,2/);
  }
});

test('judge passes a cell at exactly +0.5 and fails just above it', () => {
  for (let base = 0; base <= 60; base++) {
    const at = (error) => judge(measured({ cells: [[0.1, error, null]] }), recorded({ cells: [[1, base, null]] }));
    assert.deepEqual(at(+(base / 10 + 0.5).toFixed(3)), { passed: true, reasons: [] });
    assert.deepEqual(at(0), { passed: true, reasons: [] }); // a cell may get better
    const worse = at(+(base / 10 + 0.501).toFixed(3));
    assert.equal(worse.passed, false);
    assert.deepEqual(worse.reasons, [`1 cell is more than 0.5 above its baseline: 1,0 ${+(base / 10 + 0.501).toFixed(3)} (${base / 10})`]);
  }
});

test('judge names the worst five cells in the order of their change and counts them all', () => {
  const cells = [[1, 2, 3], [4, 5, 6], [7, null, 0.2]];
  const result = { mapMean: 0, objective: {}, cells };
  const baseline = { mapMean: 0, objective: {}, cells: [[0, 0, 0], [40, 49, 0], [0, null, 2]] };
  const { passed, reasons } = judge(result, baseline);
  assert.equal(passed, false);
  assert.deepEqual(reasons, ['5 cells are more than 0.5 above their baseline: 0,2 7 (0); 2,1 6 (0); 2,0 3 (0); 1,0 2 (0); 0,0 1 (0)']);
  // The change counts, not the error.
  const changed = judge({ mapMean: 0, objective: {}, cells: [[9, 3, 5]] }, { mapMean: 0, objective: {}, cells: [[80, 0, 30]] });
  assert.deepEqual(changed.reasons, ['3 cells are more than 0.5 above their baseline: 1,0 3 (0); 2,0 5 (3); 0,0 9 (8)']);
  const many = { mapMean: 0, objective: {}, cells: [Array.from({ length: 8 }, (_, x) => x + 1)] };
  const [reason] = judge(many, { mapMean: 0, objective: {}, cells: [Array(8).fill(0)] }).reasons;
  assert.match(reason, /^8 cells are .*: 7,0 8 \(0\); 6,0 7 \(0\); 5,0 6 \(0\); 4,0 5 \(0\); 3,0 4 \(0\)$/);
});

test('judge fails on cells of another size or with other empty cells', () => {
  const cases = {
    'one row more': [[[0.1, 2, null], [0, 0, 0]], [[1, 20, null]]],
    'one row less': [[[0.1, 2, null]], [[1, 20, null], [0, 0, 0]]],
    'one column more': [[[0.1, 2, null, 0]], [[1, 20, null]]],
    'one column less': [[[0.1, 2]], [[1, 20, null]]],
    'a later row that is shorter': [[[0.1, 2, null], [0, 0, 0]], [[1, 20, null], [0, 0]]],
    'a later row that is longer': [[[0.1, 2, null], [0, 0, 0]], [[1, 20, null], [0, 0, 0, 0]]],
    'an empty baseline': [[[0.1, 2, null]], []],
    'a cell without a baseline': [[[0.1, 2, 0]], [[1, 20, null]]],
    'a baseline without a cell': [[[0.1, null, null]], [[1, 20, null]]],
    'a value that is not a number': [[[0.1, NaN, null]], [[1, 20, null]]],
    'a baseline that is not a number': [[[0.1, 2, null]], [[1, 'x', null]]],
  };
  for (const [name, [cells, base]] of Object.entries(cases)) {
    const { passed, reasons } = judge(measured({ cells }), recorded({ cells: base }));
    assert.equal(passed, false, name);
    assert.equal(reasons.length, 1, name);
    assert.match(reasons[0], /re-baseline/, name);
  }
});

test('judge reports every objective cell that got worse, not only the first', () => {
  const result = judge(measured({ mapMean: 2, objective: { a: 5, b: 1, c: 9 } }), recorded({ objective: { a: 1, b: 1, c: 1 } }));
  assert.equal(result.passed, false);
  assert.equal(result.reasons.length, 3);
});

test('judge fails on a new objective cell', () => {
  const { passed, reasons } = judge(measured({ objective: { '1,0': 2, '5,6': 0 } }), recorded());
  assert.equal(passed, false);
  assert.equal(reasons.length, 1);
  assert.match(reasons[0], /5,6: new objective cell; re-baseline/);
});

test('judge fails when an objective cell of the baseline is no longer drawn', () => {
  const { passed, reasons } = judge(measured({ objective: {} }), recorded());
  assert.equal(passed, false);
  assert.match(reasons[0], /1,0: .*no longer drawn/);
});

test('judge fails on a value that is not a number', () => {
  assert.equal(judge(measured(), recorded()).passed, true);
  for (const mapMean of [NaN, null, -Infinity, undefined]) assert.equal(judge(measured({ mapMean }), recorded()).passed, false);
  assert.equal(judge(measured({ objective: { '1,0': null } }), recorded()).passed, false);
});

test('classifyCells marks floor, covered and mixed cells', () => {
  // Cells of 10×10 px; the middle 40% of a cell is the 5×5 px square 3..7.
  const screen = plain(45, 35);
  const box = [5, 5, 45, 25];
  const cell = (x, y) => [5 + 10 * x, 5 + 10 * y];
  const fill = (x, y, rgb, count = 25) => {
    const [x0, y0] = cell(x, y);
    for (let k = 0; k < count; k++) paint(screen, x0 + 3 + k % 5, y0 + 3 + Math.floor(k / 5), x0 + 4 + k % 5, y0 + 4 + Math.floor(k / 5), rgb);
  };
  fill(0, 0, dark(BG));
  fill(1, 0, BG.map((c) => c + 3)); // within the tolerance
  fill(2, 0, [BG[0], BG[1] + 4, BG[2]]); // one channel out of it
  fill(3, 0, BG, 20); // 80%
  fill(0, 1, BG, 19);
  fill(1, 1, BG, 5); // 20%
  fill(2, 1, BG, 4);
  fill(3, 1, [BG[0] - 3, BG[1], BG[2]]);
  const classify = (tol) => classifyCells(screen.data, 45, 35, 4, 2, box, BG, tol);
  assert.deepEqual(classify(3), ['LL?L', 'mm?L']);
  assert.deepEqual(classify(2), ['L??L', 'mm??']);
  assert.deepEqual(classify(4)[0], 'LLLL');
  fill(2, 0, [BG[0], BG[1], BG[2] + 4]);
  fill(3, 0, [BG[0] + 4, BG[1], BG[2]]);
  assert.deepEqual(classify(3)[0], 'LL??');
  // Pixels outside the screen are not floor, and a row does not continue on the next one.
  const floor = plain(45, 35, BG);
  assert.deepEqual(classifyCells(floor.data, 45, 35, 4, 2, [30, 5, 70, 25], BG, 3), ['Lm??', 'Lm??']);
  assert.deepEqual(classifyCells(floor.data, 45, 35, 4, 2, [-20, 20, 20, 60], BG, 3), ['??LL', '????']);
});

const event = (id, theme, bg, disabled = false) => ({ id, theme, mode: 'Knockout', disabled, bg });

test('scoreGrids ranks the matching grid first with its gap', () => {
  const cells = ['??L', 'L?L', 'Lm?'];
  const grids = {
    // Two solids shown as floor, and one covered '.' that is not above a solid.
    Solid: { rows: ['MMM', 'M..', '..X'], events: [] },
    Match: { rows: ['MM.', '.X.', '..F'], events: [event(1, 'A', BG)] },
    // The covered '.' at (1, 0) is above a solid (its overhang); the one at (1, 1) is not.
    Open: { rows: ['M..', '...', '..M'], events: [] },
    Wide: { rows: ['....', '....', '....'], events: [] },
    Short: { rows: ['...', '...'], events: [] },
    Symbols: { rows: ['1J.', '.D.', '..V'], events: [] }, // letters that are neither '.' nor solid cost nothing
  };
  const ranking = scoreGrids(cells, grids);
  assert.deepEqual(ranking.map(({ map, score }) => [map, score]),
    [['Match', 0], ['Symbols', 0], ['Open', 2], ['Solid', 3]]);
  assert.deepEqual(ranking.find(({ map }) => map === 'Match').events, [event(1, 'A', BG)]);
  const { top, gap, compared } = matchGrids(cells, { Match: grids.Match, Solid: grids.Solid, Open: grids.Open, Wide: grids.Wide }, BG, 3);
  assert.deepEqual([top[0].map, gap, compared], ['Match', 2, 3]);
  assert.equal(matchGrids(cells, { Match: grids.Match }, BG, 3).gap, null);
});

test('a covered floor cell above a solid is its overhang, and the last row has nothing below', () => {
  const overhang = { A: { rows: ['.', 'M'], events: [] }, B: { rows: ['.', '.'], events: [] }, C: { rows: ['M', '.'], events: [] } };
  const score = (cells) => Object.fromEntries(scoreGrids(cells, overhang).map(({ map, score: s }) => [map, s]));
  assert.deepEqual(score(['?', '?']), { A: 0, B: 2, C: 1 });
  assert.deepEqual(score(['L', 'L']), { A: 1, B: 0, C: 1 });
  assert.deepEqual(score(['m', 'm']), { A: 0, B: 0, C: 0 });
});

test('matchGrids shows at most eight maps and breaks a tie by the floor colour', () => {
  const rows = ['M.'];
  const grids = {
    Other: { rows, events: [event(1, 'Red', [200, 0, 0])] },
    Unknown: { rows, events: [event(2, 'Gone', null)] },
    Same: { rows, events: [event(3, 'Red', [200, 0, 0], true), event(4, 'Blue', [BG[0] + 2, BG[1], BG[2]])] },
    Empty: { rows, events: [] },
    Worse: { rows: ['.M'], events: [event(5, 'Blue', BG)] },
  };
  for (let k = 0; k < 8; k++) grids[`Bad${k}`] = { rows: ['.M'], events: [] };
  const { top, gap, compared } = matchGrids(['?L'], grids, BG, 3);
  assert.deepEqual([top.length, gap, compared], [8, 0, 13]);
  assert.deepEqual(top.slice(0, 4).map(({ map }) => map), ['Same', 'Unknown', 'Empty', 'Other']);
  assert.deepEqual(top[0].events.map(({ id, sameFloor, disabled, theme, bg }) => [id, sameFloor, disabled, theme, bg]),
    [[3, false, true, 'Red', [200, 0, 0]], [4, true, false, 'Blue', [BG[0] + 2, BG[1], BG[2]]]]);
  assert.equal(top.find(({ map }) => map === 'Unknown').events[0].sameFloor, null);
  assert.equal(top[4].score, 2);
  // A colour never beats a better score.
  assert.equal(matchGrids(['?L'], { Worse: grids.Worse, Other: grids.Other }, BG, 3).top[0].map, 'Other');
});

const ITEMS = [
  item('wall', 1, 1), item('tall', 4, 0), item('bush', 2, 3, { frame: 1 }), item('shade', 5, 2), item('glow', 6, 3),
  item('tall', 0, 4), item('tall', 1, 4), item('nothing', 3, 3), ocean(7, 4),
  item('ring', 3, 2, { kind: 'object' }), item('goal', 6, 0, { kind: 'goal' }),
];
const FLOOR = ['00000000', '00000000', '00000000', 'x0000000', '000000xo'];
// value for every cell, null where FLOOR is 'x'.
const gridOf = (value) => FLOOR.map((row) => [...row].map((code) => (code === 'x' ? null : value)));

test('regress on a synthetic screen equal to the render is 0', () => {
  const S = scene(8, 5, ITEMS, { floor: FLOOR });
  const result = regress(S, LIBRARY, ATLAS, draw(S, CALIB), CALIB);
  assert.equal(result.mapMean, 0);
  assert.deepEqual(result.cells, gridOf(0));
  assert.deepEqual(result.objective, { '3,2': 0, '6,0': 0 });
  // The placement counts: the same screen at a swapped or shifted calibration differs.
  const { ox, oy, px, py } = CALIB;
  for (const other of [{ ox: oy, oy: ox, px, py }, { ox, oy, px: py, py: px }, { ox: ox + 1, oy, px, py }]) {
    assert.ok(regress(S, LIBRARY, ATLAS, draw(S, CALIB), other).mapMean > 0.5);
  }
});

test('regress measures the inner pixels of each cell', () => {
  const S = scene(8, 5, ITEMS, { floor: FLOOR });
  const screen = draw(S, CALIB);
  const add = (x0, y0, x1, y1, delta) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (let c = 0; c < 3; c++) screen.data[(y * screen.width + x) * 3 + c] += delta[c];
  };
  // Cell (2, 1) spans x 58.17..71.57 and y 31.34..44.04: its inner pixels are 59..70 and 32..43.
  add(59, 32, 71, 44, [9, 0, -6]);
  // The pixel columns and rows its edges run through belong to no cell.
  add(58, 31, 59, 45, [90, 90, 90]);
  add(71, 31, 72, 45, [90, 90, 90]);
  // One inner pixel of (3, 2), the ring's cell.
  add(75, 47, 76, 48, [12, 0, 0]);
  // The 'x' cell (0, 3), where the wall below reaches into it.
  add(32, 57, 44, 69, [40, 40, 40]);
  const { cells, mapMean, objective } = regress(S, LIBRARY, ATLAS, screen, CALIB);
  // (3, 2) spans x 71.57..84.97 and y 44.04..56.74: 12 × 11 inner pixels.
  const ring = +(12 / (12 * 11 * 3)).toFixed(3);
  assert.deepEqual([cells[1][2], cells[2][3]], [5, ring]);
  assert.deepEqual(objective, { '3,2': ring, '6,0': 0 });
  assert.equal(cells.flat().filter((value) => value > 0).length, 2);
  // The 'x' cells are left out: outside the art they show the screen itself.
  assert.deepEqual([cells[3][0], cells[4][6]], [null, null]);
  assert.equal(mapMean, +((5 + ring) / 38).toFixed(3));
  // An objective on an 'x' cell is still measured.
  const onX = { ...S, items: [...ITEMS, item('ring', 0, 3, { kind: 'object' })] };
  assert.ok(regress(onX, LIBRARY, ATLAS, screen, CALIB).objective['0,3'] > 10);
});

test('regress draws what leaves the field and the ocean', () => {
  const S = scene(8, 5, ITEMS, { floor: FLOOR });
  const result = (without) => regress({ ...S, items: ITEMS.filter((it) => it !== without) }, LIBRARY, ATLAS, draw(S, CALIB), CALIB);
  assert.ok(result(ITEMS[1]).cells[0][4] > 5);
  assert.ok(result(ITEMS[6]).cells[3][1] > 5); // the tall wall's top lies in the cell above
  assert.ok(result(ITEMS[3]).cells[2][5] > 1);
  // The ocean item covers what the row above spilled onto its cell, and the frame of an item counts.
  const spill = { ...S, items: [item('tall', 7, 4, { m: [1, 0, 0, 1, 140, 70] }), ocean(7, 4)] };
  assert.equal(regress(spill, LIBRARY, ATLAS, draw(spill, CALIB), CALIB).mapMean, 0);
  assert.ok(regress({ ...spill, items: spill.items.slice(0, 1) }, LIBRARY, ATLAS, draw(spill, CALIB), CALIB).cells[4][7] > 5);
  assert.ok(regress({ ...S, items: ITEMS.map((it) => (it.frame ? { ...it, frame: 0 } : it)) }, LIBRARY, ATLAS, draw(S, CALIB), CALIB).cells[3][2] > 5);
});

test('regress refuses a field that is not on the screen', () => {
  const S = scene(8, 5, ITEMS);
  const screen = draw(S, CALIB);
  for (const calib of [{ ...CALIB, ox: -1 }, { ...CALIB, oy: -1 }, { ...CALIB, ox: 100 }, { ...CALIB, oy: 100 }, { ...CALIB, px: NaN }]) {
    assert.throws(() => regress(S, LIBRARY, ATLAS, screen, calib), /does not fit/);
  }
  assert.throws(() => regress(S, LIBRARY, ATLAS, screen, { ox: 2, oy: 2, px: 0.9, py: 0.9 }), /no whole pixel/);
});

test('on a screen made from the alternative, the hit cells score lower with the alternative', () => {
  // A render alternative: the glow (blend 8) drawn as blend 0.
  const S = scene(8, 5, ITEMS, { floor: FLOOR });
  const glow = draw(S, CALIB, { alternative: 'blend8' });
  const candidate = regress(S, LIBRARY, ATLAS, glow, CALIB).cells[3][6];
  const alternative = regress(S, LIBRARY, ATLAS, glow, CALIB, 'blend8').cells[3][6];
  assert.ok(alternative < candidate, `${alternative} < ${candidate}`);
  assert.equal(alternative, 0);
  // A scene alternative: another name in the hit cell.
  const other = { ...S, items: S.items.map((it) => (it.name === 'wall' ? { ...it, name: 'bush' } : it)) };
  const screen = draw(other, CALIB);
  const [own, alt] = [S, other].map((drawn) => regress(drawn, LIBRARY, ATLAS, screen, CALIB).cells[1][1]);
  assert.ok(alt < own, `${alt} < ${own}`);
});

test('worstCells lists the worst field cells with everything drawn over them', () => {
  const S = scene(8, 5, [...ITEMS, item('tall', 4, 2)], { floor: FLOOR });
  const cells = Array.from({ length: 5 }, (_, y) => Array.from({ length: 8 }, (_, x) => x + 8 * y));
  cells[3][0] = cells[4][6] = null; // the 'x' cells
  cells[1][4] = 700; // under the overhang of the wall below
  cells[1][1] = 600;
  cells[4][7] = 500;
  cells[0][0] = 500;
  const worst = worstCells(cells, S, LIBRARY);
  assert.equal(worst.length, 10);
  assert.deepEqual(worst.slice(0, 5), [
    { cell: [4, 1], error: 700, names: ['tall'] },
    { cell: [1, 1], error: 600, names: ['wall'] },
    { cell: [0, 0], error: 500, names: [] },
    { cell: [7, 4], error: 500, names: ['__ocean__'] },
    { cell: [5, 4], error: 37, names: [] },
  ]);
  assert.deepEqual(worstCells([[0, 0, 3]], scene(3, 1, []), LIBRARY), [{ cell: [2, 0], error: 3, names: [] }]);
  // The frame an item draws decides what it reaches.
  const names = (frame) => worstCells([[1], [0]], scene(1, 2, [item('grow', 0, 1, { frame })]), LIBRARY)[0].names;
  assert.deepEqual([names(0), names(1)], [[], ['grow']]);
});

function near(actual, expected, tolerance) {
  for (const key of ['ox', 'oy', 'px', 'py']) {
    assert.ok(Math.abs(actual[key] - expected[key]) <= tolerance, `${key} is ${actual[key]}, expected ${expected[key]}`);
  }
}

test('calibrate finds the placement from the floor and the border', () => {
  const walls = [item('wall', 1, 1), item('tall', 4, 2), item('bush', 2, 3), ocean(5, 5), item('wall', 9, 7)];
  const floor = Array(8).fill('0000000000').map((row, y) => (y === 5 ? '00000o0000' : row));
  const S = scene(10, 8, walls, { floor });
  const screen = draw(S, CALIB);
  const found = calibrate(S, LIBRARY, screen, { lossy: false });
  near(found, CALIB, 0.2);
  assert.ok(Math.abs(found.ox + 10 * found.px - (CALIB.ox + 10 * CALIB.px)) < 0.6);
  assert.ok(found.score < 0.5, `score ${found.score}`);
  assert.equal(regress(S, LIBRARY, ATLAS, screen, found).mapMean < 0.5, true);
  assert.deepEqual(Object.keys(found), ['ox', 'oy', 'px', 'py', 'score']);
});

test('calibrate starts from the floor cells even when they do not reach the corner of the map', () => {
  const floor = Array.from({ length: 8 }, (_, y) => (y < 2 ? 'xxxxxxxxxx' : 'xx00000000'));
  const S = scene(10, 8, [item('wall', 4, 3)], { floor });
  const found = calibrate(S, LIBRARY, draw(S, CALIB));
  near(found, CALIB, 0.6);
  assert.ok(found.score < 0.5, `score ${found.score}`);
});

test('calibrate reads the floor colours of every zone', () => {
  // Every cell of the first zone holds art, so only the second zone's cells are plain floor.
  const palette = [{ bg: BG }, { bg: [40, 60, 30] }];
  const rings = Array.from({ length: 40 }, (_, k) => item('ring', k % 5, Math.floor(k / 5)));
  const S = scene(10, 8, rings, { floor: Array(8).fill('0000011111'), palette });
  const { score } = calibrate(S, LIBRARY, draw(S, CALIB));
  assert.ok(score < 0.5, `score ${score}`);
});

test('calibrate allows for lossy colours only when asked', () => {
  const S = scene(10, 8, [item('wall', 1, 1)]);
  const screen = draw(S, CALIB);
  for (let k = 0; k < screen.data.length; k++) screen.data[k] = Math.max(0, Math.min(255, screen.data[k] + (k * 7 % 13) - 6));
  near(calibrate(S, LIBRARY, screen, { lossy: true }), CALIB, 0.3);
  // Something else on the screen that is almost floor-coloured does not mislead an exact calibration.
  const decoy = draw(S, CALIB);
  paint(decoy, 190, 140, 198, 148, BG.map((c) => c + 8));
  near(calibrate(S, LIBRARY, decoy), CALIB, 0.2);
  assert.ok(calibrate(S, LIBRARY, decoy, { lossy: true }).score > 5);
});

test('calibrate needs floor cells that no art touches', () => {
  const S = scene(2, 1, [item('wall', 0, 0), item('wall', 1, 0)]);
  assert.throws(() => calibrate(S, LIBRARY, draw(S, CALIB)), /no floor cell/);
  assert.throws(() => calibrate(scene(2, 1, []), LIBRARY, plain(50, 50)), /no pixel/);
});

test('readScreen reads RGB pixels', async () => {
  const raw = Buffer.from([1, 2, 3, 40, 50, 60]);
  const png = await sharp(raw, { raw: { width: 2, height: 1, channels: 3 } }).png().toBuffer();
  assert.deepEqual(await readScreen(sharp, png), { width: 2, height: 1, data: raw });
  const alpha = await sharp(raw, { raw: { width: 2, height: 1, channels: 3 } }).ensureAlpha().png().toBuffer();
  assert.deepEqual((await readScreen(sharp, alpha)).data, raw);
});

test('assetsRoot is the .assets folder of the main checkout', () => {
  const common = execFileSync('git', ['-C', __dirname, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' });
  assert.equal(assetsRoot(), path.join(path.dirname(common.trim()), '.assets'));
});

// ---- the command line

// A folder with an assets root, the library, the atlas and scenes; add() makes a screen entry and its file.
async function workspace(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'screens-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const file = (name) => path.join(dir, name);
  for (const folder of ['assets', 'scenes', 'other-scenes']) fs.mkdirSync(file(folder));
  fs.writeFileSync(file('library.json'), JSON.stringify(LIBRARY));
  await sharp(Buffer.from(TEXELS.flat()), { raw: { width: TEXELS.length, height: 1, channels: 4 } }).png().toFile(file('atlas.png'));
  const S = scene(8, 5, ITEMS, { floor: FLOOR });
  const entries = [];
  const save = async (name, image) => {
    const bytes = await sharp(image.data, { raw: { width: image.width, height: image.height, channels: 3 } }).png().toBuffer();
    fs.writeFileSync(file(`assets/${name}`), bytes);
    return bytes;
  };
  const grids = {}; // the cell baselines by screen number
  const write = () => {
    fs.writeFileSync(file('screens.json'), `${JSON.stringify({ version: 1, screens: entries }, null, 2)}\n`);
    fs.writeFileSync(file('screens-cells.json'), JSON.stringify({ version: 1, screens: grids }));
  };
  const add = async (number, change = {}, image = draw(S, CALIB), cells = gridOf(0)) => {
    const bytes = await save(`${number}.png`, image);
    entries.push({
      screen: number, file: `${number}.png`, sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
      data: { version: '70.648', commit: 'c'.repeat(40) }, event: 7, calib: CALIB,
      baseline: { mapMean: 0, objective: { '3,2': 0, '6,0': 0 } }, ...change,
    });
    if (cells) grids[number] = cells;
    write();
    return entries.at(-1);
  };
  fs.writeFileSync(file('scenes/7.json'), JSON.stringify(S));
  const cli = (...args) => {
    const result = spawnSync('node', [SCREENS_CJS, ...args, '--assets', file('assets')], { encoding: 'utf8' });
    return { ...result, reply: result.stdout ? JSON.parse(result.stdout) : null };
  };
  const run = (...args) => cli('regress', '--screens', file('screens.json'), '--scenes', file('scenes'), '--library',
    file('library.json'), '--atlas', file('atlas.png'), '--version', '70.648', ...args);
  const stored = () => JSON.parse(fs.readFileSync(file('screens.json'), 'utf8')).screens;
  const storedCells = () => JSON.parse(fs.readFileSync(file('screens-cells.json'), 'utf8')).screens;
  return { dir, file, S, add, save, cli, run, stored, storedCells, entries, grids, write };
}

test('regress compares every screen of the version with its own baseline', async (t) => {
  const { S, add, run } = await workspace(t);
  await add(15);
  await add(16, { data: { version: '71.1', commit: 'd'.repeat(40) }, event: 99 });
  await add(17, { data: null, baseline: null, event: 99 });
  const bad = draw(S, CALIB);
  paint(bad, 72, 45, 84, 56, [0, 0, 0]);
  await add(18, {}, bad);
  const { status, reply, stderr } = run();
  assert.equal(stderr, '');
  assert.equal(status, 1);
  assert.equal(reply.passed, false);
  assert.deepEqual(Object.keys(reply.screens), ['15', '18']);
  assert.deepEqual(Object.keys(reply.screens[15]), ['mapMean', 'worst', 'passed', 'reasons', 'cells']);
  assert.deepEqual([reply.screens[15].mapMean, reply.screens[15].passed, reply.screens[15].reasons], [0, true, []]);
  assert.deepEqual(reply.screens[15].cells, gridOf(0));
  assert.equal(reply.screens[18].passed, false);
  assert.ok(reply.screens[18].reasons.some((reason) => reason.includes('3,2')));
  assert.deepEqual(reply.screens[18].worst[0].cell, [3, 2]);
  assert.deepEqual(reply.screens[18].worst[0].names, ['ring']);
  assert.ok(reply.screens[18].mapMean > 0.05);

  const only = run('--only', '15');
  assert.deepEqual([only.status, only.reply.passed, Object.keys(only.reply.screens)], [0, true, ['15']]);
});

test('a cell that got worse fails the screen although its map mean and objectives hold', async (t) => {
  const { S, add, run } = await workspace(t);
  const screen = draw(S, CALIB);
  paint(screen, 59, 32, 61, 36, [0, 0, 0]); // 8 of the 144 inner pixels of cell (2, 1)
  const base = { mapMean: 1, objective: { '3,2': 0, '6,0': 0 } };
  await add(15, { baseline: base }, screen);
  const measuredCell = regress(S, LIBRARY, ATLAS, screen, CALIB).cells[1][2];
  assert.ok(measuredCell > 1 && measuredCell < 10);
  const { status, reply } = run();
  assert.deepEqual([status, reply.passed, reply.screens[15].passed], [1, false, false]);
  assert.deepEqual(reply.screens[15].reasons, [`1 cell is more than 0.5 above its baseline: 2,1 ${measuredCell} (0)`]);
  // The same screen against a cell baseline that knows it.
  const known = gridOf(0);
  known[1][2] = Math.round(measuredCell * 10);
  await add(16, { baseline: base }, screen, known);
  assert.equal(run('--only', '16').reply.screens[16].passed, true);
});

test('a screen without a baseline of both kinds is measured but does not pass', async (t) => {
  const { file, add, run, grids, write } = await workspace(t);
  await add(15, { baseline: null });
  const alone = run();
  assert.deepEqual([alone.status, alone.reply.passed], [1, false]);
  assert.deepEqual([alone.reply.screens[15].mapMean, alone.reply.screens[15].passed, alone.reply.screens[15].reasons], [0, null, []]);
  // A map mean without cells is no baseline either.
  await add(17, {}, undefined, null);
  assert.deepEqual([run('--only', '17').status, run('--only', '17').reply.screens[17].passed], [1, null]);
  grids[17] = gridOf(0);
  write();
  assert.equal(run('--only', '17').reply.screens[17].passed, true);
  fs.unlinkSync(file('screens-cells.json'));
  assert.equal(run('--only', '17').reply.screens[17].passed, null);
  grids[17] = [[0]];
  write();
  assert.match(run('--only', '17').reply.screens[17].reasons[0], /re-baseline/);
  delete grids[17];
  write();
  await add(16);
  const { status, reply } = run();
  assert.deepEqual([status, reply.passed, reply.screens[15].passed, reply.screens[16].passed], [0, true, null, true]);
});

test('a screen number that is listed twice is an error', async (t) => {
  const { add, run } = await workspace(t);
  await add(15);
  await add(16);
  assert.equal(run().status, 0);
  await add(15, { data: { version: '71.1', commit: 'd'.repeat(40) } });
  const { status, reply, stderr } = run();
  assert.deepEqual([status, reply], [2, null]);
  assert.match(stderr, /Screen 15 is listed twice/);
  assert.equal(run('--only', '16').status, 2);
});

test('no screen of the version is not a pass', async (t) => {
  const { add, run } = await workspace(t);
  await add(15, { data: { version: '71.1', commit: 'd'.repeat(40) } });
  const { status, reply } = run();
  assert.deepEqual([status, reply], [1, { passed: false, screens: {} }]);
  assert.match(run('--write-baseline').stderr, /not written/);
  const only = run('--only', '15');
  assert.notEqual(only.status, 0);
  assert.match(only.stderr, /15/);
});

test('a missing or changed screen and a missing or broken scene fail with their path and the others still run', async (t) => {
  const { file, add, run, save, S } = await workspace(t);
  await add(15);
  await add(16);
  await add(17);
  await add(18, { event: 8 });
  await add(19, { event: 9 });
  fs.unlinkSync(file('assets/16.png'));
  const other = draw(S, CALIB);
  other.data[0] ^= 1; // a pixel of the border, which no cell measures
  await save('17.png', other);
  fs.writeFileSync(file('scenes/9.json'), JSON.stringify({ ...S, items: [item('unknown', 0, 0)] }));
  const { status, reply, stderr } = run();
  assert.deepEqual([status, reply.passed, stderr], [1, false, '']);
  assert.deepEqual(Object.values(reply.screens).map(({ passed }) => passed), [true, false, false, false, false]);
  assert.deepEqual(reply.screens[16], {
    mapMean: null, worst: null, passed: false, reasons: [`Screen file is missing: ${file('assets/16.png')}`], cells: null,
  });
  assert.deepEqual(reply.screens[17].reasons, [`Screen file differs from its recorded sha256: ${file('assets/17.png')}`]);
  assert.deepEqual(reply.screens[18].reasons, ['Scene is missing: 8.json']);
  assert.match(reply.screens[19].reasons[0], /unknown/);
});

test('--write-baseline records what regress measured for the chosen screens only', async (t) => {
  const { S, file, add, run, stored, storedCells } = await workspace(t);
  const worse = draw(S, CALIB);
  paint(worse, 72, 45, 84, 56, [0, 0, 0]);
  await add(15, { baseline: null, note: 'kept' }, worse, null);
  await add(16, { baseline: null }, undefined, gridOf(7));
  await add(17, { baseline: null, data: { version: '71.1', commit: 'd'.repeat(40) } }, undefined, gridOf(8));
  const before = stored();
  const { status, reply } = run('--only', '15', '--write-baseline');
  assert.deepEqual([status, reply.passed, reply.screens[15].passed], [0, true, true]);
  const now = regress(S, LIBRARY, ATLAS, worse, CALIB);
  const after = stored();
  assert.ok(now.objective['3,2'] > 5);
  assert.deepEqual(after[0], { ...before[0], baseline: { mapMean: now.mapMean, objective: now.objective } });
  assert.deepEqual(after.slice(1), before.slice(1));
  assert.equal(fs.readFileSync(file('screens.json'), 'utf8'), `${JSON.stringify({ version: 1, screens: after }, null, 2)}\n`);
  // The cells are whole tenths, one line per screen, and only the chosen screen's change.
  const tenths = now.cells.map((row) => row.map((error) => (error === null ? null : Math.round(error * 10))));
  assert.deepEqual(storedCells(), { 15: tenths, 16: gridOf(7), 17: gridOf(8) });
  assert.ok(tenths.flat().some((value) => value > 100));
  const line = (value) => JSON.stringify(value);
  assert.equal(fs.readFileSync(file('screens-cells.json'), 'utf8'),
    `{"version":1,"screens":{\n"15":${line(tenths)},\n"16":${line(gridOf(7))},\n"17":${line(gridOf(8))}\n}}\n`);
  assert.equal(run('--only', '15').status, 0);
  run('--write-baseline');
  assert.deepEqual(stored().map(({ baseline }) => baseline?.mapMean), [now.mapMean, 0, undefined]);
  assert.deepEqual(storedCells(), { 15: tenths, 16: gridOf(0), 17: gridOf(8) });
  assert.deepEqual(fs.readdirSync(path.dirname(file('x'))).filter((name) => name.endsWith('.tmp')), []);
  // Without a cells file one is made.
  fs.unlinkSync(file('screens-cells.json'));
  assert.equal(run('--only', '16', '--write-baseline').status, 0);
  assert.deepEqual(storedCells(), { 16: gridOf(0) });
});

test('--write-baseline writes nothing when a screen failed or an alternative is drawn', async (t) => {
  const { file, add, run } = await workspace(t);
  await add(15, { baseline: null });
  await add(16, { baseline: null });
  fs.unlinkSync(file('assets/16.png'));
  const files = () => ['screens.json', 'screens-cells.json'].map((name) => fs.readFileSync(file(name), 'utf8')).join();
  const before = files();
  const { status, reply } = run('--write-baseline');
  assert.deepEqual([status, reply.passed], [1, false]);
  assert.match(run('--write-baseline').stderr, /not written/);
  assert.equal(files(), before);
  const alternative = run('--only', '15', '--write-baseline', '--alternative', 'blend8');
  assert.notEqual(alternative.status, 0);
  assert.match(alternative.stderr, /alternative/);
  assert.equal(files(), before);
});

test('--alternative draws the render alternative and --scenes the scene alternative', async (t) => {
  const { S, file, add, run } = await workspace(t);
  await add(15, {}, draw(S, CALIB, { alternative: 'blend8' }));
  const cells = (...args) => run(...args).reply.screens[15].cells;
  assert.ok(cells()[3][6] > 0);
  assert.equal(cells('--alternative', 'blend8')[3][6], 0);
  const unknown = run('--alternative', 'nonsense');
  assert.equal(unknown.status, 1);
  assert.match(unknown.reply.screens[15].reasons[0], /nonsense/);
  fs.writeFileSync(file('other-scenes/7.json'), JSON.stringify({ ...S, items: [] }));
  assert.equal(cells()[1][1], 0);
  assert.ok(cells('--scenes', file('other-scenes'))[1][1] > 0);
});

test('the calibrate command fails when the score says that the placement is wrong', async (t) => {
  const { file, save, cli } = await workspace(t);
  const S = scene(10, 8, [item('wall', 1, 1)]);
  fs.writeFileSync(file('scene.json'), JSON.stringify(S));
  const calibrated = async (screen, ...extra) => {
    await save('a.png', screen);
    return cli('calibrate', '--screen', 'a.png', '--scene', file('scene.json'), '--library', file('library.json'), ...extra);
  };
  const exact = await calibrated(draw(S, CALIB));
  assert.deepEqual([exact.status, exact.stderr, exact.reply.score < 0.5], [0, '', true]);
  // An almost floor-coloured patch misleads the first guess of a lossy calibration only.
  const decoy = draw(S, CALIB);
  paint(decoy, 190, 140, 198, 148, BG.map((c) => c + 8));
  assert.equal((await calibrated(decoy)).status, 0);
  const wrong = await calibrated(decoy, '--lossy');
  assert.equal(wrong.status, 1);
  assert.ok(wrong.reply.score > 5, `score ${wrong.reply.score}`);
  assert.match(wrong.stderr, new RegExp(`^The calibration score ${wrong.reply.score} is above 5\\b.*\n$`));
  // Noise that a lossy screen has passes only as a lossy one.
  const noisy = draw(S, CALIB);
  for (let k = 0; k < noisy.data.length; k++) noisy.data[k] = Math.max(0, Math.min(255, noisy.data[k] + (k * 5 % 7) - 3));
  const lossy = await calibrated(noisy, '--lossy');
  assert.deepEqual([lossy.status, lossy.stderr], [0, '']);
  assert.ok(lossy.reply.score > 1 && lossy.reply.score < 5, `score ${lossy.reply.score}`);
  const strict = await calibrated(noisy);
  assert.equal(strict.status, 1);
  assert.match(strict.stderr, /is above 1\b/);
  near(lossy.reply, CALIB, 0.3);
});

test('calibrate and match print JSON', async (t) => {
  const { file, save, cli } = await workspace(t);
  const S = scene(10, 8, [item('wall', 1, 1), item('wall', 4, 2)]);
  await save('a.png', draw(S, CALIB));
  fs.writeFileSync(file('scene.json'), JSON.stringify(S));
  const calibrated = cli('calibrate', '--screen', 'a.png', '--scene', file('scene.json'), '--library', file('library.json'));
  assert.equal(calibrated.stderr, '');
  near(calibrated.reply, CALIB, 0.2);
  const rows = Array.from({ length: 8 }, (_, y) => [...'..........'].map((c, x) => ((x === 1 && y === 1) || (x === 4 && y === 2) ? 'M' : c)).join(''));
  fs.writeFileSync(file('grids.json'), JSON.stringify({
    Empty: { rows: Array(8).fill('..........'), events: [] }, Right: { rows, events: [event(3, 'A', BG)] },
  }));
  const args = ['match', '--screen', file('assets/a.png'), '--grids', file('grids.json'), '--calib', JSON.stringify(CALIB), '--w', '10', '--h', '8', '--bg', BG.join(',')];
  const { reply, status } = cli(...args);
  assert.equal(status, 0);
  assert.deepEqual([reply.top.map(({ map, score }) => [map, score]), reply.gap, reply.compared], [[['Right', 0], ['Empty', 2]], 2, 2]);
  assert.equal(reply.top[0].events[0].sameFloor, true);
  fs.writeFileSync(file('calib.json'), JSON.stringify(CALIB));
  args[args.indexOf('--calib') + 1] = file('calib.json');
  assert.deepEqual(cli(...args).reply, reply);
  assert.notEqual(cli(...args, '--tol', 'x').status, 0);
  assert.notEqual(cli('match', '--screen', 'a.png').status, 0);
  assert.notEqual(cli('nonsense').status, 0);
});
