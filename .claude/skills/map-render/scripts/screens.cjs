#!/usr/bin/env node
// Game screens. calibrate places a map's grid on a screen, match finds the map a screen shows, and regress composes
// the scene at the screen's scale and compares it with the screen cell by cell against the committed baselines.
// A screen is {width, height, data: RGB8}, a calibration {ox, oy, px, py}: the screen pixel of cell (0, 0)'s
// top-left corner and the pixels per cell.
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { parseArgs } = require('node:util');
const { loadLibrary, loadAtlas, flatten, bounds, render, canvasFromRGB } = require('./compose.cjs');
const { UNIT } = require('./output_format.cjs');

const MAP_TOLERANCE = 0.05;
const OBJECTIVE_TOLERANCE = 2;
const CELL_TOLERANCE = 0.5; // the same input always measures the same, so this much means a rule or the art changed
const EPSILON = 1e-9; // an error exactly at its tolerance passes whatever the float sum of the two is
const WORST = 10;
const NAMED = 5; // cells a reason names
const TOP = 8;
const CANVAS_MARGIN = 2;
const BORDER = [11, 75, 190]; // the game's border around the map
const BORDER_WIDTH = 3;
// Largest calibration score of a right placement. Lossless screens 15-27: 0 when right, 51 and 72 when wrong; lossy
// screens 1-14: 1.1 to 3.4 when right, 41 and more when wrong.
const CALIBRATED = { lossless: 1, lossy: 5 };
// Letters whose art covers the middle of their cell.
const SOLID = new Set('MXYCITBNEFWRaoÀÁÂÃ');

const round3 = (value) => +value.toFixed(3);
const clamp8 = (value) => Math.max(0, Math.min(255, Math.round(value)));
const darker = (bg) => bg.map((c) => Math.round(c * 242 / 255));
const cellKey = (x, y) => `${x},${y}`;

// <main checkout>/.assets, also from a worktree (environment.assets_root).
function assetsRoot() {
  const common = execFileSync('git', ['-C', __dirname, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' });
  return path.join(path.dirname(common.trim()), '.assets');
}

async function readScreen(sharp, bytes) {
  const { data, info } = await sharp(bytes).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data };
}

// ---- what a scene draws

// Unit bounds of an item's art, or null for a fill and for a name that draws nothing.
function itemBounds(L, it) {
  const cmds = it.fill ? null : flatten(L, it.name, it.frame ?? 0);
  return cmds && cmds.length ? bounds(cmds, it.m) : null;
}

// Cells the item's art reaches, inside the grid or not.
function reachedCells(L, it) {
  if (it.fill) return [[it.x, it.y]];
  const box = itemBounds(L, it);
  if (!box) return [];
  const [x0, y0, x1, y1] = box;
  const out = [];
  for (let y = Math.floor(y0 / UNIT); y <= Math.floor((y1 - 1e-6) / UNIT); y++) {
    for (let x = Math.floor(x0 / UNIT); x <= Math.floor((x1 - 1e-6) / UNIT); x++) out.push([x, y]);
  }
  return out;
}

// ---- calibrate

// Summed-area table of f(x, y) over a W×H grid.
function areaTable(W, H, f) {
  const S = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      row += f(x, y);
      S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row;
    }
  }
  return S;
}

