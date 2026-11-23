const test = require('node:test');
const assert = require('node:assert/strict');
const { classify } = require('../scripts/review_sheets.cjs');

test('maps are new, changed or the same by hash, and unrendered maps are left out', () => {
  const items = [
    { id: 1, name: 'A', status: 'ready', file: 'event/map/1.webp', appearance: { baseTheme: 'Default' } },
    { id: 2, name: 'B', status: 'review', file: 'review/event/map/2.webp', appearance: { baseTheme: 'Hub' } },
    { id: 3, name: 'C', status: 'ready', file: 'event/map/3.webp', appearance: { baseTheme: 'Default' } },
    { id: 4, name: 'D', status: 'missing' },
  ];
  const registered = { 1: { sha256: 'aa' }, 2: null, 3: { sha256: 'cc' } };
  const hashOf = file => ({ 'event/map/1.webp': 'aa', 'review/event/map/2.webp': 'bb', 'event/map/3.webp': 'zz' })[file];
  assert.deepEqual(classify(items, registered, hashOf).map(c => [c.id, c.change, c.baseTheme]),
    [[1, 'same', 'Default'], [2, 'new', 'Hub'], [3, 'changed', 'Default']]);
});
