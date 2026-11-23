#!/usr/bin/env node
// Calibrate on the reference and the decoded grid before inspecting either renderer.
const fs = require('node:fs');
const path = require('node:path');
const {parseArgs, isDeepStrictEqual} = require('node:util');
const sharp = require('./sharp.cjs');

const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const tile = 12;
const alignmentTerrains = new Set(['wall', 'solid-wall', 'bush', 'regrowing-bush', 'barrel', 'crate',
  'water', 'bumper', 'fence', 'solid-fence', 'fragile']);

function geometry(layout, ref) {
  const width = layout.rows[0].length, height = layout.rows.length;
  const pitch = ref.width / (width + 2);
  if (![15, 30].includes(pitch) || (height + 2) * pitch !== ref.height) return null;
  return {left: pitch, top: pitch, width: width * pitch, height: height * pitch};
}

function semantic(layout) {
  const width = layout.rows[0].length;
  const cells = layout.rows.flatMap(row => Array.from(row, code => {
    if (layout.sourceType === 'game-csv' && ['J', 'V'].includes(code)) return 'invisible';
    return layout.legend[code];
  }));
  const goals = new Map(), occupied = new Set();
  for (const object of layout.objects) {
    const index = object.y * width + object.x;
    if (object.kind !== 'respawn' || !occupied.has(index)) cells[index] = object.kind;
    occupied.add(index);
    if (object.kind === 'goal' && [5, 32, 45].includes(layout.modeId)) {
      if (!goals.has(object.team)) goals.set(object.team, []);
      goals.get(object.team).push(object);
    }
  }
  for (const anchors of goals.values()) {
    const xs = anchors.map(o => o.x), ys = anchors.map(o => o.y);
    const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
    if (left !== right && top !== bottom) continue;
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) cells[y * width + x] = 'goal';
    }
  }
  return cells;
}

async function scaled(file, width, height, crop) {
  let image = sharp(file);
  if (crop) image = image.extract(crop);
  return image.resize(width * tile, height * tile, {fit: 'fill', kernel: 'lanczos3'})
    .removeAlpha().toColourspace('srgb').raw().toBuffer();
}

function centerIndex(cell, width) {
  const x = (cell % width) * tile + tile / 2, y = Math.floor(cell / width) * tile + tile / 2;
  return (y * width * tile + x) * 3;
}

function floorPalette(raw, width, cells) {
  const histogram = new Map();
  for (const [cell, kind] of cells.entries()) {
    // A logical floor cell can contain the top of the wall in the next row.
    // Use the same clear neighbourhood for palette learning and empty-cell validation.
    if (kind !== 'ground' || !clearGround(cell,width,cells)) continue;
    const i = centerIndex(cell, width), color = raw.readUIntBE(i, 3);
    histogram.set(color, (histogram.get(color) || 0) + 1);
  }
  const common = [...histogram].sort((a, b) => b[1] - a[1]).slice(0, 6);
  return common.filter(([, count]) => count >= common[0][1] * .10)
    .map(([color]) => [color >> 16, (color >> 8) & 255, color & 255]);
}

function isFloor(raw, i, palette) {
  return palette.some(color => Math.abs(color[0] - raw[i]) <= 8
    && Math.abs(color[1] - raw[i + 1]) <= 8 && Math.abs(color[2] - raw[i + 2]) <= 8);
}

function clearGround(cell, width, cells) {
  const col = cell % width, row = Math.floor(cell / width), height = cells.length / width;
  for (let y = Math.max(0, row - 1); y <= Math.min(height - 1, row + 1); y++) {
    for (let x = Math.max(0, col - 1); x <= Math.min(width - 1, col + 1); x++) {
      if (cells[y * width + x] !== 'ground') return false;
    }
  }
  return true;
}

