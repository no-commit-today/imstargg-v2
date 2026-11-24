const test = require('node:test');
const assert = require('node:assert/strict');
const { terrainArt } = require('../scripts/materials.cjs');
const sharp = require('../scripts/sharp.cjs');

async function tile(kind, theme, mask, variant = 0, symbol = '', band = 0) {
  const art = terrainArt(kind, theme, mask, variant, symbol, band);
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24">' + art + '</svg>';
  return sharp(Buffer.from(svg)).removeAlpha().raw().toBuffer();
}
function pixel(bytes, x, y) {
  return [...bytes.subarray((y * 24 + x) * 3, (y * 24 + x) * 3 + 3)];
}

test('masonry repeats complete square blocks while water joins at internal boundaries', async () => {
  for (const kind of ['wall', 'solid-wall', 'crate']) {
    const standalone = await tile(kind, 'stadium', 15);
    assert.deepEqual(await tile(kind, 'stadium', 0), standalone, kind);
    assert.notDeepEqual(pixel(standalone, 0, 0), pixel(standalone, 4, 4), kind);
    assert.notDeepEqual(pixel(standalone, 8, 6), pixel(standalone, 8, 20), kind);
  }
  const open = await tile('water', 'canyon', 0);
  const island = await tile('water', 'canyon', 15);
  const water = pixel(open, 12, 12);
  assert.deepEqual(pixel(open, 0, 0), water);
  assert.deepEqual(pixel(island, 12, 12), water);
  assert.notDeepEqual(pixel(island, 0, 0), water);
});

test('green and dry grass have three upright tips and a shaded base', async () => {
  for (const theme of ['canyon', 'badlands', 'mine', 'glacier']) {
    const grass = await tile('bush', theme, 15);
    assert.deepEqual(pixel(grass, 4, 2), pixel(grass, 12, 2));
    assert.deepEqual(pixel(grass, 12, 2), pixel(grass, 20, 2));
    assert.notDeepEqual(pixel(grass, 12, 2), pixel(grass, 8, 2));
    assert.notDeepEqual(pixel(grass, 12, 2), pixel(grass, 12, 20));
    assert.notDeepEqual(pixel(grass, 12, 20), pixel(grass, 12, 23));
  }
  assert.notDeepEqual(await tile('bush', 'badlands', 15), await tile('bush', 'canyon', 15));
});

test('raw symbols retain mine crystals and invisible blockers without changing unknown terrain', async () => {
  const rock = await tile('wall', 'mine', 15, 2, 'M');
  assert.notDeepEqual(await tile('wall', 'mine', 15, 2, 'X'), rock);
  assert.deepEqual(await tile('wall', 'mine', 15, 2), rock);
  assert.notDeepEqual(await tile('wall', 'courtyard', 15, 2, 'T'), await tile('wall', 'courtyard', 15, 2, 'M'));
  const metal = await tile('solid-wall', 'stadium', 15, 0, 'I');
  const outsideGoal = await tile('solid-wall', 'stadium', 15, 0, 'J');
  assert.notDeepEqual(outsideGoal, metal);
  assert.deepEqual(outsideGoal, await tile('ground', 'stadium', 15));
  assert.deepEqual(await tile('water', 'glacier', 15, 0, 'V'), await tile('ground', 'glacier', 15));
  assert.notDeepEqual(await tile('water', 'glacier', 15, 0, 'V'), await tile('water', 'glacier', 15, 0, 'W'));
  assert.deepEqual(await tile('unmapped-terrain', 'stadium', 0, 3), await tile('ground', 'stadium', 0, 3));
});

test('raised props can be composited across rows without covering the floor with a rectangle', async () => {
  for (const kind of ['bush', 'regrowing-bush', 'barrel', 'fragile', 'bumper', 'fence']) {
    const art = terrainArt(kind, 'stadium', 15, 2, '', 0, 0, true);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24">' + art + '</svg>';
    const data = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
    assert.ok(data[3] < 16, kind);
    assert.equal(data[(12 * 24 + 12) * 4 + 3], 255, kind);
  }
  assert.equal(terrainArt('solid-wall', 'stadium', 15, 2, 'J', 0, 0, true), '');
  assert.equal(terrainArt('water', 'glacier', 15, 2, 'V', 0, 0, true), '');
});

