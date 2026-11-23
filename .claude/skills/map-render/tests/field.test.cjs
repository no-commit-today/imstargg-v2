const test = require('node:test');
const assert = require('node:assert/strict');
const { outOfField } = require('../scripts/field.cjs');

const index = (rows, x, y) => y * rows[0].length + x;

test('J cells reachable from the border through J are outside; an enclosed J is not', () => {
  const rows = ['JJ.JJ', 'JJ.JJ', '.....', '..J..', '.....'];
  const { cells, crop } = outOfField(rows);
  assert.deepEqual([...cells].sort((a, b) => a - b), [0, 1, 3, 4, 5, 6, 8, 9]);
  assert.ok(!cells.has(index(rows, 2, 3)));
  assert.deepEqual(crop, { left: 0, top: 0, width: 5, height: 5 });   // 골대 옆만 비면 자르지 않는다
});

test('fully outside border rows and columns are trimmed', () => {
  const rows = ['JJJJ', 'JJJJ', 'J..J', 'J..J', 'JJJJ'];
  assert.deepEqual(outOfField(rows).crop, { left: 1, top: 2, width: 2, height: 2 });
});

test('a grid that is outside everywhere keeps its full size', () => {
  const rows = ['JJ', 'JJ'];
  const { cells, crop } = outOfField(rows);
  assert.equal(cells.size, 4);
  assert.deepEqual(crop, { left: 0, top: 0, width: 2, height: 2 });
});

test('grids without J are untouched', () => {
  const { cells, crop } = outOfField(['..', 'W.']);
  assert.equal(cells.size, 0);
  assert.deepEqual(crop, { left: 0, top: 0, width: 2, height: 2 });
});
