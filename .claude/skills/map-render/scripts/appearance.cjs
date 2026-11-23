// A map's look follows its base theme alone. The current (seasonal) theme only
// changes the props around it, never the floor, vegetation or crate colours.
const styles = {
  Default: 'canyon',
  DefaultShowdown: 'badlands', IslandShowdown: 'badlands', DefaultLargeShowdown: 'badlands',
  Grassfield: 'stadium',
  BBArena: 'stadiumModern', BBArenaVolley: 'stadiumModern',
  CoinFactory: 'factory', CoinFactoryBB: 'factory',
  Mine: 'mine', MineTrainTracks: 'mine',
  Rooftop: 'rooftop',
  ArcadeShowdown: 'arcade',
  Hub: 'rooftopPink',
  AirHockey: 'glacier',
};
// Without a base theme (a map read only from a screenshot) the current theme names a look.
const environments = {
  Mine: 'mine', MineTrainTracks: 'mine', BBArena: 'stadiumModern', Grassfield: 'stadium',
  BBArenaVolley: 'canyon', Default: 'canyon', DefaultShowdown: 'badlands', DefaultLargeShowdown: 'badlands',
  IslandShowdown: 'badlands', AirHockey: 'glacier', Rooftop: 'rooftop', Hub: 'rooftopPink',
  Mortuary: 'mortuary', MortuaryShowdown: 'mortuary', MortuaryIslandShowdown: 'mortuary',
  CoinFactory: 'factory', CoinFactoryBB: 'factory', Scrapyard: 'scrapyard', ScrapyardShowdown: 'scrapyard',
  Arcade: 'arcade', ArcadeShowdown: 'arcade', Retropolis: 'neon',
};

function styleOf(baseTheme) {
  return styles[baseTheme];
}

function fallbackTheme(layout, modeTheme) {
  return environments[layout.environment] ?? modeTheme;
}

const hex = n => '#' + n.toString(16).padStart(6, '0');

function appearance(layout, modeTheme) {
  if (!layout.baseTheme) {
    return { theme: fallbackTheme(layout, modeTheme), source: 'mode', currentTheme: layout.environment };
  }
  const theme = styleOf(layout.baseTheme);
  if (!theme) throw Error(`No look for base theme ${layout.baseTheme}`);
  const result = { theme, source: 'base-theme', baseTheme: layout.baseTheme,
    baseThemeStep: layout.baseThemeStep, currentTheme: layout.environment };
  const floor = layout.themeArt?.floor;
  if (floor) {
    const rgb = floor.reduce((n, c) => n * 256 + c, 0);
    const dark = floor.reduce((n, c) => n * 256 + Math.round(c * .95), 0);
    result.floor = [hex(dark), hex(rgb)];
  }
  return result;
}

module.exports = { appearance, styleOf, fallbackTheme };
