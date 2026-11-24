const test = require('node:test');
const assert = require('node:assert/strict');
const { lookFor, missingArt } = require('../scripts/tilesets.cjs');

test('each drawn tile set names its style', () => {
  const names = ['', 'mine_', 'hub_', 'oasis_', 'bbarena_', 'arcade_', 'rooftop_', 'coinfactory_', 'airhockey_'];
  assert.deepEqual(names.map(name => lookFor(name, 'Any').style),
    ['canyon', 'mine', 'rooftopPink', 'stadium', 'stadiumModern', 'arcade', 'rooftop', 'factory', 'glacier']);
});

test('the default tile set keeps wheat grass for showdown themes only', () => {
  for (const theme of ['DefaultShowdown', 'IslandShowdown', 'DefaultLargeShowdown']) assert.equal(lookFor('', theme).style, 'badlands');
  assert.equal(lookFor('', 'Default').style, 'canyon');
});

test('a tile set without art is not guessed', () => {
  assert.equal(lookFor('puzzleworld_', 'PuzzleWorld'), null);
  assert.equal(missingArt('puzzleworld_', 'PuzzleWorld', 'M.F'), 'No art for tile set puzzleworld_');
  assert.equal(missingArt('', 'Default', 'MXTYCFBa'), null);
});

test('elements not yet matched to evidence are named in character order', () => {
  assert.equal(missingArt('airhockey_', 'AirHockey', 'TB.M'), 'No verified art for B, T in tile set airhockey_');
  assert.equal(missingArt('airhockey_', 'AirHockey', 'MXYF.'), null);
  assert.equal(lookFor('', 'Default').unverified, '');
});

test('rope fences are drawn for the tile sets with evidence', () => {
  for (const name of ['mine_', 'hub_', 'coinfactory_', 'airhockey_']) assert.ok(!lookFor(name, 'Any').unverified.includes('a'), name);
  for (const name of ['bbarena_', 'arcade_', 'rooftop_']) assert.ok(lookFor(name, 'Any').unverified.includes('a'), name);
});

test('the hub tile set has verified art for every element', () => {
  assert.equal(lookFor('hub_', 'Hub').unverified, '');
});

test('the coin factory tile set has verified art for every element', () => {
  assert.equal(lookFor('coinfactory_', 'CoinFactory').unverified, '');
});

test('the arcade and rooftop tile sets leave only the elements without evidence unverified', () => {
  assert.equal(lookFor('arcade_', 'ArcadeShowdown').unverified, 'a');
  assert.equal(lookFor('rooftop_', 'Rooftop').unverified, 'Ba');
});

test('the grass field leaves nothing unverified and the arena only its rope fence', () => {
  assert.equal(lookFor('oasis_', 'Grassfield').unverified, '');
  assert.equal(lookFor('bbarena_', 'BBArena').unverified, 'a');
});
