const { test } = require('node:test');
const assert = require('node:assert/strict');
const { knownObjects, objectArt, goalBanner, goalNet } = require('../scripts/tiles.cjs');
const sharp = require('../scripts/sharp.cjs');

async function sprite(object, variant = 0) {
  const art = objectArt(object, variant);
  assert.doesNotMatch(art, /undefined|NaN/);
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24">${art}</svg>`)).ensureAlpha().raw().toBuffer();
}

test('every registered object paints a distinct sprite', async () => {
  const kinds = [...knownObjects];
  const art = await Promise.all(kinds.map(kind => sprite({ kind })));
  art.forEach((pixels, index) => assert.ok(pixels.some((value, i) => i % 4 === 3 && value > 0), kinds[index]));
  assert.equal(new Set(art.map(image => image.toString('base64'))).size, kinds.length);
});

test('the Bounty pickup has six blue tips and lit facets above its shadow', async () => {
  const art = objectArt({ kind: 'bounty-star' });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -26 40 60" width="160" height="240">${art}</svg>`;
  const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const pixel = (x, y) => {
    const start = (Math.floor((y + 26) * 4) * info.width + Math.floor((x + 8) * 4)) * 4;
    return data.subarray(start, start + 4);
  };
  const at = (degrees, radius) => {
    const angle = degrees * Math.PI / 180;
    return pixel(12 + radius * Math.cos(angle), -5 + radius * Math.sin(angle));
  };
  const isBlue = ([r, g, b, a]) => a > 215 && b > r + 110 && b > g + 15;
  for (const angle of [-90, -30, 30, 90, 150, 210]) {
    assert.ok(isBlue(at(angle, 14.3)), `missing blue tip at ${angle}°`);
    assert.ok(!isBlue(at(angle + 30, 14.3)), `missing notch after ${angle}°`);
  }
  const upperLeft = at(-120, 7), right = at(0, 7), lowerRight = at(60, 7);
  assert.ok(upperLeft[1] > right[1] + 18 && right[1] > lowerRight[1] + 30, 'light upper-left and dark lower-right facets');
  assert.ok(pixel(12, 19)[3] > 0 && pixel(12, 19)[3] < 100, 'translucent ground shadow');
});

const side = 360, origin = 160;
function paint(art) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}"><g transform="translate(${origin} ${origin})">${art}</g></svg>`;
  return sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
}

