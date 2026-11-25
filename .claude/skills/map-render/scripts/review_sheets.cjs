#!/usr/bin/env node
// Review page of a run: the causes to approve with crops of the maps they hit, the game screens beside the renders,
// a gallery of every drawn map, the maps that were not drawn and the screenshots that would settle the causes.
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { loadLibrary, loadAtlas, flatten, bounds, newCanvas, render, toRGBA8 } = require('./compose.cjs');
const { UNIT, fieldBox } = require('./output_format.cjs');
const { assetsRoot, readScreen } = require('./screens.cjs');

const REFERENCES = path.resolve(__dirname, '../references');
const THRESHOLD = 1.0; // mean difference (0..255) above which a cell of two drawings differs
const ZOOM = 3; // crop pixels per render pixel
const CROP = 7; // most cells along a side of a crop, without the PAD around them
const PAD = 1;
const GAP = 3; // most cells between two cells of one crop
const PIECES = 3; // crops of a map
const MOST_PIECES = 12; // crops of a card that needs more to show every letter
const REPRESENTATIVES = 3; // maps of a card
const WHOLE = 480; // largest height of the picture of a whole map
const WHOLE_MAP = new Set(['goal_pos_ambiguous']); // causes about where the goals are, away from the cells they hit
const THUMB = 240; // height of a gallery picture
const ENCODERS = 8; // gallery pictures encoded at once
const OBJECTS = new Set(['object', 'goal']); // item kinds whose art is far larger than, or away from, their cell
const UNREGISTERED = '등록 전 이벤트';
const UNDRAWN_BEFORE = '직전 그림 없는 맵';
const GRADES = { confirmed: '확인', inferred: '추론', 'inferred-no-screen': '추론(화면 없음)', unknown: '모름' };
const STATUSES = { ready: '준비됨', review: '검토', blocked: '막힘', 'waiting-data': '데이터 대기', kept: '직전 그림 유지' };
const CHANGES = { new: '새 그림', changed: '바뀜', same: '같음' };

const readJson = (...names) => JSON.parse(fs.readFileSync(path.join(...names), 'utf8'));
const sha256 = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const hitKey = ({ cause, group, fingerprint }) => `${cause}|${group}|${fingerprint}`;
const cellKey = ([x, y]) => `${x},${y}`;

// ---- cards

// One card per cause key, global causes first and then by the maps they hit. Hits of one cause and group that draw
// nothing are recorded per letter: they share a card, whose key has no fingerprint.
function groupCauses(manifest, rules) {
  const bundles = new Map();
  for (const [key, entry] of Object.entries(manifest.causes)) {
    const bundle = entry.decision.draw === 'none' ? `${entry.cause}|${entry.group}` : key;
    bundles.set(bundle, [...bundles.get(bundle) ?? [], { key, ...entry }]);
  }
  const cards = [...bundles.values()].map((bundle) => {
    const entries = bundle.sort((a, b) => b.maps.length - a.maps.length || (a.key < b.key ? -1 : 1));
    const { cause, group } = entries[0];
    const rule = rules[cause];
    if (!rule) throw new Error(`rules.json has no ${cause}`);
    const single = entries.length === 1 ? entries[0] : null;
    const keys = entries.map(({ key }) => key);
    const releases = ({ status, blockingHits }) => status === 'review' && blockingHits.every((key) => keys.includes(key));
    return {
      key: single ? single.key : `${cause}|${group}`,
      keys,
      cause,
      group,
      fingerprint: single && single.fingerprint,
      decision: single && single.decision,
      parts: entries.map(({ key, fingerprint, decision, maps, cells, approved }) => ({ key, cause, group, fingerprint, decision, maps, cells, approved })),
      label: rule.label,
      grade: rule.grade,
      tier: rule.tier,
      candidate: rule.candidate,
      alternativeDescription: rule.alternativeDescription ?? null,
      basis: rule.basis,
      resolveBy: rule.resolveBy,
      maps: [...new Set(entries.flatMap(({ maps }) => maps))].sort((a, b) => a - b),
      onlyBlocker: manifest.items.filter(releases).map(({ id }) => id).sort((a, b) => a - b),
      cells: entries.reduce((sum, { cells }) => sum + cells, 0),
      blocks: entries.some(({ blocks }) => blocks),
      approved: entries.every(({ approved }) => approved),
      alternatives: Object.assign({}, ...entries.map(({ alternatives }) => alternatives)),
      alternativesBlocked: Object.assign({}, ...entries.map(({ alternativesBlocked }) => alternativesBlocked)),
      render: rule.alternative?.render ?? null,
    };
  });
  return cards.sort((a, b) => (b.tier === 'global') - (a.tier === 'global') || b.maps.length - a.maps.length || (a.key < b.key ? -1 : 1));
}

// Card -> what tells it apart from the other cards of its label and group, '' when it is the only one.
function cardHints(cards) {
  const alike = Map.groupBy(cards, ({ label, group }) => `${label}|${group}`);
  return new Map([...alike.values()].flatMap((twins) => {
    const field = ['name', 'base', 'missing', 'use', 'code'].find((name) => {
      const values = twins.map(({ decision }) => decision?.[name]);
      return values.every((value) => typeof value === 'string') && new Set(values).size === twins.length;
    });
    return twins.map((card) => [card, twins.length === 1 ? '' : field ? card.decision[field] : card.fingerprint ?? '']);
  }));
}

// The entries an approval of every card would add to approvals.json, without their dates.
function approvalsDraft(cards) {
  return {
    approvals: cards.filter(({ blocks }) => blocks).flatMap(({ parts }) => parts).filter(({ approved }) => !approved)
      .map(({ cause, group, fingerprint, decision }) => ({ cause, group, fingerprint, decision, approvedOn: null })),
  };
}

// The cells of the hits with these keys, each once.
function hitCells(hits, keys) {
  return distinct(hits.filter((hit) => keys.includes(hitKey(hit))).flatMap((hit) => hit.cells));
}

// The maps that show the card best: maps with a screen first, then the most hit cells. scenes is id -> {hits}.
function representatives(card, scenes, screenIds, n = REPRESENTATIVES) {
  return card.maps.filter((id) => scenes.has(id))
    .map((id) => ({ id, screen: screenIds.has(id), cells: hitCells(scenes.get(id).hits, card.keys).length }))
    .sort((a, b) => b.screen - a.screen || b.cells - a.cells || a.id - b.id)
    .slice(0, n).map(({ id }) => id);
}

// ---- differing cells

