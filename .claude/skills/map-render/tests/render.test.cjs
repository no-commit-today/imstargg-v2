const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, writeFile, readFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const commands = path.join(__dirname, '../scripts');

async function run(t, fixtures) {
  const dir = await mkdtemp(path.join(tmpdir(), 'map-render-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const jobs = [];
  for (const [i, item] of fixtures.entries()) {
    const layout = path.join(dir, `${i}.json`);
    const output = path.join(dir, 'webp', `${i}.webp`);
    await writeFile(layout, JSON.stringify({ id: i, modeId: 0, objects: [], issues: [], ...item }));
    jobs.push({ layout, output });
  }
  const list = path.join(dir, 'jobs.json');
  await writeFile(list, JSON.stringify(jobs));
  const child = spawnSync(process.execPath, [path.join(commands, 'render.cjs'), list], { encoding: 'utf8' });
  const lines = child.stdout.trim().split('\n').filter(Boolean).map(JSON.parse);
  assert.equal(lines.length, jobs.length, child.stderr);
  return { jobs, lines, status: child.status };
}

async function readPixels(output) {
  const sharp = require(path.join(commands, 'sharp.cjs'));
  return sharp(output).removeAlpha().raw().toBuffer({ resolveWithObject: true });
}

// Sample one pixel per SVG viewBox unit so assertions describe the original 24-unit drawing.
function tile(pixels, x, y, cellSize = 32) {
  const { data, info } = pixels;
  const samples = Buffer.alloc(24 * 24 * info.channels);
  for (let dy = 0; dy < 24; dy++) {
    for (let dx = 0; dx < 24; dx++) {
      const sy = y * cellSize + Math.floor((dy + 0.5) * cellSize / 24);
      const sx = x * cellSize + Math.floor((dx + 0.5) * cellSize / 24);
      const start = (sy * info.width + sx) * info.channels;
      data.copy(samples, (dy * 24 + dx) * info.channels, start, start + info.channels);
    }
  }
  return samples;
}

test('webp preserves the coordinate grid, wall silhouettes, team overlays and mode theme', async t => {
  const normal = { rows: ['.wi', '...'], legend: { '.': 'ground', w: 'wall', i: 'solid-wall' },
    objects: [{ x: 0, y: 1, kind: 'spawn', team: 'blue' }, { x: 2, y: 1, kind: 'spawn', team: 'red' }] };
  const { jobs, lines, status } = await run(t, [normal, normal, { ...normal, modeId: 45 }]);
  assert.equal(status, 0);
  assert.deepEqual(lines.map(line => line.issues), [[], [], []]);
  assert.deepEqual(await readFile(jobs[0].output), await readFile(jobs[1].output));
  const a = await readPixels(jobs[0].output);
  const b = await readPixels(jobs[2].output);
  assert.deepEqual([a.info.width, a.info.height], [96, 64]);
  const hashes = new Set([[0, 0], [1, 0], [2, 0], [0, 1], [2, 1]].map(([x, y]) => tile(a, x, y).toString('base64')));
  assert.equal(hashes.size, 5);
  assert.notDeepEqual(tile(a, 0, 0), tile(b, 0, 0));
});

test('unresolved and unrecognised cells are visibly marked with actionable coordinates', async t => {
  const { jobs, lines } = await run(t, [{ rows: ['.?X...'], legend: { '.': 'ground', '?': 'unknown', X: 'future-terrain' },
    objects: [{ x: 3, y: 0, kind: 'future-object' }], issues: [{ x: 4, y: 0, reason: 'conflicting evidence' }, { cells: [[5, 0]], reason: 'screenshot conflict' }] }]);
  const pixels = await readPixels(jobs[0].output);
  const ground = tile(pixels, 0, 0);
  for (let x = 1; x < 6; x++) {
    const data = tile(pixels, x, 0);
    // The review marker has a bright pink fill and a dark diagonal cross.
    const pink = Array.from({ length: data.length / 3 }, (_, i) =>
      data[i * 3] > 175 && data[i * 3 + 1] < 130 && data[i * 3 + 2] > 115);
    assert.ok(pink.filter(Boolean).length > 12, `missing review mark at x=${x}`);
    assert.notDeepEqual(data, ground);
  }
  assert.ok(lines[0].issues.some(issue => issue.x === 2 && issue.y === 0));
  assert.ok(lines[0].issues.some(issue => issue.x === 3 && issue.y === 0));
});

test('respawn on a goal line keeps both marks visible regardless of input ordering', async t => {
  const goal = { x: 1, y: 0, kind: 'goal', team: 'red' };
  const respawn = { x: 1, y: 0, kind: 'respawn', team: 'red' };
  const base = { rows: ['...'], legend: { '.': 'ground' } };
  const { jobs } = await run(t, [[goal, respawn], [respawn, goal], [goal], [respawn]].map(objects => ({ ...base, objects })));
  const cells = await Promise.all(jobs.map(async ({ output }) => tile(await readPixels(output), 1, 0)));
  assert.deepEqual(cells[0], cells[1]);
  assert.notDeepEqual(cells[0], cells[2]);
  assert.notDeepEqual(cells[0], cells[3]);
});

test('an objective stays visible when its underlying terrain needs review', async t => {
  const { jobs } = await run(t, [{ rows: ['?'], legend: { '?': 'unknown' }, objects: [{ x: 0, y: 0, kind: 'spawn', team: 'blue' }] }]);
  const { data } = await readPixels(jobs[0].output);
  let blue = 0, pink = 0;
  for (let i = 0; i < data.length; i += 3) {
    if (data[i] < 70 && data[i + 2] - data[i + 1] > 55) blue++;
    if (data[i] > 175 && data[i + 1] < 130 && data[i + 2] > 115) pink++;
  }
  assert.ok(blue > 30 && pink > 10, `blue=${blue} pink=${pink}`);
});

test('a failed job is reported and a subsequent large map completes at bounded size', async t => {
  const big = { rows: Array(100).fill('.'.repeat(100)), legend: { '.': 'ground' } };
  const { jobs, lines, status } = await run(t, [{ rows: ['..', '.'], legend: {} }, big]);
  assert.equal(status, 1);
  assert.ok(lines[0].error);
  await assert.rejects(readFile(jobs[0].output), { code: 'ENOENT' });
  const pixels = await readPixels(jobs[1].output);
  assert.deepEqual([pixels.info.width, pixels.info.height], [1600, 1600]);
});

test('poison pools and periodic spike traps have distinct marks on the same map', async t => {
  const { jobs } = await run(t, [{ rows: ['xv'], legend: { x: 'damage', v: 'spikes' } }]);
  const pixels = await readPixels(jobs[0].output);
  assert.ok(!tile(pixels, 0, 0).equals(tile(pixels, 1, 0)));
});

test('a spawn with no evidenced facing differs from an explicit directional spawn', async t => {
  const cells = [{ x: 0, team: 'blue' }, { x: 1, team: 'blue', direction: 'n' },
    { x: 2, team: 'red' }, { x: 3, team: 'red', direction: 's' }];
  const { jobs } = await run(t, [{ rows: ['....'], legend: { '.': 'ground' },
    objects: cells.map(o => ({ ...o, y: 0, kind: 'spawn' })) }]);
  const pixels = await readPixels(jobs[0].output);
  // Compare central badge pixels only so floor grain cannot distinguish them.
  const core = x => {
    const data = tile(pixels, x, 0);
    return Buffer.concat(Array.from({ length: 10 }, (_, y) => data.subarray(((y + 7) * 24 + 7) * 3, ((y + 7) * 24 + 17) * 3)));
  };
  assert.ok(!core(0).equals(core(1)));
  assert.ok(!core(2).equals(core(3)));
});

test('collinear goal anchors span gaps in both orientations, preserving distinct teams', async t => {
  const field = { rows: ['.....', '.....', '.....', '.....', '.....'], legend: { '.': 'ground' }, modeId: 32 };
  const objects = [{ x: 0, y: 0, team: 'blue' }, { x: 2, y: 0, team: 'blue' },
    { x: 4, y: 1, team: 'red' }, { x: 4, y: 3, team: 'red' }].map(o => ({ ...o, kind: 'goal' }));
  const { jobs, lines } = await run(t, [{ ...field, objects }, field, { ...field, objects, modeId: 25 }, { ...field, modeId: 25 }]);
  assert.deepEqual(lines[0].issues, []);
  const [goals, plain, other, otherPlain] = await Promise.all(jobs.map(job => readPixels(job.output)));
  const changed = (x, y, left = goals, right = plain) => !tile(left, x, y).equals(tile(right, x, y));
  assert.ok(changed(1, 0));
  assert.ok(changed(4, 2));
  assert.ok(!changed(3, 0));
  assert.ok(!changed(4, 4));
  assert.ok(!changed(1, 0, other, otherPlain));
  const pixel = (buf, x, y) => buf.subarray((y * 24 + x) * 3, (y * 24 + x + 1) * 3);
  const h = tile(goals, 1, 0), v = tile(goals, 4, 2);
  assert.ok(pixel(h, 0, 12)[2] > pixel(h, 0, 12)[0], 'blue line crosses its side edges');
  assert.ok(pixel(v, 12, 0)[0] > pixel(v, 12, 0)[2], 'red line crosses its top and bottom edges');
});

test('noncollinear and single goal anchors request geometry review without inventing a goal line', async t => {
  const base = { rows: ['....', '....', '....'], legend: { '.': 'ground' }, modeId: 45 };
  const objects = [{ x: 0, y: 0, team: 'red' }, { x: 2, y: 0, team: 'red' }, { x: 2, y: 1, team: 'red' },
    { x: 0, y: 2, team: 'blue' }].map(o => ({ ...o, kind: 'goal' }));
  const { jobs, lines } = await run(t, [{ ...base, objects }, base]);
  assert.equal(lines[0].issues.filter(issue => issue.kind === 'unconfirmed-goal-line').length, 2);
  const a = await readPixels(jobs[0].output), b = await readPixels(jobs[1].output);
  assert.ok(tile(a, 1, 0).equals(tile(b, 1, 0)));
});

test('CSV invisible barriers and mine crystal walls get their own appearance; screenshot letters remain arbitrary', async t => {
  const base = { modeId: 5, rows: ['.J.', '...'], legend: { '.': 'ground', J: 'solid-wall', I: 'solid-wall' } };
  const metal = { ...base, rows: ['.I.', '...'] };
  const mine = { modeId: 0, sourceType: 'game-csv', themeArt: { tileSet: 'mine_' }, rows: ['M'], legend: { M: 'wall', X: 'wall' } };
  const csv = { sourceType: 'game-csv', themeArt: { tileSet: '' } };
  const { jobs, lines } = await run(t, [
    { ...base, ...csv }, { ...metal, ...csv },
    { ...base, sourceType: 'screenshot' }, { ...metal, sourceType: 'screenshot' }, mine, { ...mine, rows: ['X'] },
  ]);
  assert.ok(lines.every(r => !r.issues.length));
  const pixels = await Promise.all(jobs.map(j => readPixels(j.output)));
  assert.ok(!tile(pixels[0], 1, 0).equals(tile(pixels[1], 1, 0)));
  assert.ok(!tile(pixels[0], 1, 1).equals(tile(pixels[1], 1, 1)), 'only the visible wall casts a shadow onto the lane');
  assert.ok(pixels[2].data.equals(pixels[3].data), 'screen sample codes have no built-in game meaning');
  assert.ok(!pixels[4].data.equals(pixels[5].data));
});

test('goal depth projects behind its anchor line only when there is room on the board', async t => {
  const base = { modeId: 5, rows: Array(7).fill('.....'), legend: { '.': 'ground', I: 'solid-wall' } };
  const objects = [1, 3].map(x => ({ kind: 'goal', x, y: 1, team: 'red' }));
  const wall = { ...base, rows: ['..I..', ...base.rows.slice(1)] };
  const { jobs } = await run(t, [base, { ...base, objects }, wall, { ...wall, objects }]);
  const [plain, net, blocked, onWall] = await Promise.all(jobs.map(job => readPixels(job.output)));
  assert.ok(!tile(plain, 2, 0).equals(tile(net, 2, 0)), 'back of goal on its outer side');
  assert.ok(tile(plain, 2, 2).equals(tile(net, 2, 2)), 'playing lane stays clear');
  assert.ok(tile(blocked, 2, 0).equals(tile(onWall, 2, 0)), 'wall remains visible');
});

test('end-line goal posts extend inward on a free pitch and do not paint over a wall', async t => {
  const pitch = { modeId: 5, rows: Array(5).fill('.....'), legend: { '.': 'ground', I: 'solid-wall' } };
  const objects = [1, 3].map(x => ({ kind: 'goal', x, y: 0, team: 'red' }));
  const wall = { ...pitch, rows: ['.....', '.I...', ...pitch.rows.slice(2)] };
  const { jobs } = await run(t, [pitch, { ...pitch, objects }, wall, { ...wall, objects }]);
  const [empty, posts, beforeWall, afterWall] = await Promise.all(jobs.map(j => readPixels(j.output)));
  assert.ok(!tile(empty, 1, 1).equals(tile(posts, 1, 1)));
  assert.ok(tile(empty, 1, 2).equals(tile(posts, 1, 2)));
  assert.ok(tile(beforeWall, 1, 1).equals(tile(afterWall, 1, 1)));
});

test('raised props rise above their footprint and keep the marker in the adjacent lane visible', async t => {
  const bare = { rows: ['...', '...'], legend: { '.': 'ground', C: 'barrel' } };
  const barrel = { ...bare, rows: ['...', '.C.'] };
  const marked = { ...barrel, objects: [{ kind: 'spawn', team: 'blue', x: 1, y: 0 }] };
  const { jobs } = await run(t, [bare, barrel, marked]);
  const [a,b,c] = await Promise.all(jobs.map(job => readPixels(job.output)));
  assert.ok(!tile(a, 1, 0).equals(tile(b, 1, 0)), 'top face rises into the tile above');
  assert.ok(!tile(b, 1, 0).equals(tile(c, 1, 0)), 'spawn is drawn above the prop');
  assert.ok(tile(a, 0, 0).equals(tile(b, 0, 0)), 'unrelated lane remains unchanged');
});

test('rendering gradients is independent of which sprites earlier maps cached', async t => {
  const base = { sourceType:'game-csv', environment:'Default', legend:{'.':'ground',T:'wall',Y:'crate',X:'wall'} };
  const warm = { ...base, rows:['X.T.Y','..TTT','TTY..','...TT'] };
  const target = { ...base, rows:['YTT.X','TT..T','.YY.T','Y.T..'] };
  const cold = await run(t,[target]);
  const cached = await run(t,[warm,target]);
  assert.deepEqual(await readFile(cold.jobs[0].output), await readFile(cached.jobs[1].output));
});

test('ground pads are visible on the lane and concealed by the actual wall, box or bush silhouette', async t => {
  for (const [kind, terrain] of [['jump','wall'], ['jump','bush'], ['teleport','crate'], ['heal','solid-wall']]) {
    const plain = { rows:['....','....','....','....'], legend:{'.':'ground', A:terrain} };
    const obstacle = { ...plain, rows:['....','....','....','.AA.'] };
    const pad = {x:1, y:1, kind, direction:'s', channel:'c'};
    const {jobs}=await run(t,[plain,{...plain,objects:[pad]},obstacle,{...obstacle,objects:[pad]}]);
    const [a,b,c,d]=await Promise.all(jobs.map(j=>readPixels(j.output)));
    const sample=(pixels,x,y)=>pixels.data.subarray((y*pixels.info.width+x)*3,(y*pixels.info.width+x)*3+3);
    let covered=0, visible=0;
    for(let y=32;y<96;y++) for(let x=32;x<96;x++){
      const bg=sample(a,x,y), mark=sample(b,x,y), tip=sample(c,x,y), result=sample(d,x,y);
      if (mark.equals(bg)) continue;
      if(y<74 && bg.equals(tip) && mark.equals(result)) visible++;
      if(y>=83 && !bg.equals(tip) && tip.equals(result)) covered++;
    }
    assert.ok(visible>30,kind+' should remain visible on the lane');
    assert.ok(covered>15,kind+' should be behind '+terrain);
  }
});

test('a power cube box covers the bush behind it, while a foreground bush covers the lower box face', async t => {
  const bare={rows:['...','...','...','...'],legend:{'.':'ground',F:'bush'}};
  const bushes={...bare,rows:['...','.F.','...','.F.']};
  const objects=[{x:1,y:2,kind:'crate-spawn'}];
  const {jobs}=await run(t,[{...bare,objects},bushes,{...bushes,objects}]);
  const [box,foliage,together]=await Promise.all(jobs.map(j=>readPixels(j.output)));
  const pixel=(p,y)=>{const pos=(y*p.info.width+48)*3;return p.data.subarray(pos,pos+3)};
  assert.ok(pixel(together,59).equals(pixel(box,59)));
  assert.ok(!pixel(together,59).equals(pixel(foliage,59)));
  assert.ok(pixel(together,91).equals(pixel(foliage,91)));
  assert.ok(!pixel(together,91).equals(pixel(box,91)));
});

test('a crate behind a healing pad casts its shadow on the ground below the pad', async t => {
  const base={rows:['....','....','....','....'],legend:{'.':'ground'}};
  const heal={x:1,y:2,kind:'heal'};
  const {jobs}=await run(t,[{...base,objects:[heal]},{...base,objects:[{x:1,y:1,kind:'crate-spawn'},heal]}]);
  const [clear,withCrate]=await Promise.all(jobs.map(j=>readPixels(j.output)));
  const at=(p,x,y)=>p.data.subarray((y*p.info.width+x)*3,(y*p.info.width+x)*3+3);
  assert.deepEqual(at(clear,50,67),at(withCrate,50,67));
});

test('a damage cloud covers pad edges and the western wall, and the eastern and southern walls cover it', async t => {
  const base={sourceType:'game-csv',environment:'Default',rows:['.....','.....','..x..','.....','.....'],legend:{'.':'ground',x:'damage',M:'wall'}};
  const walls={...base,rows:['.....','.....','.MxM.','..M..','.....']};
  const clear={...walls,rows:['.....','.....','.M.M.','..M..','.....']};
  const pad={...base,objects:[{kind:'heal',x:1,y:0}]};
  const {jobs}=await run(t,[base,walls,clear,pad]);
  const [gas,mixed,obstacles,withPad]=await Promise.all(jobs.map(j=>readPixels(j.output)));
  const rgb=(p,x,y)=>{const i=(y*p.info.width+x)*3;return p.data.subarray(i,i+3)};
  assert.ok(rgb(gas,79,50)[1]>205 && rgb(gas,79,50).equals(rgb(withPad,79,50)), 'cloud above its cell overlaps the pad');
  assert.ok(rgb(mixed,59,81)[1]>205 && !rgb(mixed,59,81).equals(rgb(obstacles,59,81)), 'cloud protrudes over the western wall');
  assert.ok(rgb(mixed,98,81).equals(rgb(obstacles,98,81)), 'eastern wall in front');
  assert.ok(rgb(mixed,79,91).equals(rgb(obstacles,79,91)), 'southern wall in front');
});


test('a job with a reference field is an error, not silently ignored', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'map-render-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const layout = path.join(dir, 'a.json'), list = path.join(dir, 'jobs.json');
  await writeFile(layout, JSON.stringify({ id: 1, modeId: 0, objects: [], issues: [], rows: ['.'], legend: { '.': 'ground' } }));
  await writeFile(list, JSON.stringify([{ layout, output: path.join(dir, 'a.webp'), reference: 'x.png' }]));
  const child = spawnSync(process.execPath, [path.join(commands, 'render.cjs'), list], { encoding: 'utf8' });
  assert.equal(child.status, 1);
  assert.match(JSON.parse(child.stdout.trim()).error, /Unknown job field reference/);
});

async function renderTo(layout) {
  let cleanup;
  const t = { after: fn => { cleanup = fn; } };
  const { jobs, lines } = await run(t, [layout]);
  assert.equal(lines[0].error, undefined);
  renderTo.cleanups.push(cleanup);
  return { ...lines[0], output: jobs[0].output };
}
renderTo.cleanups = [];
require('node:test').after(() => Promise.all(renderTo.cleanups.map(fn => fn())));

const rawPixels = async result => (await readPixels(result.output)).data;

async function pixelAt(result, x, y) {
  const { data, info } = await readPixels(result.output);
  const start = (Math.floor(y * result.cellSize) * info.width + Math.floor(x * result.cellSize)) * info.channels;
  return [...data.subarray(start, start + 3)];
}

const outside = { id: 1, modeId: 22, mode: 'BasketBrawl', sourceType: 'game-csv', environment: 'Rooftop',
  themeArt: { tileSet: 'rooftop_', floor: [50, 44, 79], ball: 'classic', goal: 'classic', gemSpawn: 'retropolis_spawn_hole' },
  legend: { J: 'solid-wall', '.': 'ground', M: 'wall' }, objects: [], issues: [] };

// Reads the result with its alpha channel; coordinates are pixels.
async function rgba(result) {
  const sharp = require(path.join(commands, 'sharp.cjs'));
  const { data, info } = await sharp(result.output).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return (x, y) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)];
}