// Places the scene's grid on the screen from its untouched floor cells and the border band beside them. Both axes
// are searched in turn over a shrinking range; where the score is flat (whole pixels) the middle is taken.
// The score is the mean colour error of the best 90% of those cells and bands; above CALIBRATED the search started from
// a wrong guess (floor colours elsewhere on the screen, or another map). lossy widens the first guess's colour tolerance.
function calibrate(scene, L, screen, { lossy = false } = {}) {
  const { width: W, height: H, data } = screen;
  const touched = new Set(scene.items.flatMap((it) => reachedCells(L, it)).map(([x, y]) => cellKey(x, y)));
  const colourOf = (x, y) => {
    const entry = scene.palette[scene.floor[y][x]];
    return entry && ((x + y) % 2 === 0 ? darker(entry.bg) : entry.bg);
  };
  const floor = [];
  for (let y = 0; y < scene.h; y++) {
    for (let x = 0; x < scene.w; x++) {
      const colour = colourOf(x, y);
      if (colour) floor.push({ x, y, colour });
    }
  }
  const pure = floor.filter(({ x, y }) => !touched.has(cellKey(x, y)));
  if (!pure.length) throw new Error('The scene has no floor cell that no art touches');

  const tables = new Map();
  const errorTable = (colour) => {
    const key = colour.join();
    if (!tables.has(key)) {
      tables.set(key, areaTable(W, H, (x, y) => {
        const q = (y * W + x) * 3;
        return (Math.abs(data[q] - colour[0]) + Math.abs(data[q + 1] - colour[1]) + Math.abs(data[q + 2] - colour[2])) / 3;
      }));
    }
    return tables.get(key);
  };
  // Mean error over a pixel rectangle; 255 when it is empty or leaves the screen.
  const meanError = (colour, x0, y0, x1, y1) => {
    if (x0 < 0 || y0 < 0 || x1 > W || y1 > H || x1 <= x0 || y1 <= y0) return 255;
    const S = errorTable(colour);
    const R = W + 1;
    return (S[y1 * R + x1] - S[y0 * R + x1] - S[y1 * R + x0] + S[y0 * R + x0]) / ((x1 - x0) * (y1 - y0));
  };
  const score = (c) => {
    const errors = [];
    for (const { x, y, colour } of pure) {
      // The pixels whose centre lies in the cell.
      const x0 = Math.ceil(c.ox + x * c.px - 0.5);
      const x1 = Math.ceil(c.ox + (x + 1) * c.px - 0.5);
      const y0 = Math.ceil(c.oy + y * c.py - 0.5);
      const y1 = Math.ceil(c.oy + (y + 1) * c.py - 0.5);
      errors.push(meanError(colour, x0, y0, x1, y1));
      if (x === 0) errors.push(meanError(BORDER, x0 - BORDER_WIDTH, y0, x0, y1));
      if (x === scene.w - 1) errors.push(meanError(BORDER, x1, y0, x1 + BORDER_WIDTH, y1));
      if (y === 0) errors.push(meanError(BORDER, x0, y0 - BORDER_WIDTH, x1, y0));
      if (y === scene.h - 1) errors.push(meanError(BORDER, x0, y1, x1, y1 + BORDER_WIDTH));
    }
    errors.sort((a, b) => a - b);
    const kept = errors.slice(0, Math.max(1, Math.floor(errors.length * 0.9)));
    return kept.reduce((sum, error) => sum + error, 0) / kept.length;
  };

  // First guess: the box of the floor-coloured pixels over the columns and rows of the floor cells.
  const tolerance = lossy ? 10 : 3;
  const colours = scene.palette.flatMap(({ bg }) => [bg, darker(bg)]);
  const box = [W, H, -1, -1];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const q = (y * W + x) * 3;
      if (colours.some((c) => near(data, q, c, tolerance))) {
        box[0] = Math.min(box[0], x);
        box[1] = Math.min(box[1], y);
        box[2] = Math.max(box[2], x);
        box[3] = Math.max(box[3], y);
      }
    }
  }
  if (box[2] < 0) throw new Error('The screen has no pixel of a floor colour');
  const xs = floor.map(({ x }) => x);
  const ys = floor.map(({ y }) => y);
  const [c0, c1, r0, r1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const p = ((box[2] - box[0] + 1) / (c1 - c0 + 1) + (box[3] - box[1] + 1) / (r1 - r0 + 1)) / 2;
  let best = { ox: box[0] - c0 * p, oy: box[1] - r0 * p, px: p, py: p };
  // [offset range, pitch range, offset steps, pitch steps] of each pass.
  for (const [offset, pitch, offsets, pitches] of [[0.5 * p, 0.03 * p, 41, 41], [2, 0.01 * p, 41, 41],
    [0.5, 0.002 * p, 41, 41], [0.7, 0.003 * p, 71, 71], [0.7, 0.003 * p, 71, 71]]) {
    for (const [o, q] of [['ox', 'px'], ['oy', 'py'], ['ox', 'px'], ['oy', 'py']]) {
      const found = [];
      for (let i = 0; i < offsets; i++) {
        for (let j = 0; j < pitches; j++) {
          const at = {
            ...best,
            [o]: best[o] - offset + 2 * offset * i / (offsets - 1),
            [q]: best[q] - pitch + 2 * pitch * j / (pitches - 1),
          };
          found.push({ at, error: score(at) });
        }
      }
      const lowest = Math.min(...found.map(({ error }) => error));
      const ties = found.filter(({ error }) => error <= lowest + 1e-6);
      const middle = (key) => ties.reduce((sum, { at }) => sum + at[key], 0) / ties.length;
      best = { ...best, [o]: middle(o), [q]: middle(q) };
    }
  }
  return { ...best, score: round3(score(best)) };
}

