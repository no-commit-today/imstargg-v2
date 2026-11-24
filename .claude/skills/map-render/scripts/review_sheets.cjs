#!/usr/bin/env node
// Compare freshly rendered maps with the live ones, six per sheet, grouped by tile set.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {parseArgs} = require('node:util');

const HEIGHT = 560, PER_SHEET = 6, GAP = 16, BORDER = 6;

function classify(items, registered, hashOf) {
  return items.filter(item => item.file && ['ready', 'review'].includes(item.status)).map(item => {
    const live = registered[item.id];
    const change = !live ? 'new' : live.sha256 === hashOf(item.file) ? 'same' : 'changed';
    const tileSet = item.tileSet ?? item.appearance?.tileSet ?? '';
    return {id: item.id, name: item.name, group: tileSet || 'default', tileSet, environment: item.environment,
      status: item.status, change, file: item.file,
      noArt: (item.issues ?? []).some(issue => issue.kind === 'missing-tile-art')};
  });
}

// Maps without tile art go to sheets/no-art so they are never mixed into maps that can be approved.
function sheetKey(change) {
  return change.noArt ? `no-art/${change.group}` : change.group;
}

// Maps that did not render appear in no sheet; list them so a reader of the review alone knows they are missing.
function failures(items) {
  return items.filter(item => ['error', 'missing'].includes(item.status)).map(item => ({id: item.id, status: item.status}));
}

function themeChanges(items, previousItems) {
  const before = new Map(previousItems.map(item => [item.id, item.environment]));
  return items.filter(item => before.has(item.id) && before.get(item.id) !== item.environment)
    .map(item => ({id: item.id, from: before.get(item.id), to: item.environment}));
}

function counts(changes) {
  const result = {};
  for (const c of changes) {
    const group = result[c.group] ??= {new: 0, changed: 0, same: 0, noArt: 0};
    if (c.noArt) group.noArt++; else group[c.change]++;
  }
  return result;
}

async function panel(sharp, file, red) {
  const input = await sharp(file).resize({height: HEIGHT - (red ? 2 * BORDER : 0)}).png().toBuffer();
  if (!red) return input;
  return sharp(input).extend({top: BORDER, bottom: BORDER, left: BORDER, right: BORDER,
    background: {r: 220, g: 20, b: 20, alpha: 1}}).png().toBuffer();
}

async function sheet(sharp, rows, file) {
  const built = await Promise.all(rows.map(async row => {
    const images = await Promise.all(row.map(async buffer => ({buffer, meta: await sharp(buffer).metadata()})));
    return {images, width: images.reduce((sum, i) => sum + i.meta.width + GAP, GAP)};
  }));
  const width = Math.max(...built.map(row => row.width));
  const composites = built.flatMap((row, r) => {
    let left = GAP;
    return row.images.map(image => {
      const entry = {input: image.buffer, left, top: GAP + r * (HEIGHT + GAP)};
      left += image.meta.width + GAP;
      return entry;
    });
  });
  await sharp({create: {width, height: GAP + built.length * (HEIGHT + GAP), channels: 3, background: '#f4f4f4'}})
    .composite(composites).png().toFile(file);
}

async function main() {
  const {values} = parseArgs({options: {candidate: {type: 'string'}, registered: {type: 'string'},
    screens: {type: 'string'}, previous: {type: 'string'}, out: {type: 'string'}}});
  if (!values.candidate || !values.registered || !values.out) throw new Error('--candidate, --registered and --out are required');
  const sharp = require('./sharp.cjs');
  const manifest = JSON.parse(fs.readFileSync(path.join(values.candidate, 'manifest.json'), 'utf8'));
  const registered = JSON.parse(fs.readFileSync(path.join(values.registered, 'registered.json'), 'utf8'));
  for (const [id, live] of Object.entries(registered)) {
    if (live?.error) throw new Error(`Registered image of ${id} failed to download: ${live.error}`);
  }
  const sha = file => crypto.createHash('sha256').update(fs.readFileSync(path.join(values.candidate, file))).digest('hex');
  const changes = classify(manifest.items, registered, sha);
  fs.mkdirSync(path.join(values.out, 'sheets'), {recursive: true});
  fs.writeFileSync(path.join(values.out, 'changes.json'), JSON.stringify({changes, failed: failures(manifest.items)}, null, 2) + '\n');

  if (values.previous) {
    const previous = JSON.parse(fs.readFileSync(values.previous, 'utf8'));
    fs.writeFileSync(path.join(values.out, 'theme-changes.json'),
      JSON.stringify(themeChanges(manifest.items, previous.items), null, 2) + '\n');
  }

  const bySheet = {};
  for (const c of changes.filter(c => c.change !== 'same')) (bySheet[sheetKey(c)] ??= []).push(c);
  for (const [key, list] of Object.entries(bySheet)) {
    fs.mkdirSync(path.dirname(path.join(values.out, 'sheets', key)), {recursive: true});
    for (let start = 0, n = 1; start < list.length; start += PER_SHEET, n++) {
      const rows = [];
      for (const c of list.slice(start, start + PER_SHEET)) {
        const row = [];
        const live = path.join(values.registered, 'event/map', `${c.id}.webp`);
        if (registered[c.id] && fs.existsSync(live)) row.push(await panel(sharp, live, false));
        else row.push(await sharp({create: {width: 400, height: HEIGHT, channels: 3, background: '#dddddd'}}).png().toBuffer());
        row.push(await panel(sharp, path.join(values.candidate, c.file), c.status === 'review'));
        const screen = values.screens && path.join(values.screens, `${c.id}.webp`);
        if (screen && fs.existsSync(screen)) row.push(await panel(sharp, screen, false));
        rows.push(row);
      }
      await sheet(sharp, rows, path.join(values.out, 'sheets', `${key}-${n}.png`));
    }
  }
  console.log(JSON.stringify(counts(changes), null, 2));
}

if (require.main === module) main().catch(error => { console.error(error.message); process.exit(1); });
module.exports = {classify, counts, failures, sheetKey, themeChanges};