// The cells whose mean absolute difference of premultiplied RGBA (alpha as 0..255) is above the threshold. Pixel
// (ox, oy) of the canvases is the corner of cell (0, 0). cells: the cells to look at, the whole grid without. touched:
// cell key -> other cells whose difference counts for that cell.
function differing(base, other, scene, { threshold = THRESHOLD, ox = 0, oy = 0, cells = null, touched = new Map() } = {}) {
  const differs = ([x, y]) => {
    const [x0, x1] = [Math.max(0, ox + x * UNIT), Math.min(base.W, ox + (x + 1) * UNIT)];
    const [y0, y1] = [Math.max(0, oy + y * UNIT), Math.min(base.H, oy + (y + 1) * UNIT)];
    let sum = 0;
    for (let py = y0; py < y1; py++) {
      for (let j = (py * base.W + x0) * 4; j < (py * base.W + x1) * 4; j += 4) {
        for (let c = 0; c < 3; c++) sum += Math.abs(base.data[j + c] - other.data[j + c]);
        sum += Math.abs(base.data[j + 3] - other.data[j + 3]) * 255;
      }
    }
    return sum > threshold * 4 * Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  };
  const looked = cells ?? Array.from({ length: scene.w * scene.h }, (_, k) => [k % scene.w, Math.floor(k / scene.w)]);
  return looked.filter((cell) => differs(cell) || (touched.get(cellKey(cell)) ?? []).some(differs));
}

function differingCells(baseCanvas, altCanvas, scene, threshold = THRESHOLD, options = {}) {
  return differing(baseCanvas, altCanvas, scene, { ...options, threshold }).length;
}

// Cell key -> the cells, outside the grid too, that the items of that cell reach.
function touchedCells(L, items, cells) {
  const touched = new Map(cells.map((cell) => [cellKey(cell), []]));
  for (const it of items) {
    const reached = touched.get(cellKey([it.x, it.y]));
    const commands = it.fill || !reached ? [] : flatten(L, it.name, it.frame ?? 0);
    if (!commands.length) continue;
    const [x0, y0, x1, y1] = bounds(commands, it.m).map((value) => value / UNIT);
    for (let y = Math.floor(y0); y < y1; y++) for (let x = Math.floor(x0); x < x1; x++) reached.push([x, y]);
  }
  return touched;
}

function distinct(cells) {
  return [...new Map(cells.map((cell) => [cellKey(cell), cell])).values()];
}

// The scene with the alternative on these cells only (everywhere when the cause has no cells): an alternative scene
// also draws the alternative on cells that are not hit.
function onlyAt(scene, alternative, cells, what) {
  if (!cells.length) return alternative;
  const own = new Set(cells.map(cellKey));
  const kept = scene.items.filter((it) => !own.has(cellKey([it.x, it.y])));
  let next = 0;
  const items = alternative.items.map((it) => {
    const at = cellKey([it.x, it.y]);
    if (own.has(at)) return it;
    const before = kept[next++];
    if (!before || cellKey([before.x, before.y]) !== at) next = Infinity;
    return before;
  });
  if (next !== kept.length) throw new Error(`The alternative of ${what} does not match its scene outside the hit's cells`);
  const floor = scene.floor.map((row, y) => [...row].map((code, x) => (own.has(cellKey([x, y])) ? alternative.floor[y][x] : code)).join(''));
  return { ...scene, floor, items };
}

// ---- crops

// The cells in groups that are more than GAP cells apart, the largest first.
function cellGroups(cells) {
  const left = new Map(cells.map((cell) => [cellKey(cell), cell]));
  const groups = [];
  for (const cell of cells) {
    if (!left.delete(cellKey(cell))) continue;
    const group = [cell];
    for (const [x, y] of group) { // grows while it is walked
      for (let dy = -GAP - 1; dy <= GAP + 1; dy++) {
        for (let dx = -GAP - 1; dx <= GAP + 1; dx++) {
          const key = cellKey([x + dx, y + dy]);
          if (!left.has(key)) continue;
          group.push(left.get(key));
          left.delete(key);
        }
      }
    }
    groups.push(group);
  }
  return groups.sort((a, b) => b.length - a.length);
}

// [x0, y0, x1, y1] in cells: the box of the cells and PAD cells around it. Cells further apart than CROP are cut to the
// window that holds the most parts of wanted (cell key -> parts) and then the most of the cells' rim (cells beside a cell
// of the w×h grid that is not one of them): the middle of a sea shows nothing.
function cropBox(cells, w, h, wanted = new Map()) {
  const boxOf = (list) => {
    const [xs, ys] = [list.map(([x]) => x), list.map(([, y]) => y)];
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs) + 1, Math.max(...ys) + 1];
  };
  let box = boxOf(cells);
  if (box[2] - box[0] > CROP || box[3] - box[1] > CROP) {
    const own = new Set(cells.map(cellKey));
    const open = ([x, y]) => x >= 0 && y >= 0 && x < w && y < h && !own.has(cellKey([x, y]));
    const isRim = ([x, y]) => [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].some(open);
    const rim = cells.filter((cell) => isRim(cell) || wanted.has(cellKey(cell)));
    const counted = (rim.length ? rim : cells).map((cell) => ({ cell, parts: wanted.get(cellKey(cell)) ?? [] }));
    let best = { parts: 0, held: [] };
    for (let y = box[1]; y <= Math.max(box[1], box[3] - CROP); y++) {
      for (let x = box[0]; x <= Math.max(box[0], box[2] - CROP); x++) {
        const held = counted.filter(({ cell: [cx, cy] }) => cx >= x && cx < x + CROP && cy >= y && cy < y + CROP);
        const parts = new Set(held.flatMap((entry) => entry.parts)).size;
        if (parts > best.parts || (parts === best.parts && held.length > best.held.length)) best = { parts, held };
      }
    }
    box = boxOf(best.held.map(({ cell }) => cell));
  }
  return [box[0] - PAD, box[1] - PAD, box[2] + PAD, box[3] + PAD];
}

// The letter (or metadata key) of a part that draws nothing.
const letterOf = ({ decision: { codes, key } }) => (codes ? codes.join(' ') : key);
const lettersOf = (parts) => [...new Set([...parts].map(letterOf))].sort();

// Cell key -> the parts of a card of several parts whose hits hold the cell.
function partsAt(card, hits) {
  const parts = new Map();
  if (card.parts.length === 1) return parts;
  for (const part of card.parts) {
    for (const cell of hitCells(hits, [part.key])) parts.set(cellKey(cell), [...parts.get(cellKey(cell)) ?? [], part]);
  }
  return parts;
}

// The parts with a cell in the box.
function partsIn([x0, y0, x1, y1], parts) {
  const found = new Set();
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) for (const part of parts.get(cellKey([x, y])) ?? []) found.add(part);
  return found;
}

// Path around the cells, in pixels of the image area.
function outline(cells, area, margin) {
  const own = new Set(cells.map(cellKey));
  return cells.flatMap(([x, y]) => {
    const [x0, y0] = [margin.left + x * UNIT - area.left, margin.top + y * UNIT - area.top];
    const [x1, y1] = [x0 + UNIT, y0 + UNIT];
    if (x1 <= 0 || y1 <= 0 || x0 >= area.width || y0 >= area.height) return [];
    return [[[x, y - 1], `M${x0} ${y0}H${x1}`], [[x, y + 1], `M${x0} ${y1}H${x1}`], [[x - 1, y], `M${x0} ${y0}V${y1}`], [[x + 1, y], `M${x1} ${y0}V${y1}`]]
      .filter(([neighbour]) => !own.has(cellKey(neighbour))).map(([, line]) => line);
  }).join('');
}

