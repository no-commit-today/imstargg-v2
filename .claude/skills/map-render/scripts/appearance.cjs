const fs = require('node:fs/promises');
const { createHash } = require('node:crypto');
const sharp = require('./sharp.cjs');

// The two alternating bare floor colours distinguish the regular reference art sets.
// Sand and the green pitch each have two sets of props, distinguished below.
const palettes = [
  ['canyon', 0xec9e6f, 0xf9a675], ['stadium', 0x398e53, 0x3c9657],
  ['mine', 0x5b4150, 0x604454], ['glacier', 0x7caddf, 0x83b6eb],
  ['arcade', 0x2f2a4b, 0x322c4f], ['scrapyard', 0x2e284b, 0x302a4f],
  ['mortuary', 0x46314e, 0x4a3452], ['factory', 0x79324f, 0x7f3553],
  ['neon', 0x224179, 0x244580], ['rooftopPink', 0x96516b, 0x9e5571],
  ['temple', 0x7e4252, 0x854656], ['gray', 0x797979, 0x808080],
];
const environments = {
  Mine: 'mine', MineTrainTracks: 'mine', BBArena: 'stadiumModern', Grassfield: 'stadium',
  BBArenaVolley: 'canyon', Default: 'canyon', DefaultShowdown: 'badlands', DefaultLargeShowdown: 'badlands',
  IslandShowdown: 'badlands', AirHockey: 'glacier', Rooftop: 'rooftop', Hub: 'rooftopPink',
  Mortuary: 'mortuary', MortuaryShowdown: 'mortuary', MortuaryIslandShowdown: 'mortuary',
  CoinFactory: 'factory', CoinFactoryBB: 'factory', Scrapyard: 'scrapyard', ScrapyardShowdown: 'scrapyard',
  Arcade: 'arcade', ArcadeShowdown: 'arcade', Retropolis: 'neon',
};

// These newer exports have their own floor swatches. Keep the closest verified
// permanent materials; special seasonal props are not inferred from a floor colour.
const borderlessFloors = [
  ['neon', 0x1a365d, 0x1c3963], ['arcade', 0x404292, 0x44469a],
  ['canyon', 0x542445, 0x592649], ['glacier', 0x2f426d, 0x324673],
  ['rooftopPink', 0x2c295b, 0x2f2c60], ['mortuary', 0x34366a, 0x373970],
];

function fallbackTheme(layout, modeTheme) {
  return environments[layout.environment] ?? modeTheme;
}

function rgbDistance(a, b) {
  return ((a >> 16) - (b >> 16)) ** 2
    + (((a >> 8) & 255) - ((b >> 8) & 255)) ** 2 + ((a & 255) - (b & 255)) ** 2;
}

function strongest(histogram) {
  if (!histogram?.size) return null;
  return [...histogram].sort((a, b) => b[1] - a[1])[0];
}

function measuredPair(floors) {
  const dominant = floors.map(strongest);
  if (dominant.some(v => !v || v[1] < 4)) return null;
  // Flat colours recur in dozens of clear cells. Ignore gradients and noise in unsupported artwork.
  if (floors.some((h,i) => dominant[i][1] < [...h.values()].reduce((a,b) => a+b,0) * .16)) return null;
  return dominant.map(v => v[0]);
}

function matchingPair(measured, candidates) {
  if (!measured) return null;
  const diff = ([,even,odd]) => rgbDistance(measured[0],even) + rgbDistance(measured[1],odd);
  const best = candidates.reduce((p,q) => diff(p) < diff(q) ? p : q);
  return diff(best) <= 100 ? best : null;
}

function identifyPalette(floors, materials, fallback) {
  const best = matchingPair(measuredPair(floors), palettes);
  if (!best) return null;
  if (best[0] === 'canyon') {
    const grass = strongest(materials.F);
    if (!grass) return fallback === 'badlands' ? fallback : 'canyon';
    const [c] = grass;
    return (c >> 16) > 140 && (c >> 16) > ((c >> 8) & 255) * 1.25 ? 'badlands' : 'canyon';
  }
  if (best[0] === 'arcade' && fallback === 'rooftop') return 'rooftop';
  if (best[0] === 'stadium') {
    const barrel = strongest(materials.C), crate = strongest(materials.Y);
    if (barrel && barrel[1] >= 2) return (barrel[0] & 255) > (barrel[0] >> 16) ? 'stadiumModern' : 'stadium';
    if (crate && rgbDistance(crate[0], 0xffac38) < 125) return 'stadiumModern';
    return fallback === 'stadiumModern' ? fallback : 'stadium';
  }
  return best[0];
}

async function appearance(layout, modeTheme, reference) {
  const fallback = fallbackTheme(layout, modeTheme);
  const result = { theme: fallback, source: 'environment-or-mode' };
  if (!reference || layout.sourceType !== 'game-csv') return result;
  let file, metadata;
  try {
    file = await fs.readFile(reference);
    result.referenceSha256 = createHash('sha256').update(file).digest('hex');
    metadata = await sharp(file).metadata();
  } catch {
    return { ...result, reason: 'unreadable-reference' };
  }
  const { width, height } = metadata;
  const w = [...layout.rows[0]].length, h = layout.rows.length;
  // The classic family has one tile of frame on all sides. Other exports can
  // rotate or omit the frame. Never sample them against an unverified grid.
  const pitch = width / (w + 2);
  const regular = [15,30].includes(pitch) && height === (h + 2) * pitch;
  const borderless = (w === 21 && h === 33 && width === 932 && height === 1463)
    || (w === 100 && h === 100 && width === 1174 && height === 1174);
  if (!regular && !borderless) return { ...result, referenceFamily: 'other' };
  result.referenceFamily = regular ? 'regular' : 'borderless';
  // Read cell centres in the source bitmap; rounding a noninteger pitch to a
  // thumbnail can put samples on the seam or into the next row.
  let pixels;
  try {
    pixels = await sharp(file).toColourspace('srgb').removeAlpha().raw().toBuffer({resolveWithObject:true});
  } catch {
    return { ...result, reason: 'unreadable-reference' };
  }
  const { data, info } = pixels;
  const margin = regular ? pitch : 0;
  const sx = (width - 2*margin) / w, sy = (height - 2*margin) / h;
  const floors = [new Map(), new Map()], materials = { F: new Map(), Y: new Map(), C: new Map() };
  layout.rows.forEach((row,y) => [...row].forEach((symbol,x) => {
    const histogram = symbol === '.' ? floors[(x+y)%2] : materials[symbol];
    if (!histogram) return;
    const px = Math.floor(margin + (x+.5)*sx), py = Math.floor(margin + (y+.5)*sy);
    const i = (py*info.width+px)*info.channels;
    const color = data[i]*65536 + data[i+1]*256 + data[i+2];
    histogram.set(color,(histogram.get(color) || 0)+1);
  }));
  if (borderless) {
    const pair = matchingPair(measuredPair(floors), borderlessFloors);
    if (pair) return { ...result, theme: pair[0], source: 'reference-palette',
      floor: pair.slice(1).map(n => '#' + n.toString(16).padStart(6,'0')) };
  }
  const theme = identifyPalette(floors, materials, fallback);
  return theme ? { ...result, theme, source: 'reference-palette' } : result;
}

module.exports = { appearance, fallbackTheme, identifyPalette };
