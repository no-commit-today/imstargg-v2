const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdir, mkdtemp, readFile, rm, writeFile } = require('node:fs/promises')
const { spawnSync } = require('node:child_process')
const { tmpdir } = require('node:os')
const path = require('node:path')
const { analyzeScreenshot } = require('../scripts/screenshot.cjs')
const sharp = require('../scripts/sharp.cjs')

async function fixture(t) {
  const directory = await mkdtemp(path.join(tmpdir(), 'map-screenshot-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const colors = ['#778844', '#bd2428', '#788a45', '#00ffff', '#788a45', '#bd2428']
  const rectangles = colors.map((color, i) =>
    `<rect x="${4 + 12 * (i % 3)}" y="${3 + 12 * Math.floor(i / 3)}" width="12" height="12" fill="${color}"/>`)
  const svg = `<svg width="45" height="32"><rect width="45" height="32" fill="blue"/>${rectangles.join('')}</svg>`
  const png = await sharp(Buffer.from(svg)).png().toBuffer()
  await writeFile(path.join(directory, 'map.png'), png)
  const config = {
    id: 123, modeId: 1, mode: 'GemGrab', map: 'Test', environment: 'Test',
    image: 'map.png', source: 'Local test screenshot', version: 'v1',
    bounds: { left: 4, top: 3, width: 36, height: 24 }, grid: { width: 3, height: 2 },
    samples: [{ x: 0, y: 0, symbol: '.', terrain: 'ground' },
      { x: 1, y: 0, symbol: '#', terrain: 'wall' }],
  }
  return { directory, config, png }
}

test('calibration skips the frame and retains unknown candidates with original pixel coordinates', async t => {
  const { config, directory, png } = await fixture(t)
  const layout = await analyzeScreenshot(config, directory)
  assert.deepEqual(layout.rows, ['.#.', '?.#'])
  assert.deepEqual(layout.legend, { '.': 'ground', '#': 'wall', '?': 'unknown' })
  const unknown = layout.issues.find(issue => issue.kind === 'unknown-tile')
  assert.deepEqual([unknown.x, unknown.y], [0, 1])
  assert.deepEqual(unknown.sourceRegion, { left: 4, top: 15, width: 12, height: 12 })
  assert.deepEqual(new Set(unknown.candidates.map(c => c.symbol)), new Set(['.', '#']))
  assert.equal(layout.imageSha256, require('node:crypto').createHash('sha256').update(png).digest('hex'))
  assert.equal(layout.source, config.source)
  assert.ok(layout.issues.some(i => i.kind === 'screenshot-review'))
})

test('near ties, occlusions and objects on unknown terrain all retain their review coordinates', async t => {
  const { config, directory } = await fixture(t)
  config.samples.push({ x: 2, y: 0, symbol: 'b', terrain: 'bush' })
  config.obscured = [{ x: 0, y: 1, reason: 'score banner' }]
  config.objects = [{ x: 2, y: 1, kind: 'mine' }]
  const result = await analyzeScreenshot(config, directory)
  assert.deepEqual(result.rows, ['.#b', '???'])
  assert.deepEqual(result.objects, config.objects)
  assert.deepEqual(result.issues.filter(i => i.y === 1).map(i => i.kind),
    ['obscured-tile', 'ambiguous-tile', 'underlying-terrain'])
  config.verifiedCells = [{ x: 2, y: 1, symbol: '.', evidence: 'visible in second frame' }]
  const resolved = await analyzeScreenshot(config, directory)
  assert.equal(resolved.rows[1][2], '.')
  assert.deepEqual(resolved.metadata.verifiedCells, config.verifiedCells)
})

test('missing images, out-of-bounds crops and conflicting labels stop the individual input', async t => {
  const { config, directory } = await fixture(t)
  await assert.rejects(analyzeScreenshot({ ...config, image: 'absent.png' }, directory), /ENOENT/)
  await assert.rejects(analyzeScreenshot({ ...config, bounds: { ...config.bounds, width: 46 } }, directory), /bounds/i)
  config.samples.push({ x: 0, y: 0, symbol: 'b', terrain: 'bush' })
  await assert.rejects(analyzeScreenshot(config, directory), /sample/i)
})

test('an otherwise familiar tile with partial transparency retains its source region for inspection', async t => {
  const { config, directory, png } = await fixture(t)
  const cutout = Buffer.from('<svg width="45" height="32"><rect x="32" y="6" width="4" height="6"/></svg>')
  await sharp(png).ensureAlpha().composite([{ input: cutout, blend: 'dest-out' }]).png()
    .toFile(path.join(directory, 'partly-covered.png'))
  const result = await analyzeScreenshot({ ...config, image: 'partly-covered.png' }, directory)
  assert.equal(result.rows[0], '.#?')
  const issue = result.issues.find(i => i.x === 2 && i.y === 0)
  assert.equal(issue.kind, 'obscured-tile')
  assert.deepEqual(issue.sourceRegion, { left: 28, top: 3, width: 12, height: 12 })
})

test('CLI resolves relative images from the calibration file even when called from another directory', async t => {
  const { config, directory } = await fixture(t)
  const calibration = path.join(directory, 'calibrations', '123.json')
  await mkdir(path.dirname(calibration))
  config.image = '../map.png'
  await writeFile(calibration, JSON.stringify(config))
  const command = path.resolve(__dirname, '../scripts/screenshot.cjs')
  const args = [command, path.relative(directory, calibration)]
  const stdoutRun = spawnSync(process.execPath, args, { cwd: directory, encoding: 'utf8' })
  assert.equal(stdoutRun.status, 0, stdoutRun.stderr)
  const outputRun = spawnSync(process.execPath, [...args, 'layout.json'], { cwd: directory, encoding: 'utf8' })
  assert.equal(outputRun.status, 0, outputRun.stderr)
  const result = JSON.parse(await readFile(path.join(directory, 'layout.json'), 'utf8'))
  assert.deepEqual(result, JSON.parse(stdoutRun.stdout))
  assert.deepEqual(result.rows, ['.#.', '?.#'])
})
