const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const sharp = require('../scripts/sharp.cjs');
const { rgbaSha256 } = require('../scripts/atlas.cjs');
const { newCanvas, render, toRGBA8 } = require('../scripts/compose.cjs');
const {
  groupCauses, representatives, differingCells, galleryGroups, approvalsDraft, screenshotRequests, blockedMaps, cellGroups, cropBox, review,
} = require('../scripts/review_sheets.cjs');

const REVIEW_SHEETS = path.resolve(__dirname, '../scripts/review_sheets.cjs');
const NONE = 0xFFFF;
const BG = [100, 150, 200];
// Premultiplied atlas texels: opaque red, opaque green, a red glow.
const TEXELS = [[230, 20, 20, 255], [10, 200, 90, 255], [60, 10, 10, 60]];
const ATLAS = { w: TEXELS.length, h: 1, data: Uint8Array.from(TEXELS.flat()) };
const FORMAT = {
  version: 1,
  unit: 20,
  sizes: {
    '6x5': { margin: { left: 10, top: 12, right: 8, bottom: 9 }, image: [138, 121], field: [10, 12, 120, 100] },
    '6x40': { margin: { left: 10, top: 12, right: 8, bottom: 9 }, image: [138, 821], field: [10, 12, 120, 800] },
  },
};
const rule = (grade, tier, alternative = null, extra = {}) => ({
  label: `이름 ${grade}`, grade, tier, unit: 'rule', candidate: '후보', basis: '근거 문장', resolveBy: '푸는 화면', names: [], alternative, ...extra,
});
const RULES = {
  order: rule('inferred', 'global', { scene: 'order' }, { label: '층 순서' }),
  settled: rule('confirmed', 'global', null, { label: '확인된 순서' }),
  mid: rule('unknown', 'element', { scene: 'mid' }, { label: '울타리 조각', alternativeDescription: '다른 조각' }),
  marks: rule('unknown', 'element', null, { label: '모드 표식' }),
  glow: rule('inferred-no-screen', 'element', { render: 'blend8' }, { label: '더하기 합성' }),
  clip: rule('inferred', 'element', { render: 'clip_right' }, { label: '오른쪽 잘림' }),
  quiet: rule('inferred', 'element', null, { label: '조용한 원인' }),
  goal_pos_ambiguous: rule('unknown', 'element', null, { label: '골대 위치' }),
};
const BLOCKING = new Set(['order', 'mid', 'marks', 'glow', 'goal_pos_ambiguous']);

// Each name is a clip of one frame that draws one command with one blend mode.
function library(entries) {
  const L = { fe: [], banks: [{ matrices: [], colors: [] }], exports: {}, shapes: {}, movies: {}, textFields: [] };
  let id = 1;
  for (const [name, { box: [x0, y0, x1, y1], texel, blend = 0 }] of Object.entries(entries)) {
    const u = (texel + 0.5) / TEXELS.length;
    L.shapes[id] = [{ tex: 0, v: [[x0, y0, u, 0.5], [x1, y0, u, 0.5], [x0, y1, u, 0.5], [x1, y1, u, 0.5]] }];
    L.movies[id + 1] = { children: [id], blend: [blend], counts: [1], feo: L.fe.length, bank: 0 };
    L.fe.push(0, NONE, NONE);
    L.exports[name] = id + 1;
    id += 2;
  }
  return L;
}

const LIBRARY = library({
  wall: { box: [0, 0, 20, 20], texel: 0 },
  post: { box: [0, 0, 20, 20], texel: 1 },
  tall: { box: [0, -10, 20, 20], texel: 0 },
  wide: { box: [0, 0, 26, 20], texel: 0 },
  glow: { box: [0, 0, 20, 20], texel: 2, blend: 8 },
});

const item = (name, x, y) => ({ name, m: [1, 0, 0, 1, 20 * x, 20 * y], kind: 'tile', x, y, code: 'M', how: 'own' });
const sha = (value) => crypto.createHash('sha256').update(value).digest('hex');
const hit = (cause, group, cells = [], decision = { use: cause }) => ({
  cause, group, decision, fingerprint: sha(JSON.stringify([cause, group, decision])).slice(0, 16), cells,
});
const keyOf = ({ cause, group, fingerprint }) => `${cause}|${group}|${fingerprint}`;

function makeScene(id, items, extra = {}) {
  return {
    id, name: `맵 ${id}`, map: 'M', mode: 'GemGrab', theme: 'T', prefix: 'hub_', w: 6, h: 5, palette: [{ bg: BG }],
    ocean: [31, 151, 223], floor: Array(5).fill('000000'), items, hits: [], blocked: [], ...extra,
  };
}

function draw(scene, alternative = null) {
  const { image: [W, H], margin } = FORMAT.sizes[`${scene.w}x${scene.h}`];
  const canvas = newCanvas(W, H);
  render(LIBRARY, ATLAS, scene, { canvas, ox: margin.left, oy: margin.top, alternative });
  return canvas;
}

// A manifest item as make_maps writes it.
function drawn(id, hits = [], extra = {}) {
  return {
    id, name: `맵 ${id}`, modeId: 0, mode: 'GemGrab', map: 'M', theme: 'T', prefix: 'hub_', w: 6, h: 5, disabled: false,
    status: 'review', file: `review/event/map/${id}.webp`, scene: `scenes/${id}.json`, field: [10, 12, 120, 100], width: 138, height: 121, hits,
    blockingHits: [], blocked: [], change: null, kept: null, ...extra,
  };
}

// {items, causes, summary…} whose causes, blockingHits and statuses follow from the items' hits.
function makeManifest(items, { approved = [], alternatives = {}, alternativesBlocked = {}, checks = {}, activeScenes = null } = {}) {
  const causes = {};
  for (const it of items) {
    if (!it.file) continue;
    for (const h of it.hits) {
      const key = keyOf(h);
      const entry = causes[key] ??= {
        cause: h.cause, group: h.group, fingerprint: h.fingerprint, decision: h.decision, maps: [], cells: 0,
        approved: approved.includes(key), blocks: BLOCKING.has(h.cause),
        alternatives: alternatives[h.cause] ?? {}, alternativesBlocked: alternativesBlocked[h.cause] ?? {},
      };
      entry.maps.push(it.id);
      entry.cells += h.cells.length;
    }
    if (!it.blockingHits.length) it.blockingHits = it.hits.map(keyOf).filter((key) => causes[key].blocks && !causes[key].approved);
    if (it.status === 'review' && !it.blockingHits.length) it.status = 'ready';
  }
  const count = (status) => items.filter((it) => it.status === status).length;
  return {
    summary: { ready: count('ready'), review: count('review'), blocked: count('blocked'), 'waiting-data': count('waiting-data'), kept: 0 },
    provenance: { gameVersion: '70.648' }, library: { atlasRgbaSha256: rgbaSha256(Buffer.from(TEXELS.flat())) },
    rules: { sha256: sha(JSON.stringify(RULES)) }, approvals: { sha256: sha('approvals') }, checks, causes, activeScenes, items,
  };
}

const requestable = (id, keys, extra = {}) => ({
  id, name: `맵 ${id}`, theme: 'T', mode: 'GemGrab', registered: true, blocked: [],
  hits: keys.map((key) => { const [cause, group, fingerprint] = key.split('|'); return { cause, group, fingerprint }; }), ...extra,
});
const blockingCard = (...keys) => ({
  blocks: true, approved: false,
  parts: keys.map((key) => { const [cause, group, fingerprint] = key.split('|'); return { key, cause, group, fingerprint, approved: false }; }),
});

// A run folder on disk with its library, atlas, references, registered snapshot and screens, and build() for its page.
async function workspace(t, manifest, scenes, { others = {}, registered = {}, screens = [], flat = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'review-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const file = (...names) => {
    const target = path.join(dir, ...names);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    return target;
  };
  const write = (name, value) => fs.writeFileSync(file(name), JSON.stringify(value));
  write('library.json', LIBRARY);
  await sharp(Buffer.from(TEXELS.flat()), { raw: { width: TEXELS.length, height: 1, channels: 4 } }).png().toFile(file('atlas.png'));
  fs.writeFileSync(file('references/rules.json'), JSON.stringify({ version: 1, about: '', confirmed: {}, causes: RULES }));
  fs.writeFileSync(file('references/approvals.json'), JSON.stringify({ version: 1, approvals: [] }));
  write('references/output-format.json', FORMAT);
  manifest.rules.sha256 = sha(fs.readFileSync(file('references/rules.json')));
  manifest.approvals.sha256 = sha(fs.readFileSync(file('references/approvals.json')));
  for (const scene of scenes) write(`run/scenes/${scene.id}.json`, scene);
  for (const [name, value] of Object.entries(others)) write(`run/${name}`, value);
  for (const it of manifest.items.filter((entry) => entry.file)) {
    const scene = scenes.find(({ id }) => id === it.id);
    const [W, H] = (FORMAT.sizes[`${scene.w}x${scene.h}`] ?? FORMAT.sizes['6x5']).image;
    const data = flat[it.id] ? Buffer.alloc(W * H * 4, Buffer.from(flat[it.id])) : toRGBA8(draw(scene));
    await sharp(data, { raw: { width: W, height: H, channels: 4 } }).webp({ lossless: true }).toFile(file('run', it.file));
  }
  for (const { kept } of manifest.items) if (kept) fs.writeFileSync(file('run', kept), `kept ${kept}`);
  write('run/manifest.json', manifest);
  write('registered/registered.json', registered);
  const entries = [];
  for (const { screen, image, missing = false, ...extra } of screens) {
    const { width, height, data } = image;
    await sharp(data, { raw: { width, height, channels: 3 } }).png().toFile(file(`assets/${screen}.png`));
    const digest = sha(fs.readFileSync(file(`assets/${screen}.png`)));
    if (missing) fs.rmSync(file(`assets/${screen}.png`));
    entries.push({ screen, file: `${screen}.png`, sha256: digest, gameVersion: '70.648', data: { version: '70.648', commit: 'c' }, baseline: null, ...extra });
  }
  write('screens.json', { version: 1, screens: entries });
  let count = 0;
  const build = async (extra = {}) => {
    const out = path.join(dir, `out${count++}`);
    const summary = await review({
      run: file('run'), registered: file('registered'), out, library: file('library.json'), atlas: file('atlas.png'),
      screens: file('screens.json'), assets: file('assets'), references: file('references'), ...extra,
    });
    return page(out, summary);
  };
  return { dir, file, write, build };
}