// ---- regress

// Composes the scene over the screen at the screen's scale and measures every cell: cells[y][x] is the mean absolute
// error of the cell's inner pixels over the three channels (0..255), null where the floor is 'x' (there the canvas
// shows the screen itself). mapMean is the mean of cells, objective the errors of the cells that hold an object or a
// goal. Values are rounded to three decimals.
function regress(scene, L, atlas, screen, calib, alternative = null) {
  const { ox, oy, px, py } = calib;
  const { width: W, height: H, data } = screen;
  if (!(ox >= 0 && oy >= 0 && ox + scene.w * px <= W && oy + scene.h * py <= H)) {
    throw new Error(`The ${scene.w}x${scene.h} field does not fit on the ${W}x${H} screen at this calibration`);
  }
  const box = [0, 0, scene.w * UNIT, scene.h * UNIT];
  for (const it of scene.items) {
    const reach = itemBounds(L, it);
    if (reach) reach.forEach((value, k) => { box[k] = k < 2 ? Math.min(box[k], value) : Math.max(box[k], value); });
  }
  const left = Math.max(0, Math.floor(ox + box[0] / UNIT * px) - CANVAS_MARGIN);
  const top = Math.max(0, Math.floor(oy + box[1] / UNIT * py) - CANVAS_MARGIN);
  const right = Math.min(W, Math.ceil(ox + box[2] / UNIT * px) + CANVAS_MARGIN);
  const bottom = Math.min(H, Math.ceil(oy + box[3] / UNIT * py) + CANVAS_MARGIN);
  const canvas = canvasFromRGB(data, W, H, left, top, right - left, bottom - top);
  render(L, atlas, scene, { canvas, ox: ox - left, oy: oy - top, unitX: px, unitY: py, alternative });

  const cellError = (x, y) => {
    // The inner pixels: a pixel the cell's edge runs through belongs to no cell.
    const x0 = Math.ceil(ox + x * px);
    const x1 = Math.floor(ox + (x + 1) * px);
    const y0 = Math.ceil(oy + y * py);
    const y1 = Math.floor(oy + (y + 1) * py);
    if (x1 <= x0 || y1 <= y0) throw new Error(`Cell (${x}, ${y}) holds no whole pixel at this calibration`);
    let sum = 0;
    for (let sy = y0; sy < y1; sy++) {
      for (let sx = x0; sx < x1; sx++) {
        const j = ((sy - top) * canvas.W + sx - left) * 4;
        const q = (sy * W + sx) * 3;
        for (let c = 0; c < 3; c++) sum += Math.abs(clamp8(canvas.data[j + c]) - data[q + c]);
      }
    }
    return round3(sum / ((x1 - x0) * (y1 - y0) * 3));
  };
  const cells = Array.from({ length: scene.h }, (_, y) => Array.from({ length: scene.w },
    (__, x) => (scene.floor[y][x] === 'x' ? null : cellError(x, y))));
  const measured = cells.flat().filter((error) => error !== null);
  const marks = scene.items.filter(({ kind }) => kind === 'object' || kind === 'goal');
  return {
    mapMean: round3(measured.reduce((sum, error) => sum + error, 0) / measured.length),
    cells,
    objective: Object.fromEntries(marks.map(({ x, y }) => [cellKey(x, y), cells[y][x] ?? cellError(x, y)])),
  };
}

