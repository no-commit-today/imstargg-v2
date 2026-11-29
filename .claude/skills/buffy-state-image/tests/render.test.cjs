const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const sharp = require('../scripts/sharp.cjs');
const { loadAtlas, renderItems, writeWebp, difference } = require('../scripts/render.cjs');

// Premultiplied texels, one per column: opaque white, half-transparent red, opaque (10, 200, 90), opaque black.
const TEXELS = [[255, 255, 255, 255], [128, 0, 0, 128], [10, 200, 90, 255], [0, 0, 0, 255]];
const ATLAS = { width: TEXELS.length, height: 1, data: Buffer.from(TEXELS.flat()) };
const ATLASES = { 'buddy:0': ATLAS };
const IDENTITY = [255, 255, 255, 255, 0, 0, 0];

// A quad in strip order that samples texel k everywhere.
function quad(x0, y0, x1, y1, k = 0, extra = {}) {
  const u = (k + 0.5) / TEXELS.length;
  return {
    atlas: 'buddy', texture: 0, color: IDENTITY, blend: 0,
    points: [[x0, y0, u, 0.5], [x1, y0, u, 0.5], [x0, y1, u, 0.5], [x1, y1, u, 0.5]],
    ...extra,
  };
}

const pixel = (image, x, y) => [...image.data.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 4)];

test('an opaque white square is drawn in place and the transparent edge is cut', () => {
  const image = renderItems([quad(10, 20, 14, 24)], ATLASES);
  assert.equal(image.width, 8);
  assert.equal(image.height, 8);
  assert.deepEqual(pixel(image, 0, 0), [255, 255, 255, 255]);
  assert.deepEqual(pixel(image, 7, 7), [255, 255, 255, 255]);
});

test('scale sets the pixels per unit', () => {
  const image = renderItems([quad(0, 0, 4, 4)], ATLASES, { scale: 3 });
  assert.deepEqual([image.width, image.height], [12, 12]);
});

test('a colour transform maps the straight colour', () => {
  const image = renderItems([quad(0, 0, 4, 4, 0, { color: [0, 0, 0, 255, 35, 0, 68] })], ATLASES);
  assert.deepEqual(pixel(image, 3, 3), [35, 0, 68, 255]);
});

test('a half-transparent texel comes out as a straight colour', () => {
  const image = renderItems([quad(0, 0, 4, 4, 1)], ATLASES);
  assert.deepEqual(pixel(image, 3, 3), [255, 0, 0, 128]);
});

test('alpha multiplier scales the alpha', () => {
  const image = renderItems([quad(0, 0, 4, 4, 0, { color: [255, 255, 255, 128, 0, 0, 0] })], ATLASES);
  assert.deepEqual(pixel(image, 3, 3), [255, 255, 255, 128]);
});

test('a mask group erases the content outside the mask shape', () => {
  const group = { mask: [quad(0, 0, 2, 4)], content: [quad(0, 0, 4, 4, 2)] };
  const image = renderItems([group], ATLASES);
  assert.deepEqual([image.width, image.height], [4, 8]);
  assert.deepEqual(pixel(image, 0, 0), [10, 200, 90, 255]);
  assert.deepEqual(pixel(image, 3, 7), [10, 200, 90, 255]);
});

test('a mask group keeps the mask shape itself out of the picture', () => {
  const group = { mask: [quad(0, 0, 8, 8, 0)], content: [quad(2, 2, 4, 4, 2)] };
  const image = renderItems([group], ATLASES);
  assert.deepEqual([image.width, image.height], [4, 4]);
  assert.deepEqual(pixel(image, 0, 0), [10, 200, 90, 255]);
});

// Mask texels: transparent, faint (alpha 25, like the masks of the star power buffy border), opaque; then the content.
const MASK_TEXELS = [[0, 0, 0, 0], [25, 25, 25, 25], [255, 255, 255, 255], [10, 200, 90, 255]];
const MASK_ATLASES = { 'buddy:0': { width: MASK_TEXELS.length, height: 1, data: Buffer.from(MASK_TEXELS.flat()) } };

