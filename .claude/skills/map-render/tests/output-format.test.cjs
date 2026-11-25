const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { computeFormat, fieldBox } = require('../scripts/output_format.cjs');

const NONE = 0xFFFF;
const IDENTITY = [1, 0, 0, 1, 0, 0];
const at = (x, y) => [1, 0, 0, 1, x, y];

// A library of movie clips. Each entry is the clip's frames; a frame is null (empty), a box [x0, y0, x1, y1]
// (one quad) or the name of another entry (a nested clip). Every entry is exported.
function library(entries) {
  const L = { fe: [], banks: [{ matrices: [], colors: [] }], exports: {}, shapes: {}, movies: {}, textFields: [] };
  const names = Object.keys(entries);
  let shape = names.length;
  names.forEach((name, id) => {
    const movie = { children: [], blend: [], counts: [], feo: L.fe.length, bank: 0 };
    for (const frame of entries[name]) {
      movie.counts.push(frame === null ? 0 : 1);
      if (frame === null) continue;
      L.fe.push(movie.children.length, NONE, NONE);
      if (typeof frame === 'string') {
        movie.children.push(names.indexOf(frame));
      } else {
        const [x0, y0, x1, y1] = frame;
        L.shapes[shape] = [{ tex: 0, v: [[x0, y0, 0, 0], [x1, y0, 0, 0], [x0, y1, 0, 0], [x1, y1, 0, 0]] }];
        movie.children.push(shape++);
      }
    }
    L.movies[id] = movie;
    L.exports[name] = id;
  });
  return L;
}

const cell = (name, extra = {}) => ({ name, m: IDENTITY, footprint: [1, 1], sizes: null, ...extra });
const margins = (L, placeables) => Object.fromEntries(
  Object.entries(computeFormat(L, placeables).sizes).map(([size, { margin }]) => [size, Object.values(margin)]));

test('margins take the worst cell and absolute overflow per size', () => {
  const L = library({ wall: [[0, -5, 22, 20]], low: [[1, -3, 21, 20]], goal: [[0, -73, 180, 20]] });
  const placeables = {
    cell: [cell('wall'), cell('low')],
    absolute: [{ name: 'goal', m: at(120, 40), sizes: [[21, 33]] }],
    sizes: [[21, 33]],
  };
  assert.deepEqual(computeFormat(L, placeables), {
    version: 1,
    unit: 20,
    sizes: { '21x33': { margin: { left: 0, top: 33, right: 2, bottom: 0 }, image: [422, 693], field: [0, 33, 420, 660] } },
  });
  assert.equal(computeFormat(L, placeables, 2).version, 2);
});

test('each side rounds up on its own', () => {
  const L = library({ wall: [[-1.2, -2.5, 23.1, 24.01]], exact: [[-1, 0, 20, 20]] });
  const format = computeFormat(L, { cell: [cell('exact'), cell('wall')], absolute: [], sizes: [[2, 1]] });
  assert.deepEqual(format.sizes['2x1'], { margin: { left: 2, top: 3, right: 4, bottom: 5 }, image: [46, 28], field: [2, 3, 40, 20] });
  // A whole overflow is kept as it is, and art inside its cell needs no margin.
  assert.deepEqual(margins(L, { cell: [cell('exact')], absolute: [], sizes: [[2, 1]] }), { '2x1': [1, 0, 0, 0] });
});

test('cell overflow is measured from the footprint, after the matrix', () => {
  const L = library({ pad: [[-23, -20, 21, 20]], track: [[0, 0, 25, 20]], outside: [[0, 0, 60, 20]] });
  const sizes = [[21, 33]];
  // Two cells by two, drawn around their middle: [-3, 41] × [0, 40] in a 40×40 footprint.
  assert.deepEqual(margins(L, { cell: [cell('pad', { m: at(20, 20), footprint: [2, 2] })], absolute: [], sizes }), { '21x33': [3, 0, 1, 0] });
  // A quarter turn puts the 25 units along x onto y.
  assert.deepEqual(margins(L, { cell: [cell('track', { m: [0, 1, -1, 0, 20, 0] })], absolute: [], sizes }), { '21x33': [0, 0, 0, 5] });
  // The footprint's width and height are not interchangeable.
  assert.deepEqual(margins(L, { cell: [cell('outside', { footprint: [3, 1] })], absolute: [], sizes }), { '21x33': [0, 0, 0, 0] });
  assert.deepEqual(margins(L, { cell: [cell('outside', { footprint: [1, 3] })], absolute: [], sizes }), { '21x33': [0, 0, 40, 0] });
});

