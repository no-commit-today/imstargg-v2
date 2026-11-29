const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const sharp = require('../scripts/sharp.cjs');
const { renderSheet, LABEL_WIDTH, labelLines, textWidth } = require('../scripts/sheet.cjs');

async function square(dir, name, rgb) {
  const file = path.join(dir, name);
  await sharp({ create: { width: 40, height: 40, channels: 4, background: { r: rgb[0], g: rgb[1], b: rgb[2], alpha: 1 } } }).png().toFile(file);
  return file;
}

test('the sheet size follows the rows and the cell size, and empty cells are drawn', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buffy-sheet-'));
  const red = await square(dir, 'red.png', [255, 0, 0]);
  const blue = await square(dir, 'blue.png', [0, 0, 255]);
  const out = path.join(dir, 'sheet.png');
  await renderSheet([
    { label: 'gadget 1 <a&b>', cells: [red, blue, null] },
    { label: '가젯 2', cells: [null, null, red] },
  ], out, { cell: 100 });
  const { data, info } = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.width, LABEL_WIDTH + 3 * 100);
  assert.equal(info.height, 2 * 100);
  const at = (x, y) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 3)];
  assert.deepEqual(at(LABEL_WIDTH + 50, 50), [255, 0, 0]);
  assert.deepEqual(at(LABEL_WIDTH + 150, 50), [0, 0, 255]);
  const gray = at(LABEL_WIDTH + 250, 50);
  assert.ok(gray[0] === gray[1] && gray[1] === gray[2] && gray[0] > 100 && gray[0] < 255, `gray ${gray}`);
  assert.deepEqual(at(LABEL_WIDTH + 2, 98), [255, 255, 255]);
});

test('the default cell is 120', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buffy-sheet-'));
  const out = path.join(dir, 'sheet.png');
  await renderSheet([{ label: 'x', cells: [null, null, null] }], out);
  const info = await sharp(out).metadata();
  assert.deepEqual([info.width, info.height], [LABEL_WIDTH + 360, 120]);
});

test('no rows is an error', async () => {
  await assert.rejects(renderSheet([], path.join(os.tmpdir(), 'never.png')), /row/i);
});

const LONG = '[보류] EL PRIMO hyperCharge 23000679 icon_overcharge_elprimo_1';

test('a long label is drawn on lines that stay left of the cells', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'buffy-sheet-'));
  const out = path.join(dir, 'sheet.png');
  await renderSheet([{ label: LONG, cells: [null, null, null] }], out);
  const { data, info } = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // Between the label column and the first gray box only the white background may show.
  for (let y = 0; y < info.height; y++) {
    for (let x = LABEL_WIDTH; x < LABEL_WIDTH + 6; x++) {
      const i = (y * info.width + x) * 4;
      assert.deepEqual([...data.subarray(i, i + 3)], [255, 255, 255], `text at ${x},${y}`);
    }
  }
});

test('label lines fit the column and keep every word', () => {
  for (const label of [LONG, 'x'.repeat(80), 'GUS gadget 23000513 icon_item_gus_1']) {
    const lines = labelLines(label);
    for (const line of lines) assert.ok(textWidth(line) <= LABEL_WIDTH - 12, `${line} is too wide`);
    assert.equal(lines.join('').replace(/\s/g, ''), label.replace(/\s/g, ''));
  }
  assert.deepEqual(labelLines(LONG).slice(-1), ['icon_overcharge_elprimo_1']);
});