test('a mask clips by coverage: a faint mask texel keeps the content as fully as an opaque one', () => {
  for (const k of [1, 2]) {
    const image = renderItems([{ mask: [quad(0, 0, 4, 4, k)], content: [quad(0, 0, 4, 4, 3)] }], MASK_ATLASES);
    assert.deepEqual(pixel(image, 4, 4), [10, 200, 90, 255], `mask texel ${k}`);
  }
});

test('a transparent mask texel hides the content', () => {
  const group = { mask: [quad(0, 0, 2, 4, 0), quad(2, 0, 4, 4, 1)], content: [quad(0, 0, 4, 4, 3)] };
  const image = renderItems([group], MASK_ATLASES);
  // The left half, under the transparent texel, is gone, so the cut picture is the right half only.
  assert.deepEqual([image.width, image.height], [4, 8]);
  assert.deepEqual(pixel(image, 0, 0), [10, 200, 90, 255]);
});

test('blend 8 adds to the colour below and clamps at 255', () => {
  const add = { color: [0, 0, 0, 255, 35, 0, 68], blend: 8 };
  const image = renderItems([quad(0, 0, 4, 4, 2), quad(0, 0, 4, 4, 0, add)], ATLASES);
  assert.deepEqual(pixel(image, 3, 3), [45, 200, 158, 255]);
  const clamped = renderItems([quad(0, 0, 4, 4, 2), quad(0, 0, 4, 4, 0, { blend: 8 })], ATLASES);
  assert.deepEqual(pixel(clamped, 3, 3), [255, 255, 255, 255]);
});

test('blend 8 over nothing draws nothing visible', () => {
  assert.throws(() => renderItems([quad(0, 0, 4, 4, 0, { blend: 8 })], ATLASES), /nothing/i);
});

test('an unknown blend stops', () => {
  assert.throws(() => renderItems([quad(0, 0, 4, 4, 0, { blend: 3 })], ATLASES), /blend/i);
});

test('a five-point strip fills all three triangles', () => {
  const u = 0.5 / TEXELS.length;
  const item = {
    atlas: 'buddy', texture: 0, color: IDENTITY, blend: 0,
    points: [[0, 0, u, 0.5], [4, 0, u, 0.5], [0, 4, u, 0.5], [4, 4, u, 0.5], [0, 8, u, 0.5]],
  };
  const image = renderItems([item], ATLASES);
  assert.deepEqual([image.width, image.height], [8, 15]);
  assert.equal(pixel(image, 1, 10)[3], 255);
  assert.equal(pixel(image, 6, 14)[3], 0);
});

test('nothing drawn is an error', () => {
  assert.throws(() => renderItems([], ATLASES), /nothing/i);
});

test('a missing atlas stops', () => {
  assert.throws(() => renderItems([quad(0, 0, 4, 4)], {}), /buddy:0/);
});

test('bilinear sampling blends neighbouring texels', () => {
  const item = quad(0, 0, 4, 4);
  // Halfway between texel 0 (white) and texel 3 (black) centres is not reachable; use texel 2 and 3 midpoint.
  const u = 3 / TEXELS.length;
  for (const p of item.points) p[2] = u;
  const image = renderItems([item], ATLASES);
  assert.deepEqual(pixel(image, 3, 3), [5, 100, 45, 255]);
});

test('loadAtlas keeps the stored premultiplied bytes', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buffy-atlas-'));
  const file = path.join(dir, 'tex.png');
  await sharp(ATLAS.data, { raw: { width: 4, height: 1, channels: 4 } }).png().toFile(file);
  const atlas = await loadAtlas(file);
  assert.deepEqual([atlas.width, atlas.height], [4, 1]);
  assert.deepEqual([...atlas.data], [...ATLAS.data]);
});

test('loadAtlas keeps the stored bytes of a PNG that carries an ICC profile', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buffy-icc-'));
  const file = path.join(dir, 'tex.png');
  const source = Buffer.from([200, 40, 10, 255, 20, 90, 230, 255, 128, 0, 0, 128, 7, 100, 60, 255]);
  await sharp(source, { raw: { width: 4, height: 1, channels: 4 } }).withIccProfile('p3').png().toFile(file);
  assert.equal((await sharp(file).metadata()).hasProfile, true);
  // The bytes in the file, whatever the writer did to them; a plain read converts them with the profile.
  const stored = await sharp(file, { ignoreIcc: true }).ensureAlpha().raw().toBuffer();
  const converted = await sharp(file).ensureAlpha().raw().toBuffer();
  assert.notDeepEqual([...converted], [...stored]);
  const atlas = await loadAtlas(file);
  assert.deepEqual([...atlas.data], [...stored]);
});