// The cell baseline a result records: whole tenths, null where the floor is 'x'.
const tenths = (cells) => cells.map((row) => row.map((error) => (error === null ? null : Math.round(error * 10))));

// Whether value is a number at most tolerance above base.
const within = (value, base, tolerance) => Number.isFinite(value) && value - base <= tolerance + EPSILON;

// Why the cells are worse than their baseline (whole tenths of the same grid), as reasons.
function judgeCells(cells, baseline) {
  const comparable = (error, base) => (error === null ? base === null : Number.isFinite(error) && Number.isInteger(base));
  if (cells.length !== baseline.length || cells.some((row, y) => row.length !== baseline[y].length)) {
    return ['the cells are not those of the cell baseline; re-baseline'];
  }
  const flat = cells.flatMap((row, y) => row.map((error, x) => ({ cell: cellKey(x, y), error, base: baseline[y][x] })));
  const odd = flat.filter(({ error, base }) => !comparable(error, base));
  if (odd.length) return [`${odd[0].cell}: the cell and its baseline are not both measured; re-baseline`];
  const worse = flat.filter(({ error, base }) => error !== null && !within(error, base / 10, CELL_TOLERANCE))
    .sort((a, b) => (b.error - b.base / 10) - (a.error - a.base / 10)); // stable: row by row
  if (!worse.length) return [];
  const named = worse.slice(0, NAMED).map(({ cell, error, base }) => `${cell} ${error} (${base / 10})`);
  const count = worse.length === 1 ? '1 cell is' : `${worse.length} cells are`;
  return [`${count} more than ${CELL_TOLERANCE} above ${worse.length === 1 ? 'its' : 'their'} baseline: ${named.join('; ')}`];
}

// Whether a regress result is no worse than its baseline {mapMean, objective, cells: whole tenths}.
function judge(result, baseline) {
  const reasons = [];
  if (!within(result.mapMean, baseline.mapMean, MAP_TOLERANCE)) {
    reasons.push(`map mean ${result.mapMean} is more than ${MAP_TOLERANCE} above the baseline ${baseline.mapMean}`);
  }
  for (const [key, error] of Object.entries(result.objective)) {
    if (!Object.hasOwn(baseline.objective, key)) {
      reasons.push(`${key}: new objective cell; re-baseline`);
    } else if (!within(error, baseline.objective[key], OBJECTIVE_TOLERANCE)) {
      reasons.push(`${key}: objective cell error ${error} is more than ${OBJECTIVE_TOLERANCE} above the baseline ${baseline.objective[key]}`);
    }
  }
  for (const key of Object.keys(baseline.objective)) {
    if (!Object.hasOwn(result.objective, key)) reasons.push(`${key}: the objective cell is no longer drawn; re-baseline`);
  }
  reasons.push(...judgeCells(result.cells, baseline.cells));
  return { passed: reasons.length === 0, reasons };
}

// The field cells with the largest errors and the names drawn over each, in drawing order.
function worstCells(cells, scene, L) {
  const names = new Map();
  for (const it of scene.items) {
    for (const [x, y] of reachedCells(L, it)) {
      const key = cellKey(x, y);
      names.set(key, [...names.get(key) ?? [], it.name]);
    }
  }
  return cells
    .flatMap((row, y) => row.map((error, x) => ({ cell: [x, y], error, names: names.get(cellKey(x, y)) ?? [] })))
    .filter(({ error }) => error > 0) // an 'x' cell has none
    .sort((a, b) => b.error - a.error || a.cell[1] - b.cell[1] || a.cell[0] - b.cell[0])
    .slice(0, WORST);
}