async function bounds(art) {
  const pixels = await paint(art);
  const xs = [], ys = [];
  for (let i = 0; i < side * side; i++) {
    if (pixels[i * 4 + 3] < 50) continue;
    xs.push(i % side - origin);
    ys.push(Math.floor(i / side) - origin);
  }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

// Draws `box` (in art units) at one pixel per unit and reads a pixel by its unit coordinates.
async function raster(art, { left, top, width, height }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${left} ${top} ${width} ${height}">${art}</svg>`;
  const pixels = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
  return (x, y) => {
    const start = (Math.floor(y - top) * width + Math.floor(x - left)) * 4;
    return [...pixels.subarray(start, start + 4)];
  };
}

// The colour at the middle of the drawing's opaque extent.
async function centreColour(art) {
  const [left, top, right, bottom] = await bounds(art);
  const x = Math.round((left + right) / 2) + origin, y = Math.round((top + bottom) / 2) + origin;
  const pixels = await paint(art);
  return [...pixels.subarray((y * side + x) * 4, (y * side + x) * 4 + 3)];
}

test('object footprints use the anchor and scale of the playing grid', async () => {
  const cases = [
    [{ kind: 'spawn', team: 'red' }, [-9, -9, 32, 32]],
    [{ kind: 'ball' }, [-4, -8, 27, 27]],
    [{ kind: 'gem-mine' }, [-11, -10, 34, 35]],
    [{ kind: 'safe' }, [-12, -28, 36, 28]],
    [{ kind: 'teleport', channel: 'c' }, [-1, -1, 47, 48]],
    [{ kind: 'jump', direction: 'n' }, [0, 0, 45, 50]],
    [{ kind: 'zone' }, [-72, -72, 95, 95]],
  ];
  for (const [object, expected] of cases) {
    const actual = await bounds(objectArt(object));
    assert.ok(actual.every((value, i) => Math.abs(value - expected[i]) <= 3),
      `${object.kind}: ${actual} expected near ${expected}`);
  }
});

test('team presents, minecarts and treasure plates occupy their measured cells', async () => {
  const cases = [
    [{ kind: 'gift-base-area', team: 'red' }, [-32,-32,55,55]],
    [{ kind: 'gift-base', team: 'red' }, [-5,-15,28,37]],
    [{ kind: 'cart', team: 'blue' }, [-8,-9,31,28]],
    [{ kind: 'plate' }, [-12,-12,35,38]],
    [{ kind: 'exit' }, [9,7,86,87]],
  ];
  for (const [object, expected] of cases) {
    const actual = await bounds(objectArt(object));
    assert.ok(actual.every((v, i) => Math.abs(v - expected[i]) <= 3), `${object.kind}: ${actual} expected near ${expected}`);
  }
  for (const kind of ['gift-base-area', 'gift-base', 'cart']) {
    const red = await sprite({ kind, team: 'red' }), blue = await sprite({ kind, team: 'blue' });
    assert.notDeepEqual(red, blue, kind);
  }
});

test('Basket Brawl side diagrams span the three-point arc and face the court', async () => {
  assert.ok(knownObjects.has('basket-side'));
  assert.ok(knownObjects.has('exit'));
  const blue = await bounds(objectArt({ kind: 'basket-side', team: 'blue' }));
  const red = await bounds(objectArt({ kind: 'basket-side', team: 'red' }));
  assert.ok(blue[2] >= 136 && blue[2] <= 142 && red[0] >= -119 && red[0] <= -112);
  assert.ok(blue[1] < -111 && blue[3] > 135);
  assert.deepEqual([red[1], red[3]], [blue[1], blue[3]]);
});

test('Arena headquarters, towers and neutral camp signs retain their distinct grid footprints', async () => {
  const examples = [
    ['base', [-39,-50,61,66]],
    ['tower', [-24,-28,47,49]],
    ['arena-creep', [-65,-65,88,88]],
    ['arena-boss', [-65,-65,88,88]],
  ];
  for (const [kind, expected] of examples) {
    const actual = await bounds(objectArt({ kind, team: 'blue' }));
    assert.ok(actual.every((v, i) => Math.abs(v - expected[i]) <= 4), `${kind}: ${actual} expected near ${expected}`);
  }
  for (const kind of ['tower','base']) {
    assert.notEqual(objectArt({ kind, team: 'red' }), objectArt({ kind, team: 'blue' }));
  }
});

test('one banner spans the goal and places both end posts in the same orientation', async () => {
  const rect = await bounds(goalBanner({ team: 'red', axis: 'horizontal', length: 6 }));
  assert.ok(rect[0] < 0 && rect[2] > 144 && rect[1] < 2 && rect[3] > 70);
  const left = await bounds(goalBanner({ team: 'blue', axis: 'vertical', length: 3 }));
  const right = await bounds(goalBanner({ team: 'red', axis: 'vertical', length: 3 }));
  assert.ok(left[2] > 70 && right[0] < -70 && left[3] > 72 && right[3] > 72);
});

test('all eight jump directions and all four teleporter channels remain distinct', async () => {
  for (const group of [
    ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'].map(direction => ({ kind: 'jump', direction })),
    ['c', 'd', 'e', 'f'].map(channel => ({ kind: 'teleport', channel })),
  ]) {
    const images = await Promise.all(group.map(o => sprite(o)));
    assert.equal(new Set(images.map(image => image.toString('base64'))).size, group.length);
  }
});

test('the hockey puck is not the ball', () => {
  assert.notEqual(objectArt({ kind: 'puck' }, 0, 'glacier'), objectArt({ kind: 'ball' }, 0, 'glacier'));
});

test('the ball follows the theme: leather by default, a white football in the arena', async () => {
  const leather = objectArt({ kind: 'ball' }, 0, 'stadium', { ball: 'classic' });
  const football = objectArt({ kind: 'ball' }, 0, 'stadiumModern', { ball: 'football' });
  assert.equal(objectArt({ kind: 'ball' }, 0, 'stadium'), leather);
  assert.notEqual(football, leather);
  const [r, g, b] = await centreColour(football);              // 공의 밝은 면 한가운데
  assert.ok(r > 200 && g > 200 && b > 200, 'white panel');
});

test('the hockey puck has a red centre, a yellow ring and a rim of red and blue', async () => {
  const at = await raster(objectArt({ kind: 'puck' }, 0, 'glacier', { ball: 'football' }), { left: -6, top: -10, width: 36, height: 40 });
  const [r, g, b] = at(12, 8);
  assert.ok(r > 150 && g < 120 && b < 120, 'red centre');
  const ring = [...Array(8)].map((_, i) => at(12 + 6 + i, 8));
  assert.ok(ring.some(([r, g, b]) => r > 200 && g > 150 && b < 120), 'yellow ring');
  const rim = [0, 45, 90, 135, 180, 225, 270, 315].map(d => at(Math.round(12 + 12.4 * Math.cos(d * Math.PI / 180)), Math.round(8.3 + 12.4 * Math.sin(d * Math.PI / 180))));
  assert.ok(rim.some(([r, g, b]) => b > 150 && b > r + 40), 'a blue stretch of the rim');
  assert.ok(rim.some(([r, g, b]) => r > 150 && r > b + 40), 'a red stretch of the rim');
});

test('each gem spawn name has its own art and an unknown name falls back to spawn_hole', async () => {
  const names = ['spawn_hole', 'retropolis_spawn_hole', 'hub_spawn_hole', 'coinfactory_spawn_hole', 'airhockey_spawn_hole'];
  const art = names.map(gemSpawn => objectArt({ kind: 'gem-mine' }, 0, 'canyon', { gemSpawn }));
  assert.equal(new Set(art).size, names.length);
  assert.equal(objectArt({ kind: 'gem-mine' }, 0, 'canyon', { gemSpawn: 'brand_new_hole' }), art[0]);
});

test('the net goal spans the same posts as the banner and is tinted by team', async () => {
  for (const team of ['red', 'blue']) {
    const net = goalNet({ team, axis: 'horizontal', length: 6 });
    assert.doesNotMatch(net, /undefined|NaN/);
    assert.deepEqual((await bounds(net)).slice(0, 2).map(Math.round), (await bounds(goalBanner({ team, axis: 'horizontal', length: 6 }))).slice(0, 2).map(Math.round));
  }
  assert.notEqual(goalNet({ team: 'red', axis: 'horizontal', length: 6 }), goalNet({ team: 'blue', axis: 'horizontal', length: 6 }));
});

test('the upper football goal is seen from behind', async () => {
  const width = 6 * 24;
  const at = await raster(goalNet({ team: 'red', length: 6 }), { left: -12, top: 0, width: width + 24, height: 66 });
  const red = ([r, g, b, a]) => a > 200 && r > 150 && g < 100 && b < 110;
  const leftmost = y => { for (let x = -12; x < width / 2; x++) if (red(at(x, y))) return x; return Infinity; };
  const opening = y => { for (let x = width / 2; x >= -12; x--) if (red(at(x, y))) return x; return -Infinity; };
  assert.ok(opening(56) <= opening(48) - 4, 'the opening between the posts widens towards the ground');
  assert.ok(leftmost(56) >= leftmost(8) + 2, 'the outer edge of the posts narrows inwards towards the ground');
  assert.ok([...Array(20)].some((_, i) => red(at(width / 2, 26 + i))), 'a bar joins the posts at mid height');
  assert.ok(![...Array(14)].some((_, i) => red(at(width / 2, 2 + i))), 'the net, not a crossbar, is at the top');
  assert.ok(at(width / 2, 58)[3] < 130, 'below the bar only a soft shadow lies between the posts');
});

test('boss signs and bomb pickups retain their mode-specific footprint', async () => {
  const boss = { kind: 'boss-spawn', team: 'red' };
  const skull = await bounds(objectArt({ ...boss, mode: 'BigGame' }, 0, 'canyon'));
  const robot = await bounds(objectArt({ ...boss, mode: 'BossFight' }, 0, 'badlands'));
  const takedown = await bounds(objectArt({ ...boss, mode: 'Takedown' }, 0, 'badlands'));
  assert.ok(robot[2] - robot[0] > skull[2] - skull[0] + 30);
  assert.deepEqual(takedown, robot.map(v => v - 24));
  const bomb = await bounds(objectArt({ kind: 'bomb' }, 0, 'scrapyard'));
  assert.ok(bomb[1] < -7 && bomb[2] > 23);
});

test('out-of-bounds variants shade every pixel while keeping the mapped terrain visible', async () => {
  const images = await Promise.all([0, 1, 2].map(variant => sprite({ kind: 'out-of-bounds' }, variant)));
  for (const image of images) assert.ok(image.every((value, i) => i % 4 !== 3 || (value >= 9 && value <= 20)));
  assert.equal(new Set(images.map(image => image.toString('base64'))).size, images.length);
});

test('goal fabric joins its back and front cells on the correct edge in each orientation', async () => {
  const edges = { n: [[12, 23], [12, 0]], s: [[12, 0], [12, 23]], w: [[23, 12], [0, 12]], e: [[0, 12], [23, 12]] };
  for (const [back, [rearEdge, frontEdge]] of Object.entries(edges)) {
    const segment = { team: 'blue', back, axis: 'ns'.includes(back) ? 'horizontal' : 'vertical' };
    const rear = await sprite({ ...segment, kind: 'goal-back' });
    const front = await sprite({ ...segment, kind: 'goal' });
    for (const [image, [x, y]] of [[rear, rearEdge], [front, frontEdge]]) {
      const [r, , b, a] = image.subarray((y * 24 + x) * 4);
      assert.ok(b > r && a === 255, `open seam facing ${back}`);
    }
    const [x, y] = frontEdge;
    assert.equal(rear[(y * 24 + x) * 4 + 3], 0, `back extends across full cell facing ${back}`);
  }
});