test('outside cells are transparent on a map up to 21 cells wide, and whole outside rows are cropped', async () => {
  const result = await renderTo({ ...outside, rows: ['JJJ', 'J.J', '...', 'J.J'] });
  assert.deepEqual(result.crop, { left: 0, top: 1, width: 3, height: 3, headroom: 16 });
  const at = await rgba(result);
  assert.equal(at(16, 16 + 16)[3], 0, 'the corner outside the field');
  assert.equal(at(48, 16 + 16)[3], 255, 'the field');
});

test('outside cells are #1f97df on a wider map', async () => {
  const row = 'J' + '.'.repeat(20) + 'J';
  const at = await rgba(await renderTo({ ...outside, rows: [row, '.'.repeat(22), row] }));
  assert.deepEqual(at(16, 16), [31, 151, 223, 255]);
});

test('a raised tile below a transparent cell still covers its lower half', async () => {
  const at = await rgba(await renderTo({ ...outside, rows: ['J.J', 'M.M', '...'] }));
  assert.equal(at(16, 6)[3], 0, 'above the wall top');
  assert.equal(at(16, 26)[3], 255, 'the wall top rising into the cell');
});

test('a map without outside cells has no transparent pixel', async () => {
  const result = await renderTo({ ...outside, rows: ['...', '.M.', '...'] });
  assert.equal((await sharpOf()(result.output).metadata()).hasAlpha, false, 'the image keeps three channels');
  const at = await rgba(result);
  for (let y = 0; y < 96; y += 8) for (let x = 0; x < 96; x += 8) assert.equal(at(x, y)[3], 255);
});