function occupancy(raw, width, cells, palette, clearGroundOnly = true) {
  let tp = 0, fp = 0, fn = 0, tn = 0;
  for (const [cell, kind] of cells.entries()) {
    const ground = kind === 'ground';
    if (!ground && !alignmentTerrains.has(kind)) continue;
    // Tall terrain, posts and cast shadows can reach neighboring ground.
    if (ground && clearGroundOnly && !clearGround(cell, width, cells)) continue;
    const occupied = !isFloor(raw, centerIndex(cell, width), palette);
    if (ground && occupied) fp++;
    if (ground && !occupied) tn++;
    if (!ground && occupied) tp++;
    if (!ground && !occupied) fn++;
  }
  return {iou: tp / (tp + fp + fn || 1), occupied: tp + fn, ground: tn + fp, tp, fp, fn};
}

function moments() {
  return {n: 0, a: 0, b: 0, aa: 0, bb: 0, ab: 0};
}

function accumulate(stats, a, b) {
  stats.n++;
  stats.a += a;
  stats.b += b;
  stats.aa += a * a;
  stats.bb += b * b;
  stats.ab += a * b;
}

function localSSIM(stats) {
  const n = stats.n, a = stats.a / n, b = stats.b / n;
  const varianceA = stats.aa / n - a * a, varianceB = stats.bb / n - b * b;
  const covariance = stats.ab / n - a * b;
  return ((2 * a * b + 6.5025) * (2 * covariance + 58.5225))
    / ((a * a + b * b + 6.5025) * (varianceA + varianceB + 58.5225));
}

function compare(reference, variant, width, cells, palette) {
  const groups = {};
  let totalError = 0, totalSSIM = 0;
  for (const [cell, kind] of cells.entries()) {
    const start = 3 * (Math.floor(cell / width) * tile * width * tile + (cell % width) * tile);
    const full = moments(), core = moments();
    let cellError = 0;
    for (let y = 0; y < tile; y++) {
      for (let x = 0; x < tile; x++) {
        const i = start + 3 * (y * width * tile + x);
        const lumaA = reference[i] * .2126 + reference[i + 1] * .7152 + reference[i + 2] * .0722;
        const lumaB = variant[i] * .2126 + variant[i + 1] * .7152 + variant[i + 2] * .0722;
        const error = (Math.abs(reference[i] - variant[i]) + Math.abs(reference[i + 1] - variant[i + 1])
          + Math.abs(reference[i + 2] - variant[i + 2])) / 3;
        accumulate(full, lumaA, lumaB);
        cellError += error;
        // Measure central object pixels independently of improvements in its floor color.
        if (x < 3 || x > 8 || y < 2 || y > 7 || kind === 'invisible' || kind === 'ground' || isFloor(reference, i, palette)) continue;
        const group = groups[kind] ??= {sum: 0, pixels: 0, ssimSum: 0, ssimCells: 0};
        group.sum += error;
        group.pixels++;
        accumulate(core, lumaA, lumaB);
      }
    }
    if (core.n >= 8) {
      groups[kind].ssimSum += localSSIM(core);
      groups[kind].ssimCells++;
    }
    totalError += cellError;
    totalSSIM += localSSIM(full);
  }
  return {mae: totalError / (cells.length * tile * tile), ssim: totalSSIM / cells.length, groups};
}

function aggregate(rows, key) {
  const valid = rows.filter(row => row[key]);
  if (!valid.length) return null;
  const groups = {};
  for (const row of valid) {
    for (const [kind, data] of Object.entries(row[key].groups)) {
      const group = groups[kind] ??= {maps: 0, sum: 0, pixels: 0, ssimSum: 0, ssimCells: 0};
      group.maps++;
      group.sum += data.sum;
      group.pixels += data.pixels;
      group.ssimSum += data.ssimSum;
      group.ssimCells += data.ssimCells;
    }
  }
  const interiors = Object.fromEntries(Object.entries(groups).map(([kind, group]) => [kind, {
    maps: group.maps, pixels: group.pixels, mae: group.sum / group.pixels,
    ssim: group.ssimCells ? group.ssimSum / group.ssimCells : null, ssimCells: group.ssimCells
  }]));
  return {maps: valid.length, meanMapRGBMAE: valid.reduce((sum, row) => sum + row[key].mae, 0) / valid.length,
    meanMapTileLumaSSIM: valid.reduce((sum, row) => sum + row[key].ssim, 0) / valid.length, interiors};
}