// What a built page shows.
function page(out, summary) {
  const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
  const readJson = (name) => JSON.parse(fs.readFileSync(path.join(out, name), 'utf8'));
  const parts = (tag, attribute) => [...html.matchAll(new RegExp(`<${tag} [^>]*${attribute}="([^"]*)"[^>]*>.*?</${tag}>`, 'gs'))];
  const section = (id) => html.match(new RegExp(`<section id="${id}".*?</section>`, 's'))?.[0] ?? '';
  const card = (key) => parts('article', 'data-key').find(([, name]) => name === key)?.[0] ?? null;
  const pictures = (text) => [...text.matchAll(/<img [^>]*?src="([^"]+)"/g)].map(([, src]) => src);
  const pixels = async (src) => {
    const { data, info } = await sharp(fs.readFileSync(path.join(out, src))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { width: info.width, height: info.height, at: (x, y) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)] };
  };
  // The pixels of a card's candidate, alternative or screen picture of one piece of one map.
  const picture = (key, id, kind, piece = 0) => {
    const figure = [...(card(key) ?? '').matchAll(/<figure class="map" data-id="(\d+)".*?<\/figure>/gs)].find(([, name]) => Number(name) === id)?.[0];
    const src = [...(figure ?? '').matchAll(new RegExp(`data-kind="${kind}".*?src="([^"]+)"`, 'gs'))][piece]?.[1];
    return src ? pixels(src) : null;
  };
  // [map, letters] of every piece of a merged card.
  const letters = (key) => [...(card(key) ?? '').matchAll(/<figure class="map" data-id="(\d+)".*?<\/figure>/gs)]
    .flatMap(([figure, id]) => [...figure.matchAll(/<div class="letters">([^<]*)<\/div>/g)].map(([, text]) => [Number(id), text]));
  return {
    out, html, summary, section, card, pictures, pixels, picture, letters, readJson,
    keys: parts('article', 'data-key').map(([, name]) => name.replaceAll('&quot;', '"')),
    gallery: parts('figure', 'data-change').map(([text, change]) => ({ id: Number(text.match(/data-id="(\d+)"/)[1]), change, text })),
    screens: Object.fromEntries(parts('article', 'data-screen').map(([text, number]) => [number, text])),
  };
}

// ---- cards

test('groupCauses puts global causes first and finds the only blocker', () => {
  const order = hit('order', '*');
  const mid = hit('mid', 'hub_', [[1, 1], [2, 1]]);
  const marks = hit('marks', 'Arena', [[0, 0]]);
  const items = [
    drawn(1, [mid]), drawn(2, [mid, marks]), drawn(3, [marks]), drawn(4, [order, mid]), drawn(5, [hit('quiet', '*', [[1, 1]])]),
    drawn(6, [mid], { status: 'blocked' }),
  ];
  const cards = groupCauses(makeManifest(items), RULES);
  assert.deepEqual(cards.map(({ key }) => key), [order, mid, marks, hit('quiet', '*')].map(keyOf));
  assert.deepEqual(cards.map(({ onlyBlocker }) => onlyBlocker), [[], [1], [3], []]);
  assert.deepEqual(cards[1], {
    key: keyOf(mid), keys: [keyOf(mid)], cause: 'mid', group: 'hub_', fingerprint: mid.fingerprint, decision: mid.decision,
    parts: [{ key: keyOf(mid), cause: 'mid', group: 'hub_', fingerprint: mid.fingerprint, decision: mid.decision, maps: [1, 2, 4, 6], cells: 8, approved: false }],
    label: '울타리 조각', grade: 'unknown', tier: 'element', candidate: '후보', alternativeDescription: '다른 조각', basis: '근거 문장',
    resolveBy: '푸는 화면', maps: [1, 2, 4, 6], onlyBlocker: [1], cells: 8, blocks: true, approved: false,
    alternatives: {}, alternativesBlocked: {}, render: null,
  });
});

test('cards of as many maps are ordered by their key and an unknown cause is refused', () => {
  const [a, b] = [hit('marks', 'A', [[0, 0]]), hit('marks', 'B', [[0, 0]])];
  const manifest = makeManifest([drawn(1, [b, a])]);
  assert.deepEqual(groupCauses(manifest, RULES).map(({ group }) => group), ['A', 'B']);
  const { marks, ...others } = RULES;
  assert.throws(() => groupCauses(manifest, others), /rules\.json has no marks/);
});

test('approved cards are flagged and left out of the draft', () => {
  const [a, b, quiet] = [hit('mid', 'hub_'), hit('marks', 'Arena'), hit('quiet', '*')];
  const manifest = makeManifest([drawn(1, [a, b, quiet])], { approved: [keyOf(a)] });
  const cards = groupCauses(manifest, RULES);
  assert.deepEqual(Object.fromEntries(cards.map(({ key, approved }) => [key, approved])),
    { [keyOf(a)]: true, [keyOf(b)]: false, [keyOf(quiet)]: false });
  assert.deepEqual(cards.find(({ key }) => key === keyOf(b)).onlyBlocker, [1]);
  assert.deepEqual(approvalsDraft(cards), {
    approvals: [{ cause: 'marks', group: 'Arena', fingerprint: b.fingerprint, decision: b.decision, approvedOn: null }],
  });
});

test('hits that draw nothing and share cause and group are one card that keeps every fingerprint', () => {
  const letter = (code, cells) => hit('marks', 'Arena', cells, { draw: 'none', codes: [code] });
  const [eight, nine] = [letter('8', [[1, 1]]), letter('9', [[1, 1], [2, 2]])];
  const elsewhere = hit('marks', 'Invasion', [[0, 0]], { draw: 'none', codes: ['8'] });
  const named = hit('marks', 'Arena', [[3, 3]], { name: 'sign' });
  assert.ok(keyOf(nine) < keyOf(eight)); // the letter of more maps comes first all the same
  const items = () => [drawn(2, [eight]), drawn(1, [eight, nine]), drawn(3, [elsewhere, named])];
  const cards = groupCauses(makeManifest(items(), { approved: [keyOf(nine)] }), RULES);
  assert.deepEqual(cards.map(({ key }) => key), ['marks|Arena', ...[named, elsewhere].map(keyOf).sort()]);
  const [card] = cards;
  assert.deepEqual([card.keys, card.maps, card.cells, card.approved, card.onlyBlocker, card.fingerprint, card.decision],
    [[keyOf(eight), keyOf(nine)], [1, 2], 4, false, [1, 2], null, null]);
  assert.deepEqual(card.parts.map(({ decision, maps }) => [decision.codes, maps]), [[['8'], [2, 1]], [['9'], [1]]]);
  assert.deepEqual(approvalsDraft(cards).approvals.map(({ fingerprint }) => fingerprint).sort(),
    [eight, elsewhere, named].map(({ fingerprint }) => fingerprint).sort());
  const arena = (approved) => groupCauses(makeManifest(items(), { approved }), RULES).find(({ key }) => key === 'marks|Arena');
  assert.deepEqual(arena([]).onlyBlocker, [1, 2]);
  assert.equal(arena([keyOf(eight), keyOf(nine)]).approved, true);
});

test('representatives are the maps with the most hit cells, maps with a screen first', () => {
  const cells = (n) => Array.from({ length: n }, (_, k) => [k, 0]);
  const key = keyOf(hit('mid', 'hub_'));
  const scenes = new Map([[1, 2], [2, 5], [3, 1], [4, 5], [5, 9]].map(([id, n]) => [id, { hits: [hit('mid', 'hub_', cells(n)), hit('mid', 'other', cells(6))] }]));
  const card = { keys: [key], maps: [1, 2, 3, 4, 5, 6] };
  assert.deepEqual(representatives(card, scenes, new Set([3])), [3, 5, 2]);
  assert.deepEqual(representatives(card, scenes, new Set([1, 3]), 2), [1, 3]);
  assert.deepEqual(representatives(card, scenes, new Set(), 9), [5, 2, 4, 1, 3]);
});

// ---- differing cells

test('differingCells counts cells above the threshold', () => {
  const scene = { w: 2, h: 2 };
  const fill = (canvas, x0, y0, channel, value) => {
    for (let y = y0; y < y0 + 20; y++) for (let x = x0; x < x0 + 20; x++) canvas.data[(y * canvas.W + x) * 4 + channel] = value;
  };
  const [base, other] = [newCanvas(40, 40), newCanvas(40, 40)];
  fill(other, 0, 0, 0, 4); // mean 1
  fill(other, 20, 0, 1, 2.05);
  fill(other, 20, 0, 2, 2.05);
  fill(other, 0, 20, 3, 0.02); // alpha counts on the 0..255 scale: mean 1.275
  fill(other, 20, 20, 3, 0.01);
  assert.equal(differingCells(base, other, scene), 2);
  assert.equal(differingCells(base, other, scene, 0.5), 4);
  assert.equal(differingCells(other, base, scene, 1.2), 1);
  assert.equal(differingCells(base, base, scene, 0), 0);
});

test('differingCells can be asked about the cells of a hit on a canvas with margins', () => {
  const scene = { w: 2, h: 1 };
  const [base, other] = [newCanvas(54, 34), newCanvas(54, 34)];
  for (let y = 9; y < 29; y++) for (let x = 25; x < 45; x++) other.data[(y * 54 + x) * 4] = 100; // cell 1,0
  assert.equal(differingCells(base, other, scene, 1, { ox: 5, oy: 9 }), 1);
  assert.equal(differingCells(base, other, scene, 1, { ox: 5, oy: 9, cells: [[0, 0]] }), 0);
  assert.equal(differingCells(base, other, scene, 1, { ox: 5, oy: 9, cells: [[0, 0], [1, 0]] }), 1);
});

test('a hit cell also differs where a cell its art touches differs, inside the grid or not', () => {
  const scene = { w: 2, h: 1 };
  const [base, other] = [newCanvas(54, 34), newCanvas(54, 34)];
  for (let y = 9; y < 29; y++) for (let x = 45; x < 48; x++) other.data[(y * 54 + x) * 4] = 100; // three columns right of the grid
  const options = { ox: 5, oy: 9, cells: [[0, 0], [1, 0]] };
  assert.equal(differingCells(base, other, scene, 1, options), 0);
  assert.equal(differingCells(base, other, scene, 1, { ...options, touched: new Map([['1,0', [[2, 0]]]]) }), 1);
  assert.equal(differingCells(base, other, scene, 1, { ...options, touched: new Map([['1,0', [[2, 0]]], ['0,0', [[1, 0]]]]) }), 1);
});

