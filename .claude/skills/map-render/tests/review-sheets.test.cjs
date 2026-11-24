const test = require('node:test');
const assert = require('node:assert/strict');
const { classify, counts, themeChanges } = require('../scripts/review_sheets.cjs');

test('maps are new, changed or the same by hash, and unrendered maps are left out', () => {
  const items = [
    { id: 1, name: 'A', status: 'ready', file: 'event/map/1.webp', environment: 'Default', issues: [], appearance: { tileSet: '' } },
    { id: 2, name: 'B', status: 'review', file: 'review/event/map/2.webp', environment: 'Hub', issues: [], appearance: { tileSet: 'hub_' } },
    { id: 3, name: 'C', status: 'ready', file: 'event/map/3.webp', environment: 'Default', issues: [], appearance: { tileSet: '' } },
    { id: 4, name: 'D', status: 'missing' },
  ];
  const registered = { 1: { sha256: 'aa' }, 2: null, 3: { sha256: 'cc' } };
  const hashOf = file => ({ 'event/map/1.webp': 'aa', 'review/event/map/2.webp': 'bb', 'event/map/3.webp': 'zz' })[file];
  assert.deepEqual(classify(items, registered, hashOf).map(c => [c.id, c.change, c.group, c.tileSet]),
    [[1, 'same', 'default', ''], [2, 'new', 'hub_', 'hub_'], [3, 'changed', 'default', '']]);
});

test('maps are grouped by tile set and maps without tile art are set apart', () => {
  const items = [
    { id: 1, name: 'A', status: 'ready', file: 'event/map/1.webp', environment: 'Default', issues: [], appearance: { tileSet: '' } },
    { id: 2, name: 'B', status: 'review', file: 'review/event/map/2.webp', environment: 'PuzzleWorld',
      issues: [{ kind: 'missing-tile-art', reason: 'No art for tile set puzzleworld_' }], appearance: { tileSet: 'puzzleworld_' } },
  ];
  const changes = classify(items, {}, () => 'x');
  assert.deepEqual(changes.map(c => [c.id, c.group, c.noArt, c.environment]),
    [[1, 'default', false, 'Default'], [2, 'puzzleworld_', true, 'PuzzleWorld']]);
  assert.deepEqual(counts(changes), { default: { new: 1, changed: 0, same: 0, noArt: 0 },
    puzzleworld_: { new: 0, changed: 0, same: 0, noArt: 1 } });
});

test('a previous manifest names the maps whose theme changed', () => {
  const now = [{ id: 1, environment: 'Default' }, { id: 2, environment: 'PuzzleWorld' }, { id: 3, environment: 'Hub' }];
  const before = [{ id: 1, environment: 'Default' }, { id: 2, environment: 'Hub' }];
  assert.deepEqual(themeChanges(now, before), [{ id: 2, from: 'Hub', to: 'PuzzleWorld' }]);
});