test('an object keeps its cell after rows above it are cropped', async () => {
  const base = { id: 2, modeId: 2, mode: 'Heist', sourceType: 'game-csv', environment: 'Default',
    themeArt: { tileSet: '', floor: [249, 166, 117], ball: 'classic', goal: 'classic', gemSpawn: 'spawn_hole' },
    legend: { J: 'solid-wall', '.': 'ground' }, objects: [{ x: 1, y: 2, kind: 'safe', team: 'red' }] };
  const cropped = await renderTo({ ...base, rows: ['JJJ', 'JJJ', '...', '...'] });
  const plain = await renderTo({ ...base, rows: ['...', '...'], objects: [{ x: 1, y: 0, kind: 'safe', team: 'red' }] });
  // The cropped render carries a headroom strip on top; below it every pixel matches the plain render.
  assert.ok(cropped.crop.headroom > 0);
  const strip = cropped.crop.headroom * cropped.width * 3;
  assert.deepEqual((await rawPixels(cropped)).subarray(strip), await rawPixels(plain));
});

test('a raised tile in the first kept row keeps its top in the headroom strip', async () => {
  const layout = rows => ({ id: 6, modeId: 22, mode: 'BasketBrawl', sourceType: 'game-csv',
    environment: 'Rooftop', themeArt: { tileSet: 'rooftop_', floor: [50, 44, 79], ball: 'classic', goal: 'classic', gemSpawn: 'retropolis_spawn_hole' },
    rows, legend: { J: 'solid-wall', '.': 'ground', N: 'fence' }, objects: [] });
  const wall = await renderTo(layout(['JJJ', '.N.', '...', 'JJJ']));
  const open = await renderTo(layout(['JJJ', '...', '...', 'JJJ']));
  assert.equal(wall.crop.headroom, 16);
  assert.equal(wall.height, 2 * wall.cellSize + 16);
  const strip = async result => (await readPixels(result.output)).data.subarray(0, 16 * result.width * 3);
  const column = (data, x) => Buffer.concat(Array.from({ length: 16 }, (_, y) => data.subarray((y * 96 + x * 32) * 3, (y * 96 + x * 32 + 32) * 3)));
  assert.notDeepEqual(column(await strip(wall), 1), column(await strip(open), 1), 'the fence top is drawn above the first kept row');
  const at = await rgba(wall);
  for (const x of [16, 80]) for (let y = 0; y < 16; y++) assert.equal(at(x, y)[3], 0, `neighbouring column is transparent at ${x},${y}`);
});