test('props stand on the same floor band as their neighbours', async () => {
  for (const theme of ['mine', 'stadium', 'glacier', 'canyon']) {
    const first = await tile('ground', theme, 0, 0, '', 0);
    const second = await tile('ground', theme, 0, 0, '', 1);
    const prop = await tile('barrel', theme, 15, 5, 'C', 1);
    assert.notDeepEqual(pixel(first, 0, 0), pixel(second, 0, 0), theme);
    assert.deepEqual(pixel(prop, 0, 0), pixel(second, 0, 0), theme);
  }
});

test('environment palettes distinguish brick, metal, crystal and themed containers', async () => {
  const material = (kind, theme, symbol) => tile(kind, theme, 15, 0, symbol);
  assert.notDeepEqual(await material('solid-wall','canyon','I'), await material('solid-wall','stadium','I'));
  assert.notDeepEqual(await material('wall','mine','M'), await material('wall','mine','X'));
  assert.notDeepEqual(await material('barrel','stadium','C'), await material('barrel','stadiumModern','C'));
  assert.deepEqual(await material('clutter','canyon','D'), await material('ground','canyon','.'));
  assert.notDeepEqual(await material('clutter','canyon',''), await material('ground','canyon','.'));
});

test('rooftop and hub fences are drawn, never left as bare floor', async () => {
  for (const theme of ['rooftop', 'rooftopPink']) {
    assert.notDeepEqual(await tile('fence',theme,15,0,'N'), await tile('ground',theme,15,0,'.'));
  }
});

