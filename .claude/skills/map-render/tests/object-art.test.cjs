const { test } = require('node:test');
const assert = require('node:assert/strict');
const { knownObjects, objectArt, goalBanner } = require('../scripts/tiles.cjs');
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
  const regular = await bounds(art);
  const borderless = await bounds(objectArt({kind:'bounty-star'}, 0, 'canyon', 'borderless'));
  for (let i = 0; i < 4; i++) {
    assert.ok(Math.abs(borderless[i] - regular[i] - (i % 2 ? 21.7 : 3.6)) < 1,
      'the borderless export shifts the star and its shadow together');
  }
});

async function bounds(art) {
  const side = 360, origin = 160;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}"><g transform="translate(${origin} ${origin})">${art}</g></svg>`;
  const pixels = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
  const xs = [], ys = [];
  for (let i = 0; i < side * side; i++) {
    if (pixels[i * 4 + 3] < 50) continue;
    xs.push(i % side - origin);
    ys.push(Math.floor(i / side) - origin);
  }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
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

test('classic hockey and mine artwork follows the identified reference family and theme', () => {
  const puck = { kind: 'puck' }, mine = { kind: 'gem-mine' };
  assert.notEqual(objectArt(puck, 0, 'glacier', 'regular'), objectArt(puck, 0, 'glacier', 'other'));
  assert.notEqual(objectArt(puck, 0, 'glacier', 'regular'), objectArt({ kind: 'ball' }, 0, 'glacier', 'regular'));
  const themes = ['canyon', 'arcade', 'neon', 'temple'];
  assert.equal(new Set(themes.map(theme => objectArt(mine, 0, theme, 'regular'))).size, themes.length);
});

test('regular boss signs and bomb pickups retain their mode-specific footprint', async () => {
  const boss = { kind: 'boss-spawn', team: 'red' };
  const skull = await bounds(objectArt({ ...boss, mode: 'BigGame' }, 0, 'canyon', 'regular'));
  const robot = await bounds(objectArt({ ...boss, mode: 'BossFight' }, 0, 'badlands', 'regular'));
  const takedown = await bounds(objectArt({ ...boss, mode: 'Takedown' }, 0, 'badlands', 'regular'));
  assert.ok(robot[2] - robot[0] > skull[2] - skull[0] + 30);
  assert.deepEqual(takedown, robot.map(v => v - 24));
  const bomb = await bounds(objectArt({ kind: 'bomb' }, 0, 'scrapyard', 'regular'));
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
