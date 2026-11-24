// The game gives every theme a tile set (TileSetPrefix). The tile set, not the theme name, picks the look.
const styles = {
  mine_: 'mine', hub_: 'rooftopPink', oasis_: 'stadium', bbarena_: 'stadiumModern',
  arcade_: 'arcade', rooftop_: 'rooftop', coinfactory_: 'factory', airhockey_: 'glacier',
};

// Only the default tile set ('') depends on the theme: showdown themes keep wheat grass.
function lookFor(tileSet, environment) {
  if (tileSet === '') return { style: String(environment).includes('Showdown') ? 'badlands' : 'canyon' };
  return Object.hasOwn(styles, tileSet) ? { style: styles[tileSet] } : null;
}

// `symbols` (the grid's characters) is for per-tile checks added later.
function missingArt(tileSet, environment, symbols) {
  return lookFor(tileSet, environment) ? null : `No art for tile set ${tileSet}`;
}

module.exports = { lookFor, missingArt };