// The piece of a screen over box (in cells) as width×height RGBA8, the nearest screen pixel of each; transparent past
// the screen.
function screenPiece(image, { ox, oy, px, py }, [x0, y0, x1, y1], width, height) {
  const out = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    const sy = Math.floor(oy + (y0 + (y + 0.5) / height * (y1 - y0)) * py);
    for (let x = 0; x < width; x++) {
      const sx = Math.floor(ox + (x0 + (x + 0.5) / width * (x1 - x0)) * px);
      if (sx < 0 || sy < 0 || sx >= image.width || sy >= image.height) continue;
      const q = (sy * image.width + sx) * 3;
      out.set([image.data[q], image.data[q + 1], image.data[q + 2], 255], (y * width + x) * 4);
    }
  }
  return out;
}

// ---- gallery, counts and screenshot requests

// Group -> its drawn maps and how each differs from the registered image. Maps that are not registered come first.
// changedOnly leaves out the maps that are as in the previous run; maps without an earlier drawing get their own group.
function galleryGroups(manifest, registered, hashOf, { changedOnly = false } = {}) {
  const groups = new Map();
  for (const { id, name, prefix, status, file, change } of manifest.items) {
    if (!file || (changedOnly && change && !change.changed)) continue;
    const live = registered[id];
    const group = !Object.hasOwn(registered, id) ? UNREGISTERED : changedOnly && !change ? UNDRAWN_BEFORE : prefix || 'default';
    groups.set(group, [...groups.get(group) ?? [],
      { id, name, status, change: !live ? 'new' : live.sha256 === hashOf(file) ? 'same' : 'changed' }]);
  }
  const first = [UNREGISTERED, UNDRAWN_BEFORE].filter((group) => groups.has(group));
  const tileSets = [...groups.keys()].filter((group) => !first.includes(group)).sort();
  return Object.fromEntries([...first, ...tileSets].map((group) => [group, groups.get(group)]));
}

// How many drawn maps are held back by unapproved causes: unknown elements, those and elements inferred without a
// screen, those and global causes.
function blockedMaps(manifest, rules) {
  const levelOf = (key) => {
    const { tier, grade } = rules[manifest.causes[key].cause];
    return tier === 'global' ? 2 : ['unknown', 'inferred-no-screen'].indexOf(grade);
  };
  const levels = manifest.items.filter(({ file }) => file)
    .map(({ blockingHits }) => Math.min(...blockingHits.map(levelOf).filter((level) => level >= 0)));
  const upTo = (limit) => levels.filter((level) => level <= limit).length;
  return { unknown: upTo(0), inferredNoScreen: upTo(1), global: upTo(2) };
}

// The active events of the run as {id, name, theme, mode, registered, hits, blocked}. A map of the run brings the hits
// of its item, which also hold what only the renderer sees. A run without active scenes has its own active maps.
function activeEvents(run, manifest, registered) {
  const folder = path.join(run, 'active-scenes');
  const items = new Map(manifest.items.map((item) => [item.id, item]));
  const fromScenes = fs.existsSync(folder);
  const found = fromScenes
    ? fs.readdirSync(folder).sort().map((name) => {
      const scene = readJson(folder, name);
      const item = items.get(scene.id);
      return item ? { ...scene, hits: item.hits, blocked: [...scene.blocked, ...item.blocked] } : scene;
    })
    : manifest.items.filter(({ status, disabled }) => status !== 'waiting-data' && !disabled);
  const scenes = found.map(({ id, name, theme, mode, hits, blocked }) => ({
    id, name, theme, mode, registered: Object.hasOwn(registered, id), hits, blocked,
  }));
  return { source: fromScenes ? 'active-scenes' : 'manifest', scenes };
}

const keysToCover = (cards) => cards.filter(({ blocks }) => blocks).flatMap(({ parts }) => parts).filter(({ approved }) => !approved).map(({ key }) => key);

// The maps to photograph: one after another the active map that covers the most keys still to be approved.
function screenshotRequests(cards, activeScenes) {
  const left = new Set(keysToCover(cards));
  const candidates = activeScenes.filter(({ blocked }) => !blocked.length)
    .map(({ hits, ...scene }) => ({ ...scene, keys: new Set(hits.map(hitKey)) }));
  const requests = [];
  for (;;) {
    const [best] = candidates.map((scene) => ({ scene, covers: [...scene.keys].filter((key) => left.has(key)).sort() }))
      .sort((a, b) => b.covers.length - a.covers.length || b.scene.registered - a.scene.registered || a.scene.id - b.scene.id);
    if (!best?.covers.length) return requests;
    const { id, name, theme, mode, registered } = best.scene;
    requests.push({ id, name, theme, mode, registered, covers: best.covers });
    for (const key of best.covers) left.delete(key);
  }
}

// ---- pictures

// Draws the scenes of one run and saves pictures into OUT/img.
class Drawing {
  constructor(sharp, { run, out, L, atlas, format }) {
    Object.assign(this, { sharp, run, out, L, atlas, format });
  }

  scene(item) {
    return readJson(this.run, item.scene);
  }

  draw(scene, alternative = null) {
    const { margin, image: [W, H] } = fieldBox(this.format, scene.w, scene.h);
    const canvas = newCanvas(W, H);
    render(this.L, this.atlas, scene, { canvas, ox: margin.left, oy: margin.top, alternative });
    return canvas;
  }

  // {canvas, scene} of the card's alternative on the map, or null when there is none to draw.
  alternative(card, item, scene, cells) {
    if (card.alternatives[item.id]) {
      const other = onlyAt(scene, readJson(this.run, card.alternatives[item.id]), cells, `${card.key} on ${item.id}`);
      return { canvas: this.draw(other), scene: other };
    }
    return card.render && { canvas: this.draw(scene, card.render), scene };
  }

  async save(name, pipeline, options) {
    const info = await pipeline.webp(options).toFile(path.join(this.out, 'img', name));
    return { src: `img/${name}`, width: info.width, height: info.height };
  }

  raw(rgba, width, height) {
    return this.sharp(rgba, { raw: { width, height, channels: 4 } });
  }
}

