const test = require('node:test');
const assert = require('node:assert/strict');
const { appearance } = require('../scripts/appearance.cjs');

test('the tile set picks the look and the theme row gives the floor', () => {
  assert.deepEqual(appearance({ sourceType: 'game-csv', environment: 'Hub', themeArt: { tileSet: 'hub_', floor: [158, 85, 113] } }, 'mine'),
    { theme: 'rooftopPink', source: 'tile-set', environment: 'Hub', tileSet: 'hub_', floor: ['#96516b', '#9e5571'] });
});

test('a tile set without art keeps the theme floor on the default elements', () => {
  assert.deepEqual(appearance({ sourceType: 'game-csv', environment: 'PuzzleWorld', themeArt: { tileSet: 'puzzleworld_', floor: [68, 70, 154] } }, 'mine'),
    { theme: 'canyon', source: 'tile-set', environment: 'PuzzleWorld', tileSet: 'puzzleworld_', floor: ['#414392', '#44469a'] });
});

test('a missing preview colour keeps the look’s own floor', () => {
  assert.deepEqual(appearance({ sourceType: 'game-csv', environment: 'Mine', themeArt: { tileSet: 'mine_', floor: null } }, 'canyon'),
    { theme: 'mine', source: 'tile-set', environment: 'Mine', tileSet: 'mine_' });
});

test('a layout without theme art falls back to the mode look', () => {
  assert.deepEqual(appearance({ sourceType: 'screenshot', environment: 'unknown' }, 'stadium'),
    { theme: 'stadium', source: 'mode', environment: 'unknown' });
});
