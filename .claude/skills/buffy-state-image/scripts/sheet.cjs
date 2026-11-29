// Review sheet: one row per item, three cells (current icon, default border compose, buffy state image) on
// white, the label at the left. An empty cell is a gray box.
'use strict';
const fs = require('node:fs');
const sharp = require('./sharp.cjs');

const LABEL_WIDTH = 200;
const PADDING = 6;
const GRAY = { r: 204, g: 204, b: 204, alpha: 1 };

const escapeXml = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

async function renderSheet(rows, out, { cell = 120 } = {}) {
  if (!rows.length) throw new Error('A sheet needs at least one row');
  const width = LABEL_WIDTH + 3 * cell;
  const height = rows.length * cell;
  const labels = rows.map(({ label }, r) => `<text x="${PADDING}" y="${r * cell + cell / 2 + 4}" font-size="13" fill="#000" font-family="Menlo, Helvetica, sans-serif">${escapeXml(label)}</text>`).join('');
  const base = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#fff"/>${labels}</svg>`);
  const inner = cell - 2 * PADDING;
  const layers = [];
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < 3; c++) {
      const file = rows[r].cells[c];
      const left = LABEL_WIDTH + c * cell + PADDING;
      const top = r * cell + PADDING;
      if (file === null || file === undefined) {
        layers.push({ input: await sharp({ create: { width: inner, height: inner, channels: 4, background: GRAY } }).png().toBuffer(), left, top });
        continue;
      }
      const picture = await sharp(file).resize({ width: inner, height: inner, fit: 'inside', withoutEnlargement: true }).png().toBuffer({ resolveWithObject: true });
      layers.push({
        input: picture.data,
        left: left + Math.floor((inner - picture.info.width) / 2),
        top: top + Math.floor((inner - picture.info.height) / 2),
      });
    }
  }
  await sharp(base).composite(layers).png().toFile(out);
}

module.exports = { renderSheet, LABEL_WIDTH };

if (require.main === module) {
  if (process.argv.length !== 4) {
    process.stderr.write('usage: node sheet.cjs <rows.json> <out.png>\n');
    process.exit(2);
  }
  renderSheet(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), process.argv[3]).catch((error) => {
    process.stderr.write(`${error.stack}\n`);
    process.exit(1);
  });
}