function nativeCenters(native, ref, width, height, dx, dy) {
  // Only centers are read during calibration, including for the four translation controls.
  const centers = Buffer.alloc(width * height * tile * tile * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const col = Math.max(0, Math.min(width - 1, x + dx));
      const row = Math.max(0, Math.min(height - 1, y + dy));
      const px = Math.floor((col + .5) * ref.width / width);
      const py = Math.floor((row + .5) * ref.height / height);
      const src = 3 * (py * ref.width + px);
      const dst = 3 * ((y * tile + tile / 2) * width * tile + x * tile + tile / 2);
      native.copy(centers, dst, src, src + 3);
    }
  }
  return centers;
}

function borderlessGeometry(item, image) {
  return image && ((item.width === 21 && item.height === 33 && image.width === 932 && image.height === 1463)
    || (item.width === 100 && item.height === 100 && image.width === 1174 && image.height === 1174));
}

async function checkAlignment(file, ref, w, h, cells, raw, borderless) {
  const native = borderless ? await sharp(file).removeAlpha().toColourspace('srgb').raw().toBuffer() : null;
  const centers = native ? nativeCenters(native, ref, w, h, 0, 0) : raw;
  const palette = floorPalette(centers, w, cells);
  const alignment = occupancy(centers, w, cells, palette);
  if (native) {
    const alternatives = [[-1, 0], [1, 0], [0, 1], [0, -1]].map(([dx, dy]) =>
      occupancy(nativeCenters(native, ref, w, h, dx, dy), w, cells, palette, false).iou);
    alignment.fullGroundIoU = occupancy(centers, w, cells, palette, false).iou;
    alignment.bestOneCellShiftIoU = Math.max(...alternatives);
    if (alignment.fullGroundIoU - alignment.bestOneCellShiftIoU < .05) {
      return {reason: 'ambiguous-native-alignment', alignment};
    }
  }
  if (alignment.occupied < 15 || alignment.ground < 15 || alignment.iou < .85) {
    return {reason: 'terrain-alignment', alignment};
  }
  return {alignment, palette};
}

async function scoreImage(file, w, h, raw, cells, palette) {
  const meta = await sharp(file).metadata();
  if (meta.width * h !== meta.height * w) throw Error('Unexpected playfield aspect ratio: ' + file);
  return compare(raw, await scaled(file, w, h), w, cells, palette);
}

