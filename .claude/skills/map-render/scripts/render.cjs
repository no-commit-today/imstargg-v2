#!/usr/bin/env node
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const sharp = require('./sharp.cjs');
const { themesById, knownTerrains, knownObjects, terrainArt, objectArt, goalBanner, goalNet, reviewMark } = require('./tiles.cjs');
const { appearance } = require('./appearance.cjs');
const { missingArt } = require('./tilesets.cjs');
const { damageCloud } = require('./materials.cjs');
const { outOfField, seaDecorations, isIsland } = require('./field.cjs');

// The game draws no ground outside the field of a map up to 21 cells wide; a wider map shows this blue.
const outsideFill = '#1f97df';
const transparentWidth = 21;

// Rasterize each distinct SVG tile once per batch. Draw the full map by copying
// tile pixels, so libvips never has to parse a 10,000-element SVG per map.
const sprites = new Map();
const connected = new Set(['wall', 'solid-wall', 'bush', 'regrowing-bush', 'water', 'ice', 'track', 'fence', 'solid-fence', 'rope-fence']);
const delta = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const gameMaterials = { M: 'wall', X: 'wall', T: 'wall', I: 'solid-wall', J: 'solid-wall', W: 'water', V: 'water',
  D: 'clutter', 'È': 'decoration', 'É': 'decoration', 'Ê': 'decoration', 'Ë': 'decoration' };
const raisedKinds = new Set(['wall', 'solid-wall', 'crate', 'barrel', 'fragile', 'bush', 'regrowing-bush',
  'fence', 'solid-fence', 'rope-fence', 'bumper', 'spikes']);
const floorKinds = new Set(['jump', 'teleport', 'heal', 'plate', 'exit', 'basket-side']);

function groundShadow(kind) {
  if (!kind) return '';
  const round = ['barrel', 'fragile', 'bumper'].includes(kind);
  const shape = round ? 'M1-2h22q0 8-11 8T1-2Z' : 'M0-1h24v4q0 3-3 3H3Q0 6 0 3Z';
  return `<path d="${shape}" fill="#17101d" opacity=".21"/>`;
}

async function rasterize(missing, size) {
  // Give gradients a fixed origin. Rendering in a packed strip makes rounding
  // depend on which sprites previous maps left in the cache.
  for (let start = 0; start < missing.length; start += 12) {
    await Promise.all(missing.slice(start, start + 12).map(async sprite => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24">${sprite.svg}</svg>`;
      const image = sharp(Buffer.from(svg));
      const pixels = await (sprite.alpha ? image.ensureAlpha() : image.removeAlpha()).raw().toBuffer();
      sprites.set(sprite.key, pixels);
    }));
  }
}

function stitch(keys, width, height, size, channels) {
  const stride = size * channels, rowBytes = width * stride;
  const pixels = Buffer.alloc(height * size * rowBytes);
  keys.forEach((key, i) => {
    const sprite = sprites.get(key);
    const origin = Math.floor(i / width) * size * rowBytes + (i % width) * stride;
    for (let row = 0; row < size; row++) {
      sprite.copy(pixels, origin + row * rowBytes, row * stride, (row + 1) * stride);
    }
  });
  return pixels;
}

function gridDimensions(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.some(row => typeof row !== 'string')) throw Error('Expected an array of grid rows');
  const width = [...rows[0]].length, height = rows.length;
  if (!width || rows.some(row => [...row].length !== width)) throw Error('Grid rows must be non-empty and rectangular');
  if (Math.max(width, height) > 1600) throw Error(`Grid exceeds 1600 cells on one axis (${width} × ${height})`);
  return { width, height, size: Math.min(32, Math.floor(1600 / Math.max(width, height))) };
}