function brawlBall(goal) {
  const notch = 'JJJJJJJ.......JJJJJJJ', open = '.'.repeat(21);
  const rows = [...Array(4).fill(notch), ...Array(25).fill(open), ...Array(4).fill(notch)];
  const goals = [8, 10, 12].flatMap(x => [{ x, y: 0, kind: 'goal', team: 'red' }, { x, y: 32, kind: 'goal', team: 'blue' }]);
  return { id: 3, modeId: 5, mode: 'LaserBall', sourceType: 'game-csv', environment: 'BBArena',
    themeArt: { tileSet: 'bbarena_', floor: [60, 150, 87], ball: 'classic', goal, gemSpawn: 'retropolis_spawn_hole' },
    rows, legend: { J: 'solid-wall', '.': 'ground' }, objects: goals };
}

test('a football-themed 3v3 pitch draws white-netted goals in its goal areas', async () => {
  const banner = await renderTo(brawlBall('classic'));
  const net = await renderTo(brawlBall('football'));
  assert.notDeepEqual(await rawPixels(net), await rawPixels(banner));
  const [r, g, b] = await pixelAt(net, 10.5, 0.5);              // 가로대 위의 그물
  assert.ok(r >= 200 && g >= 200 && b >= 200, `white net at the top goal centre, got ${[r, g, b]}`);
});

