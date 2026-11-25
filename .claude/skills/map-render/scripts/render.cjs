#!/usr/bin/env node
// Batch renderer: draws scenes onto the fixed canvas of their grid size and saves each as a lossless WebP.
'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { parseArgs } = require('node:util');
const { atlasPixels } = require('./atlas.cjs');
const { loadLibrary, loadAtlas, newCanvas, render, toRGBA8 } = require('./compose.cjs');
const { UNIT, SIDES, overflow, fieldBox } = require('./output_format.cjs');

const MAX_DIFF = 255;

// Indices of the item facts that satisfy the condition.
function indices(facts, condition) {
  return facts.flatMap((fact, index) => (condition(fact) ? [index] : []));
}

// RGBA8 pixels of an encoded image. A lossless WebP does not keep the colour of fully transparent pixels (the
// encoder writes any colour there), so it is cleared.
async function decode(sharp, bytes) {
  const image = await atlasPixels(sharp, bytes);
  for (let j = 0; j < image.data.length; j += 4) {
    if (image.data[j + 3] === 0) image.data.fill(0, j, j + 4);
  }
  return image;
}

async function readPrevious(sharp, file) {
  try {
    // Read as bytes: libvips may answer from its cache when a path was opened before.
    return await decode(sharp, await fs.readFile(file));
  } catch (error) {
    throw new Error(`Previous image ${file} cannot be read: ${error.message}`);
  }
}

// The largest mean absolute RGBA difference of any field cell. Images of other sizes have no cells in common.
function maxCellDiff(a, b, [left, top, width, height]) {
  if (a.width !== b.width || a.height !== b.height) return MAX_DIFF;
  let worst = 0;
  for (let cellY = top; cellY < top + height; cellY += UNIT) {
    for (let cellX = left; cellX < left + width; cellX += UNIT) {
      let sum = 0;
      for (let y = cellY; y < cellY + UNIT; y++) {
        const row = y * a.width * 4;
        for (let j = row + cellX * 4; j < row + (cellX + UNIT) * 4; j++) sum += Math.abs(a.data[j] - b.data[j]);
      }
      worst = Math.max(worst, sum / (UNIT * UNIT * 4));
    }
  }
  return worst;
}

async function save(output, bytes) {
  const temp = `${output}.${randomUUID()}.tmp`;
  await fs.mkdir(path.dirname(output), { recursive: true });
  try {
    await fs.writeFile(temp, bytes);
    await fs.rename(temp, output);
  } finally {
    await fs.rm(temp, { force: true });
  }
}

async function renderScene(sharp, scene, { output, previous = null }, { L, atlas, format }) {
  const { w, h } = scene;
  const { margin, image: [width, height], field } = fieldBox(format, w, h);
  const before = previous === null ? null : await readPrevious(sharp, previous);
  const canvas = newCanvas(width, height);
  const { items: facts } = render(L, atlas, scene, { canvas, ox: margin.left, oy: margin.top });

  // Fill items (the ocean) and names without art have no bounds.
  const overflows = facts.map(({ bounds }) => overflow(bounds ?? [0, 0, 0, 0], w * UNIT, h * UNIT));
  overflows.forEach((over, index) => {
    for (const side of SIDES) {
      const beyond = Math.ceil(over[side] - margin[side]);
      if (beyond > 0) {
        const error = new Error(`Item ${index} (${scene.items[index].name}) overflows the ${w}x${h} format margin on ${side} by ${beyond} px`);
        error.kind = 'overflow-beyond-format';
        throw error;
      }
    }
  });

  const bytes = await sharp(toRGBA8(canvas), { raw: { width, height, channels: 4 } }).webp({ lossless: true }).toBuffer();
  const diff = before && maxCellDiff(await decode(sharp, bytes), before, field);
  await save(output, bytes);
  return {
    id: scene.id,
    output,
    width,
    height,
    field,
    overflow: Object.fromEntries(SIDES.map((side) => [side, Math.max(0, ...overflows.map((over) => over[side]))])),
    beyondRight: indices(overflows, (over) => over.right > 0),
    beyondBottom: indices(overflows, (over) => over.bottom > 0),
    blend8: indices(facts, (fact) => fact.blend8),
    ctOverflow: indices(facts, (fact) => fact.ctOverflowPx > 0),
    textFields: indices(facts, (fact) => fact.textFields > 0),
    maxCellDiff: diff,
  };
}

// Yields one reply per job, in order. library, atlas and format are files. A job that fails yields
// {id, output, error} and writes no file; the id is null when its scene cannot be read. Art past the format's margin
// also carries kind 'overflow-beyond-format', which make_maps reads instead of the wording.
async function* renderJobs(sharp, jobs, { library, atlas, atlasSha256, format }) {
  const resources = {
    L: loadLibrary(library),
    atlas: await loadAtlas(sharp, atlas, atlasSha256),
    format: JSON.parse(await fs.readFile(format, 'utf8')),
  };
  for (const job of jobs) {
    let scene = null;
    let reply;
    try {
      scene = JSON.parse(await fs.readFile(job.scene, 'utf8'));
      reply = await renderScene(sharp, scene, job, resources);
    } catch (error) {
      reply = { id: scene?.id ?? null, output: job.output, error: error.message, ...(error.kind ? { kind: error.kind } : {}) };
    }
    yield reply;
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    options: { library: { type: 'string' }, atlas: { type: 'string' }, 'atlas-sha256': { type: 'string' }, format: { type: 'string' } },
    allowPositionals: true,
  });
  const { library, atlas, 'atlas-sha256': atlasSha256, format } = values;
  if (!library || !atlas || !atlasSha256 || !format || positionals.length !== 1) {
    throw new Error('Usage: node render.cjs --library library.json --atlas atlas.png --atlas-sha256 HASH --format output-format.json JOBS.json');
  }
  const jobs = JSON.parse(await fs.readFile(positionals[0], 'utf8'));
  if (!Array.isArray(jobs)) throw new Error('JOBS.json must hold an array of {scene, output, previous}');
  for await (const reply of renderJobs(require('./sharp.cjs'), jobs, { library, atlas, atlasSha256, format })) {
    console.log(JSON.stringify(reply));
    if (reply.error) process.exitCode = 1;
  }
}

module.exports = { renderJobs };

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