function extendGoalLines(objects, modeId, inside) {
  if (![5, 32, 45].includes(Number(modeId))) return { objects, issues: [] };
  const result = [], groups = new Map(), issues = [];
  for (const o of objects) {
    if (o.kind !== 'goal' || !inside(o.x, o.y)) {
      result.push(o);
      continue;
    }
    if (!groups.has(o.team)) groups.set(o.team, []);
    groups.get(o.team).push(o);
  }
  for (const [team, anchors] of groups) {
    const xs = new Set(anchors.map(o => o.x)), ys = new Set(anchors.map(o => o.y));
    const horizontal = ys.size === 1 && xs.size > 1;
    const vertical = xs.size === 1 && ys.size > 1;
    if (!['red', 'blue'].includes(team) || (!horizontal && !vertical)) {
      issues.push({ kind: 'unconfirmed-goal-line', reason: `No confirmed straight goal for team ${team ?? '?'}`,
        cells: anchors.map(o => [o.x, o.y]) });
      result.push(...anchors.map(o => ({ ...o, axis: 'point' })));
      continue;
    }
    const positions = horizontal ? xs : ys, first = Math.min(...positions), last = Math.max(...positions);
    for (let pos = first; pos <= last; pos++) {
      result.push({ x: horizontal ? pos : anchors[0].x, y: horizontal ? anchors[0].y : pos,
        kind: 'goal', team, axis: horizontal ? 'horizontal' : 'vertical',
        end: pos === first ? 'first' : pos === last ? 'last' : undefined });
    }
  }
  return { objects: result, issues };
}

// Give the goal fabric depth behind its anchor. This is paint on the map, not another goal.
function addGoalBacks(overlays, grid, symbols) {
  const width = grid[0].length, height = grid.length;
  const teams = new Map();
  for (const [i, objects] of overlays) {
    for (const goal of objects.filter(o => o.kind === 'goal' && ['horizontal', 'vertical'].includes(o.axis))) {
      if (!teams.has(goal.team)) teams.set(goal.team, []);
      teams.get(goal.team).push({ x: i % width, y: Math.floor(i / width), goal });
    }
  }
  for (const line of teams.values()) {
    const { x, y, goal } = line[0];
    const horizontal = goal.axis === 'horizontal';
    const step = Math.sign(horizontal ? y - (height - 1) / 2 : x - (width - 1) / 2);
    if (!step) continue;
    const back = horizontal ? (step < 0 ? 'n' : 's') : (step < 0 ? 'w' : 'e');
    const atEdge = horizontal ? y === 0 || y === height - 1 : x === 0 || x === width - 1;
    // On an end-line goal the posts stand just inside the pitch. Keep the bar on the original line.
    const offset = atEdge ? -step : step;
    const cells = line.map(point => [point.x + (horizontal ? 0 : offset), point.y + (horizontal ? offset : 0)]);
    if (!cells.every(([cx, cy]) => ['ground', 'ice', 'snow'].includes(grid[cy]?.[cx]) || symbols[cy]?.[cx] === 'J')) continue;
    cells.forEach(([cx, cy], n) => {
      const i = cy * width + cx, front = line[n].goal;
      front.back = back;
      front.edge = atEdge;
      if (!overlays.has(i)) overlays.set(i, []);
      overlays.get(i).push({ ...front, kind: 'goal-back' });
    });
  }
}

// A game-data pitch of 21 × 33 cells, or the 60 × 60 side-goal map, has one illustrated goal at each end.
// Its posts are wider than the respawn anchors; these drawing offsets do not move the anchors.
function standardGoals(layout, w, h) {
  if (layout.sourceType !== 'game-csv') return [];
  const horizontal = w === 21 && h === 33 && [5,45].includes(layout.modeId);
  const vertical = w === 60 && h === 60 && layout.modeId === 32;
  if (!horizontal && !vertical) return [];
  const goals = [];
  for (const team of ['red','blue']) {
    const red = team === 'red';
    const anchors = (layout.objects ?? []).filter(o => o.kind === 'goal' && o.team === team);
    const along = anchors.map(o => horizontal ? o.x : o.y).sort((a,b) => a-b);
    const across = [...new Set(anchors.map(o => horizontal ? o.y : o.x))];
    if (across.length !== 1 || along.length !== (horizontal ? 3 : 5)
        || along[0] < (horizontal ? 8 : 25) || along.at(-1) > (horizontal ? 12 : 34)
        || along.some((v,i) => i && v !== along[i-1] + 2)) return [];
    const line = across[0];
    if (horizontal ? !(red ? [0,1] : [31,32]).includes(line) : !(red ? [48,49] : [10,11]).includes(line)) return [];
    // A football net sits in the notched goal area; the 5v5 side goal is always a banner.
    const net = horizontal && layout.themeArt?.goal === 'football';
    goals.push(net ? { team, axis:'horizontal', x:7.5, y:red ? 0 : 28.6, length:6, net }
      : horizontal ? { team, axis:'horizontal', x:7.5, y:red ? -.87 : 27.47, length:6 }
      : { team, axis:'vertical', x:red ? 49.53 : 10.5, y:20.93, length:15 });
  }
  return goals;
}