test('the goal frame stays opaque over an outside cell', async () => {
  const pitch = brawlBall('football');
  const narrow = 'JJJJJJJJJ...JJJJJJJJJ';
  const rows = pitch.rows.map((row, y) => y < 3 ? narrow : row);
  const at = await rgba(await renderTo({ ...pitch, rows }));
  assert.equal(at(8, 40)[3], 0, 'an outside cell with no goal art over it');
  assert.equal(at(240, 40)[3], 255, 'the left post of the upper goal over column 7');
});

test('a crate behind a football net does not show through the mesh', async () => {
  const plain = brawlBall('football');
  const crated = { ...plain, objects: [...plain.objects, ...[9, 10, 11].map(x => ({ x, y: 29, kind: 'crate-spawn' }))] };
  const withCrate = await renderTo(crated), without = await renderTo(plain);
  for (const [x, y] of [[9.5, 29.7], [10.5, 29.7], [11.5, 30.2], [10.5, 31.2]]) {
    assert.deepEqual(await pixelAt(withCrate, x, y), await pixelAt(without, x, y), `mouth pixel at ${x},${y}`);
  }
});

test('the 5v5 goal is chosen by the mode, not the theme', async () => {
  const goals = [25, 27, 29, 31, 33].flatMap(y => [{ x: 49, y, kind: 'goal', team: 'red' }, { x: 10, y, kind: 'goal', team: 'blue' }]);
  const layout = { id: 4, modeId: 32, mode: 'LaserBall5V5', sourceType: 'game-csv', environment: 'IslandShowdown',
    themeArt: { tileSet: '', floor: [249, 166, 117], ball: 'classic', goal: 'classic', gemSpawn: 'spawn_hole' },
    rows: Array(60).fill('.'.repeat(60)), legend: { '.': 'ground' }, objects: goals };
  const classic = await rawPixels(await renderTo(layout));
  const football = await rawPixels(await renderTo({ ...layout, themeArt: { ...layout.themeArt, goal: 'football' } }));
  const bare = await rawPixels(await renderTo({ ...layout, objects: [] }));
  assert.notDeepEqual(classic, bare, 'the side banners are drawn');
  assert.deepEqual(football, classic);
});

