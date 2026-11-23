const fs = require('node:fs/promises')
const path = require('node:path')
const { createHash } = require('node:crypto')
const sharp = require('./sharp.cjs')

const SIDE = 6
const MAX_DISTANCE = 0.10
const MIN_MARGIN = 0.025
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const key = ({ x, y }) => x + ',' + y

function check(condition, message) {
  if (!condition) throw new Error(message)
}

function checkPoint(point, grid, label) {
  check(Number.isInteger(point.x) && Number.isInteger(point.y) && point.x >= 0 && point.x < grid.width
    && point.y >= 0 && point.y < grid.height, label + ' outside grid: ' + key(point))
}

function indexPoints(list, grid, label) {
  const points = new Map()
  for (const point of list) {
    checkPoint(point, grid, label)
    check(!points.has(key(point)), 'duplicate ' + label + ' at ' + key(point))
    points.set(key(point), point)
  }
  return points
}

function sourceRegion(bounds, grid, x, y) {
  const left = Math.round(x * bounds.width / grid.width)
  const top = Math.round(y * bounds.height / grid.height)
  return { left: bounds.left + left, top: bounds.top + top,
    width: Math.round((x + 1) * bounds.width / grid.width) - left,
    height: Math.round((y + 1) * bounds.height / grid.height) - top }
}

// Sample the middle 4×4 subcells to retain texture and reduce bleed from adjacent tiles.
function describe(pixels, stride, x, y) {
  const rgb = []
  let opacity = 0
  for (let row = 1; row < SIDE - 1; row++) {
    for (let col = 1; col < SIDE - 1; col++) {
      const index = ((y * SIDE + row) * stride + x * SIDE + col) * 4
      rgb.push(pixels[index], pixels[index + 1], pixels[index + 2])
      opacity += pixels[index + 3]
    }
  }
  return { rgb, opaque: opacity >= 0.98 * 255 * (SIDE - 2) ** 2 }
}

function candidatesFor(rgb, samples) {
  const scores = new Map()
  for (const sample of samples) {
    let delta = 0
    for (let i = 0; i < rgb.length; i++) delta += (rgb[i] - sample.rgb[i]) ** 2
    const distance = Math.sqrt(delta / rgb.length) / 255
    if (distance < (scores.get(sample.symbol) ?? Infinity)) scores.set(sample.symbol, distance)
  }
  return Array.from(scores, ([symbol, distance]) => ({ symbol, distance }))
    .sort((a, b) => a.distance - b.distance)
}