function objectLayer(points, goals, flagged, occupied, width, height, size, appearance, themeArt) {
  if (!points.length && !goals.length && !flagged.size) return null;
  const defs = [], placed = [], shapes = new Map();
  function stamp(art, x, y, scale=1) {
    let id = shapes.get(art);
    if (id === undefined) {
      id = defs.length; shapes.set(art,id); defs.push(`<g id="s${id}">${art}</g>`);
    }
    placed.push(`<use xlink:href="#s${id}" transform="translate(${x} ${y}) scale(${scale})"/>`);
  }
  // Ground objectives below taller props; warning marks above all decoration.
  points.sort((a,b) => Number(b.kind==='zone') - Number(a.kind==='zone') || a.y-b.y || a.x-b.x);
  for (const o of points) {
    const scale = o.drawScale ?? 1;
    stamp(objectArt(o,0,appearance.theme,themeArt), o.x*24 + (1-scale)*12, o.y*24 + (1-scale)*12, scale);
  }
  for (const goal of goals) stamp(goal.net ? goalNet(goal, `rgb(${(themeArt?.floor ?? [60, 150, 87]).join(',')})`) : goalBanner(goal),goal.x*24,goal.y*24);
  for (const index of flagged) {
    const compact = occupied.has(index);
    stamp(reviewMark(), (index % width)*24 + (compact ? 12 : 0), Math.floor(index/width)*24, compact ? .5 : 1);
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width*size}" height="${height*size}" viewBox="0 0 ${width*24} ${height*24}"><defs>${defs.join('')}</defs>${placed.join('')}</svg>`);
}