test('a game-data fence run that starts at the grid edge is joined there; its other end is a post', async () => {
  const layout = (environment, tileSet) => ({ id: 5, modeId: 5, mode: 'BrawlBall', sourceType: 'game-csv', environment,
    themeArt: { tileSet, floor: [60, 150, 87], ball: 'classic', goal: 'classic', gemSpawn: 'retropolis_spawn_hole' },
    rows: ['.......', 'NNNN...', '.......'], legend: { '.': 'ground', N: 'fence' }, objects: [] });
  for (const [environment, tileSet] of [['BBArena', 'bbarena_'], ['Default', '']]) {
    const result = await renderTo(layout(environment, tileSet));
    const pixels = await readPixels(result.output);
    const cell = x => tile(pixels, x, 1, result.cellSize);
    // Cells two apart share a floor band.
    assert.deepEqual(cell(0), cell(2), `${result.theme}: the cell at the grid edge is drawn as the inside of the run`);
    assert.notDeepEqual(cell(3), cell(1), `${result.theme}: the open end away from the edge is a post`);
  }
});

test('a tile set without art is reported and still drawn', async () => {
  const result = await renderTo({ id: 7, modeId: 0, mode: 'GemGrab', sourceType: 'game-csv', environment: 'PuzzleWorld',
    themeArt: { tileSet: 'puzzleworld_', floor: [68, 70, 154], ball: 'classic', goal: 'classic', gemSpawn: 'spawn_hole' },
    rows: ['M.', '..'], legend: { M: 'wall', '.': 'ground' }, objects: [], issues: [] });
  assert.deepEqual(result.issues.filter(i => i.kind === 'missing-tile-art'),
    [{ kind: 'missing-tile-art', reason: 'No art for tile set puzzleworld_' }]);
  assert.equal(result.theme, 'canyon');
});

