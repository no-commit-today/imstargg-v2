const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, writeFile, mkdir, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const sharp = require('../scripts/sharp.cjs');
const { run } = require('../scripts/compare.cjs');

test('an overhanging wall cannot teach calibration that brown masonry is an empty floor colour', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'map-align-'));
  t.after(() => rm(dir, { recursive:true, force:true }));
  const ref = path.join(dir,'reference');
  await mkdir(ref);
  const w=12, h=16, pitch=15, width=(w+2)*pitch, height=(h+2)*pitch;
  const rows = Array.from({length:h}, (_,y) => '.'.repeat(5)+(y%2 ? 'M' : '.').repeat(7));
  await writeFile(path.join(dir,'layout.json'),JSON.stringify({ rows, legend:{'.':'ground',M:'wall'}, objects:[] }));
  await writeFile(path.join(dir,'manifest.json'), JSON.stringify({items:[{id:1,width:w,height:h,layout:'layout.json',file:'map.png'}]}));
  await writeFile(path.join(ref,'manifest.json'),JSON.stringify({items:[{brawlStarsId:1,image:{width,height,storedName:'ref.png'}}]}));
  for(const walls of [true,false]) {
    const raw=Buffer.alloc(width*height*3);
    for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
      const col=Math.floor(x/pitch)-1, row=Math.floor(y/pitch)-1;
      const masonry=walls && (rows[row]?.[col]==='M' || (y%pitch>=pitch/3 && rows[row+1]?.[col]==='M'));
      raw.writeUIntBE(masonry?0x845020:(col+row)%2?0xf9a675:0xec9e6f,3*(y*width+x),3);
    }
    await sharp(raw,{raw:{width,height,channels:3}}).png().toFile(path.join(ref,'ref.png'));
    await sharp(raw,{raw:{width,height,channels:3}}).extract({left:pitch,top:pitch,width:w*pitch,height:h*pitch}).png().toFile(path.join(dir,'map.png'));
    const result=await run({baseline:dir,candidate:dir,reference:ref,output:path.join(dir,'scores.json')});
    assert.equal(result.rows.length,walls ? 1 : 0);
  }
});
