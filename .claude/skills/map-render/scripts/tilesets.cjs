// The game gives every theme a tile set (TileSetPrefix). The tile set, not the theme name, picks the look.
// `unverified` lists the symbols whose art is not yet matched to evidence; drawing one removes it from here.
const looks = {
  mine_: { style: 'mine', unverified: 'a' },
  hub_: { style: 'rooftopPink', unverified: 'MXTYCBa' },
  oasis_: { style: 'stadium', unverified: 'X' },
  bbarena_: { style: 'stadiumModern', unverified: 'XTBa' },
  arcade_: { style: 'arcade', unverified: 'XTCa' },
  rooftop_: { style: 'rooftop', unverified: 'MXBa' },
  coinfactory_: { style: 'factory', unverified: 'MXTYCBaW' },
  airhockey_: { style: 'glacier', unverified: 'TCBa' },
};

// Only the default tile set ('') depends on the theme: showdown themes keep wheat grass.
function lookFor(tileSet, environment) {
  if (tileSet === '') return { style: String(environment).includes('Showdown') ? 'badlands' : 'canyon', unverified: '' };
  return Object.hasOwn(looks, tileSet) ? { ...looks[tileSet] } : null;
}

// `symbols` is the characters that occur in the grid rows.
function missingArt(tileSet, environment, symbols) {
  const look = lookFor(tileSet, environment);
  if (!look) return `No art for tile set ${tileSet}`;
  const names = [...new Set(symbols)].filter(symbol => look.unverified.includes(symbol)).sort();
  return names.length ? `No verified art for ${names.join(', ')} in tile set ${tileSet}` : null;
}

module.exports = { lookFor, missingArt };