async function run({baseline, reference, candidate, output, ids = [], exclude = [], borderless = false}) {
  const manifest = dir => read(path.join(dir, 'manifest.json')).items;
  const references = new Map(manifest(reference).map(r => [r.brawlStarsId, r.image]));
  const candidates = candidate ? new Map(manifest(candidate).map(r => [r.id, r])) : null;
  const baselineItems = manifest(baseline);
  for (const id of ids) if (!baselineItems.some(i => i.id === id)) throw Error('Unknown baseline ID: ' + id);
  const selected = baselineItems.filter(m => (!ids.length || ids.includes(m.id))
    && (!borderless || borderlessGeometry(m, references.get(m.id))));
  const rows = [], exclusions = [];
  let cursor = 0;
  async function score(item) {
    const {id, name, width, height} = item;
    const skip = (reason, extra = {}) => exclusions.push({id, name, reason, ...extra});
    const ref = references.get(id);
    const other = candidates?.get(id);
    if (!ref) return skip('no-reference');
    if (exclude.includes(id) || [item, other].some(m => m?.issues?.some(e => e.kind === 'reference-conflict'))) return skip('reference-conflict');
    if (!item.file || !item.layout) return skip('missing-baseline');
    const cropped = m => m?.crop && (m.crop.left !== 0 || m.crop.top !== 0 || m.crop.width !== m.width || m.crop.height !== m.height);
    if (cropped(item) || cropped(other)) return skip('cropped');
    if (candidate && (!other?.file || !other?.layout)) return skip('missing-candidate');
    const layout = read(path.join(baseline, item.layout));
    if (other) {
      const next = read(path.join(candidate, other.layout));
      if (width !== other.width || height !== other.height || layout.modeId !== next.modeId
        || !isDeepStrictEqual(layout.rows, next.rows) || !isDeepStrictEqual(layout.legend, next.legend)
        || !isDeepStrictEqual(layout.objects, next.objects)) return skip('changed-layout');
    }
    const crop = borderless ? {left: 0, top: 0, width: ref.width, height: ref.height} : geometry(layout, ref);
    if (!crop) return skip('unverified-projection');
    const file = path.join(reference, ref.storedName);
    const actual = await sharp(file).metadata();
    if (actual.width !== ref.width || actual.height !== ref.height) return skip('reference-dimensions');
    const raw = await scaled(file, width, height, crop);
    const cells = semantic(layout);
    const {reason, alignment, palette} = await checkAlignment(file, ref, width, height, cells, raw, borderless);
    if (reason) return skip(reason, {alignment});
    const row = {id, name, crop, alignment};
    row.v2 = await scoreImage(path.join(baseline, item.file), width, height, raw, cells, palette);
    if (candidate) row.v3 = await scoreImage(path.join(candidate, other.file), width, height, raw, cells, palette);
    rows.push(row);
  }
  async function worker() {
    while (cursor < selected.length) await score(selected[cursor++]);
  }
  await Promise.all(Array.from({length: 3}, worker));
  rows.sort((a, b) => a.id - b.id);
  exclusions.sort((a, b) => a.id - b.id);
  const exclusionCounts = {};
  for (const e of exclusions) exclusionCounts[e.reason] = (exclusionCounts[e.reason] || 0) + 1;
  const result = {cohort: borderless ? 'noninteger-full-extent' : 'integer-single-cell-border', cellPixels: tile,
    floorPaletteSampling: 'clear-3x3-neighbourhood',
    minimumTerrainIoU: .85, mapsConsidered: selected.length, referenceCount: references.size, exclusionCounts,
    v2: aggregate(rows, 'v2'), v3: aggregate(rows, 'v3'), rows, exclusions};
  fs.writeFileSync(output, JSON.stringify(result, null, 1));
  return result;
}

function main() {
  const {values} = parseArgs({options: {
    baseline: {type: 'string'}, reference: {type: 'string'}, candidate: {type: 'string'}, out: {type: 'string'},
    id: {type: 'string', multiple: true}, exclude: {type: 'string', multiple: true},
    borderless: {type: 'boolean'}, help: {type: 'boolean'}
  }});
  const usage = 'node compare.cjs --baseline DIR --reference DIR --candidate DIR --out scores.json [--id ID ...] [--exclude ID ...] [--borderless]';
  if (values.help) { console.log(usage); return; }
  if (!values.baseline || !values.reference || !values.candidate || !values.out) throw Error(usage);
  const ids = (values.id || []).map(Number), exclude = (values.exclude || []).map(Number);
  if (![...ids, ...exclude].every(Number.isSafeInteger)) throw Error('IDs must be integers');
  return run({baseline: values.baseline, reference: values.reference, candidate: values.candidate, output: values.out,
    ids, exclude, borderless: values.borderless}).then(r => console.log(JSON.stringify({
      considered: r.mapsConsidered, scored: r.rows.length, exclusions: r.exclusionCounts,
      baselineMAE: r.v2?.meanMapRGBMAE, candidateMAE: r.v3?.meanMapRGBMAE, output: values.out
    })));
}
if (require.main === module) Promise.resolve().then(main).catch(e => {console.error(e.message); process.exitCode = 1;});
module.exports = {geometry, semantic, aggregate, run};
