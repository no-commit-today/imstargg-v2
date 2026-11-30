const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const sharp = require('../scripts/sharp.cjs');
const { rgbaSha256 } = require('../scripts/atlas.cjs');
const { loadLibrary, loadAtlas, newCanvas, render, toRGBA8 } = require('../scripts/compose.cjs');
const { renderJobs } = require('../scripts/render.cjs');

const NONE = 0xFFFF;
const OCEAN = [31, 151, 223];
// Premultiplied atlas texels: opaque white, a half-transparent red, a dark shadow, a red glow (with a colour
// transform it overflows 255·a), a texel whose rgb exceeds its alpha on its own, and a four-texel gradient.
const TEXELS = [
  [255, 255, 255, 255], [128, 0, 0, 128], [0, 0, 0, 51], [51, 0, 0, 51], [60, 0, 0, 51],
  [10, 200, 90, 255], [80, 20, 5, 90], [0, 0, 60, 130], [250, 120, 30, 255],
];
const uv = (k) => [(k + 0.5) / TEXELS.length, 0.5];

// Vertices in strip order; the texture runs from texel k0 at the left edge to k1 at the right edge.
function quad(x0, y0, x1, y1, k0, k1 = k0) {
  const [u0, v] = uv(k0);
  const [u1] = uv(k1);
  return { tex: 0, v: [[x0, y0, u0, v], [x1, y0, u1, v], [x0, y1, u0, v], [x1, y1, u1, v]] };
}

// The texture runs along both axes, so the picture has more colours than a WebP palette holds.
function rainbow(x0, y0, x1, y1) {
  const command = quad(x0, y0, x1, y1, 5, 7);
  for (const vertex of command.v.slice(2)) vertex[2] += 1 / TEXELS.length;
  return command;
}

// Each name is a clip whose frame k draws commands[k]; texts adds a text field child to every frame.
function library(entries) {
  const L = { fe: [], banks: [{ matrices: [], colors: [] }], exports: {}, shapes: {}, movies: {}, textFields: [9999] };
  let id = 1;
  for (const [name, { frames, blend = 0, color = null, text = false }] of Object.entries(entries)) {
    let colorIndex = NONE;
    if (color) colorIndex = L.banks[0].colors.push(color) - 1;
    const movie = { children: [], blend: [], counts: [], feo: L.fe.length, bank: 0 };
    for (const command of frames) {
      L.shapes[id] = [command];
      L.fe.push(movie.children.length, NONE, colorIndex);
      movie.children.push(id++);
      movie.blend.push(blend);
      if (text) {
        L.fe.push(movie.children.length, NONE, NONE);
        movie.children.push(9999);
        movie.blend.push(0);
      }
      movie.counts.push(text ? 2 : 1);
    }
    L.movies[id] = movie;
    L.exports[name] = id++;
  }
  return L;
}

// A 3×2 grid with four different margins.
const FORMAT = {
  version: 1,
  unit: 20,
  sizes: { '3x2': { margin: { left: 3, top: 5, right: 7, bottom: 11 }, image: [70, 56], field: [3, 5, 60, 40] } },
};

const cellAt = (x, y) => [1, 0, 0, 1, x * 20, y * 20];

function item(name, m = cellAt(0, 0), extra = {}) {
  return { name, m, kind: 'tile', x: 0, y: 0, code: 'M', how: 'own', ...extra };
}

function scene(items, extra = {}) {
  return { id: 7, w: 3, h: 2, palette: [{ bg: [100, 50, 0] }], ocean: OCEAN, floor: ['000', '0x0'], items, ...extra };
}

// A folder holding the library, the atlas, the format and helpers to add scenes and run jobs.
async function workspace(t, entries, format = FORMAT) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'render-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const file = (name) => path.join(dir, name);
  fs.writeFileSync(file('library.json'), JSON.stringify(library(entries)));
  const raw = Buffer.from(TEXELS.flat());
  await sharp(raw, { raw: { width: TEXELS.length, height: 1, channels: 4 } }).png().toFile(file('atlas.png'));
  fs.writeFileSync(file('format.json'), JSON.stringify(format));
  const options = { library: file('library.json'), atlas: file('atlas.png'), atlasSha256: rgbaSha256(raw), format: file('format.json') };
  let count = 0;
  const job = (contents, extra = {}) => {
    const name = count++;
    fs.writeFileSync(file(`${name}.json`), typeof contents === 'string' ? contents : JSON.stringify(contents));
    return { scene: file(`${name}.json`), output: file(`out/${name}.webp`), ...extra };
  };
  const run = async (...jobs) => {
    const replies = [];
    for await (const reply of renderJobs(sharp, jobs, options)) replies.push(reply);
    return replies;
  };
  return { dir, file, options, job, run };
}