// Card -> map -> {own: the hit's cells, those that differ when some do, focus: the cells to crop to, marks: the cells to
// outline, differing: how many of the hit's cells differ from the alternative, null without one to draw}. A hit cell
// differs where the art of the cell does, which may reach past it.
function measure(drawing, cards, items) {
  const found = new Map(cards.map((card) => [card, new Map()]));
  const byMap = new Map(items.map(({ id }) => [id, []]));
  for (const card of cards) for (const id of card.maps) byMap.get(id)?.push(card);
  for (const item of items) {
    const scene = drawing.scene(item);
    const { margin: { left: ox, top: oy } } = fieldBox(drawing.format, scene.w, scene.h);
    let base = null;
    for (const card of byMap.get(item.id)) {
      const cells = hitCells(item.hits, card.keys);
      const reach = (list) => touchedCells(drawing.L, list, cells);
      const withReach = (touched) => distinct([...cells, ...[...touched.values()].flat()]);
      const other = drawing.alternative(card, item, scene, cells);
      const touched = reach(other ? [...scene.items, ...other.scene.items] : scene.items);
      const around = withReach(touched);
      const objects = reach(scene.items.filter(({ kind }) => OBJECTS.has(kind)));
      const look = { own: cells, focus: around, marks: withReach(objects), differing: null };
      if (WHOLE_MAP.has(card.cause)) {
        const goals = scene.items.filter(({ kind }) => kind === 'goal');
        const reached = touchedCells(drawing.L, goals, goals.map(({ x, y }) => [x, y]));
        Object.assign(look, { focus: [], marks: distinct([...reached.values()].flat()) });
      }
      if (other) {
        base ??= drawing.draw(scene);
        const apart = (list, options) => differing(base, other.canvas, scene, { ox, oy, cells: list, ...options });
        const own = cells.length ? apart(cells, { touched }) : apart(null);
        look.differing = own.length;
        if (own.length) {
          look.own = own;
          look.marks = cells.length ? apart(around) : own;
          look.focus = distinct([...own, ...look.marks]);
        }
      }
      found.get(card).set(item.id, look);
    }
  }
  return found;
}

// {maps: [{id, boxes}], missing}: the maps that represent a card and the boxes to crop of each, and the parts that no box
// shows. Maps where the alternative differs when it does anywhere, never one that is not shown. Maps of one name are
// mostly one layout in other modes, so another name comes first. A card of several parts takes maps and groups with parts
// not shown yet first, and more boxes than PIECES a map when it needs them.
function choose(card, found, shown, screenIds, items) {
  const maps = card.maps.filter((id) => shown.has(id));
  const apart = maps.filter((id) => found.get(id).differing > 0);
  const scenes = new Map((apart.length ? apart : maps).map((id) => [id, { hits: [{ ...card.parts[0], cells: found.get(id).own }] }]));
  const byCells = representatives(card, scenes, screenIds, scenes.size);
  const nameOf = (id) => items.get(id).name ?? id;
  const first = byCells.filter((id, k) => byCells.findIndex((other) => nameOf(other) === nameOf(id)) === k);
  const ranked = [...first, ...byCells.filter((id) => !first.includes(id))];

  const parts = new Map(ranked.map((id) => [id, partsAt(card, items.get(id).hits)]));
  const unseen = new Set(card.parts.length > 1 ? card.parts : []);
  const open = (list) => [...list].filter((part) => unseen.has(part)).length;
  const most = (list, score) => list.reduce((best, entry) => (best === undefined || score(entry) > score(best) ? entry : best), undefined);

  const chosen = [];
  const reachable = new Set(unseen);
  while (chosen.length < Math.min(REPRESENTATIVES, ranked.length)) {
    const held = (id) => new Set([...parts.get(id).values()].flat());
    const next = most(ranked.filter((id) => !chosen.includes(id)), (id) => [...held(id)].filter((part) => reachable.has(part)).length);
    chosen.push(next);
    for (const part of held(next)) reachable.delete(part);
  }

  const groups = new Map();
  const groupsOf = (id) => {
    if (!groups.has(id)) groups.set(id, cellGroups(found.get(id).focus).map((cells) => ({ cells, used: false })));
    return groups.get(id);
  };
  const boxes = new Map(chosen.map((id) => [id, []]));
  // Adds the best box of the map: the one with the most parts not shown yet, of an unused group when there are none.
  const add = (id) => {
    const wanted = new Map([...parts.get(id)].map(([key, list]) => [key, list.filter((part) => unseen.has(part))]).filter(([, list]) => list.length));
    const options = groupsOf(id).map((group) => {
      const box = cropBox(group.cells, items.get(id).w, items.get(id).h, wanted);
      return { group, box, gain: open(partsIn(box, parts.get(id))) };
    }).filter(({ group, gain }) => gain > 0 || !group.used);
    const best = most(options, ({ gain }) => gain);
    if (!best) return 0;
    best.group.used = true;
    boxes.set(id, [...boxes.get(id) ?? [], best.box]);
    for (const part of partsIn(best.box, parts.get(id))) unseen.delete(part);
    return best.gain;
  };
  for (const id of chosen) for (let k = 0; k < PIECES; k++) add(id);
  const count = () => [...boxes.values()].flat().length;
  for (const id of [...chosen, ...ranked.filter((other) => !chosen.includes(other))]) {
    while (count() < MOST_PIECES && open(new Set([...parts.get(id).values()].flat())) && add(id));
  }
  return { maps: [...boxes].map(([id, list]) => ({ id, boxes: list })), missing: [...unseen] };
}

// The pictures of a card on one map: {item, pieces: [{panels, size, path, letters, texts}], blocked, skipped}, one piece
// per box, the whole map without boxes. letters are those of the parts in the piece, texts where each of them stands.
async function pictureMap(drawing, card, number, item, { marks }, boxes, screens) {
  const scene = drawing.scene(item);
  const { margin, image: [W, H] } = fieldBox(drawing.format, scene.w, scene.h);
  const other = drawing.alternative(card, item, scene, hitCells(item.hits, card.keys));
  const drawings = [{ kind: 'candidate', label: '후보', rgba: toRGBA8(drawing.draw(scene)) }];
  if (other) drawings.push({ kind: 'alternative', label: '대안', rgba: toRGBA8(other.canvas) });
  const parts = partsAt(card, item.hits);
  const ofMap = screens.filter(({ entry, image }) => image && entry.event === item.id);
  const areas = boxes.map(([x0, y0, x1, y1]) => {
    const [left, top] = [Math.max(0, margin.left + x0 * UNIT), Math.max(0, margin.top + y0 * UNIT)];
    return { left, top, width: Math.min(W, margin.left + x1 * UNIT) - left, height: Math.min(H, margin.top + y1 * UNIT) - top };
  });
  const pieces = [];
  for (const [index, area] of (areas.length ? areas : [{ left: 0, top: 0, width: W, height: H }]).entries()) {
    const scale = areas.length ? ZOOM : Math.min(1, WHOLE / H);
    const [width, height] = [Math.round(area.width * scale), Math.round(area.height * scale)];
    const save = (kind, pipeline) => drawing.save(`card-${number}-${item.id}-${index + 1}-${kind}.webp`, pipeline, { lossless: true });
    const panels = [];
    for (const { kind, label, rgba } of drawings) {
      const picked = drawing.raw(rgba, W, H).extract(area).resize(width, height, { fit: 'fill', kernel: areas.length ? 'nearest' : 'lanczos3' });
      panels.push({ kind, label, image: await save(kind, picked) });
    }
    const box = [area.left - margin.left, area.top - margin.top, area.left + area.width - margin.left, area.top + area.height - margin.top].map((px) => px / UNIT);
    for (const { entry, image } of ofMap.filter(({ sameData }) => sameData)) {
      const piece = drawing.raw(screenPiece(image, entry.calib, box, width, height), width, height);
      panels.push({ kind: 'screen', label: `화면 ${entry.screen}`, image: await save(`screen${entry.screen}`, piece) });
    }
    const texts = [...parts].map(([key, list]) => {
      const [x, y] = key.split(',').map((value) => Number(value) * UNIT + UNIT / 2);
      return { x: margin.left + x - area.left, y: margin.top + y - area.top, text: lettersOf(list).join(' ') };
    }).filter(({ x, y }) => x > 0 && y > 0 && x < area.width && y < area.height);
    pieces.push({ panels, size: [area.width, area.height], path: outline(marks, area, margin), letters: boxes.length ? lettersOf(partsIn(boxes[index], parts)) : [], texts });
  }
  const skipped = ofMap.filter(({ sameData }) => !sameData).map(({ entry }) => `화면 ${entry.screen} 은 ${dataVersion(entry)}이라 견주지 않음`);
  return { item, pieces, blocked: card.alternativesBlocked[item.id] ?? null, skipped };
}

