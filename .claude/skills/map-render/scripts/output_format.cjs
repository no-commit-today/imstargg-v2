#!/usr/bin/env node
// Output format: the fixed margins of every grid size, taken from all the art the scene rules can place, so every
// map of a size has the same image size and field and a new map changes neither.
'use strict';
const fs = require('node:fs');
const { isDeepStrictEqual, parseArgs } = require('node:util');
const { loadLibrary, flatten, bounds } = require('./compose.cjs');

const UNIT = 20; // units, and output pixels, per cell
const SIDES = ['left', 'top', 'right', 'bottom'];

// Units the box [x0, y0, x1, y1] reaches past [0, width] × [0, height] on each side.
function overflow([x0, y0, x1, y1], width, height) {
  return { left: Math.max(0, -x0), top: Math.max(0, -y0), right: Math.max(0, x1 - width), bottom: Math.max(0, y1 - height) };
}

function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}

// The number of frames after which everything inside the clip repeats: each clip shows frame mod its own count.
function period(L, id) {
  const movie = L.movies[id];
  if (!movie) return 1;
  return movie.children.reduce((n, child) => {
    const inner = period(L, child);
    return n / gcd(n, inner) * inner;
  }, movie.counts.length || 1);
}

// Unit bounds of all the frames of a name placed with matrix m.
function allFrames(L, { name, m }) {
  if (flatten(L, name) === null) throw new Error(`${name} is not in the library`);
  const commands = [];
  for (let frame = 0; frame < period(L, L.exports[name]); frame++) commands.push(...flatten(L, name, frame));
  return bounds(commands, m);
}

// Per grid size and side, the largest overflow and the names that reach it:
// [{w, h, sides: {left: {units, names}, …}}]. Cell art is measured from its footprint, absolute art from the grid.
function measure(L, placeables) {
  const places = [
    ...placeables.cell.map((entry) => ({ ...entry, box: entry.footprint })),
    ...placeables.absolute.map((entry) => ({ ...entry, box: null })),
  ].map((entry) => ({ ...entry, bounds: allFrames(L, entry) }));
  return placeables.sizes.map(([w, h]) => {
    const sides = Object.fromEntries(SIDES.map((side) => [side, { units: 0, names: new Set() }]));
    for (const place of places) {
      if (place.sizes !== null && !place.sizes.some((size) => size[0] === w && size[1] === h)) continue;
      const [boxW, boxH] = place.box ?? [w, h];
      const over = overflow(place.bounds, boxW * UNIT, boxH * UNIT);
      for (const side of SIDES) {
        if (over[side] > sides[side].units) sides[side] = { units: over[side], names: new Set() };
        if (over[side] > 0 && over[side] === sides[side].units) sides[side].names.add(place.name);
      }
    }
    return { w, h, sides };
  });
}

function format(measured, version) {
  return {
    version,
    unit: UNIT,
    sizes: Object.fromEntries(measured.map(({ w, h, sides }) => {
      const margin = Object.fromEntries(SIDES.map((side) => [side, Math.ceil(sides[side].units)]));
      const { left, top, right, bottom } = margin;
      return [`${w}x${h}`, {
        margin,
        image: [left + w * UNIT + right, top + h * UNIT + bottom],
        field: [left, top, w * UNIT, h * UNIT],
      }];
    })),
  };
}

function computeFormat(L, placeables, version = 1) {
  return format(measure(L, placeables), version);
}

// {margin, image: [width, height], field: [left, top, width, height]} of a grid size.
function fieldBox(outputFormat, w, h) {
  const size = `${w}x${h}`;
  if (!Object.hasOwn(outputFormat.sizes, size)) throw new Error(`Output format v${outputFormat.version} has no ${size}`);
  return outputFormat.sizes[size];
}

// A file with other sizes is written over only under a higher version: images of the old sizes may be in production.
// Without --version the file keeps its own version (1 for a new file); a version is never lowered.
function main() {
  const { values } = parseArgs({ options: { library: { type: 'string' }, placeables: { type: 'string' }, out: { type: 'string' }, version: { type: 'string' } } });
  if (!values.library || !values.placeables || !values.out) {
    throw new Error('Usage: node output_format.cjs --library library.json --placeables placeables.json --out output-format.json [--version N]');
  }
  if (values.version !== undefined && !/^[1-9][0-9]*$/.test(values.version)) throw new Error('--version must be a whole number from 1 up');
  const before = fs.existsSync(values.out) ? JSON.parse(fs.readFileSync(values.out, 'utf8')) : null;
  const version = values.version === undefined ? before?.version ?? 1 : Number(values.version);
  const measured = measure(loadLibrary(values.library), JSON.parse(fs.readFileSync(values.placeables, 'utf8')));
  const result = format(measured, version);
  if (before && version < before.version) {
    throw new Error(`${values.out} is version ${before.version}; --version ${version} would lower it`);
  }
  if (before && !isDeepStrictEqual(before.sizes, result.sizes) && !(version > before.version)) {
    throw new Error(`${values.out} is version ${before.version} with other sizes; give --version ${before.version + 1} or another --out`);
  }
  fs.writeFileSync(values.out, `${JSON.stringify(result, null, 2)}\n`);
  for (const { w, h, sides } of measured) {
    const { margin, image, field } = fieldBox(result, w, h);
    console.log(`${w}x${h}: image ${image.join('x')}, field [${field.join(', ')}]`);
    for (const side of SIDES) {
      const { units, names } = sides[side];
      console.log(`  ${side} ${margin[side]}${names.size ? ` (${units}): ${[...names].join(', ')}` : ''}`);
    }
  }
}

module.exports = { UNIT, SIDES, overflow, computeFormat, fieldBox };

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