async function read(file) {
  const { data, info } = await sharp(fs.readFileSync(file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: cleared(data) };
}

// The encoder writes any colour under alpha 0, so only the alpha of a fully transparent pixel is compared.
function cleared(rgba) {
  const out = Buffer.from(rgba);
  for (let j = 0; j < out.length; j += 4) if (out[j + 3] === 0) out.fill(0, j, j + 4);
  return out;
}

function write(file, { width, height, data }) {
  return sharp(Buffer.from(data), { raw: { width, height, channels: 4 } }).webp({ lossless: true }).toFile(file);
}

test('a job writes a lossless WebP of the format size and reports the field', async (t) => {
  const { file, options, job, run } = await workspace(t, {
    rainbow: { frames: [rainbow(-1.5, -4, 25, 22)] },
    shadow: { frames: [quad(0, 0, 25.25, 31, 2)], blend: 3 },
  });
  const contents = scene([item('rainbow'), item('shadow', cellAt(2, 1)), item('rainbow', cellAt(1, 1))]);
  const work = job(contents);
  const replies = await run(work);
  assert.deepEqual(replies, [{
    id: 7,
    output: work.output,
    width: 70,
    height: 56,
    field: [3, 5, 60, 40],
    overflow: { left: 1.5, top: 4, right: 5.25, bottom: 11 },
    beyondRight: [1],
    beyondBottom: [1, 2],
    blend8: [],
    ctOverflow: [],
    textFields: [],
    maxCellDiff: null,
  }]);
  assert.deepEqual(Object.keys(replies[0]), ['id', 'output', 'width', 'height', 'field', 'overflow', 'beyondRight',
    'beyondBottom', 'blend8', 'ctOverflow', 'textFields', 'maxCellDiff']);

  const canvas = newCanvas(70, 56);
  render(loadLibrary(options.library), await loadAtlas(sharp, options.atlas), contents, { canvas, ox: 3, oy: 5 });
  const { width, height, data } = await read(work.output);
  assert.deepEqual([width, height], [70, 56]);
  assert.ok(data.equals(cleared(toRGBA8(canvas))), 'the file holds the canvas pixels');
  // The comparison is only as strong as the picture.
  const colours = new Set();
  let partial = 0;
  for (let i = 0; i < data.length; i += 4) {
    colours.add(data.readUInt32BE(i));
    if (data[i + 3] > 0 && data[i + 3] < 255) partial++;
  }
  assert.ok(colours.size > 256, `${colours.size} colours`);
  assert.ok(partial > 100, `${partial} half-transparent pixels`);
  assert.equal(fs.readFileSync(work.output).toString('latin1', 12, 16), 'VP8L');
  // The floor starts at the field, the margin and the J cell are transparent.
  const pixel = (x, y) => [...data.subarray((y * 70 + x) * 4, (y * 70 + x) * 4 + 4)];
  assert.deepEqual(pixel(62, 5), [95, 47, 0, 255]);
  assert.deepEqual(pixel(63, 5), [0, 0, 0, 0]);
  assert.deepEqual(pixel(62, 4), [0, 0, 0, 0]);
  assert.deepEqual(pixel(0, 0), [0, 0, 0, 0]);
  assert.deepEqual(pixel(65, 50), [0, 0, 0, 51], 'the shadow over transparency');
  assert.deepEqual(fs.readdirSync(file('out')), ['0.webp'], 'nothing else is left next to the file');
});

test('a scene with ocean fill items renders without a missing-name error', async (t) => {
  const { job, run } = await workspace(t, { wall: { frames: [quad(0, 0, 20, 30, 2)], blend: 3 } });
  const work = job(scene([
    item('wall'),
    { name: '__ocean__', kind: 'ocean', x: 0, y: 1, code: 'o', fill: OCEAN },
    item('wall', cellAt(2, 1)),
  ], { floor: ['000', 'o00'] }));
  const [reply] = await run(work);
  assert.equal(reply.error, undefined);
  assert.deepEqual(reply.overflow, { left: 0, top: 0, right: 0, bottom: 10 });
  assert.deepEqual(reply.beyondBottom, [2]);
  const { data } = await read(work.output);
  // The fill covers the wall's shadow on the ocean cell.
  assert.deepEqual([...data.subarray((30 * 70 + 10) * 4, (30 * 70 + 10) * 4 + 4)], [...OCEAN, 255]);
});

test('a name missing from the library is an error', async (t) => {
  const { file, job, run } = await workspace(t, { wall: { frames: [quad(0, 0, 20, 20, 0)] } });
  const work = job(scene([item('wall'), item('nope', cellAt(1, 0))]));
  assert.deepEqual(await run(work), [{ id: 7, output: work.output, error: 'Item 1 (nope) is not in the library' }]);
  assert.ok(!fs.existsSync(file('out')) || !fs.readdirSync(file('out')).length);
});

test('overflow beyond the committed margin is an error, not a clip', async (t) => {
  const { file, job, run } = await workspace(t, {
    left: { frames: [quad(-5, 0, 20, 20, 0)] },
    top: { frames: [quad(0, -7.5, 20, 20, 0)] },
    right: { frames: [quad(0, 0, 27.25, 20, 0)] },
    bottom: { frames: [quad(0, 0, 20, 36, 0)] },
    wall: { frames: [quad(0, 0, 20, 20, 0)] },
    all: { frames: [quad(-3, -5, 67, 51, 0)] },
    two: { frames: [quad(0, 0, 20, 20, 0), quad(-4, 0, 20, 20, 0)] },
  });
  const cases = [
    [[item('wall'), item('left')], 'Item 1 (left) overflows the 3x2 format margin on left by 2 px'],
    [[item('top')], 'Item 0 (top) overflows the 3x2 format margin on top by 3 px'],
    [[item('wall'), item('wall'), item('right', cellAt(2, 0))], 'Item 2 (right) overflows the 3x2 format margin on right by 1 px'],
    [[item('bottom', cellAt(0, 1))], 'Item 0 (bottom) overflows the 3x2 format margin on bottom by 5 px'],
    [[item('two', cellAt(0, 0), { frame: 1 })], 'Item 0 (two) overflows the 3x2 format margin on left by 1 px'],
  ];
  const works = cases.map(([items]) => job(scene(items)));
  const replies = await run(...works);
  // The kind, not the wording, tells make_maps that the run must not be uploaded.
  assert.deepEqual(replies, cases.map(([, error], k) => ({ id: 7, output: works[k].output, error, kind: 'overflow-beyond-format' })));
  for (const { output } of works) assert.ok(!fs.existsSync(output), `${output} is not written`);
  assert.deepEqual(fs.existsSync(file('out')) ? fs.readdirSync(file('out')) : [], []);
  // The same art inside the grid, or exactly filling the margin, is fine.
  const fine = [
    [item('left', cellAt(1, 0)), item('top', cellAt(0, 1)), item('right', cellAt(1, 1)), item('bottom')],
    [item('all')],
    [item('two', cellAt(0, 0), { frame: 0 }), item('two')],
  ];
  const good = await run(...fine.map((items) => job(scene(items))));
  assert.deepEqual(good.map((reply) => reply.error), [undefined, undefined, undefined]);
  assert.deepEqual(good[1].overflow, { left: 3, top: 5, right: 7, bottom: 11 });
});

test('facts name the items beyond the right and bottom edges, blend 8 and colour overflow', async (t) => {
  const glow = [255, 255, 255, 255, 255, 0, 0];
  const { job, run } = await workspace(t, {
    wall: { frames: [quad(0, 0, 20, 20, 0)] },
    wide: { frames: [quad(-2, -3, 26, 20, 0)] },
    tall: { frames: [quad(0, 0, 20, 24.5, 0)] },
    corner: { frames: [quad(0, 0, 21, 21, 0)] },
    add: { frames: [quad(0, 0, 20, 20, 1)], blend: 8 },
    glow: { frames: [quad(0, 0, 20, 20, 3)], color: glow },
    texture: { frames: [quad(0, 0, 20, 20, 4)] },
    label: { frames: [quad(0, 0, 20, 20, 0)], text: true },
  });
  const [reply, empty] = await run(job(scene([
    item('wall', cellAt(2, 1)), // 0: ends exactly on both edges
    item('wide'), // 1: past the left and top edges only
    item('wide', cellAt(2, 0)), // 2: right
    item('tall', cellAt(0, 1)), // 3: bottom
    item('corner', cellAt(2, 1)), // 4: both
    item('add'), // 5
    item('glow', cellAt(1, 0)), // 6
    item('texture', cellAt(1, 1)), // 7: rgb above alpha without a colour transform is not counted
    item('label'), // 8
    { name: '__ocean__', kind: 'ocean', x: 0, y: 0, code: 'o', fill: OCEAN }, // 9
    item('add', cellAt(1, 0)), // 10
  ])), job(scene([])));
  assert.deepEqual(reply.overflow, { left: 2, top: 3, right: 6, bottom: 4.5 });
  assert.deepEqual(reply.beyondRight, [2, 4]);
  assert.deepEqual(reply.beyondBottom, [3, 4]);
  assert.deepEqual(reply.blend8, [5, 10]);
  assert.deepEqual(reply.ctOverflow, [6]);
  assert.deepEqual(reply.textFields, [8]);
  assert.deepEqual(empty.overflow, { left: 0, top: 0, right: 0, bottom: 0 });
  for (const key of ['beyondRight', 'beyondBottom', 'blend8', 'ctOverflow', 'textFields']) assert.deepEqual(empty[key], [], key);
});

test('identical previous output reports maxCellDiff 0, a changed one more', async (t) => {
  const { file, job, run } = await workspace(t, {
    rainbow: { frames: [rainbow(-3, -5, 27, 31)] },
    shadow: { frames: [quad(0, 0, 27, 31, 2)], blend: 3 },
  });
  const contents = scene([item('rainbow'), item('shadow', cellAt(2, 1))]);
  const first = job(contents);
  await run(first);
  const image = await read(first.output);
  // A previous image whose pixels in [x0, x1) × [y0, y1) have the channel moved by delta (cells, or raw pixels).
  const altered = async (name, changes) => {
    const data = Buffer.from(image.data);
    for (const [x0, y0, x1, y1, channel, delta] of changes) {
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data[(y * 70 + x) * 4 + channel] += delta;
    }
    await write(file(name), { ...image, data });
    return file(name);
  };
  const diff = async (previous) => (await run(job(contents, { previous })))[0].maxCellDiff;
  const cell = (cx, cy) => [3 + cx * 20, 5 + cy * 20, 23 + cx * 20, 25 + cy * 20];

  assert.equal(await diff(first.output), 0);
  // Blue of the opaque floor cell (1,0) moved by 8: 8 / 4 channels.
  assert.equal(await diff(await altered('cell.webp', [[...cell(1, 0), 2, 8]])), 2);
  // One pixel: the mean is over the cell's 400 pixels and four channels.
  assert.equal(await diff(await altered('pixel.webp', [[63 - 1, 5, 63, 6, 2, 16]])), 16 / 1600);
  // Differences do not cancel out, and the larger of two changed cells is reported, not their mean.
  assert.equal(await diff(await altered('both.webp', [[33, 5, 43, 25, 2, 8], [23, 5, 33, 25, 2, 40]])), (40 + 8) / 2 / 4);
  assert.equal(await diff(await altered('two.webp', [[...cell(1, 0), 2, 40], [...cell(2, 0), 2, 8]])), 10);
  assert.equal(await diff(await altered('two-reversed.webp', [[...cell(1, 0), 2, 8], [...cell(2, 0), 2, 40]])), 10);
  // Alpha counts: the shadowed opaque cell (2,1), the last one of the field.
  assert.equal(await diff(await altered('alpha.webp', [[...cell(2, 1), 3, -20]])), 5);
  // A transparent half of the J cell (1,1) that was faintly visible before.
  assert.equal(await diff(await altered('faint.webp', [[33, 25, 43, 45, 3, 40]])), 40 / 2 / 4);
  // The colour under alpha 0 is not a difference: a PNG keeps it, the encoder of the new image writes any colour.
  const tinted = Buffer.from(image.data);
  let transparent = 0;
  for (let j = 0; j < tinted.length; j += 4) if (tinted[j + 3] === 0 && ++transparent) tinted.set([200, 100, 50], j);
  assert.ok(transparent > 400, `${transparent} transparent pixels`);
  await sharp(tinted, { raw: { width: 70, height: 56, channels: 4 } }).png().toFile(file('tinted.png'));
  assert.equal(await diff(file('tinted.png')), 0);
  // Only the field counts: the margins on every side change here.
  assert.equal(await diff(await altered('margin.webp', [
    [0, 5, 3, 25, 3, -100], [3, 0, 23, 5, 3, -100], [63, 25, 70, 56, 3, 100], [43, 45, 63, 56, 3, 100],
  ])), 0);
  // An image of another size cannot be compared cell by cell: the largest possible difference.
  await write(file('larger.webp'), { width: 71, height: 56, data: Buffer.alloc(71 * 56 * 4) });
  assert.equal(await diff(file('larger.webp')), 255);
  await write(file('turned.webp'), { width: 56, height: 70, data: image.data });
  assert.equal(await diff(file('turned.webp')), 255);
  // The file being replaced can be the previous one.
  const again = job(contents, { previous: await altered('in-place.webp', [[...cell(1, 0), 2, 8]]) });
  again.output = again.previous;
  assert.equal((await run(again))[0].maxCellDiff, 2);
  assert.ok((await read(again.output)).data.equals(image.data));
});

test('a previous image that cannot be read is an error', async (t) => {
  const { file, job, run } = await workspace(t, { wall: { frames: [quad(0, 0, 20, 20, 0)] } });
  fs.writeFileSync(file('broken.webp'), 'not an image');
  const missing = job(scene([item('wall')]), { previous: file('missing.webp') });
  const broken = job(scene([item('wall')]), { previous: file('broken.webp') });
  const replies = await run(missing, broken, job(scene([item('wall')]), { previous: null }));
  for (const [k, name] of ['missing.webp', 'broken.webp'].entries()) {
    assert.deepEqual(Object.keys(replies[k]), ['id', 'output', 'error']);
    assert.match(replies[k].error, new RegExp(`Previous image .*${name}`));
  }
  assert.equal(replies[2].maxCellDiff, null);
  assert.ok(!fs.existsSync(missing.output));
  assert.ok(!fs.existsSync(broken.output));
});

test('a failing job does not stop the ones after it', async (t) => {
  const { file, job, run } = await workspace(t, { wall: { frames: [quad(0, 0, 20, 20, 0)] } });
  const absent = { scene: file('absent.json'), output: file('out/absent.webp') };
  const broken = job('{"id": 5,');
  const size = job(scene([], { id: 8, w: 4, floor: ['0000', '0000'] }));
  const good = job(scene([item('wall')], { id: 9 }));
  const replies = await run(absent, broken, size, good);
  assert.deepEqual(replies.map(({ id, output }) => [id, output]),
    [[null, absent.output], [null, broken.output], [8, size.output], [9, good.output]]);
  assert.match(replies[0].error, /ENOENT/);
  assert.match(replies[1].error, /JSON/);
  assert.equal(replies[2].error, 'Output format v1 has no 4x2');
  assert.equal(replies[3].error, undefined);
  assert.deepEqual(fs.readdirSync(file('out')), [path.basename(good.output)]);
});

test('an atlas with other pixels stops the whole run', async (t) => {
  const { options, job } = await workspace(t, { wall: { frames: [quad(0, 0, 20, 20, 0)] } });
  const work = job(scene([item('wall')]));
  await assert.rejects(async () => {
    for await (const reply of renderJobs(sharp, [work], { ...options, atlasSha256: '0'.repeat(64) })) assert.fail(JSON.stringify(reply));
  }, /sha256/);
  assert.ok(!fs.existsSync(work.output));
});

test('the command prints one reply per line and exits 1 when a job failed', async (t) => {
  const { file, options, job, run } = await workspace(t, { wall: { frames: [quad(0, 0, 20, 20, 0)] } });
  const bad = job(scene([item('nope')], { id: 1 }));
  const good = job(scene([item('wall')], { id: 2 }));
  const script = path.join(__dirname, '../scripts/render.cjs');
  const flags = ['--library', options.library, '--atlas', options.atlas, '--atlas-sha256', options.atlasSha256, '--format', options.format];
  const command = (jobs, args = flags) => {
    fs.writeFileSync(file('jobs.json'), JSON.stringify(jobs));
    return spawnSync(process.execPath, [script, ...args, file('jobs.json')], { encoding: 'utf8' });
  };
  const lines = (stdout) => stdout.trimEnd().split('\n').map((line) => JSON.parse(line));
  const mixed = command([bad, good]);
  assert.equal(mixed.status, 1);
  assert.deepEqual(lines(mixed.stdout), await run(bad, good));
  assert.equal(lines(mixed.stdout)[0].error, 'Item 0 (nope) is not in the library');
  const fine = command([good]);
  assert.equal(fine.status, 0, fine.stderr);
  assert.equal(lines(fine.stdout).length, 1);
  const none = command([]);
  assert.deepEqual([none.status, none.stdout], [0, '']);
  for (const [result, message] of [
    [command([good], flags.slice(2)), /Usage: node render\.cjs/],
    [command([good], [...flags.slice(0, 4), ...flags.slice(6)]), /Usage: node render\.cjs/],
    [command({ jobs: [good] }), /array/],
    [command([good], flags.map((value) => (value === options.atlasSha256 ? '0'.repeat(64) : value))), /sha256/],
  ]) {
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, message);
  }
});