async function analyzeScreenshot(config, directory) {
  const { id, modeId, mode, map, environment, image, source, bounds, grid, samples,
    objects = [], obscured = [], verifiedCells = [], version = 'unknown' } = config
  check(Number.isInteger(id) && Number.isInteger(modeId), 'id and modeId must be integers')
  for (const [name, value] of Object.entries({ mode, map, image, source, version })) {
    check(typeof value === 'string' && value.trim(), 'missing ' + name)
  }
  const bytes = await fs.readFile(path.resolve(directory, image))
  const imageSha256 = sha256(bytes)
  if (config.imageSha256) check(config.imageSha256 === imageSha256, 'imageSha256 differs from calibration')
  const input = sharp(bytes)
  const info = await input.metadata()
  check(['jpeg', 'png', 'webp'].includes(info.format), 'expected a PNG, JPEG, or WebP screenshot')
  check(bounds && [bounds.left, bounds.top, bounds.width, bounds.height].every(Number.isInteger)
    && bounds.left >= 0 && bounds.top >= 0 && bounds.width > 0 && bounds.height > 0
    && bounds.left + bounds.width <= info.width && bounds.top + bounds.height <= info.height,
  'bounds must fit inside the source image')
  check(grid && [grid.width, grid.height].every(n => Number.isInteger(n) && n > 0)
    && grid.width * SIDE <= bounds.width && grid.height * SIDE <= bounds.height,
  'grid cells must be at least 6×6 pixels')
  check(Array.isArray(samples) && samples.length > 0, 'at least one tile sample is required')
  const labeled = indexPoints(samples, grid, 'sample')
  const covered = indexPoints(obscured, grid, 'obscured cell')
  const verified = indexPoints(verifiedCells, grid, 'verified cell')
  const objectCells = new Set()
  for (const object of objects) {
    checkPoint(object, grid, 'object')
    check(typeof object.kind === 'string' && object.kind.trim(), 'missing object kind at ' + key(object))
    objectCells.add(key(object))
  }
  const legend = { '?': 'unknown' }
  const stride = grid.width * SIDE
  const pixels = await input.extract(bounds).resize(stride, grid.height * SIDE, { fit: 'fill', kernel: 'linear' })
    .toColourspace('srgb').ensureAlpha().raw().toBuffer()
  const prototypes = samples.map(sample => {
    const { x, y, symbol, terrain } = sample
    check(typeof symbol === 'string' && /^[!-~]$/.test(symbol) && symbol !== '?', 'invalid sample symbol')
    check(typeof terrain === 'string' && terrain.trim() && terrain !== 'unknown', 'invalid sample terrain')
    check(!legend[symbol] || legend[symbol] === terrain, 'conflicting sample terrain for ' + symbol)
    check(!covered.has(key(sample)) && !objectCells.has(key(sample)), 'sample must show clear terrain at ' + key(sample))
    legend[symbol] = terrain
    const { rgb, opaque } = describe(pixels, stride, x, y)
    check(opaque, 'sample includes transparent pixels at ' + key(sample))
    return { symbol, rgb }
  })
  for (const cell of verifiedCells) {
    check(Object.hasOwn(legend, cell.symbol) && cell.symbol !== '?' && typeof cell.evidence === 'string'
      && cell.evidence.trim(), 'verified cell requires a known symbol and evidence at ' + key(cell))
    check(!labeled.has(key(cell)) || labeled.get(key(cell)).symbol === cell.symbol,
      'verified cell conflicts with sample at ' + key(cell))
  }

  const issues = [{ kind: 'screenshot-review', reason: '격자 정렬, 지형, 누락된 목표물을 외부 근거로 확인해야 합니다.' }]
  const rows = []
  for (let y = 0; y < grid.height; y++) {
    let row = ''
    for (let x = 0; x < grid.width; x++) {
      const pos = key({ x, y })
      const manual = verified.get(pos) || labeled.get(pos)
      if (manual) {
        row += manual.symbol
        continue
      }
      const { rgb, opaque } = describe(pixels, stride, x, y)
      const candidates = candidatesFor(rgb, prototypes)
      const [best, next] = candidates
      let problem
      if (covered.has(pos) || !opaque) problem = ['obscured-tile', covered.get(pos)?.reason || '투명하거나 가려진 셀']
      else if (objectCells.has(pos)) problem = ['underlying-terrain', '오브젝트 아래의 지형을 확인해야 합니다.']
      else if (best.distance > MAX_DISTANCE) problem = ['unknown-tile', '표본과의 색상·무늬 차이가 큽니다.']
      else if (next && next.distance - best.distance < MIN_MARGIN) problem = ['ambiguous-tile', '둘 이상의 표본이 비슷합니다.']
      if (problem) {
        const [kind, reason] = problem
        issues.push({ kind, reason, x, y, sourceRegion: sourceRegion(bounds, grid, x, y),
          candidates: candidates.slice(0, 3).map(c => ({ symbol: c.symbol, terrain: legend[c.symbol],
            distance: Number(c.distance.toFixed(4)) })) })
      }
      row += problem ? '?' : best.symbol
    }
    rows.push(row)
  }
  return { id, modeId, mode, map, environment: environment || 'unknown', width: grid.width, height: grid.height,
    rows, legend, objects, issues, source, version, imageSha256, gridHash: sha256(rows.join('\n')),
    verification: 'review', metadata: { image: path.basename(image), imageWidth: info.width, imageHeight: info.height,
      bounds, grid, samples, obscured, verifiedCells, objectsComplete: config.objectsComplete === true } }
}

async function main() {
  const [file, output] = process.argv.slice(2)
  check(file && process.argv.length <= 4, 'usage: node screenshot.cjs <calibration.json> [output-layout.json]')
  const config = JSON.parse(await fs.readFile(file, 'utf8'))
  const result = JSON.stringify(await analyzeScreenshot(config, path.dirname(path.resolve(file))), null, 2) + '\n'
  if (output) await fs.writeFile(output, result)
  else process.stdout.write(result)
}

module.exports = { analyzeScreenshot }
if (require.main === module) main().catch(err => { console.error(err.message); process.exitCode = 1 })
