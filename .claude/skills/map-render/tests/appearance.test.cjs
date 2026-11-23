const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const sharp = require('../scripts/sharp.cjs');
const { appearance, fallbackTheme, identifyPalette } = require('../scripts/appearance.cjs');

test('same mode can have different permanent environments', () => {
  assert.equal(fallbackTheme({ environment: 'Mine' }, 'canyon'), 'mine');
  assert.equal(fallbackTheme({ environment: 'DefaultShowdown' }, 'canyon'), 'badlands');
  assert.equal(fallbackTheme({ environment: 'Grassfield' }, 'mine'), 'stadium');
  assert.equal(fallbackTheme({ environment: 'Unknown' }, 'mine'), 'mine');
});

test('recognizes reference colours with both alternating floor samples and distinguishes vegetation', () => {
  const counts = (color, n=60) => new Map([[color,n]]);
  const floor = [counts(0xec9e6f), counts(0xf9a675)];
  assert.equal(identifyPalette(floor, { F: counts(0xe06c14) }, 'canyon'), 'badlands');
  assert.equal(identifyPalette(floor, { F: counts(0x10741c) }, 'badlands'), 'canyon');
  assert.equal(identifyPalette([counts(0x5b4150), counts(0x604454)], {}, 'stadium'), 'mine');
  assert.equal(identifyPalette([counts(0x111111), counts(0x030303)], {}, 'mine'), null);
  assert.equal(identifyPalette([counts(0xec9e6f,1), counts(0xf9a675,1)], {}, 'mine'), null);
});

test('uses the framed playfield for CSV palettes, with fallback for an unreadable optional image', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'map-reference-'));
  t.after(() => fs.rm(dir, {recursive:true, force:true}));
  const n=7, frame=1, pitch=15, width=(n+2*frame)*pitch, raw=Buffer.alloc(width*width*3,255);
  for(let y=0;y<n*pitch;y++) for(let x=0;x<n*pitch;x++){
    const color = ((Math.floor(x/pitch)+Math.floor(y/pitch))%2) ? 0x604454 : 0x5b4150;
    raw.writeUIntBE(color,((y+pitch)*width+x+pitch)*3,3);
  }
  const file=path.join(dir,'source.png'), layout={sourceType:'game-csv',environment:'Default',rows:Array(n).fill('.'.repeat(n))};
  await sharp(raw,{raw:{width,height:width,channels:3}}).png().toFile(file);
  const style=await appearance(layout,'canyon',file);
  assert.equal(style.theme,'mine'); assert.equal(style.referenceFamily,'regular');
  assert.match(style.referenceSha256,/^[0-9a-f]{64}$/);
  assert.equal((await appearance({...layout,sourceType:'screenshot'},'canyon',file)).theme,'canyon');
  await fs.writeFile(file,'not an image');
  assert.equal((await appearance(layout,'canyon',file)).reason,'unreadable-reference');
});
