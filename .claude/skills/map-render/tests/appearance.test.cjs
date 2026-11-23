const test = require('node:test');
const assert = require('node:assert/strict');
const { appearance, styleOf } = require('../scripts/appearance.cjs');

test('the base theme alone picks the look, whatever the current theme is', () => {
  const style = appearance({ sourceType: 'game-csv', environment: 'KatanaKingdomRebuilt', baseTheme: 'Default', baseThemeStep: 4,
    themeArt: { floor: [249, 166, 117] } }, 'mine');
  assert.deepEqual(style, { theme: 'canyon', source: 'base-theme', baseTheme: 'Default', baseThemeStep: 4,
    currentTheme: 'KatanaKingdomRebuilt', floor: ['#ed9e6f', '#f9a675'] });
});

test('every base theme in the reference file has a look', () => {
  const { events } = require('../references/base-themes.json');
  for (const name of new Set(Object.values(events).map(e => e.theme))) assert.ok(styleOf(name), name);
  assert.equal(styleOf('BBArenaVolley'), 'stadiumModern');
  assert.equal(styleOf('PuzzleWorld'), undefined);
});

test('a missing preview colour keeps the look’s own floor', () => {
  const style = appearance({ sourceType: 'game-csv', environment: 'Mine', baseTheme: 'Mine', baseThemeStep: 1, themeArt: { floor: null } }, 'canyon');
  assert.equal(style.theme, 'mine');
  assert.equal(style.floor, undefined);
});

test('a screenshot-only layout falls back to the mode look', () => {
  assert.deepEqual(appearance({ sourceType: 'screenshot', environment: 'unknown' }, 'stadium'),
    { theme: 'stadium', source: 'mode', currentTheme: 'unknown' });
});

test('an unmapped base theme is an error, not a silent default', () => {
  assert.throws(() => appearance({ sourceType: 'game-csv', baseTheme: 'PuzzleWorld', environment: 'PuzzleWorld', themeArt: {} }, 'canyon'),
    /No look for base theme PuzzleWorld/);
});
