// A map's look follows the game's current theme: its tile set picks the style and
// the theme row's preview colour gives the floor. Without theme art the mode decides.
const { lookFor } = require('./tilesets.cjs');

const hex = n => '#' + n.toString(16).padStart(6, '0');

function appearance(layout, modeTheme) {
  const tileSet = layout.themeArt?.tileSet;
  if (typeof tileSet !== 'string') return { theme: modeTheme, source: 'mode', environment: layout.environment };
  // A tile set without art is drawn with the default elements and reported by the renderer.
  const theme = (lookFor(tileSet, layout.environment) ?? lookFor('', '')).style;
  const result = { theme, source: 'tile-set', environment: layout.environment, tileSet };
  const floor = layout.themeArt.floor;
  if (floor) {
    const rgb = floor.reduce((n, c) => n * 256 + c, 0);
    const dark = floor.reduce((n, c) => n * 256 + Math.round(c * .95), 0);
    result.floor = [hex(dark), hex(rgb)];
  }
  return result;
}

module.exports = { appearance };
