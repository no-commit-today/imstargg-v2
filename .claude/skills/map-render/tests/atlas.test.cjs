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