// ---- match

function near(rgb, q, colour, tolerance) {
  return Math.abs(rgb[q] - colour[0]) <= tolerance && Math.abs(rgb[q + 1] - colour[1]) <= tolerance && Math.abs(rgb[q + 2] - colour[2]) <= tolerance;
}

// One string per row of the w×h grid that fills box [x0, y0, x1, y1] of a W×H RGB8 screen: a cell is 'L' when at
// least 80% of its middle (40% of each side) is a floor colour, '?' (covered) below 20%, else 'm'.
function classifyCells(rgb, W, H, w, h, box, bg, tol) {
  const [x0, y0, x1, y1] = box;
  const cw = (x1 - x0) / w;
  const ch = (y1 - y0) / h;
  const colours = [bg, darker(bg)];
  const isFloor = (x, y) => x >= 0 && y >= 0 && x < W && y < H && colours.some((colour) => near(rgb, (y * W + x) * 3, colour, tol));
  return Array.from({ length: h }, (_, gy) => Array.from({ length: w }, (__, gx) => {
    let count = 0;
    let floor = 0;
    for (let y = Math.round(y0 + (gy + 0.3) * ch); y <= Math.round(y0 + (gy + 0.7) * ch); y++) {
      for (let x = Math.round(x0 + (gx + 0.3) * cw); x <= Math.round(x0 + (gx + 0.7) * cw); x++) {
        count++;
        if (isFloor(x, y)) floor++;
      }
    }
    const share = floor / count;
    return share >= 0.8 ? 'L' : share < 0.2 ? '?' : 'm';
  }).join(''));
}

// Every grid of the cells' size, best first. The score counts the solid cells that show floor and the '.' cells that
// are covered without a solid below them (whose overhang would cover them). grids is `layout.py grids`.
function scoreGrids(cells, grids) {
  const out = [];
  for (const [map, { rows, events }] of Object.entries(grids)) {
    if (rows.length !== cells.length || rows.some((row) => row.length !== cells[0].length)) continue;
    let score = 0;
    rows.forEach((row, y) => [...row].forEach((code, x) => {
      const seen = cells[y][x];
      if (SOLID.has(code) ? seen === 'L' : code === '.' && seen === '?' && !SOLID.has(rows[y + 1]?.[x])) score++;
    }));
    out.push({ map, score, events });
  }
  return out.sort((a, b) => a.score - b.score || (a.map < b.map ? -1 : 1));
}

// {compared, gap, top}: the ranking with a tie broken by the floor colour. An event's sameFloor is whether its theme's
// floor is the screen's, null when the event has no floor colour to compare. gap is second score − first score.
function matchGrids(cells, grids, bg, tol) {
  const colourRank = ({ events }) => (events.some(({ sameFloor }) => sameFloor) ? 0 : events.some(({ sameFloor }) => sameFloor === null) ? 1 : 2);
  const ranking = scoreGrids(cells, grids).map((entry) => ({
    ...entry,
    events: entry.events.map((event) => ({ ...event, sameFloor: event.bg ? near(event.bg, 0, bg, tol) : null })),
  }));
  ranking.sort((a, b) => a.score - b.score || colourRank(a) - colourRank(b)); // stable: equal colours keep their order
  return { compared: ranking.length, gap: ranking.length > 1 ? ranking[1].score - ranking[0].score : null, top: ranking.slice(0, TOP) };
}

// ---- command line

const failedScreen = (reason) => ({ mapMean: null, worst: null, passed: false, reasons: [reason], cells: null });

// Where the cell baselines of a screens file are: screens.json -> screens-cells.json.
const cellsFile = (file) => path.join(path.dirname(file), `${path.basename(file, '.json')}-cells.json`);

