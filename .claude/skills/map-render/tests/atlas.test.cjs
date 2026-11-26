const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const sharp = require('../scripts/sharp.cjs');
const { atlasPixels, rgbaSha256 } = require('../scripts/atlas.cjs');

test('atlasPixels returns raw RGBA and the hash covers every byte', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-'));
  const file = path.join(dir, 'a.png');
  await sharp({ create: { width: 2, height: 1, channels: 3, background: { r: 10, g: 20, b: 30 } } }).png().toFile(file);
  const { width, height, data } = await atlasPixels(sharp, file);
  assert.deepEqual([width, height, data.length], [2, 1, 8]);
  assert.deepEqual([...data.subarray(0, 4)], [10, 20, 30, 255]);
  assert.notEqual(rgbaSha256(data), rgbaSha256(Buffer.from([...data.subarray(0, 7), 0])));
  fs.rmSync(dir, { recursive: true });
});

// Insert an iCCP chunk after IHDR without touching the pixels (sharp's withIccProfile converts them).
function tagPng(png, profile) {
  const zlib = require('node:zlib');
  const body = Buffer.concat([Buffer.from('p3\0\0'), zlib.deflateSync(profile)]);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write('iCCP', 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(Buffer.concat([head.subarray(4), body])), 0);
  const ihdrEnd = 8 + 8 + 13 + 4;
  return Buffer.concat([png.subarray(0, ihdrEnd), head, body, crc, png.subarray(ihdrEnd)]);
}

test('a PNG with an embedded colour profile hashes the same as the untagged pixels', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-icc-'));
  const raw = Buffer.from([200, 40, 90, 255, 10, 250, 128, 200]);
  const options = { raw: { width: 2, height: 1, channels: 4 } };
  const profile = (await sharp(raw, options).withIccProfile('p3').png().toBuffer().then((b) => sharp(b).metadata())).icc;
  const plain = path.join(dir, 'plain.png');
  const tagged = path.join(dir, 'tagged.png');
  const png = await sharp(raw, options).png().toBuffer();
  fs.writeFileSync(plain, png);
  fs.writeFileSync(tagged, tagPng(png, profile));
  assert.equal((await sharp(tagged).metadata()).hasProfile, true);
  const a = await atlasPixels(sharp, plain);
  const b = await atlasPixels(sharp, tagged);
  assert.deepEqual([...a.data], [...raw]);
  assert.deepEqual([...b.data], [...a.data]);
  assert.equal(rgbaSha256(b.data), rgbaSha256(a.data));
  // Without ignoreIcc the tagged file would read differently, so the test does exercise the option.
  const honoured = await sharp(tagged).ensureAlpha().raw().toBuffer();
  assert.notDeepEqual([...honoured], [...raw]);
  fs.rmSync(dir, { recursive: true });
});