test('an element without verified art sends a game-data map to review, never a screenshot map', async () => {
  const layout = { id: 8, modeId: 5, mode: 'BrawlBall', environment: 'BBArena',
    themeArt: { tileSet: 'bbarena_', floor: [60, 150, 87], ball: 'football', goal: 'football', gemSpawn: 'retropolis_spawn_hole' },
    rows: ['a.', '..'], legend: { a: 'rope-fence', '.': 'ground' }, objects: [], issues: [] };
  const kinds = async sourceType => (await renderTo({ ...layout, sourceType })).issues.filter(i => i.kind === 'missing-tile-art');
  assert.deepEqual(await kinds('game-csv'), [{ kind: 'missing-tile-art', reason: 'No verified art for a in tile set bbarena_' }]);
  assert.deepEqual(await kinds('screenshot'), []);
});

test('a screenshot layout whose theme has a tile set without art is reported once', async () => {
  const layout = { id: 9, modeId: 0, mode: 'GemGrab', sourceType: 'screenshot', environment: 'PuzzleWorld',
    themeArt: { tileSet: 'puzzleworld_', floor: [68, 70, 154], ball: 'classic', goal: 'classic', gemSpawn: 'spawn_hole' },
    rows: ['M.', '..'], legend: { M: 'wall', '.': 'ground' }, objects: [], issues: [] };
  const result = await renderTo(layout);
  assert.deepEqual(result.issues.filter(i => i.kind === 'missing-tile-art'),
    [{ kind: 'missing-tile-art', reason: 'No art for tile set puzzleworld_' }]);
  const drawn = await renderTo({ ...layout, themeArt: { ...layout.themeArt, tileSet: 'hub_' } });
  assert.deepEqual(drawn.issues, [], 'a tile set with art is not reported');
});