// ---- crops

test('a crop holds the box of the cells and one cell around it, at most seven cells along a side', () => {
  assert.deepEqual(cropBox([[3, 4], [5, 4]], 21, 33), [2, 3, 7, 6]);
  assert.deepEqual(cropBox([[0, 0]], 21, 33), [-1, -1, 2, 2]);
  assert.deepEqual(cropBox([[0, 0], [6, 6]], 21, 33), [-1, -1, 8, 8]);
  // Further apart: the window that holds the most cells, reduced to them.
  assert.deepEqual(cropBox([[0, 0], [10, 20], [12, 21], [20, 32]], 21, 33), [9, 19, 14, 23]);
  assert.deepEqual(cropBox([[0, 0], [7, 0]], 21, 33), [-1, -1, 2, 2]);
  assert.deepEqual(cropBox([[0, 0], [4, 9], [5, 9]], 6, 33), [3, 8, 7, 11]);
  assert.deepEqual(cropBox([[-1, 0], [20, 5], [21, 5], [21, 6]], 21, 33), [19, 4, 23, 8]);
});

test('a crop goes to the window with the most wanted parts before the most cells', () => {
  const line = Array.from({ length: 30 }, (_, k) => [k, 0]);
  const wanted = new Map([['25,0', ['a']], ['26,0', ['a']], ['29,0', ['b']]]);
  assert.deepEqual(cropBox(line, 40, 5), [-1, -1, 8, 2]);
  assert.deepEqual(cropBox(line, 40, 5, wanted), [22, -1, 31, 2]);
  assert.deepEqual(cropBox(line, 40, 5, new Map([['10,0', ['a', 'b']], ['29,0', ['c']]])), [3, -1, 12, 2]);
  const often = new Map([['0,0', ['a']], ['1,0', ['a']], ['2,0', ['a']], ['20,0', ['b']], ['21,0', ['c']]]);
  assert.deepEqual(cropBox(line, 40, 5, often), [14, -1, 23, 2]); // two parts, not three cells
  // A wanted cell in the middle of a region, away from its rim.
  const region = Array.from({ length: 19 * 20 }, (_, k) => [k % 19, Math.floor(k / 19)]);
  assert.deepEqual(cropBox(region, 20, 20, new Map([['5,5', ['a']]])), [4, 4, 7, 7]);
});

test('a crop of a large region shows its rim', () => {
  const region = (w, h, inside) => Array.from({ length: w * h }, (_, k) => [k % w, Math.floor(k / w)]).filter(([x, y]) => inside(x, y));
  // A sea around an island at 14..16, 14..16: the edge of the map is no rim.
  const sea = region(20, 20, (x, y) => x < 14 || x > 16 || y < 14 || y > 16);
  assert.deepEqual(cropBox(sea, 20, 20), [12, 12, 19, 19]);
  // A region that is the whole map has no rim: any window will do.
  assert.deepEqual(cropBox(region(20, 20, () => true), 20, 20), [-1, -1, 8, 8]);
});

test('cells with more than three cells between them are different groups, the largest first', () => {
  assert.deepEqual(cellGroups([[0, 0], [4, 0]]), [[[0, 0], [4, 0]]]);
  assert.deepEqual(cellGroups([[0, 0], [5, 0]]), [[[0, 0]], [[5, 0]]]);
  assert.deepEqual(cellGroups([[0, 0], [0, 4]]).length, 1);
  assert.deepEqual(cellGroups([[0, 0], [0, 5]]).length, 2);
  assert.deepEqual(cellGroups([[4, 4], [0, 0]]).length, 1);
  assert.deepEqual(cellGroups([[0, 4], [4, 0], [8, 4]]), [[[0, 4], [4, 0], [8, 4]]]); // a chain
  assert.deepEqual(cellGroups([[9, 9], [0, 0], [1, 0], [20, 5]]), [[[0, 0], [1, 0]], [[9, 9]], [[20, 5]]]);
  assert.deepEqual(cellGroups([]), []);
});