async function render(layout, output) {
  const { rows, legend, id } = layout;
  const { width, height, size } = gridDimensions(rows);
  const overlays = new Map(), flagged = new Set();
  const inside = (x, y) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < width && y < height;
  const { objects, issues } = extendGoalLines(layout.objects ?? [], layout.modeId, inside);
  for (const item of [...(layout.issues ?? []), ...issues]) {
    if (inside(item.x, item.y)) flagged.add(item.y * width + item.x);
    for (const [x, y] of item.cells ?? []) {
      if (inside(x, y)) flagged.add(y * width + x);
    }
  }
  // Outside the field only a decoded game grid knows which cells are walls of the arena edge.
  const field = layout.sourceType === 'game-csv' ? outOfField(rows)
    : { cells: new Set(), crop: { left: 0, top: 0, width, height } };
  const clearOutside = width <= transparentWidth && field.cells.size > 0;
  const style = appearance(layout, themesById.get(Number(layout.modeId)) ?? 'courtyard');
  const theme = style.theme;
  const art = layout.themeArt ?? null;
  const floorColors = style.floor;
  const hasClouds = layout.sourceType === 'game-csv' && layout.legend?.x === 'damage';
  const plume = hasClouds ? damageCloud() : '';
  function cloudsAt(x, y) {
    let mask = 0;
    if (hasClouds) for (let dx=-1; dx<=1; dx++) {
      if (rows[y]?.[x+dx] === 'x') mask |= 1 << (dx+1);
    }
    return mask;
  }
  function paintRow(tile, mask, dy) {
    if (!mask) return tile;
    const cloud = dx => `<g transform="translate(${dx*24} ${dy})">${plume}</g>`;
    return (mask & 1 ? cloud(-1) : '') + (mask & 2 ? cloud(0) : tile) + (mask & 4 ? cloud(1) : '');
  }
  const banners = standardGoals(layout, width, height);
  // The tile set picks the look, and the mode only decides a layout that names none.
  if (style.source === 'mode' && !themesById.has(Number(layout.modeId))) issues.push({ kind: 'unknown-mode-theme', reason: `Unregistered mode ${layout.modeId}` });
  // A tile set without art is reported for every source; the unverified symbols only for decoded game data, since a screenshot's letters are arbitrary.
  const gameData = layout.sourceType === 'game-csv';
  if (typeof art?.tileSet === 'string') {
    const reason = missingArt(art.tileSet, layout.environment, gameData ? [...new Set(rows.join(''))].join('') : '');
    if (typeof reason === 'string') issues.push({ kind: 'missing-tile-art', reason });
  } else if (gameData) issues.push({ kind: 'missing-tile-art', reason: 'No tile set in the layout' });
  function problem(x, y, kind, reason) {
    issues.push({ x, y, kind, reason });
    if (inside(x, y)) flagged.add(y * width + x);
  }
  // The game draws water where a decoration stands in the sea, and a sea that runs on past the grid edge.
  const gameGrid = layout.sourceType === 'game-csv';
  const sea = gameGrid ? seaDecorations(rows) : new Set();
  const island = gameGrid && isIsland(rows);
  const cellAt = (ch, x, y) => sea.has(y * width + x) ? 'W' : ch;
  const grid = rows.map((row, y) => Array.from(row, (ch, x) => {
    ch = cellAt(ch, x, y);
    const style = legend?.[ch];
    if (!knownTerrains.has(style)) problem(x, y, 'unsupported-terrain', `No terrain art for ${JSON.stringify(style ?? ch)}`);
    if (style === 'unknown' && !flagged.has(y * width + x)) problem(x, y, 'unknown-terrain', `Unresolved terrain ${JSON.stringify(ch)}`);
    return knownTerrains.has(style) ? style : 'unknown';
  }));
  // Screenshot calibrations assign arbitrary letters. Only decoded game CSV uses J/V for invisible collision.
  const symbols = rows.map((row, y) => Array.from(row, (ch, x) => {
    ch = cellAt(ch, x, y);
    if (layout.sourceType !== 'game-csv' || gameMaterials[ch] !== grid[y][x]) return '';
    return ch;
  }));
  const surfaces = grid.map((row, y) => row.map((style, x) => {
    const symbol = symbols[y][x];
    let mask = 0;
    if (connected.has(style)) delta.forEach(([dx, dy], side) => {
      const open = !inside(x + dx, y + dy) ? !(island && symbol === 'W') : grid[y + dy][x + dx] !== style || symbols[y + dy][x + dx] !== symbol;
      if (open) mask |= (1 << side);
    });
    // The game crops a decorative border tile on either side of a field. A
    // horizontal fence running into that border continues past it, so its end cell is not a post.
    if (layout.sourceType === 'game-csv' && style === 'fence') {
      if (x === 0 && row[1] === style) mask &= ~8;
      if (x === width - 1 && row[x - 1] === style) mask &= ~2;
    }
    const variant = 0;
    const lift = raisedKinds.has(style) && symbol !== 'J' ? 12 : 0;
    return { style, symbol, mask, variant, lift };
  }));
  function raised(surface, dy) {
    const { style, mask, variant, symbol, lift } = surface;
    const art = terrainArt(style, theme, mask, variant, symbol, 0, 0, true);
    const top = dy - lift;
    return `<g transform="translate(0 ${top}) scale(1 ${(24 + lift) / 24})">${art}</g>`;
  }
  for (const o of objects) {
    const { x, y, kind, team, direction, channel, axis, end, drawOffset } = o;
    if (!inside(x, y)) {
      problem(x, y, 'object-outside-grid', `Object ${kind} lies outside the grid`);
      continue;
    }
    if (!knownObjects.has(kind)) {
      problem(x, y, 'unsupported-object', `No object art for ${JSON.stringify(kind)}`);
      continue;
    }
    if (kind === 'unknown') {
      if (!flagged.has(y * width + x)) problem(x, y, 'unknown-object', 'Unresolved map object');
      continue;
    }
    const i = y * width + x;
    if (kind === 'out-of-bounds' && field.cells.has(i)) continue;
    if (!overlays.has(i)) overlays.set(i, []);
    overlays.get(i).push({ kind, team, direction, channel, axis, end, drawOffset });
  }
  // Ground effects and continuous goal lines sit under the point markers.
  if (!banners.length && [5, 32, 45].includes(layout.modeId)) addGoalBacks(overlays, grid, symbols);
  const priority = { 'out-of-bounds': 0, paint: 1, 'goal-back': 2, goal: 2 };
  for (const objects of overlays.values()) {
    objects.sort((a, b) => (priority[a.kind] ?? 3) - (priority[b.kind] ?? 3));
  }
  // Keep only a bounded working set between maps; a map retains all its own sprites through composition.
  if (sprites.size > 8000) sprites.clear();
  const points = [], floors = [], crateRows = new Map(), occupied = new Set(overlays.keys());
  for (const [i, entries] of overlays) {
    const inTile = [], x = i % width, y = Math.floor(i / width);
    const onGoal = entries.some(o => o.kind === 'goal');
    for (const o of entries) {
      if (o.kind === 'paint' || o.kind === 'out-of-bounds' || o.kind === 'goal' || o.kind === 'goal-back') {
        if (o.kind !== 'goal' || !banners.length) inTile.push(o);
        continue;
      }
      if (onGoal && o.kind === 'respawn' && banners.length) continue;
      if (o.kind === 'crate-spawn') {
        // The raised crate occupies its own column, with a crown above and a shadow below.
        for (const offset of [-1, 0, 1]) if (inside(x, y + offset)) {
          const index = (y + offset) * width + x;
          if (!crateRows.has(index)) crateRows.set(index, []);
          crateRows.get(index).push(-offset);
        }
        continue;
      }
      const point = { ...o, mode:layout.mode, x:x + (o.drawOffset?.x ?? 0),
        y:y + (o.drawOffset?.y ?? 0), drawScale:onGoal && o.kind === 'respawn' ? .5 : 1 };
      if (floorKinds.has(o.kind)) floors.push(point);
      else {
        if (o.kind === 'gift-base') floors.push({ ...point, kind:'gift-base-area' });
        points.push(point);
      }
    }
    overlays.set(i,inTile);
  }
  const pixelWidth = width * size, pixelHeight = height * size;
  // Raised tiles are drawn half a cell above their cell; keep that much of the cropped-off row above the first kept row.
  const headroom = field.crop.top > 0 ? Math.round(size / 2) : 0;
  const rgba = {width:pixelWidth,height:pixelHeight,channels:4};
  const covered = new Uint8Array(width * height);
  const floorSvg = objectLayer(floors, [], new Set(), occupied, width, height, size, style, art);
  const floorPixels = floorSvg ? await sharp(floorSvg).ensureAlpha().raw().toBuffer() : null;
  if (floorPixels) {
    // Use the artwork's actual alpha, including shadows and multi-cell marks. Unaffected
    // cells keep their original single-pass rasterization without extra alpha blending.
    for (let y=0; y<pixelHeight; y++) {
      const row = Math.floor(y/size)*width;
      for (let x=0; x<pixelWidth; x++) {
        if (floorPixels[(y*pixelWidth+x)*4+3]) covered[row+Math.floor(x/size)]=1;
      }
    }
  }
  const cells = [], fronts = [], missing = new Map();
  const crateArt = crateRows.size ? objectArt({kind:'crate-spawn'},0,theme,art) : '';
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x, surface = surfaces[y][x];
      const { style, symbol, mask, variant, lift } = surface;
      const floorBand = (x + y) % 2;
      const north = surfaces[y - 1]?.[x];
      const outside = field.cells.has(i);
      const shadow = !outside && !lift && north?.lift ? north.style : '';
      const neighbor = surfaces[y + 1]?.[x];
      const overhang = neighbor?.lift ? neighbor : null;
      const objects = overlays.get(i) ?? [], crates = crateRows.get(i) ?? [];
      const split = Boolean(covered[i]);
      const clouds = cloudsAt(x,y), southernClouds = cloudsAt(x,y+1);
      const key = JSON.stringify([theme, art, floorColors, size, surface, floorBand, outside ? 'outside' : null, clearOutside, shadow, overhang, objects, crates, split, clouds, southernClouds]);
      const frontKey = split ? 'front' + key : null;
      cells[i] = key;
      if (split) fronts[i] = frontKey;
      if (!sprites.has(key) && !missing.has(key)) {
        const icons = objects.map(o => objectArt(o, variant, theme, art));
        const coverFlat = split && surface.style === 'water' && symbol !== 'V';
        const ground = outside ? (clearOutside ? '' : `<rect width="24" height="24" fill="${outsideFill}"/>`) : lift || coverFlat || (clouds & 2) ? terrainArt('ground', theme, 0, variant, '', floorBand, 0, false, floorColors)
          : terrainArt(style, theme, mask, variant, symbol, floorBand, 0, false, floorColors);
        const own = lift ? raised(surface, 0) : coverFlat ? terrainArt(style,theme,mask,variant,symbol,floorBand,0,true) : '';
        const next = overhang ? raised(overhang, 24) : '';
        const shade = groundShadow(shadow);
        const crate = dy => crates.includes(dy) ? `<g transform="translate(0 ${dy*24})">${crateArt}</g>` : '';
        // A standing crate belongs to its anchor row, not the last overlay:
        // it covers northern terrain, and southern terrain covers its lower face.
        // Below its anchor cell this crate sprite contains only its cast shadow.
        const northCrate = split ? '' : crate(-1);
        const terrain = northCrate + paintRow(own, clouds, 0) + crate(0) + paintRow(next, southernClouds, 24) + crate(1);
        const front = terrain + icons.join('');
        missing.set(key, { key, svg:ground + shade + (split ? crate(-1) : front), alpha:clearOutside });
        if (split) missing.set(frontKey,{key:frontKey,svg:front,alpha:true});
      }
    }
  }
  await rasterize([...missing.values()], size);
  const baseChannels = clearOutside ? 4 : 3;
  const pixels = stitch(cells,width,height,size,baseChannels);
  const temp = `${output}.${randomUUID()}.tmp`;
  await fs.mkdir(path.dirname(output), { recursive: true });
  try {
    const map = sharp(pixels, { raw: { width: pixelWidth, height: pixelHeight, channels: baseChannels } });
    const layers = [];
    if (floorPixels) {
      layers.push({input:floorPixels,raw:rgba}, {input:stitch(fronts,width,height,size,4),raw:rgba});
    }
    const layer = objectLayer(points, banners, flagged, occupied, width, height, size, style, art);
    if (layer) layers.push({input:layer});
    if (layers.length) map.composite(layers);
    const { left, top, width: cropWidth, height: cropHeight } = field.crop;
    let output_ = map;
    if (cropWidth !== width || cropHeight !== height) {
      // Composite first, then cut: sharp applies extract before composite in one pipeline.
      const { data, info } = await map.raw().toBuffer({ resolveWithObject: true });
      output_ = sharp(data, { raw: info }).extract({ left: left * size, top: top * size - headroom,
        width: cropWidth * size, height: cropHeight * size + headroom });
    }
    await output_.webp({ lossless: true, effort: 6 }).toFile(temp);
    await fs.rename(temp, output);
  } finally {
    await fs.rm(temp, { force: true });
  }
  return { id, output, issues, crop: { ...field.crop, headroom }, width: field.crop.width * size, height: field.crop.height * size + headroom, cellSize: size, theme, appearance: style };
}

async function main() {
  if (process.argv.length !== 3) throw Error('Usage: node render.cjs JOBS.json');
  const jobs = JSON.parse(await fs.readFile(process.argv[2], 'utf8'));
  if (!Array.isArray(jobs)) throw Error('Jobs must be an array of {layout, output}');
  for (const job of jobs) {
    const { layout, output } = job;
    try {
      if ('reference' in job) throw Error('Unknown job field reference');
      const result = await render(JSON.parse(await fs.readFile(layout, 'utf8')), output);
      console.log(JSON.stringify(result));
    } catch (error) {
      console.log(JSON.stringify({ layout, output, error: error.message }));
      process.exitCode = 1;
    }
  }
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