test('a game-data layout without a tile set is reported, whatever the mode draws', async () => {
  const layout = { id: 10, modeId: 0, mode: 'GemGrab', sourceType: 'game-csv', environment: 'Default',
    rows: ['M.', '..'], legend: { M: 'wall', '.': 'ground' }, objects: [], issues: [] };
  const expected = [{ kind: 'missing-tile-art', reason: 'No tile set in the layout' }];
  assert.deepEqual((await renderTo(layout)).issues, expected, 'no theme art');
  assert.deepEqual((await renderTo({ ...layout, themeArt: { tileSet: null, floor: null } })).issues, expected, 'a null tile set');
  assert.deepEqual((await renderTo({ ...layout, themeArt: { tileSet: '' } })).issues, [], 'the default tile set is a tile set');
  assert.deepEqual((await renderTo({ ...layout, sourceType: 'screenshot' })).issues, [], 'a screenshot has no game data to miss');
});

test('an unregistered mode is reported only when the mode decides the look', async () => {
  const layout = { id: 11, modeId: 9999, mode: 'Future', sourceType: 'game-csv', environment: 'Default',
    themeArt: { tileSet: '', floor: [249, 166, 117], ball: 'classic', goal: 'classic', gemSpawn: 'spawn_hole' },
    rows: ['M.', '..'], legend: { M: 'wall', '.': 'ground' }, objects: [], issues: [] };
  assert.deepEqual((await renderTo(layout)).issues, [], 'the tile set decides');
  const { themeArt, ...bare } = layout;
  const kinds = (await renderTo({ ...bare, sourceType: 'screenshot' })).issues.map(i => i.kind);
  assert.deepEqual(kinds, ['unknown-mode-theme'], 'the mode decides');
});

// The fixture legend knows no water or decoration, so the sea tests add them.
const sea = { ...outside, legend: { ...outside.legend, W: 'water', 'Ê': 'decoration' } };
const sharpOf = () => require(path.join(commands, 'sharp.cjs'));

test('a decoration cell in the sea is drawn as water', async () => {
  const water = await renderTo({ ...sea, rows: ['WWW', 'WWW', 'WWW'] });
  const withDecoration = await renderTo({ ...sea, rows: ['WWW', 'WÊW', 'WWW'] });
  assert.deepEqual(await sharpOf()(withDecoration.output).raw().toBuffer(), await sharpOf()(water.output).raw().toBuffer());
});

test('water on the border of an island map has no bank along the image edge', async () => {
  const island = await rgba(await renderTo({ ...sea, rows: ['WWW', 'W.W', 'WWW'] }));
  assert.deepEqual(island(1, 16), island(16, 16), 'left edge');
  assert.deepEqual(island(16, 1), island(16, 16), 'top edge');
  const lake = await rgba(await renderTo({ ...sea, rows: ['W..', '...', '...'] }));
  assert.notDeepEqual(lake(1, 16), lake(16, 16), 'a lake on the border of another map keeps its bank');
});