test('writeWebp is lossless', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buffy-webp-'));
  const image = renderItems([quad(0, 0, 4, 4, 2), quad(2, 2, 6, 6, 1)], ATLASES);
  const file = path.join(dir, 'x.webp');
  const info = await writeWebp(image, file);
  assert.equal(info.width, image.width);
  assert.equal(info.height, image.height);
  assert.equal(info.bytes, fs.statSync(file).size);
  assert.match(info.sha256, /^[0-9a-f]{64}$/);
  const back = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(back.info.width, image.width);
  for (let i = 0; i < image.width * image.height; i++) {
    assert.equal(back.data[i * 4 + 3], image.data[i * 4 + 3]);
    if (image.data[i * 4 + 3] === 0) continue;
    assert.deepEqual([...back.data.subarray(i * 4, i * 4 + 3)], [...image.data.subarray(i * 4, i * 4 + 3)]);
  }
});

test('difference is 0 for equal pictures and large for white against black', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buffy-diff-'));
  const white = path.join(dir, 'white.webp');
  const black = path.join(dir, 'black.webp');
  await writeWebp(renderItems([quad(0, 0, 4, 4, 0)], ATLASES), white);
  await writeWebp(renderItems([quad(0, 0, 4, 4, 3)], ATLASES), black);
  assert.equal(await difference(white, white), 0);
  assert.ok(await difference(white, black) >= 190);
});

test('difference sees a shape that is missing', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buffy-diff-'));
  const black = path.join(dir, 'black.webp');
  const empty = path.join(dir, 'empty.webp');
  await writeWebp(renderItems([quad(0, 0, 4, 4, 3)], ATLASES), black);
  await sharp(Buffer.alloc(8 * 8 * 4), { raw: { width: 8, height: 8, channels: 4 } }).webp({ lossless: true }).toFile(empty);
  assert.ok(Math.abs(await difference(black, empty) - 63.75) < 0.5);
});

test('difference trims and fits, so the same shape at another size is equal', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buffy-diff-'));
  const small = path.join(dir, 'small.webp');
  const big = path.join(dir, 'big.webp');
  await writeWebp(renderItems([quad(0, 0, 4, 4, 0)], ATLASES), small);
  await writeWebp(renderItems([quad(10, 10, 30, 30, 0)], ATLASES), big);
  assert.ok(await difference(small, big) < 1);
});

test('CLI renders jobs, compares, and records a failed job without stopping', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buffy-cli-'));
  const tex = path.join(dir, 'tex0.png');
  await sharp(ATLAS.data, { raw: { width: 4, height: 1, channels: 4 } }).png().toFile(tex);
  const a = path.join(dir, 'a.webp');
  const b = path.join(dir, 'b.webp');
  const job = {
    atlases: { 'buddy:0': tex },
    jobs: [
      { id: 'a', items: [quad(0, 0, 4, 4, 0)], out: a },
      { id: 'empty', items: [], out: path.join(dir, 'empty.webp') },
      { id: 'b', items: [quad(0, 0, 4, 4, 3)], out: b },
    ],
    compare: [{ id: 'ab', a, b }],
  };
  const jobFile = path.join(dir, 'job.json');
  fs.writeFileSync(jobFile, JSON.stringify(job));
  const run = spawnSync('node', [path.join(__dirname, '../scripts/render.cjs'), jobFile], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const out = JSON.parse(run.stdout);
  assert.equal(out.jobs.length, 3);
  assert.deepEqual([out.jobs[0].id, out.jobs[0].width, out.jobs[0].height], ['a', 8, 8]);
  assert.match(out.jobs[0].sha256, /^[0-9a-f]{64}$/);
  assert.equal(out.jobs[1].id, 'empty');
  assert.match(out.jobs[1].error, /nothing/i);
  assert.equal(out.jobs[2].id, 'b');
  assert.ok(out.compare[0].difference >= 190);
});