// The game version a screen shows: that of its data, the game's own while that data is not public.
const dataVersion = ({ data, gameVersion }) => data?.version ?? gameVersion;

// Every listed screen as {entry, image, problem, sameData}: sameData when the run draws the data the screen shows.
async function loadScreens(sharp, file, assets, version) {
  const screens = [];
  for (const entry of readJson(file).screens) {
    const source = path.resolve(assets, entry.file);
    const bytes = fs.existsSync(source) ? fs.readFileSync(source) : null;
    const problem = !bytes ? '화면 파일이 없음' : sha256(bytes) !== entry.sha256 ? '화면 파일이 기록과 다름' : null;
    screens.push({ entry, problem, image: problem ? null : await readScreen(sharp, bytes), sameData: entry.data?.version === version });
  }
  return screens;
}

// The render of a screen's map and the same area of the screen: the field and up to PAD cells around it. The render is
// the run's image, for a map outside the run its screen scene; a screen of other data has none.
async function pictureScreen(drawing, { entry, image, sameData }, items) {
  const item = items.get(entry.event);
  const file = path.join(drawing.run, 'screen-scenes', entry.data?.version ?? '', `${entry.event}.json`);
  const inRun = sameData && item?.file;
  const scene = !inRun && fs.existsSync(file) ? readJson(file) : null;
  if (!inRun && !scene) return { name: item?.name, undrawn: '장면 없음' };
  if (!inRun && !Object.hasOwn(drawing.format.sizes, `${scene.w}x${scene.h}`)) {
    return { name: scene.name, undrawn: `출력 형식에 없는 크기 ${scene.w}x${scene.h}` }; // one screen does not stop the page
  }
  const { field, image: [W, H] } = inRun ? { field: item.field, image: [item.width, item.height] } : fieldBox(drawing.format, scene.w, scene.h);
  const [left, top, width, height] = field;
  const area = { left: Math.max(0, left - PAD * UNIT), top: Math.max(0, top - PAD * UNIT) };
  area.width = Math.min(W, left + width + PAD * UNIT) - area.left;
  area.height = Math.min(H, top + height + PAD * UNIT) - area.top;
  const box = [area.left - left, area.top - top, area.left + area.width - left, area.top + area.height - top].map((px) => px / UNIT);
  const { px, py } = entry.calib;
  const [pieceW, pieceH] = [Math.round((box[2] - box[0]) * px), Math.round((box[3] - box[1]) * py)];
  const render = () => (inRun ? drawing.sharp(fs.readFileSync(path.join(drawing.run, item.file))) : drawing.raw(toRGBA8(drawing.draw(scene)), W, H));
  return {
    name: (scene ?? item).name,
    render: sameData && await drawing.save(`screen-${entry.screen}-render.webp`, render().extract(area), { lossless: true }),
    screen: image && await drawing.save(`screen-${entry.screen}.webp`,
      drawing.raw(screenPiece(image, entry.calib, box, pieceW, pieceH), pieceW, pieceH), { lossless: true }),
  };
}

async function pictureGallery(drawing, ids, items) {
  const pictures = new Map();
  const queue = [...ids];
  await Promise.all(Array.from({ length: ENCODERS }, async () => {
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      const image = drawing.sharp(fs.readFileSync(path.join(drawing.run, items.get(id).file))).resize({ height: THUMB, withoutEnlargement: true });
      pictures.set(id, await drawing.save(`map-${id}.webp`, image, { quality: 80 }));
    }
  }));
  return pictures;
}

// ---- page

class Markup {
  constructor(text) {
    this.text = text;
  }
}