test('an absolute item only widens the sizes it is placed in', () => {
  const L = library({ wall: [[-1, -2, 23, 24]], goal: [[0, -430, 300, 20]] });
  const base = { cell: [cell('wall')], absolute: [], sizes: [[21, 33], [60, 60]] };
  const placed = { ...base, absolute: [{ name: 'goal', m: at(920, 420), sizes: [[60, 60]] }] };
  assert.deepEqual(computeFormat(L, placed).sizes['21x33'], computeFormat(L, base).sizes['21x33']);
  // Grid 1200×1200: the goal reaches y = -10 and x = 1220.
  assert.deepEqual(margins(L, placed), { '21x33': [1, 2, 3, 4], '60x60': [1, 10, 20, 4] });
  // A size is a width and a height: the same goal on a 60×33 grid does not count for 33×60 or 60×60.
  const sizes = [[33, 60], [60, 33], [60, 60]];
  assert.deepEqual(margins(L, { cell: [], absolute: [{ name: 'goal', m: at(920, 420), sizes: [[60, 33]] }], sizes }),
    { '33x60': [0, 0, 0, 0], '60x33': [0, 10, 20, 0], '60x60': [0, 0, 0, 0] });
});

test('a cell item with sizes only widens those sizes', () => {
  const L = library({ everywhere: [[0, -1, 20, 20]], hotzone: [[-61, -63, 80, 78]], unused: [[-500, 0, 20, 20]] });
  const placeables = {
    cell: [cell('everywhere'), cell('hotzone', { sizes: [[21, 33]] }), cell('unused', { sizes: [] })],
    absolute: [],
    sizes: [[17, 33], [21, 33], [33, 21]],
  };
  assert.deepEqual(margins(L, placeables), { '17x33': [0, 1, 0, 0], '21x33': [61, 63, 60, 58], '33x21': [0, 1, 0, 0] });
});

test('every frame counts, also those of nested clips', () => {
  const L = library({
    bouncer: [[0, 0, 20, 20], null, [-2, -4, 20, 20]],
    nested: ['inner'], // one frame of its own, three inside
    inner: [[0, 0, 20, 20], [0, 0, 20, 23], [0, 0, 25, 20]],
    // Frame t shows alternate[t mod 2] and, inside it, spin[t mod 3]: spin's frame 1 only appears at t = 4.
    alternate: ['spin', [0, 0, 20, 20]],
    spin: [[0, 0, 20, 20], [-9, 0, 20, 20], [0, 0, 20, 20]],
    empty: [null],
    frameless: [], // a clip without frames, shown inside another one, does not hide the rest
    holder: ['frameless', [0, 0, 20, 26]],
  });
  const of = (...names) => margins(L, { cell: names.map((name) => cell(name)), absolute: [], sizes: [[1, 1]] })['1x1'];
  assert.deepEqual(of('bouncer'), [2, 4, 0, 0]);
  assert.deepEqual(of('nested'), [0, 0, 5, 3]);
  assert.deepEqual(of('alternate'), [9, 0, 0, 0]);
  assert.deepEqual(of('empty'), [0, 0, 0, 0]);
  assert.deepEqual(of('frameless'), [0, 0, 0, 0]);
  assert.deepEqual(of('holder'), [0, 0, 0, 6]);
  assert.deepEqual(of('bouncer', 'nested', 'alternate', 'empty'), [9, 4, 5, 3]);
  // Absolute art too.
  assert.deepEqual(margins(L, { cell: [], absolute: [{ name: 'inner', m: at(0, 0), sizes: [[1, 1]] }], sizes: [[1, 1]] }), { '1x1': [0, 0, 5, 3] });
});

test('a placeable name missing from the library is an error', () => {
  const L = library({ wall: [[0, 0, 20, 20]] });
  assert.throws(() => computeFormat(L, { cell: [cell('wall'), cell('nope')], absolute: [], sizes: [[21, 33]] }), /nope is not in the library/);
  assert.throws(() => computeFormat(L, { cell: [], absolute: [{ name: 'gone', m: at(0, 0), sizes: [] }], sizes: [[21, 33]] }), /gone is not in the library/);
});

test('an unknown grid size is an error', () => {
  const L = library({ wall: [[-1, -2, 23, 24]] });
  const placeables = { cell: [cell('wall')], absolute: [], sizes: [[21, 33]] };
  const format = computeFormat(L, placeables);
  assert.deepEqual(fieldBox(format, 21, 33), { margin: { left: 1, top: 2, right: 3, bottom: 4 }, image: [424, 666], field: [1, 2, 420, 660] });
  assert.throws(() => fieldBox(format, 10, 12), { message: 'Output format v1 has no 10x12' });
  assert.throws(() => fieldBox(format, 33, 21), { message: 'Output format v1 has no 33x21' });
  assert.throws(() => fieldBox(computeFormat(L, placeables, 3), 10, 12), { message: 'Output format v3 has no 10x12' });
});