// Screen number -> cell baseline.
function readCells(file) {
  return fs.existsSync(cellsFile(file)) ? JSON.parse(fs.readFileSync(cellsFile(file), 'utf8')).screens : {};
}

// One line per screen.
function cellsText(cells) {
  const lines = Object.entries(cells).map(([number, rows]) => `"${number}":${JSON.stringify(rows)}`);
  return `{"version":1,"screens":{\n${lines.join(',\n')}\n}}\n`;
}

// One screen's reply entry and, when it could be measured, the baseline it would record. A screen is compared only
// when it has both a baseline and a cell baseline.
async function runScreen(sharp, entry, cellBaseline, { scenes, L, atlas, assets, alternative }) {
  const file = path.resolve(assets, entry.file);
  if (!fs.existsSync(file)) return { reply: failedScreen(`Screen file is missing: ${file}`) };
  const bytes = fs.readFileSync(file);
  if (crypto.createHash('sha256').update(bytes).digest('hex') !== entry.sha256) {
    return { reply: failedScreen(`Screen file differs from its recorded sha256: ${file}`) };
  }
  const name = `${entry.event}.json`;
  if (!fs.existsSync(path.join(scenes, name))) return { reply: failedScreen(`Scene is missing: ${name}`) };
  try {
    const scene = JSON.parse(fs.readFileSync(path.join(scenes, name), 'utf8'));
    const result = regress(scene, L, atlas, await readScreen(sharp, bytes), entry.calib, alternative);
    const { passed, reasons } = entry.baseline && cellBaseline
      ? judge(result, { ...entry.baseline, cells: cellBaseline })
      : { passed: null, reasons: [] };
    const { mapMean, cells } = result;
    return { reply: { mapMean, worst: worstCells(cells, scene, L), passed, reasons, cells }, result };
  } catch (error) {
    return { reply: failedScreen(error.message) };
  }
}

// {passed, screens}: passed is true only when at least one screen was compared with its baselines and none failed. A
// screen without them is measured, with passed null.
async function regressCommand(values, assets) {
  const { screens: file, scenes, library, atlas, version, only, alternative = null, 'write-baseline': write = false } = values;
  need(values, ['screens', 'scenes', 'library', 'atlas', 'version']);
  if (write && alternative !== null) throw new Error('--write-baseline records the candidate; it takes no --alternative');
  const sharp = require('./sharp.cjs');
  const document = JSON.parse(fs.readFileSync(file, 'utf8'));
  const numbers = document.screens.map(({ screen }) => screen);
  const twice = numbers.find((number, index) => numbers.indexOf(number) !== index);
  if (twice !== undefined) throw new Error(`${file}: Screen ${twice} is listed twice`);
  const cells = readCells(file);
  const chosen = document.screens.filter(({ screen, data }) => data?.version === version && (only === undefined || String(screen) === only));
  if (only !== undefined && !chosen.length) throw new Error(`No screen ${only} of version ${version} in ${file}`);
  const resources = { scenes, L: loadLibrary(library), atlas: await loadAtlas(sharp, atlas), assets, alternative };
  const replies = {};
  const results = new Map();
  for (const entry of chosen) {
    const { reply, result } = await runScreen(sharp, entry, cells[entry.screen], resources);
    replies[entry.screen] = reply;
    if (result) results.set(entry, result);
  }
  if (write && (!chosen.length || results.size < chosen.length)) {
    console.error('The baselines were not written: not every screen could be measured');
  } else if (write) {
    for (const [entry, result] of results) {
      entry.baseline = { mapMean: result.mapMean, objective: result.objective };
      cells[entry.screen] = tenths(result.cells);
      Object.assign(replies[entry.screen], judge(result, { ...entry.baseline, cells: cells[entry.screen] }));
    }
    const texts = [[cellsFile(file), cellsText(cells)], [file, `${JSON.stringify(document, null, 2)}\n`]];
    for (const [target, content] of texts) fs.writeFileSync(`${target}.${process.pid}.tmp`, content);
    for (const [target] of texts) fs.renameSync(`${target}.${process.pid}.tmp`, target);
  }
  const passes = Object.values(replies).map(({ passed }) => passed);
  return { passed: passes.includes(true) && !passes.includes(false), screens: replies };
}