test('Scrapyard pipes and Temple skull panels leave the measured space above their caps', async () => {
  async function raised(kind, theme, mask, symbol) {
    const art = terrainArt(kind, theme, mask, 0, symbol, 0, 0, true);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="36"><g transform="scale(1 1.5)">${art}</g></svg>`;
    const data = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
    return (x,y) => [...data.subarray((y*24+x)*4,(y*24+x)*4+4)];
  }
  const straight = await raised('fence','scrapyard',5,'N');
  const end = await raised('fence','scrapyard',11,'N');
  assert.equal(straight(12,10)[3],0);
  assert.equal(end(12,6)[3],0);
  assert.ok(end(12,11)[3] > 200);
  assert.ok(straight(0,23)[1] > straight(0,23)[0] + 65);
  const bend = await raised('fence','scrapyard',3,'N');
  assert.ok(bend(0,24)[3] > 200 && bend(12,35)[3] > 200);
  assert.ok(bend(23,12)[3] < 60);
  const panel = await raised('wall','temple',15,'X');
  assert.equal(panel(12,4)[3],0);
  assert.ok(panel(12,6)[3] > 200);
  assert.ok(panel(12,11)[1] > panel(12,11)[2] + 90);
});

test('movement panels repeat nine lamps with different acceleration and slowdown colours', async () => {
  for (const kind of ['speed', 'slow']) {
    const panel = await tile(kind, 'canyon', 15);
    const lamp = pixel(panel, 5, 5);
    assert.deepEqual(lamp, pixel(panel, 19, 19));
    assert.notDeepEqual(lamp, pixel(panel, 8, 5));
    assert.notDeepEqual(lamp, pixel(panel, 12, 12));
    if (kind === 'speed') assert.ok(lamp[1] > lamp[0]);
    else assert.ok(lamp[0] > lamp[1]);
  }
});

test('the payload belt connects its blue centre and red guards through bends and terminals', async () => {
  const horizontal = await tile('track', 'canyon', 5);
  const vertical = await tile('track', 'canyon', 10);
  const elbow = await tile('track', 'canyon', 9);
  const end = await tile('track', 'canyon', 11);
  const center = pixel(horizontal, 0, 12);
  assert.deepEqual(pixel(vertical, 12, 0), center);
  assert.deepEqual(pixel(elbow, 23, 12), center);
  assert.deepEqual(pixel(elbow, 12, 23), center);
  assert.deepEqual(pixel(end, 12, 23), center);
  assert.deepEqual(pixel(horizontal, 0, 3), [255,0,0]);
  assert.notDeepEqual(pixel(end, 12, 1), center);
});

test('fragile tiles use the same skull in mine and badlands and blue candles in mortuary', async () => {
  const art = theme => terrainArt('fragile', theme, 15, 0, 'B', 0, 0, true);
  assert.equal(art('badlands'), art('mine'));
  assert.notEqual(art('canyon'), art('badlands'));
  const candles = await tile('fragile', 'mortuary', 15);
  const wax = pixel(candles, 6, 18);
  assert.ok(wax[2] > wax[0] && wax[2] > wax[1]);
});

test('both pairs of spikes stand over visible floor at their tips', async () => {
  const trap = await tile('spikes', 'canyon', 15);
  const floor = await tile('ground', 'canyon', 15);
  for (const y of [6, 16]) {
    assert.notDeepEqual(pixel(trap, 6, y), pixel(floor, 6, y));
    assert.deepEqual(pixel(trap, 12, y), pixel(floor, 12, y));
    assert.notDeepEqual(pixel(trap, 17, y), pixel(floor, 17, y));
  }
});

const dominant = (bytes) => {                      // 바닥이 아닌 픽셀의 평균색
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < bytes.length; i += 3) { r += bytes[i]; g += bytes[i + 1]; b += bytes[i + 2]; n++; }
  return [r / n, g / n, b / n];
};

test('air hockey grass is pink and its blocks are blue with a red rim', async () => {
  const [r, g, b] = dominant(await tile('bush', 'glacier', 0));
  assert.ok(r > b && b > g && r > 170, 'pink grass');
  const wall = await tile('wall', 'glacier', 15, 0, 'X');
  const [wr, wg, wb] = pixel(wall, 12, 6);                       // 윗면
  assert.ok(wb > wr + 40 && wb > wg, 'blue top');
  const [er, eg, eb] = pixel(wall, 1, 6);                        // 테
  assert.ok(er > eb + 60 && er > eg + 60, 'red rim');
});

test('air hockey crates are cones, not wooden boxes', async () => {
  assert.notDeepEqual(await tile('crate', 'glacier', 15), await tile('crate', 'canyon', 15));
  const [r, g, b] = pixel(await tile('crate', 'glacier', 15), 6, 12);
  assert.ok(r > g + 30 && b > g + 20, 'purple cone');
});

test('rooftop seats and barrels are purple and blue, and the fence is a solid box', async () => {
  const [sr, sg, sb] = dominant(await tile('crate', 'rooftop', 15));
  assert.ok(sb > sr && sb > sg + 30, 'purple-blue seat');
  const [br, bg, bb] = dominant(await tile('barrel', 'rooftop', 15));
  assert.ok(bb > br + 20 && bb > bg, 'blue barrel');
  const fence = await tile('fence', 'rooftop', 15);
  const floor = await tile('ground', 'rooftop', 15);
  let covered = 0;
  for (let i = 0; i < fence.length; i += 3) if (fence[i] !== floor[i] || fence[i + 1] !== floor[i + 1] || fence[i + 2] !== floor[i + 2]) covered++;
  assert.ok(covered > 24 * 24 * 0.6, 'the fence covers most of its cell');
});

// Fence masks: 5 is inside an east–west run, 13 its western end (joined only to the east), 10 inside a north–south run.
test('the hub fence is a dark green hedge on a purple base, not a grey rail', async () => {
  const hedge = (colour, mask, tolerance = 48) => share('fence', 'rooftopPink', 'N', colour, tolerance, mask);
  // The old rail was translucent, so its grey is counted on the floor among the pixels the fence changes.
  const floor = await tile('ground', 'rooftopPink', 15);
  const grey = async mask => {
    const fence = await tile('fence', 'rooftopPink', mask, 0, 'N');
    let changed = 0, near = 0;
    for (let i = 0; i < fence.length; i += 3) {
      if (fence[i] === floor[i] && fence[i + 1] === floor[i + 1] && fence[i + 2] === floor[i + 2]) continue;
      changed++;
      if (Math.abs(fence[i] - 181) <= 48 && Math.abs(fence[i + 1] - 170) <= 48 && Math.abs(fence[i + 2] - 188) <= 48) near++;
    }
    return near / changed;
  };
  for (const mask of [5, 13, 10]) {
    assert.ok(await hedge([0, 128, 88], mask) > .3, `green hedge (mask ${mask})`);
    assert.ok(await grey(mask) < .02, `no grey rail (mask ${mask})`);
  }
  assert.ok(await hedge([40, 16, 136], 5, 32) > .08, 'purple base along a run');
  assert.ok(await hedge([40, 16, 136], 10, 32) > .08, 'purple sides along a north–south run');
});

test('the coin factory fence is a studded navy-grey slab with an orange line', async () => {
  const slab = (colour, mask, tolerance) => share('fence', 'factory', 'N', colour, tolerance, mask);
  assert.ok(await slab([88, 96, 136], 5, 16) > .2, 'navy-grey top');
  assert.ok(await slab([128, 128, 176], 5, 16) > .1, 'pale studs');
  assert.ok(await slab([48, 56, 88], 5, 16) > .1, 'darker navy front');
  assert.ok(await slab([160, 80, 8], 5, 40) > .03, 'orange line at the foot');
  assert.ok(await slab([128, 128, 176], 10, 16) > .15, 'two rows of studs along a north–south run');
  const art = mask => terrainArt('fence', 'factory', mask, 0, 'N', 0, 0, true);
  assert.notEqual(art(13), art(5), 'the end of a run is rounded');
});

test('the brawl ball arena fence is hazard panels between face posts', async () => {
  const arena = (colour, mask, tolerance) => share('fence', 'stadiumModern', 'N', colour, tolerance, mask);
  const art = mask => terrainArt('fence', 'stadiumModern', mask, 0, 'N', 0, 0, true);
  assert.notEqual(art(13), art(5), 'the open end differs from the inside of the run');
  assert.ok(await arena([200, 200, 224], 5, 32) > .25, 'lavender arch panel');
  assert.ok(await arena([240, 160, 8], 5, 48) > .04, 'yellow hazard stripes inside the run');
  assert.ok(await arena([152, 216, 24], 5, 40) < .01, 'no face inside the run');
  assert.ok(await arena([152, 216, 24], 13, 40) > .1, 'green face on the end post');
  assert.ok(await arena([56, 80, 208], 13, 40) > .05, 'blue base under the face');
  assert.ok(await arena([240, 160, 8], 13, 48) < .01, 'no hazard stripes on the end post');
  assert.ok(await arena([152, 216, 24], 10, 40) < .01, 'a plain link inside a north–south run');
  assert.ok(await arena([200, 200, 224], 10, 32) > .25, 'the link is lavender');
});

// Share of an element's own opaque pixels within `tolerance` (per channel) of an evidence colour.
async function share(kind, theme, symbol, [r, g, b], tolerance = 48, mask = 15) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24">' + terrainArt(kind, theme, mask, 0, symbol, 0, 0, true) + '</svg>';
  const data = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
  let own = 0, near = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue;
    own++;
    if (Math.abs(data[i] - r) <= tolerance && Math.abs(data[i + 1] - g) <= tolerance && Math.abs(data[i + 2] - b) <= tolerance) near++;
  }
  return own ? near / own : 0;
}

test('a fence running north to south is a thin rail between its end posts', async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24">' + terrainArt('fence', 'canyon', 10, 0, 'N', 0, 0, true) + '</svg>';
  const data = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
  const alpha = (x, y) => data[(y * 24 + x) * 4 + 3];
  assert.equal(alpha(2, 12), 0); assert.equal(alpha(21, 12), 0);
  assert.equal(alpha(12, 12), 255);
});

test('each tile set has its own rope fence', async () => {
  const rope = (theme, colour) => share('rope-fence', theme, 'a', colour, 48, 5);   // 5: joined east and west
  assert.ok(await rope('mine', [68, 68, 85]) > .2, 'mine: dark grey posts');
  assert.ok(await rope('mine', [51, 51, 136]) > .05, 'mine: blue rope');
  assert.ok(await rope('rooftopPink', [102, 51, 0]) > .1, 'hub: brown-gold posts');
  assert.ok(await rope('rooftopPink', [238, 102, 34]) > .04, 'hub: orange rope');
  assert.ok(await rope('factory', [34, 51, 85]) > .15, 'coin factory: navy posts and rope');
  assert.ok(await rope('glacier', [170, 51, 68]) > .06, 'air hockey: red posts');
  assert.ok(await rope('glacier', [221, 85, 119]) > .02, 'air hockey: pink rope');
  assert.ok(await rope('canyon', [51, 51, 136]) < .01, 'the default rope stays gold');
});

test('a fence standing alone is one small thin post', async () => {
  const opaque = async mask => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24">' + terrainArt('fence', 'canyon', mask, 0, 'N', 0, 0, true) + '</svg>';
    const data = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
    return (x, y) => data[(y * 24 + x) * 4 + 3];
  };
  const count = alpha => [...Array(24 * 24)].filter((_, i) => alpha(i % 24, Math.floor(i / 24)) === 255).length;
  const alpha = await opaque(15);
  // Fence_0000 is 12 of 20 px wide, so only the outer fifths of the cell stay empty.
  assert.equal(alpha(3, 12), 0); assert.equal(alpha(20, 12), 0);
  assert.ok([...Array(24)].some((_, y) => alpha(12, y) === 255));
  assert.ok(count(alpha) < count(await opaque(11)) / 2);
});

test('the hub tile set is pink stone, pink boxes, navy mailboxes and bins', async () => {
  const hub = (kind, symbol, colour) => share(kind, 'rooftopPink', symbol, colour);
  assert.ok(await hub('wall', 'M', [238, 136, 153]) > .25, 'wall 1');
  assert.ok(await hub('wall', 'X', [238, 153, 170]) > .15, 'wall 2');
  assert.ok(await hub('wall', 'T', [40, 30, 120]) > .15, 'mailbox');
  assert.ok(await hub('crate', 'Y', [255, 153, 170]) > .15, 'box');
  assert.ok(await hub('barrel', 'C', [51, 34, 119]) > .15, 'bin');
  assert.ok(await hub('fragile', 'B', [119, 34, 0]) > .12, 'barricade');
  const art = symbol => terrainArt('wall', 'rooftopPink', 15, 0, symbol, 0, 0, true);
  assert.notEqual(art('M'), art('X'));
  assert.ok(await share('wall', 'canyon', 'M', [238, 136, 153]) < .05, 'the default wall is not pink');
});

// Every element a tile set redraws must differ from the default art, or a lost branch would pass unseen.
test('a redrawn element differs from the default art', () => {
  const kinds = { M: 'wall', X: 'wall', T: 'wall', Y: 'crate', C: 'barrel', B: 'fragile', W: 'water', a: 'rope-fence', N: 'fence' };
  const redrawn = {
    rooftopPink: ['M', 'X', 'T', 'Y', 'C', 'B', 'a', 'N'],
    factory: ['M', 'X', 'T', 'Y', 'C', 'B', 'W', 'a', 'N'],
    arcade: ['X', 'T', 'C'],
    rooftop: ['M', 'X'],
    stadium: ['X'],
    stadiumModern: ['X', 'T', 'B', 'N'],
    mine: ['a'],
    glacier: ['a'],
  };
  // A run along a row (mask 5) shows a rope or a fence between its posts; the end of a run (13) shows its post.
  const masks = { a: [5], N: [5, 13], W: [0] };
  for (const [style, symbols] of Object.entries(redrawn)) {
    for (const symbol of symbols) {
      for (const mask of masks[symbol] ?? [15]) {
        const art = theme => terrainArt(kinds[symbol], theme, mask, 0, symbol, 0, 0, true);
        assert.notEqual(art(style), art('canyon'), `${style} ${kinds[symbol]} ${symbol} (mask ${mask})`);
      }
    }
  }
});

test('the coin factory tile set is coin stacks, gem boxes, orbs and navy water', async () => {
  const factory = (kind, symbol, colour) => share(kind, 'factory', symbol, colour);
  assert.ok(await factory('wall', 'M', [238, 170, 34]) > .2, 'coin stack');
  assert.ok(await factory('wall', 'X', [238, 187, 238]) > .08, 'pale egg');
  assert.ok(await factory('wall', 'X', [238, 170, 34]) < .1, 'the egg is not gold');
  assert.ok(await factory('wall', 'T', [34, 51, 85]) > .08, 'navy pot');
  assert.ok(await factory('crate', 'Y', [170, 68, 204]) > .08, 'purple gems');
  assert.ok(await factory('crate', 'Y', [221, 119, 17]) > .06, 'orange box');
  assert.ok(await factory('barrel', 'C', [221, 85, 221]) > .08, 'pink orb');
  assert.ok(await factory('fragile', 'B', [255, 187, 85]) > .06, 'lamp');
  const water = await tile('water', 'factory', 0);
  const [r, g, b] = pixel(water, 12, 12);
  assert.ok(r < 40 && g < 70 && b > 40 && b < 110, 'navy water');
});

test('arcade machines, arrow boxes and baskets are three different things', async () => {
  const arcade = (kind, symbol, colour) => share(kind, 'arcade', symbol, colour);
  assert.ok(await arcade('wall', 'X', [238, 153, 0]) > .15, 'yellow machine');
  assert.ok(await arcade('wall', 'T', [255, 102, 0]) > .12, 'orange arrow box');
  assert.ok(await arcade('barrel', 'C', [136, 68, 0]) > .12, 'brown basket');
  const art = [['wall', 'X'], ['wall', 'T'], ['barrel', 'C']].map(([kind, symbol]) => terrainArt(kind, 'arcade', 15, 0, symbol, 0, 0, true));
  assert.equal(new Set(art).size, 3);
});

test('rooftop walls are air conditioners and flower pots', async () => {
  assert.ok(await share('wall', 'rooftop', 'M', [102, 102, 187]) > .14, 'blue-violet unit');
  assert.ok(await share('wall', 'rooftop', 'M', [238, 136, 0]) > .04, 'yellow fan');
  assert.ok(await share('wall', 'rooftop', 'X', [221, 102, 170]) > .12, 'pink flowers');
  assert.ok(await share('wall', 'rooftop', 'X', [119, 34, 0]) > .05, 'brown pot');
});

test('the grass field has leafy crates and the arena has tyres, shrubs and cones', async () => {
  assert.ok(await share('wall', 'stadium', 'X', [34, 170, 51]) > .15, 'leaves');
  assert.ok(await share('wall', 'stadium', 'X', [153, 85, 51]) > .05, 'crate under the leaves');
  assert.ok(await share('wall', 'stadiumModern', 'X', [40, 40, 55]) > .35, 'black tyres');
  assert.ok(await share('wall', 'stadiumModern', 'T', [34, 153, 51]) > .3, 'green shrub');
  assert.ok(await share('wall', 'stadiumModern', 'T', [153, 153, 255]) > .08, 'lavender pot');
  assert.ok(await share('fragile', 'stadiumModern', 'B', [221, 119, 0]) > .1, 'orange cone');
  assert.ok(await share('wall', 'stadiumModern', 'M', [40, 40, 55]) < .1, 'wall 1 stays lavender stone');
});