test('the command writes the format and names what sets each side', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'output-format-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const file = (name) => path.join(dir, name);
  const L = library({ wall: [[0, -5.5, 22, 20]], twin: [[0, -5.5, 20, 20]], zone: [[-61, 0, 20, 20]] });
  const placeables = { cell: [cell('wall'), cell('twin'), cell('zone', { sizes: [[21, 33]] })], absolute: [], sizes: [[17, 33], [21, 33]] };
  fs.writeFileSync(file('library.json'), JSON.stringify(L));
  fs.writeFileSync(file('placeables.json'), JSON.stringify(placeables));
  const script = path.join(__dirname, '../scripts/output_format.cjs');
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  const result = run('--library', file('library.json'), '--placeables', file('placeables.json'), '--out', file('format.json'));
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(fs.readFileSync(file('format.json'), 'utf8')), computeFormat(L, placeables));
  assert.equal(result.stdout, [
    '17x33: image 342x666, field [0, 6, 340, 660]',
    '  left 0',
    '  top 6 (5.5): wall, twin',
    '  right 2 (2): wall',
    '  bottom 0',
    '21x33: image 483x666, field [61, 6, 420, 660]',
    '  left 61 (61): zone',
    '  top 6 (5.5): wall, twin',
    '  right 2 (2): wall',
    '  bottom 0',
    '',
  ].join('\n'));
  const missing = run('--library', file('library.json'));
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Usage: node output_format\.cjs/);
});

test('the command writes a format of other sizes over a file only under a higher --version', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'output-format-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const file = (name) => path.join(dir, name);
  const L = library({ wall: [[0, -5.5, 22, 20]], wider: [[0, -5.5, 30, 20]] });
  const write = (name, value) => fs.writeFileSync(file(name), JSON.stringify(value));
  write('library.json', L);
  write('narrow.json', { cell: [cell('wall')], absolute: [], sizes: [[21, 33]] });
  write('wide.json', { cell: [cell('wider')], absolute: [], sizes: [[21, 33]] });
  const script = path.join(__dirname, '../scripts/output_format.cjs');
  const run = (placeables, ...args) => spawnSync(process.execPath, [script, '--library', file('library.json'),
    '--placeables', file(placeables), '--out', file('format.json'), ...args], { encoding: 'utf8' });
  const written = () => JSON.parse(fs.readFileSync(file('format.json'), 'utf8'));
  assert.equal(run('narrow.json').status, 0);
  const first = written();
  assert.equal(first.version, 1);
  assert.equal(run('narrow.json').status, 0, 'the same sizes again');
  for (const args of [[], ['--version', '1']]) {
    const refused = run('wide.json', ...args);
    assert.equal(refused.status, 1, args.join(' '));
    assert.match(refused.stderr, /format\.json is version 1 with other sizes; give --version 2 or another --out/);
    assert.deepEqual(written(), first);
  }
  assert.equal(run('wide.json', '--version', '2').status, 0);
  assert.equal(written().version, 2);
  assert.notDeepEqual(written().sizes, first.sizes);
  // Without --version the file keeps its version; a lower one is refused even for the same sizes.
  assert.equal(run('wide.json').status, 0);
  assert.equal(written().version, 2);
  const lower = run('wide.json', '--version', '1');
  assert.equal(lower.status, 1);
  assert.match(lower.stderr, /format\.json is version 2; --version 1 would lower it/);
  assert.equal(written().version, 2);
  assert.equal(run('narrow.json', '--version', '2').status, 1, 'not higher than the file');
  for (const bad of ['0', 'x', '1.5']) assert.match(run('narrow.json', '--version', bad).stderr, /--version must be a whole number from 1 up/);
});

test('the committed format adds up', () => {
  const format = JSON.parse(fs.readFileSync(path.join(__dirname, '../references/output-format.json'), 'utf8'));
  assert.equal(format.version, 1);
  assert.equal(format.unit, 20);
  assert.deepEqual(Object.keys(format.sizes), ['17x33', '21x33', '21x34', '27x39', '60x60', '100x100']);
  for (const [size, { margin, image, field }] of Object.entries(format.sizes)) {
    const [w, h] = size.split('x').map(Number);
    const { left, top, right, bottom } = margin;
    assert.deepEqual(Object.keys(margin), ['left', 'top', 'right', 'bottom'], size);
    for (const value of Object.values(margin)) assert.ok(Number.isInteger(value) && value >= 0, size);
    assert.deepEqual(image, [left + w * 20 + right, top + h * 20 + bottom], size);
    assert.deepEqual(field, [left, top, w * 20, h * 20], size);
  }
});