async function openScreen(sharp, assets, file) {
  return readScreen(sharp, fs.readFileSync(path.resolve(assets, file)));
}

async function calibrateCommand(values, assets) {
  need(values, ['screen', 'scene', 'library']);
  const { screen, scene, library, lossy = false } = values;
  const found = calibrate(JSON.parse(fs.readFileSync(scene, 'utf8')), loadLibrary(library),
    await openScreen(require('./sharp.cjs'), assets, screen), { lossy });
  const limit = lossy ? CALIBRATED.lossy : CALIBRATED.lossless;
  if (!(found.score <= limit)) {
    console.error(`The calibration score ${found.score} is above ${limit}: the placement is not right`);
    process.exitCode = 1;
  }
  return found;
}

async function matchCommand(values, assets) {
  need(values, ['screen', 'grids', 'calib', 'w', 'h', 'bg']);
  const [w, h, tol] = [values.w, values.h, values.tol ?? '3'].map(Number);
  const bg = values.bg.split(',').map(Number);
  if (![w, h].every((n) => Number.isInteger(n) && n > 0) || !(tol >= 0) || bg.length !== 3 || !bg.every((c) => c >= 0 && c <= 255)) {
    throw new Error('--w and --h take whole numbers, --tol a number from 0 up and --bg r,g,b');
  }
  const calib = JSON.parse(values.calib.trim().startsWith('{') ? values.calib : fs.readFileSync(values.calib, 'utf8'));
  const { width, height, data } = await openScreen(require('./sharp.cjs'), assets, values.screen);
  const { ox, oy, px, py } = calib;
  const cells = classifyCells(data, width, height, w, h, [ox, oy, ox + w * px, oy + h * py], bg, tol);
  return matchGrids(cells, JSON.parse(fs.readFileSync(values.grids, 'utf8')), bg, tol);
}

function need(values, names) {
  const missing = names.filter((name) => values[name] === undefined);
  if (missing.length) throw new Error(`Missing ${missing.map((name) => `--${name}`).join(', ')}\n${USAGE}`);
}

const USAGE = `node screens.cjs regress --screens screens.json --scenes DIR --library L --atlas A --version V [--write-baseline] [--alternative CAUSE] [--only N]
node screens.cjs calibrate --screen PNG --scene S --library L [--lossy]
node screens.cjs match --screen PNG --grids G --calib JSON --w W --h H --bg r,g,b [--tol 3]
Every command takes --assets DIR (the main checkout's .assets), which screen files are relative to.`;
const text = (...names) => Object.fromEntries(names.map((name) => [name, { type: 'string' }]));
const COMMANDS = {
  regress: [regressCommand, { ...text('screens', 'scenes', 'library', 'atlas', 'version', 'alternative', 'only'), 'write-baseline': { type: 'boolean' } }],
  calibrate: [calibrateCommand, { ...text('screen', 'scene', 'library'), lossy: { type: 'boolean' } }],
  match: [matchCommand, text('screen', 'grids', 'calib', 'w', 'h', 'bg', 'tol')],
};

async function main() {
  const [name, ...args] = process.argv.slice(2);
  if (!Object.hasOwn(COMMANDS, name ?? '')) throw new Error(USAGE);
  const [command, options] = COMMANDS[name];
  const { values } = parseArgs({ args, options: { ...options, ...text('assets') } });
  const reply = await command(values, values.assets ?? assetsRoot());
  console.log(JSON.stringify(reply));
  if (reply.passed === false) process.exitCode = 1;
}

module.exports = { assetsRoot, readScreen, calibrate, regress, judge, classifyCells, scoreGrids, matchGrids, worstCells };

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 2;
  });
}