test('every group of hit cells of a map is a piece of its own, three at most', async (t) => {
  const floor = Array(40).fill('000000');
  const marks = hit('marks', 'Arena', [[1, 2], [4, 30], [1, 38], [2, 38], [4, 20]]);
  const scene = makeScene(1, [item('wall', 1, 2), item('post', 1, 38), item('tall', 4, 20), item('post', 4, 30)], { h: 40, floor });
  const image = { width: 60, height: 400, data: Buffer.alloc(60 * 400 * 3, 9) };
  const { build } = await workspace(t, makeManifest([drawn(1, [marks], { h: 40, field: [10, 12, 120, 800] })]), [scene],
    { screens: [{ screen: 15, event: 1, calib: { ox: 0, oy: 0, px: 10, py: 10 }, image }] });
  const built = await build();
  const centre = async (kind, piece) => (await built.picture(keyOf(marks), 1, kind, piece))?.at(90, 90) ?? null;
  // The groups of two cells first (the art of 4,20 reaches the cell above it), each size in the order of the hit.
  assert.deepEqual([await centre('candidate', 0), await centre('candidate', 1), await centre('candidate', 2), await centre('candidate', 3)],
    [[10, 200, 90, 255], [230, 20, 20, 255], [230, 20, 20, 255], null]);
  const sizes = await Promise.all([0, 1, 2].map(async (piece) => { const { width, height } = await built.picture(keyOf(marks), 1, 'candidate', piece); return [width, height]; }));
  assert.deepEqual(sizes, [[240, 180], [180, 240], [180, 180]]);
  assert.deepEqual(await centre('screen', 2), [9, 9, 9, 255]);
  assert.equal((built.card(keyOf(marks)).match(/<path d="/g) ?? []).length, 6);
});

// A merged card: letters[code] are its cells on one map.
const codes = (letters) => Object.entries(letters).map(([code, cells]) => hit('marks', 'Arena', cells, { draw: 'none', codes: [code] }));
const tallMap = (id, letters, extra = {}) => drawn(id, codes(letters), { h: 40, field: [10, 12, 120, 800], ...extra });
const tallScene = (id) => makeScene(id, [item('wall', 0, 0)], { h: 40, floor: Array(40).fill('000000') });

test('a merged card shows every letter: groups with a letter not shown yet come first', async (t) => {
  // The groups of 4 are larger than the one of 8.
  const items = [tallMap(1, { 4: [[0, 0], [1, 0], [0, 10], [1, 10], [0, 20], [1, 20]], 8: [[3, 38]] })];
  const { build } = await workspace(t, makeManifest(items), [tallScene(1)]);
  const built = await build();
  assert.deepEqual(built.letters('marks|Arena'), [[1, '4'], [1, '8'], [1, '4']]);
  assert.doesNotMatch(built.card('marks|Arena'), /조각 없음/);
  // The outline says which letter each cell holds.
  assert.deepEqual([...built.card('marks|Arena').matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map(([, text]) => text), ['4', '4', '8', '4', '4']);
  assert.match(built.card('marks|Arena'), /<text x="30" y="30">8<\/text>/);
});

test('a letter outside the window of its group gets a piece of its own', async (t) => {
  const line = Array.from({ length: 36 }, (_, k) => [2, k]);
  const items = [tallMap(1, { '-': line.slice(1, 35), '>': [[2, 0]], '<': [[2, 35]] })];
  const { build } = await workspace(t, makeManifest(items), [tallScene(1)]);
  const built = await build();
  assert.deepEqual(built.letters('marks|Arena'), [[1, '- &gt;'], [1, '- &lt;']]);
});

test('a map with a letter the others lack represents a merged card', async (t) => {
  const items = [1, 2, 3, 4].map((id) => tallMap(id, { 4: [[0, 0], [0, 10], [0, 20], [0, 30]] }));
  items.push(tallMap(5, { 9: [[0, 5]] }));
  const { build } = await workspace(t, makeManifest(items), [1, 2, 3, 4, 5].map(tallScene));
  const built = await build();
  assert.deepEqual([...new Set(built.letters('marks|Arena').map(([id]) => id))], [1, 5, 2]);
  assert.deepEqual(built.letters('marks|Arena').filter(([id]) => id === 5), [[5, '9']]);
});

test('a merged card has more pieces until every letter is shown, twelve at most, and says which are not', async (t) => {
  const spots = Array.from({ length: 16 }, (_, k) => [k % 2 ? 5 : 0, 5 * Math.floor(k / 2)]);
  const named = (n) => Object.fromEntries(spots.slice(0, n).map((cell, k) => [String.fromCharCode(97 + k), [cell]]));
  const shown = async (items) => (await (await workspace(t, makeManifest(items), items.map(({ id }) => tallScene(id)))).build());
  const eleven = await shown([tallMap(1, named(11))]);
  assert.deepEqual(eleven.letters('marks|Arena').map(([, text]) => text).sort(), [...'abcdefghijk']);
  assert.doesNotMatch(eleven.card('marks|Arena'), /조각 없음/);
  const fourteen = await shown([tallMap(1, named(14))]);
  const texts = fourteen.letters('marks|Arena').map(([, text]) => text);
  assert.equal(texts.length, 12);
  const left = [...'abcdefghijklmn'].filter((letter) => !texts.includes(letter));
  assert.match(fourteen.card('marks|Arena'), new RegExp(`조각 없음: ${left.join(', ')}<`));
  // A fourth map when no other holds the letter.
  const maps = [1, 2, 3].map((id) => tallMap(id, { a: [[0, 0]], [String(id)]: [[0, 10]] }));
  const many = await shown([...maps, tallMap(4, { a: [[0, 0]], z: [[0, 30]] }, {})]);
  assert.deepEqual([...new Set(many.letters('marks|Arena').map(([, text]) => text))].sort(), ['1', '2', '3', 'a', 'z']);
});

test('a letter of maps that are not shown is named', async (t) => {
  const items = [tallMap(1, { 4: [[0, 0]] }), tallMap(2, { 8: [[0, 0]] }, { change: { changed: false } })];
  const { build } = await workspace(t, makeManifest(items), [1, 2].map(tallScene));
  assert.match((await build({ changedOnly: true })).card('marks|Arena'), /조각 없음: 8</);
  assert.doesNotMatch((await build()).card('marks|Arena'), /조각 없음/);
});

test('a goal position is shown on the whole map with the goals outlined', async (t) => {
  const goals = hit('goal_pos_ambiguous', '1', [[5, 2], [5, 36]]);
  const goal = (y) => ({ ...item('wall', 1, y), m: [2, 0, 0, 1, 20, 20 * y], kind: 'goal' }); // reaches cells 1 and 2
  const floor = Array(40).fill('000000');
  const { build } = await workspace(t, makeManifest([drawn(1, [goals], { h: 40, field: [10, 12, 120, 800] })]),
    [makeScene(1, [goal(1), goal(37), { ...item('post', 3, 20), kind: 'object' }], { h: 40, floor })]);
  const built = await build();
  const whole = await built.picture(keyOf(goals), 1, 'candidate');
  assert.deepEqual([whole.width, whole.height], [81, 480]);
  assert.equal(await built.picture(keyOf(goals), 1, 'candidate', 1), null);
  const square = (x, y) => [`M${10 + 20 * x} ${12 + 20 * y}H`, `M${10 + 20 * x} ${32 + 20 * y}H`];
  const path = built.card(keyOf(goals)).match(/<path d="([^"]+)"/)[1];
  for (const line of [...square(1, 1), ...square(2, 1), ...square(1, 37), ...square(2, 37)]) assert.ok(path.includes(line), line);
  for (const line of [...square(5, 2), ...square(3, 20)]) assert.ok(!path.includes(line), line);
  assert.match(built.card(keyOf(goals)), /viewBox="0 0 138 821"/);
});

test('both goals of a map are shown', async (t) => {
  const marks = hit('marks', 'Goals', [[0, 1], [0, 37]]);
  const goal = (y, name) => ({ ...item(name, 0, y), m: [4, 0, 0, 1, 20, 20 * y], kind: 'goal' }); // art at 1..4, away from its cell
  const scene = makeScene(1, [goal(1, 'wall'), goal(37, 'post')], { h: 40, floor: Array(40).fill('000000') });
  const { build } = await workspace(t, makeManifest([drawn(1, [marks], { h: 40, field: [10, 12, 120, 800] })]), [scene]);
  const built = await build();
  const centre = async (piece) => (await built.picture(keyOf(marks), 1, 'candidate', piece)).at(150, 90);
  assert.deepEqual([await centre(0), await centre(1)], [[230, 20, 20, 255], [10, 200, 90, 255]]);
});

test('a crop is cut at the field and enlarged three times without smoothing', async (t) => {
  const mid = hit('mid', 'hub_', [[2, 1]]);
  const scene = makeScene(1, [item('wall', 2, 1), item('post', 4, 1)]);
  const manifest = makeManifest([drawn(1, [mid])]);
  const { build } = await workspace(t, manifest, [scene]);
  const built = await build();
  const crop = await built.picture(keyOf(mid), 1, 'candidate');
  const whole = toRGBA8(draw(scene));
  const W = FORMAT.sizes['6x5'].image[0];
  assert.deepEqual([crop.width, crop.height], [180, 180]);
  for (let y = 0; y < 180; y++) {
    for (let x = 0; x < 180; x++) {
      const j = ((12 + 0 * 20 + Math.floor(y / 3)) * W + 10 + 1 * 20 + Math.floor(x / 3)) * 4;
      assert.deepEqual(crop.at(x, y), [...whole.subarray(j, j + 4)]);
    }
  }
  assert.match(built.card(keyOf(mid)), /<svg [^>]*viewBox="0 0 60 60"[^>]*><path d="M20 20H40M20 40H40M20 20V40M40 20V40"/);
});

test('a crop at the corner of the map keeps the margin of the image', async (t) => {
  const mid = hit('mid', 'hub_', [[0, 0]]);
  const { build } = await workspace(t, makeManifest([drawn(1, [mid])]), [makeScene(1, [item('tall', 0, 0)])]);
  const crop = await (await build()).picture(keyOf(mid), 1, 'candidate');
  assert.deepEqual([crop.width, crop.height], [(10 + 40) * 3, (12 + 40) * 3]);
  assert.deepEqual(crop.at(10 * 3 + 1, 2 * 3 + 1), [230, 20, 20, 255]); // the overhang above the grid
  assert.deepEqual(crop.at(10 * 3 + 1, 1 * 3 + 2)[3], 0);
});

// ---- alternatives

test('scene alternatives come from the manifest paths and render alternatives from compose', async (t) => {
  const mid = hit('mid', 'hub_', [[1, 1]]);
  const glow = hit('glow', 'hub_', [[3, 3]]);
  const scene = makeScene(1, [item('wall', 1, 1), item('glow', 3, 3)], { hits: [mid] });
  const other = makeScene(1, [item('post', 1, 1), item('glow', 3, 3)], { hits: [mid] });
  const manifest = makeManifest([drawn(1, [mid, glow])], { alternatives: { mid: { 1: 'elsewhere/a.json' } } });
  const { build } = await workspace(t, manifest, [scene], { others: { 'elsewhere/a.json': other, 'alternatives/mid/1.json': scene } });
  const built = await build();
  const centre = async (key, kind) => (await built.picture(key, 1, kind)).at(90, 90);
  assert.deepEqual(await centre(keyOf(mid), 'candidate'), [230, 20, 20, 255]);
  assert.deepEqual(await centre(keyOf(mid), 'alternative'), [10, 200, 90, 255]);
  const pixel = (alternative) => { // cell 3,3
    const j = ((12 + 70) * 138 + 10 + 70) * 4;
    return [...toRGBA8(draw(scene, alternative)).subarray(j, j + 4)];
  };
  assert.notDeepEqual(pixel(null), pixel('blend8'));
  assert.deepEqual(await centre(keyOf(glow), 'candidate'), pixel(null));
  assert.deepEqual(await centre(keyOf(glow), 'alternative'), pixel('blend8'));
  assert.match(built.card(keyOf(mid)), /data-differing="1"/);
  assert.match(built.card(keyOf(glow)), /data-differing="1"/);
});

test('a render cause takes its cells from the manifest item and counts what differs outside the grid', async (t) => {
  const clip = hit('clip', '*', [[5, 2]]);
  const scene = makeScene(1, [item('wide', 5, 2), item('wide', 5, 4)]); // the scene file has no render hits
  const { build } = await workspace(t, makeManifest([drawn(1, [clip])]), [scene]);
  const built = await build();
  assert.match(built.card(keyOf(clip)), /data-differing="1"/);
  const [candidate, alternative] = [await built.picture(keyOf(clip), 1, 'candidate'), await built.picture(keyOf(clip), 1, 'alternative')];
  assert.deepEqual([candidate.width, candidate.height], [(40 + 8) * 3, 180]);
  assert.deepEqual(candidate.at(40 * 3 + 4, 90), [230, 20, 20, 255]);
  assert.equal(alternative.at(40 * 3 + 4, 90)[3], 0);
  // The cell outside the grid is outlined: that is where the two differ.
  assert.match(built.card(keyOf(clip)), /<path d="M40 20H60M40 40H60M40 20V40M60 20V40"/);
});

test('art that differs only away from its own cell counts once and is in the crop', async (t) => {
  const mid = hit('mid', 'hub_', [[0, 2]]);
  const long = { ...item('wall', 0, 2), m: [4, 0, 0, 1, 0, 40] }; // reaches cells 0,2 to 3,2
  const scene = makeScene(1, [long, item('wall', 5, 0)], { hits: [mid] });
  const other = { ...scene, items: [{ ...long, m: [3, 0, 0, 1, 0, 40] }, item('wall', 5, 0)] };
  const { build } = await workspace(t, makeManifest([drawn(1, [mid])], { alternatives: { mid: { 1: 'a.json' } } }), [scene], { others: { 'a.json': other } });
  const built = await build();
  assert.match(built.card(keyOf(mid)), /data-differing="1" data-differing-maps="1"/);
  const [candidate, alternative] = [await built.picture(keyOf(mid), 1, 'candidate'), await built.picture(keyOf(mid), 1, 'alternative')];
  assert.deepEqual([candidate.width, candidate.height], [(10 + 5 * 20) * 3, 180]);
  const cell = [(10 + 70) * 3, 90]; // cell 3,2
  assert.deepEqual([candidate.at(...cell), alternative.at(...cell)], [[230, 20, 20, 255], [100, 150, 200, 255]]);
  const marked = /<path d="M70 20H90M70 40H90M70 20V40M90 20V40"/;
  assert.match(built.card(keyOf(mid)), marked);
  // The other way round only the alternative reaches that cell.
  const longer = await workspace(t, makeManifest([drawn(1, [mid])], { alternatives: { mid: { 1: 'a.json' } } }), [other], { others: { 'a.json': scene } });
  const card = (await longer.build()).card(keyOf(mid));
  assert.match(card, /data-differing="1"/);
  assert.match(card, marked);
});

test('a crop without an alternative also shows the cells the art of the hit touches', async (t) => {
  const marks = hit('marks', 'Arena', [[1, 2]]);
  const long = { ...item('wall', 1, 2), m: [3, 0, 0, 1, 20, 40] }; // reaches cells 1,2 to 3,2
  const build = async (kind) => {
    const ocean = { ...item('__ocean__', 1, 2), kind: 'ocean', fill: [31, 151, 223] };
    const scene = makeScene(1, [ocean, { ...long, kind }, item('wall', 5, 4)]);
    return (await workspace(t, makeManifest([drawn(1, [marks])]), [scene])).build();
  };
  const tile = await build('tile');
  assert.equal((await tile.picture(keyOf(marks), 1, 'candidate')).width, 5 * 60);
  assert.match(tile.card(keyOf(marks)), /<path d="M20 20H40M20 40H40M20 20V40M40 20V40"/); // the hit's own cell
  for (const kind of ['object', 'goal']) { // all the art of an object
    assert.match((await build(kind)).card(keyOf(marks)), /<path d="M20 20H40M20 40H40M20 20V40M40 20H60M40 40H60M60 20H80M60 40H80M80 20V40"/);
  }
});

test('only the cells of the hit count and show the alternative', async (t) => {
  const mid = hit('mid', 'hub_', [[1, 1], [1, 3]]);
  const scene = makeScene(1, [item('wall', 1, 1), item('wall', 2, 1), item('wall', 1, 3), item('wall', 2, 3)], { hits: [mid] });
  const other = makeScene(1, [item('post', 1, 1), item('post', 2, 1), item('wall', 1, 3), item('wall', 2, 3)], { hits: [mid] });
  const manifest = makeManifest([drawn(1, [mid])], { alternatives: { mid: { 1: 'alternatives/mid/1.json' } } });
  const { build } = await workspace(t, manifest, [scene], { others: { 'alternatives/mid/1.json': other } });
  const built = await build();
  assert.match(built.card(keyOf(mid)), /data-differing="1"/);
  const alternative = await built.picture(keyOf(mid), 1, 'alternative');
  assert.deepEqual([alternative.width, alternative.height], [180, 180]); // around the differing cell 1,1 only
  assert.deepEqual(alternative.at(90, 90), [10, 200, 90, 255]);
  assert.deepEqual(alternative.at(150, 90), [230, 20, 20, 255]);
});

test('an alternative that draws nothing on the cells of the hit is shown without its art', async (t) => {
  const mid = hit('mid', 'hub_', [[1, 1]]);
  const scene = makeScene(1, [item('wall', 1, 1), item('wall', 2, 1)], { hits: [mid] });
  const other = { ...scene, items: [item('post', 2, 1)], floor: ['000000', 'xx0000', '000000', '000000', '000000'] };
  const manifest = makeManifest([drawn(1, [mid])], { alternatives: { mid: { 1: 'alternatives/mid/1.json' } } });
  const { build, write } = await workspace(t, manifest, [scene], { others: { 'alternatives/mid/1.json': other } });
  const alternative = await (await build()).picture(keyOf(mid), 1, 'alternative');
  assert.equal(alternative.at(90, 90)[3], 0); // the alternative's floor
  assert.equal(alternative.at(30, 90)[3], 255); // not on a cell that is not hit
  assert.deepEqual(alternative.at(150, 90), [230, 20, 20, 255]);
  write('run/alternatives/mid/1.json', { ...scene, items: [item('post', 1, 1)] });
  await assert.rejects(build(), /alternative of mid\|hub_\|\w+ on 1 does not match its scene outside the hit's cells/);
});

test('a cause without cells shows and counts what its alternative changes anywhere', async (t) => {
  const order = hit('order', '*');
  const scene = makeScene(1, [item('wall', 4, 3), item('post', 4, 3), item('wall', 0, 0)], { hits: [order] });
  const other = { ...scene, items: [item('post', 4, 3), item('wall', 4, 3), item('wall', 0, 0)] };
  const same = makeScene(2, [item('wall', 1, 1)], { hits: [order] });
  const alternatives = { order: { 1: 'alternatives/order/1.json', 2: 'alternatives/order/2.json' } };
  const { build } = await workspace(t, makeManifest([drawn(1, [order]), drawn(2, [order])], { alternatives }), [scene, same],
    { others: { 'alternatives/order/1.json': other, 'alternatives/order/2.json': same } });
  const built = await build();
  assert.match(built.card(keyOf(order)), /data-differing="1" data-differing-maps="1"/);
  assert.deepEqual((await built.picture(keyOf(order), 1, 'candidate')).at(90, 90), [10, 200, 90, 255]);
  assert.deepEqual((await built.picture(keyOf(order), 1, 'alternative')).at(90, 90), [230, 20, 20, 255]);
  assert.equal(await built.picture(keyOf(order), 2, 'candidate'), null); // nothing to see on a map where both are alike
});

test('a cause with no cells and no alternative shows the whole map', async (t) => {
  const settled = hit('settled', '*');
  const { build } = await workspace(t, makeManifest([drawn(1, [settled])]), [makeScene(1, [item('wall', 1, 1)])]);
  const built = await build();
  const whole = await built.picture(keyOf(settled), 1, 'candidate');
  assert.deepEqual([whole.width, whole.height], [138, 121]);
  assert.match(built.card(keyOf(settled)), /대안 없음/);
  assert.doesNotMatch(built.card(keyOf(settled)), /<svg/);
});

test('pictures of large maps are reduced', async (t) => {
  const settled = hit('settled', '*');
  const scene = makeScene(1, [item('wall', 1, 1)], { h: 40, floor: Array(40).fill('000000') });
  const { build } = await workspace(t, makeManifest([drawn(1, [settled], { h: 40, field: [10, 12, 120, 800] })]), [scene]);
  const built = await build();
  const whole = await built.picture(keyOf(settled), 1, 'candidate');
  assert.deepEqual([whole.width, whole.height], [81, 480]);
  const thumb = await built.pixels(built.pictures(built.gallery[0].text)[0]);
  assert.deepEqual([thumb.width, thumb.height], [40, 240]);
});

test('a blocked alternative shows its reason instead of a picture', async (t) => {
  const mid = hit('mid', 'hub_', [[1, 1]]);
  const scene = makeScene(1, [item('wall', 1, 1)], { hits: [mid] });
  const manifest = makeManifest([drawn(1, [mid])], { alternativesBlocked: { mid: { 1: ['No art <bot_1>', 'Gone'] } } });
  const { build } = await workspace(t, manifest, [scene]);
  const built = await build();
  assert.match(built.card(keyOf(mid)), /대안을 그릴 수 없음: No art &lt;bot_1&gt;, Gone/);
  assert.match(built.card(keyOf(mid)), /대안을 그릴 수 없는 맵 1/);
  assert.doesNotMatch(built.card(keyOf(mid)), /대안 없음/);
  assert.equal(await built.picture(keyOf(mid), 1, 'alternative'), null);
  assert.ok(await built.picture(keyOf(mid), 1, 'candidate'));
});

test('a manifest from before blocked alternatives and screens were recorded still builds', async (t) => {
  const mid = hit('mid', 'hub_', [[1, 1]]);
  const manifest = makeManifest([drawn(1, [mid])], { checks: { screenRegression: { passed: null, skipped: true, reason: 'not run' } } });
  for (const entry of Object.values(manifest.causes)) delete entry.alternativesBlocked;
  const { build } = await workspace(t, manifest, [makeScene(1, [item('wall', 1, 1)])],
    { screens: [{ screen: 3, event: 9, calib: { ox: 0, oy: 0, px: 10, py: 10 }, image: { width: 60, height: 50, data: Buffer.alloc(9000) } }] });
  const built = await build();
  assert.match(built.screens[3], /장면 없음/);
  assert.match(built.screens[3], /대조 안 함/);
});

test('the maps of a card have different names while there are enough', async (t) => {
  const mid = hit('mid', 'hub_', [[1, 1]]);
  const named = (id, name, cells) => drawn(id, [hit('mid', 'hub_', cells)], { name });
  const row = (n) => Array.from({ length: n }, (_, k) => [k, 1]);
  const items = [named(1, 'A', row(6)), named(2, 'A', row(5)), named(3, 'B', row(4)), named(4, null, row(3)), named(5, null, row(2))];
  const scenes = [1, 2, 3, 4, 5, 6].map((id) => makeScene(id, [item('wall', 1, 1)]));
  const shown = async (list) => {
    const { build } = await workspace(t, makeManifest(list), scenes);
    return [...(await build()).card(keyOf(mid)).matchAll(/<figure class="map" data-id="(\d+)"/g)].map(([, id]) => Number(id));
  };
  assert.deepEqual(await shown(items.slice(0, 3)), [1, 3, 2]);
  assert.deepEqual(await shown(items.slice(1)), [2, 3, 4]);
  // Maps without a name are not alike.
  assert.deepEqual(await shown([...items.slice(2), named(6, 'B', row(3))]), [3, 4, 5]);
});

// ---- screens

test('every screen in screens.json appears side by side', async (t) => {
  const scene = makeScene(1, [item('wall', 1, 1)]);
  const outside = makeScene(50, [item('post', 2, 2)]);
  const striped = { width: 80, height: 140, data: Buffer.alloc(80 * 140 * 3) };
  for (let y = 0; y < 140; y++) for (let x = 0; x < 80; x++) striped.data[(y * 80 + x) * 3] = x; // red is the column
  for (let y = 0; y < 140; y++) for (let x = 0; x < 80; x++) striped.data[(y * 80 + x) * 3 + 1] = y; // green the row
  const calib = { ox: 10.3, oy: 15.3, px: 10, py: 20 };
  const manifest = makeManifest([drawn(1, [])], { checks: { screenRegression: { passed: false, screens: {
    15: { mapMean: 0.32, passed: true, reasons: [], worst: [{ cell: [3, 4], error: 5.8, names: ['wall'] }] },
    24: { mapMean: 0.44, passed: true, reasons: [], worst: [{ cell: [3, 4], error: 5.8, names: ['wall'] }] },
    25: { mapMean: 2.5, passed: false, reasons: ['worse than before'], worst: [] },
    21: { mapMean: 1.5, passed: false, reasons: ['map mean is above'], worst: [] },
  } } } });
  const { build, write } = await workspace(t, manifest, [scene], {
    flat: { 1: [1, 2, 3, 255] }, // the run's own image, unlike what its scene draws
    others: { 'screen-scenes/70.648/50.json': outside, 'screen-scenes/69.230/1.json': makeScene(1, [item('gone', 1, 1)]),
      'screen-scenes/70.648/52.json': makeScene(52, [item('post', 1, 1)], { w: 9, h: 9, floor: Array(9).fill('0'.repeat(9)) }) },
    screens: [
      { screen: 15, event: 1, calib, image: striped, baseline: { mapMean: 0.3 } },
      { screen: 21, event: 50, calib, image: striped, baseline: { mapMean: 1.4 } },
      { screen: 22, event: 50, calib, image: striped, missing: true },
      { screen: 23, event: 51, calib, image: striped, data: { version: '71.1', commit: 'd' } },
      { screen: 24, event: 1, calib, image: striped, data: { version: '69.230', commit: 'e' }, baseline: { mapMean: 0.4 } },
      { screen: 25, event: 1, calib, image: striped, data: { version: '69.230', commit: 'e' } },
      { screen: 26, event: null, calib: null, image: striped, data: null, gameVersion: '72.1' },
      { screen: 27, event: 52, calib, image: striped }, // a grid size the format does not have
    ],
  });
  let built = await build();
  assert.deepEqual(Object.keys(built.screens), ['15', '21', '22', '23', '24', '25', '26', '27']);
  const [render15, screen15] = built.pictures(built.screens[15]);
  assert.deepEqual((await built.pixels(render15)).at(30, 30), [1, 2, 3, 255]);
  const piece = await built.pixels(screen15);
  assert.deepEqual([piece.width, piece.height], [69, 121]); // the grid, and the render's margin up to one cell around it
  assert.deepEqual([piece.at(0, 30), piece.at(68, 120)], [[5, 33, 0, 255], [73, 123, 0, 255]]);
  const [render21] = built.pictures(built.screens[21]);
  const own = await built.pixels(render21);
  assert.deepEqual([own.width, own.height], [138, 121]);
  assert.deepEqual(own.at(10 + 50, 12 + 50), [10, 200, 90, 255]);
  assert.match(built.screens[15], /0\.32.*0\.3\b.*통과/s);
  assert.match(built.screens[15], /3,4 5\.8 wall/);
  assert.match(built.screens[21], /1\.5.*1\.4.*실패.*map mean is above/s);
  assert.match(built.screens[21], /50 맵 50.*등록 전/s);
  assert.match(built.screens[22], /화면 파일이 없음/);
  assert.equal(built.pictures(built.screens[22]).length, 1);
  assert.match(built.screens[23], /장면 없음/);
  assert.match(built.screens[23], /71\.1 재지 않음/); // no result: nothing was measured
  assert.doesNotMatch(built.screens[23], /잰 값/);
  // A screen of other data is not put beside this run's drawing, of which it says nothing.
  assert.match(built.screens[24], /맵 평균 0\.44.*69\.230 데이터로 잰 값/s);
  assert.doesNotMatch(built.screens[24], /기준|통과|실패|차이가 큰 칸|렌더/);
  const [only, ...more] = built.pictures(built.screens[24]);
  assert.deepEqual([only, more], ['img/screen-24.webp', []]);
  assert.deepEqual((await built.pixels(only)).at(0, 30), [5, 33, 0, 255]);
  assert.match(built.screens[25], /맵 평균 2\.5.*69\.230 데이터로 잰 값.*실패.*worse than before/s);
  assert.match(built.screens[26], /72\.1 데이터 없음/);
  assert.deepEqual(built.pictures(built.screens[26]), []);
  assert.doesNotMatch(built.screens[26], /null|등록 전|<span><\/span>/); // a held screen names no event yet
  assert.match(built.screens[27], /출력 형식에 없는 크기 9x9/);
  assert.equal(built.pictures(built.screens[27]).length, 0);
  assert.doesNotMatch(built.screens[15], /데이터로 잰 값/);
  const document = JSON.parse(fs.readFileSync(path.join(path.dirname(built.out), 'screens.json')));
  document.screens[0].sha256 = '0'.repeat(64);
  write('screens.json', document);
  built = await build();
  assert.match(built.screens[15], /화면 파일이 기록과 다름/);
});

test('a card of a map with a screen shows the piece of the screen that the crop shows', async (t) => {
  const mid = hit('mid', 'hub_', [[2, 2]]);
  const image = { width: 80, height: 70, data: Buffer.alloc(80 * 70 * 3) };
  for (let y = 0; y < 70; y++) for (let x = 0; x < 80; x++) image.data.set([x, y, 7], (y * 80 + x) * 3);
  const { build } = await workspace(t, makeManifest([drawn(1, [mid])]), [makeScene(1, [item('wall', 2, 2)])],
    { screens: [{ screen: 15, event: 1, calib: { ox: 10, oy: 5, px: 10, py: 12 }, image }] });
  const built = await build();
  const piece = await built.picture(keyOf(mid), 1, 'screen');
  assert.deepEqual([piece.width, piece.height], [180, 180]);
  assert.deepEqual(piece.at(0, 0), [20, 17, 7, 255]); // cell 1,1
  assert.deepEqual(piece.at(179, 179), [49, 52, 7, 255]); // the last pixel of cell 3,3
  assert.match(built.card(keyOf(mid)), /화면 15/);
  assert.doesNotMatch(built.card(keyOf(mid)), /견주지 않음/);
});

test('a screen of other data is not shown on a card and gives its map no priority', async (t) => {
  const mid = hit('mid', 'hub_', [[2, 2]]);
  const items = [drawn(1, [hit('mid', 'hub_', [[2, 2], [2, 3]])]), drawn(2, [mid])];
  const image = { width: 80, height: 70, data: Buffer.alloc(80 * 70 * 3) };
  const screen = (extra) => ({ event: 2, calib: { ox: 10, oy: 5, px: 10, py: 12 }, image, ...extra });
  const { build } = await workspace(t, makeManifest(items), [1, 2].map((id) => makeScene(id, [item('wall', 2, 2)])), {
    screens: [screen({ screen: 15, data: { version: '69.230', commit: 'e' } }), screen({ screen: 16, data: null, gameVersion: '72.1' })],
  });
  const built = await build();
  const card = built.card(keyOf(mid));
  assert.deepEqual([...card.matchAll(/<figure class="map" data-id="(\d+)"/g)].map(([, id]) => Number(id)), [1, 2]);
  assert.equal(await built.picture(keyOf(mid), 2, 'screen'), null);
  assert.match(card, /화면 15 은 69\.230이라 견주지 않음/);
  assert.match(card, /화면 16 은 72\.1이라 견주지 않음/);
  assert.deepEqual(fs.readdirSync(path.join(built.out, 'img')).filter((name) => /^card-.*screen/.test(name)), []);
});

// ---- gallery

test('every rendered map appears exactly once in the gallery with its change', () => {
  const items = [
    drawn(1, [], { prefix: 'hub_', status: 'ready', file: 'event/map/1.webp' }), drawn(2, [], { prefix: '' }), drawn(3, [], { prefix: 'hub_' }),
    drawn(4, [], { prefix: 'hub_', status: 'blocked', file: null, kept: 'kept/event/map/4.webp' }), drawn(5), drawn(6),
  ];
  const registered = { 1: { sha256: 'a' }, 2: { sha256: 'z' }, 3: null, 4: { sha256: 'd' }, 5: { sha256: 'e' } };
  const hashOf = (file) => ({ 'event/map/1.webp': 'a', 'review/event/map/2.webp': 'b', 'review/event/map/5.webp': 'x' })[file];
  assert.deepEqual(Object.entries(galleryGroups({ items }, registered, hashOf)), [
    ['등록 전 이벤트', [{ id: 6, name: '맵 6', status: 'review', change: 'new' }]],
    ['default', [{ id: 2, name: '맵 2', status: 'review', change: 'changed' }]],
    ['hub_', [
      { id: 1, name: '맵 1', status: 'ready', change: 'same' }, { id: 3, name: '맵 3', status: 'review', change: 'new' },
      { id: 5, name: '맵 5', status: 'review', change: 'changed' },
    ]],
  ]);
});

test('changed-only keeps only changed maps', async (t) => {
  const mid = hit('mid', 'hub_', [[1, 1]]);
  const changed = (value) => ({ change: { changed: value } });
  const items = [
    drawn(1, [mid], changed(true)), drawn(2, [mid], changed(false)), drawn(3, [mid]), drawn(4, [mid]),
    drawn(5, [hit('marks', 'Arena', [[1, 1]])], changed(false)), drawn(6, [mid], changed(false)),
  ];
  const registered = Object.fromEntries([1, 2, 3, 5].map((id) => [id, { sha256: 'x' }]));
  const groups = galleryGroups({ items }, registered, () => 'y', { changedOnly: true });
  assert.deepEqual(Object.entries(groups).map(([group, maps]) => [group, maps.map(({ id }) => id)]),
    [['등록 전 이벤트', [4]], ['직전 그림 없는 맵', [3]], ['hub_', [1]]]);
  const scenes = items.map(({ id }) => makeScene(id, [item('wall', 1, 1)]));
  const { build } = await workspace(t, makeManifest(items), scenes, { registered });
  const shown = (built) => [...built.card(keyOf(mid)).matchAll(/<figure class="map" data-id="(\d+)"/g)].map(([, id]) => Number(id));
  const all = await build();
  assert.deepEqual([shown(all), all.gallery.length], [[1, 2, 3], 6]);
  assert.doesNotMatch(all.html, /바뀐 맵만/);
  const only = await build({ changedOnly: true });
  assert.match(only.html, /바뀐 맵만/);
  assert.deepEqual(shown(only), [1, 3, 4]);
  assert.deepEqual(only.gallery.map(({ id }) => id), [4, 3, 1]);
  assert.match(only.card(keyOf(mid)), /맵 5/); // the counts still cover every hit map
  assert.match(only.card(keyOf(hit('marks', 'Arena'))), /바뀐 맵 없음/);
  assert.deepEqual(fs.readdirSync(path.join(only.out, 'full')).sort(), ['1.webp', '3.webp', '4.webp']);
  const same = await workspace(t, makeManifest([drawn(2, [mid], changed(false))]), scenes);
  const none = await same.build({ changedOnly: true });
  assert.match(none.section('gallery'), /바뀐 맵 없음/);
  assert.deepEqual(fs.readdirSync(path.join(none.out, 'full')), []);
  assert.doesNotMatch((await same.build()).section('gallery'), /없음/);
});

test('a snapshot with a failed download is refused', async (t) => {
  const { build } = await workspace(t, makeManifest([drawn(1)]), [makeScene(1, [])], { registered: { 1: { error: '404' } } });
  await assert.rejects(build(), /Registered image of 1 failed to download: 404/);
});

// ---- counts and requests

test('summary counts the three blocked definitions', async (t) => {
  const [mid, glow, order, quiet] = [hit('mid', 'a', [[1, 1]]), hit('glow', 'a', [[1, 1]]), hit('order', '*'), hit('quiet', '*', [[1, 1]])];
  const approved = hit('marks', 'ok', [[1, 1]]);
  const items = [
    drawn(1, [mid]), drawn(2, [glow]), drawn(3, [order]), drawn(4, [mid, glow, order]), drawn(5, [quiet, approved]),
    drawn(6, [mid], { status: 'blocked', file: null, scene: null, blocked: [{ kind: 'missing-art', reason: 'x' }], blockingHits: [keyOf(mid)] }), drawn(7, [glow, order]),
    drawn(8, [], { status: 'waiting-data', file: null, scene: null }),
  ];
  const manifest = makeManifest(items, { approved: [keyOf(approved)] });
  assert.deepEqual(blockedMaps(manifest, RULES), { unknown: 2, inferredNoScreen: 4, global: 5 });
  const scenes = items.filter(({ file }) => file).map(({ id }) => makeScene(id, [item('wall', 1, 1)]));
  const { build } = await workspace(t, manifest, scenes);
  const { summary, readJson, html } = await build();
  assert.deepEqual(readJson('summary.json'), summary);
  assert.deepEqual(summary.statuses, { ready: 1, review: 5, blocked: 1, 'waiting-data': 1, kept: 0 });
  assert.deepEqual(summary.blockedMaps, { unknown: 2, inferredNoScreen: 4, global: 5 });
  assert.deepEqual(summary.cards, { total: 5, toApprove: 3, approved: 1, notBlocking: 1 });
  assert.deepEqual(summary.gallery, { new: 6, changed: 0, same: 0 });
  assert.equal(summary.draft, 3);
  assert.match(html, /승인이 필요한 맵<\/th>.*?<th>요소 층 모름만<\/th><td>2<.*?<th>\+ 추론\(화면 없음\)<\/th><td>4<.*?<th>\+ 전역<\/th><td>5</s);
  assert.match(html, /<th>막힘<\/th><td>1</);
  // Only the status counts are rows of the table; the ids a run no longer lists are not a status.
  const listed = await workspace(t, { ...manifest, summary: { ...manifest.summary, missingFromInventory: [9] } }, scenes);
  const counts = (await listed.build()).html.match(/<div class="counts"><table><tbody>(.*?)<\/tbody>/s)[1];
  assert.equal(counts.match(/<tr>/g).length, 5);
  assert.doesNotMatch(counts, /undefined/);
});

test('screenshot requests greedily cover unapproved keys with active maps only', () => {
  const cards = [
    blockingCard('a|g|1', 'b|g|1'), blockingCard('c|g|1'), blockingCard('d|g|1'), blockingCard('e|g|1'),
    { ...blockingCard('quiet|g|1'), blocks: false },
    { ...blockingCard('done|g|1'), parts: [{ ...blockingCard('done|g|1').parts[0], approved: true }] },
  ];
  const requests = screenshotRequests(cards, [
    requestable(1, ['a|g|1', 'b|g|1']), requestable(2, ['b|g|1', 'c|g|1', 'd|g|1']), requestable(3, ['a|g|1']),
    requestable(4, ['quiet|g|1', 'done|g|1', 'x|g|1']),
    requestable(5, ['a|g|1', 'b|g|1', 'c|g|1', 'd|g|1', 'e|g|1'], { blocked: [{ kind: 'unknown-mode' }] }),
  ]);
  assert.deepEqual(requests, [
    { id: 2, name: '맵 2', theme: 'T', mode: 'GemGrab', registered: true, covers: ['b|g|1', 'c|g|1', 'd|g|1'] },
    { id: 1, name: '맵 1', theme: 'T', mode: 'GemGrab', registered: true, covers: ['a|g|1'] },
  ]);
  assert.deepEqual(screenshotRequests(cards, []), []);
});

test('an unregistered active map that covers more keys is requested first', () => {
  const cards = [blockingCard('a|g|1'), blockingCard('b|g|1'), blockingCard('c|g|1')];
  const requests = screenshotRequests(cards, [
    requestable(1, ['a|g|1']), requestable(9, ['a|g|1', 'b|g|1'], { registered: false }), requestable(8, ['c|g|1'], { registered: false }),
    requestable(10, ['c|g|1']),
  ]);
  assert.deepEqual(requests.map(({ id, registered, covers }) => [id, registered, covers]),
    [[9, false, ['a|g|1', 'b|g|1']], [10, true, ['c|g|1']]]); // of two equal maps the registered one
});

test('the requests read the active scenes, leave blocked ones out and say how many', async (t) => {
  const [mid, marks, glow, rare] = [hit('mid', 'hub_', [[1, 1]]), hit('marks', 'Arena', [[1, 1]]), hit('glow', 'hub_', [[1, 1]]), hit('marks', 'Rare', [[1, 1]], { draw: 'none', codes: ['y'] })];
  const rareToo = hit('marks', 'Rare', [[2, 1]], { draw: 'none', codes: ['x'] }); // a page lists a cause and group once
  const items = [drawn(1, [mid, marks, glow, rare, rareToo], { disabled: true }), drawn(2, [glow]), drawn(3, [marks], { status: 'blocked', file: null, scene: null, blocked: [{ kind: 'x', reason: 'y' }] })];
  const active = (id, hits, extra = {}) => ({ [`active-scenes/${id}.json`]: makeScene(id, [], { hits, ...extra }) });
  const { build, write } = await workspace(t, makeManifest(items, { activeScenes: { count: 4, failures: [{ id: 12, reason: 'no map' }] } }), [1, 2].map((id) => makeScene(id, [item('wall', 1, 1)])), {
    registered: { 1: { sha256: 'a' }, 2: { sha256: 'b' }, 3: { sha256: 'c' } },
    others: {
      ...active(2, []), ...active(3, [marks]), ...active(9, [mid]), ...active(10, [mid, marks], { blocked: [{ kind: 'unknown-mode', reason: 'z' }] }),
    },
  });
  const built = await build();
  assert.deepEqual(built.readJson('screenshot-requests.json').map(({ id, registered, covers }) => [id, registered, covers]),
    [[2, true, [keyOf(glow)]], [9, false, [keyOf(mid)]]]); // a registered map brings its render hits
  assert.deepEqual(built.summary.requests, { count: 2, source: 'active-scenes', blocked: 2, failed: 1, uncovered: [marks, rare, rareToo].map(keyOf).sort() });
  assert.match(built.section('requests'), /막힌 활성 이벤트 2개 제외/);
  assert.match(built.section('requests'), /활성 맵이 없는 원인 2/);
  assert.match(built.section('requests'), /등록 전/);
  write('run/active-scenes/10.json', makeScene(10, [], { hits: [mid, marks] }));
  assert.equal((await build()).readJson('screenshot-requests.json')[0].id, 10);
});

test('a run without active scenes requests its own active maps and says so', async (t) => {
  const [mid, marks] = [hit('mid', 'hub_', [[1, 1]]), hit('marks', 'Arena', [[1, 1]])];
  const items = [
    drawn(1, [mid, marks], { disabled: true }), drawn(2, [mid]),
    drawn(3, [mid, marks], { status: 'blocked', file: null, scene: null, blocked: [{ kind: 'x', reason: 'y' }] }),
    drawn(4, [], { status: 'waiting-data', file: null, scene: null, disabled: null, blocked: [{ kind: 'kept-image-missing', reason: 'z' }] }),
  ];
  const { build } = await workspace(t, makeManifest(items), [1, 2].map((id) => makeScene(id, [item('wall', 1, 1)])));
  const built = await build();
  assert.deepEqual(built.readJson('screenshot-requests.json').map(({ id }) => id), [2]);
  assert.deepEqual(built.summary.requests, { count: 1, source: 'manifest', blocked: 1, failed: 0, uncovered: [keyOf(marks)] });
  assert.match(built.section('requests'), /활성 장면이 없는 실행이라 이 실행의 활성 맵에서만 골랐음/);
});

// ---- the page

test('the page puts what must be decided first and reads offline', async (t) => {
  const [order, settled, mid, marks, glow, quiet] = [hit('order', '*'), hit('settled', '*'), hit('mid', 'hub_', [[1, 1]]),
    hit('marks', 'Arena', [[1, 1]]), hit('glow', 'hub_', [[1, 1]]), hit('quiet', '*', [[1, 1]])];
  const items = [
    drawn(1, [order, settled, mid, marks, glow, quiet], { name: '<b>이름</b>' }), drawn(2, [order, settled, mid, quiet]), drawn(3, [order, quiet, glow]),
    drawn(4, [], { status: 'blocked', file: null, scene: null, kept: 'kept/event/map/4.webp', blocked: [{ kind: 'input-error', reason: 'Missing <Map>' }] }),
    drawn(5, [], { status: 'waiting-data', file: null, scene: null, kept: 'kept/event/map/5.webp', blocked: [{ kind: 'kept-image-missing', reason: 'Gone' }] }),
    drawn(6, [], { status: 'blocked', file: null, scene: null, blocked: [{ kind: 'unknown-mode', reason: 'no mode' }] }),
    drawn(7, [], { status: 'waiting-data', file: null, scene: null }),
  ];
  const scenes = [1, 2, 3].map((id) => makeScene(id, [item('wall', 1, 1)]));
  const alternatives = { order: { 1: 'a.json', 2: 'a.json', 3: 'a.json' }, mid: { 1: 'a.json', 2: 'a.json' } };
  const { build, file } = await workspace(t, makeManifest(items, { approved: [keyOf(glow)], alternatives }), scenes, { others: { 'a.json': scenes[0] } });
  const built = await build();
  assert.deepEqual(built.keys, [order, settled, mid, marks, glow, quiet].map(keyOf));
  const ids = [...built.html.matchAll(/<section id="([^"]+)"/g)].map(([, id]) => id);
  assert.deepEqual(ids, ['global', 'causes', 'screens', 'gallery', 'blocked', 'requests']);
  assert.ok(built.section('global').includes(keyOf(order)) && !built.section('causes').includes(keyOf(order)));
  const closed = (key) => {
    const before = built.html.slice(0, built.html.indexOf(`data-key="${key}"`));
    return before.lastIndexOf('<details class="rest">') > before.lastIndexOf('<section');
  };
  assert.deepEqual([order, settled, mid, marks, glow, quiet].map((h) => closed(keyOf(h))), [false, true, false, false, true, true]);
  assert.match(built.section('causes'), /승인됨 1/);
  assert.match(built.section('causes'), /막지 않음 1/);
  for (const text of ['울타리 조각', '모름', '후보', '다른 조각', '{&quot;use&quot;:&quot;mid&quot;}', '근거 문장']) assert.ok(built.card(keyOf(mid)).includes(text), text);
  assert.match(built.card(keyOf(mid)), /맵 2.*이것만 0.*걸린 칸 2.*갈리는 칸 0/s);
  assert.match(built.section('blocked'), /맵 4<.*input-error: Missing &lt;Map&gt;.*<td>직전 그림 유지<\/td>/s);
  assert.match(built.section('blocked'), /데이터 대기 2.*맵 5<\/a> \(직전 그림 유지\) kept-image-missing: Gone/s);
  assert.ok(built.html.includes('&lt;b&gt;이름&lt;/b&gt;') && !built.html.includes('<b>이름</b>'));
  assert.doesNotMatch(built.html, /https?:\/\/(?!www\.w3\.org)|<script|@import|url\(/);
  for (const src of built.pictures(built.html)) {
    assert.ok(!path.isAbsolute(src) && src.startsWith('img/'), src);
    assert.ok(fs.statSync(path.join(built.out, src)).size > 0);
  }
  assert.deepEqual(fs.readdirSync(built.out).sort(), ['approvals-draft.json', 'full', 'img', 'index.html', 'screenshot-requests.json', 'summary.json']);
  assert.equal(fs.readdirSync(path.join(built.out, 'img')).length, new Set(built.pictures(built.html)).size);
  assert.deepEqual(built.readJson('approvals-draft.json').approvals.map(({ cause }) => cause), ['order', 'mid', 'marks']);
  assert.deepEqual(built.gallery.map(({ id, change }) => [id, change]), [[1, 'new'], [2, 'new'], [3, 'new']]);
  const thumb = await built.pixels(built.pictures(built.gallery[0].text)[0]);
  assert.equal(thumb.height, 121); // not enlarged past the image's own height
  // The map names and the gallery pictures link to a copy of the run's image; an item without an image has no link.
  const links = (text) => [...text.matchAll(/ href="([^"#][^"]*)"/g)].map(([, href]) => href);
  assert.deepEqual(links(built.gallery[0].text), ['full/1.webp']);
  assert.deepEqual(links(built.card(keyOf(marks))), ['full/1.webp']);
  assert.deepEqual(links(built.section('blocked')), ['full/4.webp', 'full/5.webp']);
  const source = (id) => (id > 3 ? `kept/event/map/${id}.webp` : `review/event/map/${id}.webp`);
  for (const id of [1, 2, 3, 4, 5]) assert.deepEqual(fs.readFileSync(path.join(built.out, `full/${id}.webp`)), fs.readFileSync(file('run', source(id))));
  assert.deepEqual([...new Set(links(built.html))].sort(), [1, 2, 3, 4, 5].map((id) => `full/${id}.webp`));
  assert.deepEqual(fs.readdirSync(path.join(built.out, 'full')).length, 5);
  assert.equal(built.summary.full, 5);
  // Without the copies there are no links, and nothing else changes.
  const bare = await build({ full: false });
  assert.deepEqual(links(bare.html), []);
  assert.deepEqual([fs.existsSync(path.join(bare.out, 'full')), bare.summary.full, bare.gallery.length], [false, 0, 3]);
  assert.deepEqual(bare.pictures(bare.html), built.pictures(built.html));
});

test('cards of one label and group are told apart in the index and the requests', async (t) => {
  const of = (cause, group, decision) => hit(cause, group, [[1, 1]], decision);
  const hits = [
    of('mid', 'hub_', { base: 'fence_tile', use: 'mid_1' }), of('mid', 'hub_', { base: 'indestructible_fence_tile', use: 'mid_1' }),
    of('mid', 'mine_', { base: 'fence_tile', use: 'mid_1' }),
    of('glow', 'hub_', { name: 'spawn_hole', offset: [0, 0] }), of('glow', 'hub_', { name: 'mine_spawn_hole', offset: [0, 0] }),
    of('order', '*', { rule: 'a' }), of('order', '*', { rule: 'b' }),
    of('quiet', '*', { name: 'same', base: 'one' }), of('quiet', '*', { name: 'same', base: 'two' }),
  ];
  const { build } = await workspace(t, makeManifest([drawn(1, hits)]), [makeScene(1, [item('wall', 1, 1)])]);
  const built = await build();
  const index = built.section('causes').match(/<table class="index">.*?<\/table>/s)[0];
  const rows = [...index.matchAll(/<tr><td><a href="#card-\d+">([^<]*)<\/a>( <span class="dim">([^<]*)<\/span>)?<\/td><td>([^<]*)</g)].map(([, label, , hint, group]) => [label, group, hint]);
  assert.deepEqual(rows.sort(), [
    ['더하기 합성', 'hub_', 'mine_spawn_hole'], ['더하기 합성', 'hub_', 'spawn_hole'],
    ['울타리 조각', 'hub_', 'fence_tile'], ['울타리 조각', 'hub_', 'indestructible_fence_tile'], ['울타리 조각', 'mine_', undefined],
  ]);
  const requests = built.section('requests');
  for (const label of ['울타리 조각 hub_ fence_tile', '울타리 조각 hub_ indestructible_fence_tile', '울타리 조각 mine_', '더하기 합성 hub_ spawn_hole']) {
    assert.ok(requests.includes(`<div>${label}</div>`), label);
  }
  for (const one of hits.slice(5, 7)) assert.ok(requests.includes(`<div>층 순서 ${one.fingerprint}</div>`)); // nothing else tells these apart
  assert.match(built.card(keyOf(hits[0])), /<span class="chip">fence_tile<\/span>/);
  assert.match(built.card(keyOf(hits[8])), /<span class="chip">two<\/span>/);
});

test('the index says when no alternative of a card could be drawn', async (t) => {
  const [mid, marks] = [hit('mid', 'hub_', [[1, 1]]), hit('marks', 'Arena', [[1, 1]])];
  const manifest = makeManifest([drawn(1, [mid, marks])], { alternativesBlocked: { mid: { 1: ['Gone'] } } });
  const { build } = await workspace(t, manifest, [makeScene(1, [item('wall', 1, 1)])]);
  const index = (await build()).section('causes').match(/<table class="index">.*?<\/table>/s)[0];
  assert.match(index, /울타리 조각.*?>대안을 그릴 수 없음<.*?모드 표식.*?>대안 없음<|모드 표식.*?>대안 없음<.*?울타리 조각.*?>대안을 그릴 수 없음</s);
});

test('a merged card lists every letter with its maps', async (t) => {
  const letter = (code, cells) => hit('marks', 'Arena', cells, { draw: 'none', codes: [code] });
  const meta = hit('quiet', '*', [[0, 0]], { draw: 'none', key: 't' });
  const items = [drawn(1, [letter('8', [[1, 1]]), letter('<', [[3, 1], [1, 1]]), meta]), drawn(2, [letter('<', [[2, 2]])]), drawn(3, [letter('!', [[0, 0]])])];
  const { build } = await workspace(t, makeManifest(items), [1, 2, 3].map((id) => makeScene(id, [item('wall', 1, 1)])));
  const built = await build();
  assert.match(built.card('marks|Arena'), /&lt;<\/td><td>2<.*8<\/td><td>1</s);
  assert.match(built.card('marks|Arena'), /맵 3<.*걸린 칸 5/s);
  assert.match(built.card(keyOf(meta)), /\{&quot;draw&quot;:&quot;none&quot;,&quot;key&quot;:&quot;t&quot;\}/);
  assert.deepEqual(built.letters(keyOf(meta)), []);
  assert.doesNotMatch(built.card(keyOf(meta)), /<text/);
  // The crop of map 1 holds the cells of both letters.
  assert.equal((await built.picture('marks|Arena', 1, 'candidate')).width, 5 * 60);
});

test('the page says when the rules or the approvals changed after the run', async (t) => {
  const { build, file } = await workspace(t, makeManifest([drawn(1)]), [makeScene(1, [])]);
  assert.doesNotMatch((await build()).html, /실행 뒤에 바뀜/);
  fs.appendFileSync(file('references/rules.json'), '\n');
  assert.match((await build()).html, /규칙 표가 이 실행 뒤에 바뀜/);
  fs.appendFileSync(file('references/approvals.json'), '\n');
  const built = await build();
  assert.match(built.html, /승인 파일이 이 실행 뒤에 바뀜/);
  assert.deepEqual(built.summary.changedSince, ['rules', 'approvals']);
});

test('a page is not written over another one or with another atlas', async (t) => {
  const { build, file, write } = await workspace(t, makeManifest([drawn(1)]), [makeScene(1, [])]);
  const built = await build();
  await assert.rejects(build({ out: built.out }), /Output folder is not empty/);
  const manifest = JSON.parse(fs.readFileSync(file('run/manifest.json')));
  manifest.library.atlasRgbaSha256 = '0'.repeat(64);
  write('run/manifest.json', manifest);
  const out = path.join(path.dirname(built.out), 'never');
  await assert.rejects(build({ out }), /has pixel sha256/);
  assert.equal(fs.existsSync(out), false);
});

test('the command line builds the page and reports its size', async (t) => {
  const command = (...args) => spawnSync(process.execPath, [REVIEW_SHEETS, ...args], { encoding: 'utf8' });
  const refused = command('--run', 'x');
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /Usage: node review_sheets\.cjs/);
  const { dir, file } = await workspace(t, makeManifest([drawn(1, [], { w: 17, h: 33 })]), [makeScene(1, [], { w: 17, h: 33, floor: Array(33).fill('0'.repeat(17)) })],
    { flat: { 1: [1, 2, 3, 255] } });
  const out = path.join(dir, 'page');
  const build = (target, ...more) => command('--run', file('run'), '--registered', file('registered'), '--out', target, '--library', file('library.json'),
    '--atlas', file('atlas.png'), '--assets', file('assets'), ...more);
  const done = build(out, '--screens', file('screens.json'), '--changed-only', '--no-full');
  assert.equal(done.stderr, '');
  assert.equal(done.status, 0);
  const reply = JSON.parse(done.stdout);
  const size = (folder) => fs.readdirSync(folder, { withFileTypes: true })
    .reduce((sum, entry) => sum + (entry.isDirectory() ? size(path.join(folder, entry.name)) : fs.statSync(path.join(folder, entry.name)).size), 0);
  assert.equal(reply.bytes, size(out));
  assert.equal(reply.out, out);
  assert.equal(reply.changedOnly, true);
  assert.equal(fs.existsSync(path.join(out, 'full')), false);
  assert.deepEqual(page(out, reply).screens, {});
  // Without --screens it is the committed list.
  const listed = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../references/screens.json'))).screens.map(({ screen }) => String(screen));
  assert.equal(build(`${out}-2`).stderr, '');
  assert.ok(fs.existsSync(path.join(`${out}-2`, 'full/1.webp')));
  assert.deepEqual(Object.keys(page(`${out}-2`).screens), listed);
});