function show(value) {
  if (value instanceof Markup) return value.text;
  if (Array.isArray(value)) return value.map(show).join('');
  if (value === null || value === undefined || value === false) return '';
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// Template that escapes every value but markup.
const html = (strings, ...values) => new Markup(strings.reduce((text, part, k) => text + show(values[k - 1]) + part));

const picture = ({ src, width, height }) => html`<img loading="lazy" src="${src}" width="${width}" height="${height}" alt="">`;
const groupName = (group) => (group === '*' ? '' : group === 'default' ? '기본' : group);
const title = ({ id, name }) => `${id} ${name ?? ''}`.trim();
const linked = (link, content) => (link ? html`<a href="${link}">${content}</a>` : content);

const STYLE = `
:root{color-scheme:light;--line:#d9dde3;--soft:#f4f6f8;--text:#1b1f24;--dim:#667080;--mark:#c2185b}
*{box-sizing:border-box}
body{margin:0;padding:24px 28px 80px;background:#fff;color:var(--text);font:14px/1.5 -apple-system,"Apple SD Gothic Neo",sans-serif}
h1{margin:0 0 4px;font-size:22px}h2{margin:44px 0 12px;font-size:18px}h3{margin:0;font-size:15px}h4{margin:24px 0 8px;font-size:14px}
nav{display:flex;flex-wrap:wrap;gap:14px;margin:14px 0}a{color:#1559c0}
table{border-collapse:collapse}th,td{padding:4px 12px 4px 0;border-bottom:1px solid var(--line);text-align:left;vertical-align:top;font-weight:400}
thead th,.dim{color:var(--dim)}td.number{text-align:right}
.index{margin-bottom:20px}
.counts{display:flex;flex-wrap:wrap;gap:40px;align-items:flex-start}.counts td{font-weight:600;text-align:right}
.warn{color:#b3261e}
.card{margin:0 0 22px;padding:14px 16px;border:1px solid var(--line);border-radius:8px}
.head{display:flex;flex-wrap:wrap;gap:8px;align-items:baseline}
.chip{padding:0 8px;border-radius:9px;background:var(--soft);font-size:12px}
.chip.unknown,.chip.failed{background:#fde3e1}.chip.inferred-no-screen{background:#fdf0d5}.chip.confirmed,.chip.passed{background:#dff3e4}
.facts{display:flex;flex-wrap:wrap;gap:4px 18px;margin:6px 0}
code{font:12px/1.4 ui-monospace,monospace;word-break:break-all}
figure{margin:12px 0 0}figcaption{margin-bottom:4px}
.maps{display:flex;flex-wrap:wrap;gap:0 32px}
.pieces{display:flex;flex-wrap:wrap;gap:12px 24px}
.panels{display:flex;flex-wrap:wrap;gap:12px}
.panel span{display:block;font-size:12px;color:var(--dim)}
.shot{position:relative;display:inline-block;background:repeating-conic-gradient(#8b929c 0 25%,#9aa1ab 0 50%) 0 0/16px 16px}
.shot img{display:block;max-width:100%;height:auto}
.shot svg{position:absolute;inset:0;width:100%;height:100%;fill:none;stroke:var(--mark);filter:drop-shadow(0 0 1px #fff);pointer-events:none}
.shot:hover svg{display:none}
.shot path{stroke-width:2;vector-effect:non-scaling-stroke}
.shot text{fill:var(--mark);stroke:none;font:bold 9px sans-serif;text-anchor:middle;dominant-baseline:central}
.letters{font-size:12px}
details{margin-top:8px}summary{cursor:pointer;color:var(--dim)}
.rest{margin:20px 0}.rest>summary{font-size:15px;color:var(--text)}
.list{columns:16em;margin:6px 0;padding:0;list-style:none;font-size:12px}
.side img{height:640px;width:auto;max-width:none}.side{flex-wrap:nowrap;overflow-x:auto}
.gallery{display:flex;flex-wrap:wrap;gap:14px}
.gallery figure{width:min-content;margin:0;font-size:12px}
.gallery .shot{display:block}.gallery img{max-width:none}
`;

function cardStats(card, found) {
  const measured = [...found.values()].filter(({ differing: count }) => count !== null);
  const blocked = Object.keys(card.alternativesBlocked).length;
  return {
    differing: measured.length ? measured.reduce((sum, { differing: count }) => sum + count, 0) : null,
    differingMaps: measured.filter(({ differing: count }) => count > 0).length,
    blocked,
  };
}

function cardMarkup({ card, number, stats, maps, missing, hint }, names) {
  const { differing: count, differingMaps, blocked } = stats;
  return html`
<article class="card" id="card-${number}" data-key="${card.key}" data-differing="${count ?? ''}" data-differing-maps="${differingMaps}">
<div class="head"><h3>${card.label}</h3>${groupName(card.group) && html`<span class="chip">${groupName(card.group)}</span>`}${hint && html`<span class="chip">${hint}</span>`}<span class="chip ${card.grade}">${GRADES[card.grade]}</span>${card.blocks && (card.approved ? html`<span class="chip confirmed">승인됨</span>` : null)}<span class="dim">${card.cause}</span></div>
<div class="facts"><span>맵 ${card.maps.length}</span><span>이것만 ${card.onlyBlocker.length}</span><span>걸린 칸 ${card.cells}</span><span>${count === null
    ? (blocked ? '' : '대안 없음') : `갈리는 칸 ${count} (맵 ${differingMaps})`}</span>${blocked > 0 && html`<span class="warn">대안을 그릴 수 없는 맵 ${blocked}</span>`}</div>
<div>후보: ${card.candidate}</div>${card.alternativeDescription && html`<div>대안: ${card.alternativeDescription}</div>`}
${card.parts.length === 1 ? html`<code>${JSON.stringify(card.decision)}</code>` : html`<table><thead><tr><th>기호</th><th>맵</th><th>결정</th></tr></thead><tbody>${card.parts.map((part) => html`
<tr><td>${letterOf(part)}</td><td>${part.maps.length}</td><td><code>${JSON.stringify(part.decision)}</code>${part.approved && ' 승인됨'}</td></tr>`)}</tbody></table>`}
${missing.length > 0 && html`<div class="warn">조각 없음: ${lettersOf(missing).join(', ')}</div>`}
${maps.length ? html`<div class="maps">${maps.map(({ item, pieces, blocked: reasons, skipped, link }) => html`
<figure class="map" data-id="${item.id}"><figcaption>${linked(link, title(item))} <span class="dim">${item.mode} · ${item.theme}</span></figcaption><div class="pieces">${pieces.map(({ panels, size, path: line, letters, texts }) => html`
<div><div class="panels">${panels.map(({ kind, label, image }) => html`
<div class="panel" data-kind="${kind}"><div class="shot">${picture(image)}${line && html`<svg viewBox="0 0 ${size[0]} ${size[1]}" preserveAspectRatio="none"><path d="${line}"/>${texts.map(({ x, y, text }) => html`<text x="${x}" y="${y}">${text}</text>`)}</svg>`}</div><span>${label}</span></div>`)}</div>${letters.length > 0 && html`<div class="letters">${letters.join(' ')}</div>`}</div>`)}${reasons && html`
<div class="warn">대안을 그릴 수 없음: ${reasons.join(', ')}</div>`}</div>${skipped.map((note) => html`<div class="dim">${note}</div>`)}</figure>`)}</div>` : html`<p class="dim">바뀐 맵 없음</p>`}
<details><summary>근거</summary><p>${card.basis}</p><p>푸는 화면: ${card.resolveBy}</p></details>
<details><summary>맵 목록</summary><ul class="list">${card.maps.map((id) => html`<li>${title({ id, name: names.get(id) })}</li>`)}</ul></details>
</article>`;
}

// The cards to decide, then the approved ones and the ones that hold nothing back, both closed.
function cardsMarkup(cards, names) {
  const open = cards.filter(({ card }) => card.blocks && !card.approved);
  const rest = [['승인됨', cards.filter(({ card }) => card.blocks && card.approved)], ['막지 않음', cards.filter(({ card }) => !card.blocks)]];
  return html`
${open.length > 1 && html`<table class="index"><thead><tr><th>원인</th><th>묶음</th><th>등급</th><th>맵</th><th>이것만</th><th>갈리는 칸</th></tr></thead><tbody>${open.map(({ card, number, stats, hint }) => html`
<tr><td><a href="#card-${number}">${card.label}</a>${hint && html` <span class="dim">${hint}</span>`}</td><td>${groupName(card.group)}</td><td>${GRADES[card.grade]}</td><td class="number">${card.maps.length}</td><td class="number">${card.onlyBlocker.length}</td><td class="number">${stats.differing ?? (stats.blocked ? '대안을 그릴 수 없음' : '대안 없음')}</td></tr>`)}</tbody></table>`}
${open.map((entry) => cardMarkup(entry, names))}
${rest.map(([name, list]) => list.length > 0 && html`<details class="rest"><summary>${name} ${list.length}</summary>${list.map((entry) => cardMarkup(entry, names))}</details>`)}`;
}

function screenMarkup({ entry, problem, sameData, render: drawn, screen, undrawn, result, registered, name }) {
  const [state, word] = result?.passed === true ? ['passed', '통과'] : result?.passed === false ? ['failed', '실패'] : ['', result ? '기준 없음' : '대조 안 함'];
  return html`
<article class="card" data-screen="${entry.screen}">
<div class="head"><h3>화면 ${entry.screen}</h3>${entry.event !== null && html`<span>${title({ id: entry.event, name })}</span>${!registered && html`<span class="chip">등록 전</span>`}`}</div>
<div class="facts"><span>맵 평균 ${result?.mapMean ?? '-'}</span>${sameData ? html`<span>기준 ${entry.baseline?.mapMean ?? '-'}</span>` : html`<span class="warn">${dataVersion(entry)} ${!entry.data ? '데이터 없음' : result ? '데이터로 잰 값' : '재지 않음'}</span>`}${(sameData || state === 'failed') && html`<span class="chip ${state}">${word}</span>`}${problem && html`<span class="warn">${problem}</span>`}</div>
${result?.reasons.map((reason) => html`<div class="warn">${reason}</div>`)}
${undrawn ? html`<p class="warn">${undrawn}</p>` : html`<div class="panels side">${[[drawn, '렌더'], [screen, '화면']].map(([image, label]) => image && html`<div class="panel"><div class="shot">${picture(image)}</div><span>${label}</span></div>`)}</div>`}
${sameData && result?.worst?.length > 0 && html`<details><summary>차이가 큰 칸</summary><ul class="list">${result.worst.map(({ cell, error, names }) => html`<li>${cellKey(cell)} ${error} ${names.join(', ')}</li>`)}</ul></details>`}
</article>`;
}

function pageMarkup({ summary, version, run, cards, screens, gallery, undrawn, waiting, requests, names, labels, fullOf }) {
  const { statuses, blockedMaps: held } = summary;
  const isGlobal = ({ card }) => card.tier === 'global';
  const labelsOf = (keys) => [...new Set(keys.map((key) => labels.get(key)))];
  const uncovered = labelsOf(summary.requests.uncovered);
  return html`<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>맵 검토 ${version}</title><style>${new Markup(STYLE)}</style></head><body>
<header><h1>맵 검토</h1><div class="dim">${version} · ${run}${summary.changedOnly && ' · 바뀐 맵만'}</div>
${summary.changedSince.map((what) => html`<div class="warn">${{ rules: '규칙 표가', approvals: '승인 파일이' }[what]} 이 실행 뒤에 바뀜</div>`)}
<nav><a href="#global">전역 원인</a><a href="#causes">원인 묶음</a><a href="#screens">화면 대조</a><a href="#gallery">갤러리</a><a href="#blocked">막힌 맵</a><a href="#requests">촬영 요청</a></nav>
<div class="counts"><table><tbody>${Object.entries(statuses).filter(([status]) => Object.hasOwn(STATUSES, status)).map(([status, count]) => html`<tr><th>${STATUSES[status]}</th><td>${count}</td></tr>`)}</tbody></table>
<table><thead><tr><th>승인이 필요한 맵</th><th></th></tr></thead><tbody><tr><th>요소 층 모름만</th><td>${held.unknown}</td></tr><tr><th>+ 추론(화면 없음)</th><td>${held.inferredNoScreen}</td></tr><tr><th>+ 전역</th><td>${held.global}</td></tr></tbody></table>
<table><thead><tr><th>카드</th><th></th></tr></thead><tbody><tr><th>승인할 것</th><td>${summary.cards.toApprove}</td></tr><tr><th>승인됨</th><td>${summary.cards.approved}</td></tr><tr><th>막지 않음</th><td>${summary.cards.notBlocking}</td></tr></tbody></table></div></header>
<section id="global"><h2>전역 원인</h2>${cardsMarkup(cards.filter(isGlobal), names)}</section>
<section id="causes"><h2>원인 묶음</h2>${cardsMarkup(cards.filter((entry) => !isGlobal(entry)), names)}</section>
<section id="screens"><h2>화면 대조</h2>${screens.map(screenMarkup)}</section>
<section id="gallery"><h2>갤러리</h2>${gallery.length === 0 && html`<p class="dim">${summary.changedOnly ? '바뀐 맵 없음' : '없음'}</p>`}${gallery.map(({ group, maps }) => html`<h4>${groupName(group)} ${maps.length}</h4><div class="gallery">${maps.map(({ id, name, status, change, image, link }) => html`
<figure data-id="${id}" data-change="${change}" data-status="${status}">${linked(link, html`<div class="shot">${picture(image)}</div>`)}<figcaption>${title({ id, name })}<br><span class="dim">${STATUSES[status]} · ${CHANGES[change]}</span></figcaption></figure>`)}</div>`)}</section>
<section id="blocked"><h2>막힌 맵</h2>${undrawn.length ? html`<table><thead><tr><th>맵</th><th>까닭</th><th></th></tr></thead><tbody>${undrawn.map((item) => html`
<tr><td>${linked(fullOf(item), title(item))}</td><td>${item.blocked.map(({ kind, reason }) => html`<div>${kind}: ${reason}</div>`)}</td><td>${item.kept && STATUSES.kept}</td></tr>`)}</tbody></table>` : html`<p class="dim">없음</p>`}
<h4>데이터 대기 ${waiting.length}</h4><ul class="list">${waiting.map((item) => html`<li>${linked(fullOf(item), title(item))}${item.kept && ` (${STATUSES.kept})`}${item.blocked.map(({ kind, reason }) => ` ${kind}: ${reason}`)}</li>`)}</ul></section>
<section id="requests"><h2>촬영 요청</h2>
${summary.requests.source === 'manifest' && html`<p class="warn">활성 장면이 없는 실행이라 이 실행의 활성 맵에서만 골랐음</p>`}
${summary.requests.blocked > 0 && html`<p class="dim">막힌 활성 이벤트 ${summary.requests.blocked}개 제외</p>`}${summary.requests.failed > 0 && html`<p class="dim">장면을 만들지 못한 활성 이벤트 ${summary.requests.failed}개 제외</p>`}
<table><thead><tr><th></th><th>맵</th><th>모드</th><th>테마</th><th></th><th>푸는 원인</th></tr></thead><tbody>${requests.map(({ id, name, theme, mode, registered, covers }, k) => html`
<tr><td>${k + 1}</td><td>${title({ id, name })}</td><td>${mode}</td><td>${theme}</td><td>${!registered && '등록 전'}</td><td>${labelsOf(covers).map((label) => html`<div>${label}</div>`)}</td></tr>`)}</tbody></table>
${uncovered.length > 0 && html`<details><summary>활성 맵이 없는 원인 ${uncovered.length}</summary><ul class="list">${uncovered.map((label) => html`<li>${label}</li>`)}</ul></details>`}</section>
</body></html>
`;
}

// ---- review

// Copies the image each item has, drawn or kept, to OUT/full; id -> its path from OUT.
function copyImages(run, out, items) {
  fs.mkdirSync(path.join(out, 'full'));
  return new Map(items.map(({ id, file, kept }) => {
    const link = `full/${id}.webp`;
    fs.copyFileSync(path.join(run, file ?? kept), path.join(out, link), fs.constants.COPYFILE_FICLONE);
    return [id, link];
  }));
}

function tally(values, names) {
  return Object.fromEntries(names.map((name) => [name, values.filter((value) => value === name).length]));
}

// Writes OUT/index.html, img/, approvals-draft.json, screenshot-requests.json and summary.json, and full/ with a copy of the
// images the page shows unless full is false; returns the summary.
async function review({ run, registered: snapshot, out, library, atlas, screens: screensFile, assets = assetsRoot(), changedOnly = false, full = true, references = REFERENCES }) {
  const sharp = require('./sharp.cjs');
  if (fs.existsSync(out) && fs.readdirSync(out).length) throw new Error(`Output folder is not empty: ${out}`);
  const manifest = readJson(run, 'manifest.json');
  const registered = readJson(snapshot, 'registered.json');
  for (const [id, live] of Object.entries(registered)) {
    if (live?.error) throw new Error(`Registered image of ${id} failed to download: ${live.error}`);
  }
  const rules = readJson(references, 'rules.json').causes;
  const changedSince = ['rules', 'approvals'].filter((what) => sha256(fs.readFileSync(path.join(references, `${what}.json`))) !== manifest[what].sha256);
  const version = manifest.provenance.gameVersion;
  const loaded = await loadScreens(sharp, screensFile, assets, version);
  const drawing = new Drawing(sharp, {
    run, out, L: loadLibrary(library), atlas: await loadAtlas(sharp, atlas, manifest.library.atlasRgbaSha256), format: readJson(references, 'output-format.json'),
  });
  fs.mkdirSync(path.join(out, 'img'), { recursive: true });

  const items = new Map(manifest.items.map((item) => [item.id, item]));
  const drawn = manifest.items.filter(({ file }) => file);
  const names = new Map(manifest.items.map(({ id, name }) => [id, name]));
  const shown = new Set(drawn.filter(({ change }) => !changedOnly || !change || change.changed).map(({ id }) => id));
  const copied = full ? copyImages(run, out, manifest.items.filter(({ id, kept }) => shown.has(id) || kept)) : new Map();
  const fullOf = ({ id }) => copied.get(id) ?? null;
  const screenIds = new Set(loaded.filter(({ image, sameData }) => image && sameData).map(({ entry }) => entry.event));

  const grouped = groupCauses(manifest, rules);
  const found = measure(drawing, grouped, drawn);
  const hints = cardHints(grouped);
  const cards = [];
  for (const [index, card] of grouped.entries()) {
    const number = String(index + 1).padStart(3, '0');
    const looks = found.get(card);
    const plan = choose(card, looks, shown, screenIds, items);
    const maps = [];
    for (const { id, boxes } of plan.maps) {
      maps.push({ ...await pictureMap(drawing, card, number, items.get(id), looks.get(id), boxes, loaded), link: fullOf({ id }) });
    }
    cards.push({ card, number, stats: cardStats(card, looks), maps, missing: plan.missing, hint: hints.get(card) });
  }

  const regression = manifest.checks.screenRegression?.screens ?? {};
  const screens = [];
  for (const screen of loaded) {
    screens.push({
      ...screen, ...await pictureScreen(drawing, screen, items), result: regression[screen.entry.screen] ?? null,
      registered: Object.hasOwn(registered, screen.entry.event),
    });
  }

  const groups = galleryGroups(manifest, registered, (file) => sha256(fs.readFileSync(path.join(run, file))), { changedOnly });
  const listed = Object.values(groups).flat();
  const thumbs = await pictureGallery(drawing, listed.map(({ id }) => id), items);
  const gallery = Object.entries(groups).map(([group, maps]) => ({
    group, maps: maps.map((map) => ({ ...map, image: thumbs.get(map.id), link: fullOf(map) })),
  }));

  const active = activeEvents(run, manifest, registered);
  const requests = screenshotRequests(grouped, active.scenes);
  const covered = new Set(requests.flatMap(({ covers }) => covers));
  const draft = approvalsDraft(grouped);
  const labels = new Map(grouped.flatMap((card) => card.parts.map(({ key }) => [key, [card.label, groupName(card.group), hints.get(card)].filter(Boolean).join(' ')])));
  const summary = {
    statuses: manifest.summary,
    blockedMaps: blockedMaps(manifest, rules),
    cards: {
      total: grouped.length,
      toApprove: grouped.filter(({ blocks, approved }) => blocks && !approved).length,
      approved: grouped.filter(({ blocks, approved }) => blocks && approved).length,
      notBlocking: grouped.filter(({ blocks }) => !blocks).length,
    },
    draft: draft.approvals.length,
    screens: screens.length,
    full: copied.size,
    gallery: tally(listed.map(({ change }) => change), Object.keys(CHANGES)),
    requests: {
      count: requests.length,
      source: active.source,
      blocked: active.scenes.filter(({ blocked }) => blocked.length).length,
      failed: manifest.activeScenes?.failures.length ?? 0,
      uncovered: keysToCover(grouped).filter((key) => !covered.has(key)).sort(),
    },
    changedOnly,
    changedSince,
  };
  const markup = pageMarkup({
    summary, version, run: path.basename(run), cards, screens, gallery, requests, names, labels, fullOf,
    undrawn: manifest.items.filter(({ status }) => status === 'blocked'), waiting: manifest.items.filter(({ status }) => status === 'waiting-data'),
  });
  const write = (name, text) => fs.writeFileSync(path.join(out, name), text);
  write('approvals-draft.json', `${JSON.stringify(draft, null, 2)}\n`);
  write('screenshot-requests.json', `${JSON.stringify(requests, null, 2)}\n`);
  write('summary.json', `${JSON.stringify(summary, null, 2)}\n`);
  write('index.html', markup.text);
  return summary;
}

const USAGE = `Usage: node review_sheets.cjs --run RUN --registered SNAPSHOT --out OUT --library library.json --atlas atlas.png
  [--screens screens.json] [--assets DIR] [--changed-only] [--no-full]
--screens is references/screens.json when left out; --assets is the main checkout's .assets, which screen files are relative to;
--no-full leaves out the copies of the run's images and the links to them.`;

async function main() {
  const text = (...names) => Object.fromEntries(names.map((name) => [name, { type: 'string' }]));
  const { values } = parseArgs({ options: { ...text('run', 'registered', 'out', 'library', 'atlas', 'screens', 'assets'), 'changed-only': { type: 'boolean' }, 'no-full': { type: 'boolean' } } });
  const { 'changed-only': changedOnly = false, 'no-full': noFull = false, ...options } = values;
  if (['run', 'registered', 'out', 'library', 'atlas'].some((name) => !options[name])) throw new Error(USAGE);
  const started = performance.now();
  const summary = await review({ screens: path.join(REFERENCES, 'screens.json'), ...options, changedOnly, full: !noFull });
  const files = fs.readdirSync(options.out, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  const bytes = files.reduce((sum, entry) => sum + fs.statSync(path.join(entry.parentPath, entry.name)).size, 0);
  console.log(JSON.stringify({ out: options.out, seconds: Math.round((performance.now() - started) / 1000), files: files.length, bytes, ...summary }));
}

module.exports = {
  groupCauses, representatives, differingCells, galleryGroups, approvalsDraft, screenshotRequests, blockedMaps, cellGroups, cropBox, review,
};

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
