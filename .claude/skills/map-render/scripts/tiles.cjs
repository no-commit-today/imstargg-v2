const { terrainArt } = require('./materials.cjs');
// All paths are drawn in a 24 × 24 tile, with light coming from the upper left.
const modeThemes = {
  mine: [0, 33, 40],
  canyon: [2, 3, 7, 10, 24, 28, 34, 56],
  stadium: [5, 22, 23, 32, 37],
  badlands: [6, 9, 14, 38, 72, 86],
  workshop: [8, 26, 27, 70],
  courtyard: [17, 20, 25, 31, 35, 75],
  glacier: [16, 45],
  lagoon: [48],
};
const themesById = new Map(Object.entries(modeThemes).flatMap(([name, ids]) => ids.map(id => [id, name])));

function p(d, fill, stroke = 'none', width = 1) {
  return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
}
const line = (d, stroke, width) => p(d, 'none', stroke, width);
const box = (x, y, w, h, fill, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const circle = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;

const knownTerrains = new Set(('ground wall solid-wall bush regrowing-bush water fragile clutter crate barrel fence solid-fence ' +
  'rope-fence track ice snow bumper damage slow speed spikes arena-path decoration unknown').split(' '));

const ink = '#273649', paper = '#fff2d4';
// Spawn points for mobile units remain signs: the unit itself is not fixed terrain.
const glyphs = {
  'boss-spawn': 'm3 7 5 4 4-7 4 7 5-4-3 11H6Z',
  'fixed-camp': 'm3 18 9-13 9 13H3Zm6 0h6l-3-5Z',
  'random-camp': 'm3 18 9-13 9 13H3Zm8-5h2v2h-2Zm0 3h2v2h-2Z',
  'creep-spawn': 'm5 12 4-3 2-4h2l2 4 4 3-3 5-4-2-4 2Z',
  'event-spawn': 'm13 3-8 11h6l-1 7 9-12h-7Z',
  'robot-spawn': 'M5 9h14v9H5Zm2 2v2h3v-2Zm7 0v2h3v-2ZM11 5h2v4h-2Z',
};
const teamPaint = {
  blue: { color: '#1477c4', light: '#81dfff', shadow: '#174679' },
  red: { color: '#d9444e', light: '#ffaba0', shadow: '#873448' },
  neutral: { color: '#87639b', light: '#e5c7ed', shadow: '#543e66' },
};
const directions = { n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 };
const ballTypes = ['ball', 'puck', 'basket-ball', 'volleyball', 'paint-ball'];
const knownObjects = new Set([...Object.keys(glyphs), ...ballTypes, 'gem-mine', 'safe', 'bounty-star', 'crate-spawn',
  'base', 'tower', 'arena-creep', 'arena-boss', 'cart', 'gift-base', 'bomb', 'heal', 'plate', 'exit', 'basket-side', 'spawn', 'respawn', 'goal', 'zone', 'teleport', 'jump',
  'out-of-bounds', 'paint', 'unknown']);
const oval = (x, y, rx, ry, fill, opacity = 1) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" opacity="${opacity}"/>`;
const shadow = (x, y, rx, ry) => oval(x, y, rx, ry, '#31253c', .32);

function reviewMark() {
  return p('m12 1 11 11-11 11L1 12Z', '#fc67af', '#482640', 1.7)
    + line('m8.5 8.5 7 7m0-7-7 7', '#482640', 2.7);
}

function spawnPad(kind, team, direction) {
  const [rim, ring, tint] = {
    blue: ['#13496f', '#00a9fa', '#009aed'],
    red: ['#a3131b', '#f24f5b', '#ea3947'],
    neutral: ['#3b4246', '#f0ece1', '#6b645d'],
  }[team] || ['#3b4246', '#f0ece1', '#6b645d'];
  const directionMark = Object.hasOwn(directions, direction)
    ? `<g transform="rotate(${directions[direction]} 12 12)">${p('m12 4 6 12-6-3-6 3Z', paper, rim)}</g>` : '';
  return oval(12, 12, 19.5, 19.5, tint, .49)
    + line('M12-7.2a19.2 19.2 0 1 1 0 38.4 19.2 19.2 0 1 1 0-38.4Z', rim, 3.4)
    + line('M12-4.7a16.7 16.7 0 1 1 0 33.4 16.7 16.7 0 1 1 0-33.4Z', ring, 3.5)
    + (kind === 'respawn' ? line('M16.5 10a5.2 5.2 0 1 0 .4 5.6m-.4-9.2v4.1h-4', ring, 1.7) : '')
    + directionMark;
}

// The origin is the center of the first pole's cap. Length measures pole-to-pole in grid cells.
function goalBanner({ team, axis = 'horizontal', length }) {
  const width = length * 24;
  const [edge, cloth, fold] = team === 'blue'
    ? ['#172ac9', '#496efa', '#2d49e7'] : ['#cc3525', '#ff6157', '#fc4038'];
  function pole(x) {
    return `<g transform="translate(${x} 0)">`
      + box(-6.8, 4.5, 13.6, 74, '#674d32', 4.7)
      + box(-6.6, 0, 13.2, 75, '#693b1c', 4.5)
      + box(-4.9, 1.5, 9.8, 71.7, '#cf7c43', 3.5)
      + oval(-.2, 4.7, 4.3, 3, '#eda27b')
      + [19, 42].map(y => box(-7.7, y, 15.4, 5.9, '#764725', 2.5)
        + box(-6.7, y - 1.3, 13.4, 4.6, '#bc9679', 2)
        + line(`M-4.6 ${y+.4}q3.8 2.6 9.4 0`, '#e2c3a5', 1.2)).join('') + '</g>';
  }
  const bar = p(`M0 14Q${width*.5} 23 ${width} 14V38Q${width*.53} 48 0 38Z`, cloth, edge, 2)
    + p(`M1 17Q${width*.46} 26 ${width-1} 16Q${width*.57} 42 ${width*.29} 27Z`, fold);
  const transform = axis === 'horizontal' ? '' : team === 'red' ? 'rotate(90)' : 'matrix(0 1 1 0 0 0)';
  return `<g transform="${transform}">${bar}${pole(0)}${pole(width)}</g>`;
}

function goalArt(axis, end, paint, back, rear, edge) {
  const { color, light, shadow: rim } = paint;
  if (axis === 'point') return shadow(13, 19, 5.5, 1.8) + box(9.4, 5, 2.8, 14, '#6a4236', .8)
    + p('M11 5h8l-2 3 2 3h-8Z', color, rim, 1) + line('M10 5v12', '#e2b575', .8);
  const first = end === 'first', last = end === 'last';
  const left = first ? 3 : 0, right = last ? 21 : 24;
  const post = first ? left : last ? right : null;
  // Both cells sample one drawing. Only the cloth nearest a post slopes.
  function drape(top, middle, bottom, middleBottom) {
    return `M${left} ${first ? top : middle}Q12 ${middle} ${right} ${last ? top : middle}`
      + `V${last ? bottom : middleBottom}Q12 ${middleBottom} ${left} ${first ? bottom : middleBottom}Z`;
  }
  const mesh = `<svg x="${left}" width="${right-left}" height="35" viewBox="${left} 0 ${right-left} 35">`
    + '<path d="M0 17h24v14H0Z" fill="#483546" opacity=".2"/>'
    + line('M-6 19 0 29l6-10 6 10 6-10 6 10 6-10m-36 10 6-10 6 10 6-10 6 10 6-10 6 10', '#eddfbe', .8)
    + line('M0 30h24', '#846954', 1) + '</svg>';
  const cloth = p(drape(2.5, 4.8, 21.1, 25.9), rim) + p(drape(3.3, 5.6, 19.1, 23.2), color)
    + p(drape(3.2, 5.5, 5.2, 7.8), light)
    + `<g opacity=".28">${p(drape(15.1, 19.3, 16.6, 20.5), light)}</g>`;
  const cap = edge ? 0 : back ? -3.7 : 1;
  const timber = post === null ? '' : shadow(post+.8, 32.2, 3.1, 1.8)
    + box(post-2.1, cap, 4.2, 33-cap, '#644234', 1.3) + box(post-1.55, cap, 2.8, 31-cap, '#cc884e', 1)
    + oval(post-.2, cap+.7, 1.75, .95, '#edbd7b') + line(`M${post-.8} 10v13.4`, '#efb274', .75)
    + box(post-2.05, 5.1, 4.1, 2.7, '#ead5a0', .55) + box(post-2.05, 18.8, 4.1, 1.85, '#dfca9c', .45);
  const orientation = { n: '', s: 'translate(0 24) scale(1 -1)', e: 'rotate(90 12 12)', w: 'matrix(0 1 1 0 0 0)' };
  const turn = orientation[back] ?? (axis === 'vertical' ? orientation.e : '');
  const portion = edge ? `translate(0 ${rear ? -23 : 1})`
    : back ? `translate(0 ${rear ? 13.5 : -10.5})` : 'translate(0 .5) scale(1 .68)';
  return `<g transform="${turn}"><g transform="${portion}">${mesh}${cloth}${timber}</g></g>`;
}

function gemMine(theme) {
  if (theme === 'arcade') {
    return oval(11.3,16.5,20,19.5,'#202035',.74)
      + oval(11.4,13.9,19.3,18.7,'#282542') + oval(11.4,12,18.8,18,'#5265b9')
      + oval(11.2,9.9,15.7,15.7,'#2770c0') + oval(11.3,9.1,15.7,15.5,'#292c48')
      + oval(11.4,8.2,14.2,14.6,'#69738c') + oval(11,8.1,9.1,8.8,'#26243f')
      + oval(24.8,-.1,10.4,11.7,'#2d2945') + oval(24.6,-.8,8.9,10.1,'#929fcd')
      + oval(25,-.8,7.5,8.6,'#536ca6') + oval(25.7,-.5,5.7,6.7,'#4d5a9c');
  }
  if (theme === 'neon') {
    const fin = p('M7 1Q3-7 10-11q6-3 9 .3l-4.6 2.5.7 4.4L12 1Z', '#4aaed5', '#214b79', 1.5)
      + p('M6.9-3.2q5-.6 6.3 2.6L11.5 4Q8 2.9 6.9-3.2Z', '#3cd54c', '#127236', 1.1);
    return oval(12,15,22.2,20.5,'#233f68',.72) + oval(12,12.8,20.5,18.1,'#18456e')
      + oval(12,11.6,15.7,13.6,'#273c63') + oval(12,12.5,10.5,10,'#17253d')
      + [0,120,240].map(angle => `<g transform="rotate(${angle} 12 11)">${fin}</g>`).join('');
  }
  if (theme === 'temple') return `<g transform="rotate(-36 12 12)">`
    + oval(12,15,23.4,19.4,'#68394b') + box(-7.7,-3.4,39.4,33.4,'#352e56',3)
    + box(-5.4,-1.1,34.8,28.9,'#483953',1.1) + box(-.9,3.9,25.9,18.4,'#192a48')
    + box(-9.5,-5.9,43.3,8.1,'#263763',1.2) + box(-8,-4.9,40,5.3,'#4d69b7',1.1)
    + box(-9.1,22.2,42.4,9.3,'#283761',1.2) + box(-7.6,22.5,39.6,6.1,'#4c65ab',1.1) + '</g>';

  const wood = '#602a12', copper = '#d56622';
  const left = -3, right = 27;
  return box(-10, 4.3, 45, 24, '#422f28', 2.1)
    + box(-7, 0, 39, 32.6, '#3c2931', 2.4)
    + box(-6, -5.2, 36, 34, '#74321c', 2.8)
    + box(-4.8, -3.9, 33.6, 31.3, '#dc6325', 1)
    + box(-.8, -.4, 25.6, 25, '#a73d25', .7)
    + box(3.3, 2.4, 17.4, 18.4, '#6b2811', 1)
    + box(4.8, 4.8, 14.7, 13.9, '#59230e')
    + line('M4 3.6h15.3M4.9 21H20', '#dd7831', 1)
    + [left,right].map(x => box(x-7.3, 0, 14.6, 25.3, wood, 1.1)
      + box(x-5.3, 1.4, 10.6, 21.7, copper, .7)
      + [ -4, 29 ].map(y => circle(x, y, 5.95, wood) + circle(x, y-.35, 4.05, '#bc6634')
        + oval(x-.5, y-1.2, 2.7, 2.35, '#d98942')).join('')).join('');
}

function safeArt() {
  return oval(12, 24.7, 23.1, 5.2, '#47372e', .29)
    + box(-11.6, -28.1, 44.7, 49.5, '#2c3b53', 7.8)
    + box(-9.4, -25.9, 40.1, 45.8, '#a1c5f9', 5.8)
    + box(-7.6, -23.8, 36.5, 37.8, '#81b0fa', 4.1)
    + line('M-6-24Q-5-26 2-26h21', '#c2defa', 1.3)
    + box(25, 1, 12.8, 20.6, '#2d3c56', 4.6)
    + box(26, 2.5, 10, 17.1, '#81aef0', 3.2)
    + box(-10.8, -2.8, 43.1, 30.9, '#2f415f', 7.6)
    + box(-8.5, -.7, 38.6, 26.7, '#7099e3', 5.8)
    + box(-6.6, 1.1, 35.1, 23.5, '#789fe9', 4.5)
    + p('M-6 13.1Q-1.1 8 9.8 8.2q12.5-.4 16 5.6l-1.3 5.7q-2.9 5.6-12.6 6.2-9 .2-13-4.8Z', '#5278c0')
    + p('M.1 12.9Q8.9 8.6 21.9 11.3Q25 14.4 21.7 18.2q-4.2 5.6-8.9 7.4Q6.4 24.5 2.5 20.6q-3.8-3.5-2.4-7.7Z', '#dd9825')
    + p('m7.9 14.7 1.8-1 .5 2.9-1.3 1.4-.8-1.9Zm7.4-1.6 1.4.8-.9 2.1-1.2.4Zm-3.7 3.8 1.3.9-.8 2.2-1.2-1.3Z', '#bf773e')
    + line('M-6 .4q1.2-1.4 5-1.5h23.4m5.4 4.7q3.2 3.3 1 9m3.1-7.9q2.9.2 4 1.7', '#91b5f0', 1.1);
}

function ballArt(kind, referenceFamily) {
  const amberPuck = kind === 'puck' && referenceFamily === 'regular';
  if (kind === 'puck' && !amberPuck) {
    return oval(12, 21, 14.7, 5.8, '#293847', .28)
      + p('M-3 4.5C-1-5.3 25-5.3 27 4.5v10.7C24.4 26.5-.9 26.5-3 15.2Z', '#293746', '#25303a', 1.7)
      + oval(12, 5.6, 14.6, 7.8, '#60748a') + oval(12, 5.6, 11.3, 5.4, '#405567')
      + line('M1.5 4.3Q5.3-.8 14.2-.7M.1 13.8v2.4m3-1.4v2.5m18-.8 1.3-2.2', '#899aa6', 1.2);
  }
  const football = kind === 'ball' || amberPuck, cy = football ? 8.3 : 18.4;
  const [rim, dark, face] = { ball: ['#3c2c21', '#aa622f', '#c97931'], puck: ['#3c2d23', '#a76121', '#c37c1d'],
    'basket-ball': ['#352d27', '#aa662d', '#ca892e'],
    volleyball: ['#38352f', '#7799a6', '#cfdeed'], 'paint-ball': ['#483b60', '#724f99', '#a77bc6'] }[kind];
  let seams;
  if (football) seams = line('M-1.4 6q8.6-10.7 25-2.1M.9 11.2q6.6 12.3 20.8 4.9', amberPuck ? '#ae681f' : '#b66b32', 1.7)
    + box(7.8,-4.8,8.4,13.9,'#7c4f2e',1.4) + box(9,-3.9,6.1,11.5,'#bc9d80',1)
    + box(9.1,-3.8,5.9,3.4,'#e1c4a7',.8);
  else if (kind === 'basket-ball') seams = line('M12 3.8v28.4M-1.5 17.8q13.5 5.2 27 0M1.6 8.9q9.5 18.4 21 .1M1.9 27.6q10-12.1 20.7.5', '#815220', 1.15);
  else if (kind === 'volleyball') seams = line('M7.2 4.9q1.7 11.1 8.1 14-1 8.2-7.3 13.2M-1.5 12.4Q4 25.8 11.8 25.6m3.4-6.3q7.5-3.7 11.1 1.4M9 10.9q6.3-5.4 13.7-3.1m-3.6 22.5q4-5.9 2.8-10.9', '#49727c', 1.35);
  else seams = p('M-1 14q7 6.4 14-1t11-3l2.1 6.3q-8-.4-10.6 6.2t-9.4 1.8l-6-1.4Z', '#91d6bf');
  return oval(12.4, cy+7.9, 15.5, 11.3, '#3a302a', .24)
    + circle(12, cy, 15.8, rim) + circle(12, cy-.2, 13.9, dark)
    + oval(12, cy-2.3, 13.6, 11.6, face) + seams;
}

function bountyStar(referenceFamily) {
  // Alternating tips and notches. Each face runs from two tips to the same centre.
  const rim = [[12,-19.7], [17.4,-14.3], [25,-12], [23,-5], [25,2.1], [17.4,4.4],
    [12,10], [6.6,4.4], [-1,2.1], [1,-5], [-1,-12], [6.6,-14.3]];
  const outline = `M${rim.join(' ')}Z`;
  const shades = ['#00adef', '#009edb', '#006de7', '#009dd7', '#03aff4', '#00bfff'];
  const faces = shades.map((shade, i) =>
    p(`M12 -5L${rim[2*i]} ${rim[2*i+1]} ${rim[(2*i+2) % rim.length]}Z`, shade)).join('');
  const art = oval(12, 18.8, 12, 11.7, '#0a1728', .21) + p(outline, shades[0]) + faces
    + p(outline, 'none', '#0552cd', 2.8);
  return referenceFamily === 'borderless' ? `<g transform="translate(3.6 21.7)">${art}</g>` : art;
}

function basketSide(team) {
  const red = team === 'red';
  const [rim, edge, light] = red ? ['#ed6a60', '#a03238', '#ffb7a6'] : ['#8278e8', '#454798', '#c3c7ff'];
  // This stationary court diagram shows the moving basket's side and its scoring arc.
  const arc = 'M12 -114a126 126 0 0 1 0 252';
  const dash = (color, width) => `<path d="${arc}" fill="none" stroke="${color}" stroke-width="${width}" stroke-dasharray="8 16" stroke-linecap="round"/>`;
  const net = p('M7-17q15-11 33 1l-5 12q-10 8-21 0Z', '#393959')
    + line('m10-17 5 14m2-16 3.4 17m3.3-17 1.4 18m5.8-18-2 17m8.2-15-3.7 13M13-7q9-6 23 .4M16-2q9-4 17 0', '#fbf7fc', 1.6);
  const hoop = shadow(23,18,20.6,8.4)
    + box(-2.8,-53,7.8,50.6,'#303a55',3.5) + box(-1.4,-51.8,4.8,47.8,'#dce6ed',2.1)
    + oval(24,-13,24.5,21.2,edge) + oval(24,-14.4,21.3,17.3,rim) + oval(24,-14.6,15.4,12.5,edge)
    + net + line('M6-20q6-12 20-12 11 .1 17.1 8.2', light, 2.4)
    + line('M10-4q12.4 10 25.5.1', rim, 3.5);
  return `<g transform="${red ? 'translate(24 0) scale(-1 1)' : ''}">${dash(rim,7)}${dash('#fff7ef',4)}${hoop}</g>`;
}

function exitPortal() {
  // Both portals on Bounce Bazaar are centered two cells southeast of the CSV anchor.
  const octagon = (r, cut) => `M${48-r+cut} ${48-r}h${2*(r-cut)}l${cut} ${cut}v${2*(r-cut)}l${-cut} ${cut}h${-2*(r-cut)}l${-cut} ${-cut}v${-2*(r-cut)}Z`;
  const guards = [0,90,180,270].map(angle => `<g transform="rotate(${angle} 48 48)">`
    + p('m11 22 8-11 7-2 6 6-13 15-7-3Z', '#465670', '#202d45', 2.5)
    + p('m14 21 8-9 4 1 2 3-10 10Z', '#8396aa') + '</g>').join('');
  const grate = [37,42,47,52,57].map((y,i) => {
    const inset = Math.abs(2-i)*2;
    return box(31+inset,y,34-2*inset,2.3,'#d0700d',1);
  }).join('');
  return oval(48,73,33,14,'#392c33',.23) + guards + p(octagon(36,16),'#8e571b','#263249',3.2)
    + p(octagon(32.5,14),'#ffc21a','#e18b12',2.6) + p(octagon(23,11),'#394659','#c07918',2)
    + p(octagon(18.4,9),'#ed9711','#252e45',2) + grate;
}

function objectArt({ kind, team, direction, channel, axis, end, back, edge, mode }, variant = 0, theme, referenceFamily) {
  const paint = teamPaint[team] || teamPaint.neutral;
  const { color, light } = paint;
  if (kind === 'unknown') return reviewMark();
  if (kind === 'paint') return `<g opacity=".38">${box(0, 0, 24, 24, color)}</g>`;
  if (kind === 'out-of-bounds') {
    const flake = variant % 3 === 0 ? p('m5 15 2-1.7 3 .4-2.1 1.9Z', '#496779')
      : variant % 3 === 1 ? line('m15 7 2.8-.4 1.6-.9', '#405b6c', .8) : '';
    return `<g opacity=".052">${box(0, 0, 24, 24, '#2c4058')}${flake}</g>`;
  }
  if (kind === 'spawn' || kind === 'respawn') return spawnPad(kind, team, direction);
  if (kind === 'goal' || kind === 'goal-back') return goalArt(axis, end, paint, back, kind === 'goal-back', edge);
  if (kind === 'gem-mine') return gemMine(theme);
  if (kind === 'safe') return safeArt();
  if (ballTypes.includes(kind)) return ballArt(kind, referenceFamily);
  if (kind === 'zone') return oval(12, 12, 82.4, 82.4, '#0087dd', .53)
    + '<circle cx="12" cy="12" r="51.4" fill="none" stroke="#acc6d7" stroke-width="26.6" opacity=".33"/>'
    + '<circle cx="12" cy="12" r="82.3" fill="none" stroke="#59b8fa" stroke-width="3.4"/>';
  if (kind === 'teleport') {
    const [lit, mid] = { c: ['#2f7af3','#2053e7'], d: ['#17c707','#079d03'],
      e: ['#d20c23','#a50c1d'], f: ['#ffd024','#e5ad09'] }[channel] || ['#bbacf0','#8173b0'];
    const octagon = (r, cut) => `M${23.5-r+cut} ${23.5-r}h${2*(r-cut)}l${cut} ${cut}v${2*(r-cut)}l${-cut} ${cut}h${-2*(r-cut)}l${-cut} ${-cut}v${-2*(r-cut)}Z`;
    const body = p(octagon(20, 7.5), '#34405c', '#162c4d', 1.9)
      + p(octagon(16.5, 7.1), '#5b6171', '#49546a', 1.3)
      + p('M7.7 23.2v-9l6.8-6.8h18l6.9 6.9v9.2l-6.6-2.5-18.1.2Z', '#72747c')
      + line('M7.3 23v-8.6l7.2-7.2h18.2l7.1 7.2m-.1 10.2v8.5l-7.1 7H14.7', '#8a95a8', .8)
      + p(octagon(10.2, 5.6), lit, '#162d4d', 2)
      + p('m14.7 25 4.8-4.2h8.1l4.7 4.5v2.2l-4.7 4.8h-8.2l-4.7-4.9Z', mid);
    const guards = [0,90,180,270].map(angle => `<g transform="rotate(${angle} 23.5 23.5)">`
      + p('M-.9 9.3 9-.7q.9-.9 1.8-.1l3.7 3.5.1 1.2L4.5 14.9l-1.1.1L-.9 11Z', '#566989', '#162c4d', 1.8)
      + p('m.7 9.2 8.8-8.7 3.4 3.3-2.1 2.1-1.7-1.5-6.7 6.3Z', '#8393b0') + '</g>').join('');
    return body + guards;
  }
  if (kind === 'jump') return box(2.6, 9.8, 43.8, 41.1, '#44372f55', 6)
    + box(0, 0, 45.6, 46, '#1b2e50', 5.1) + box(2.4, 1.7, 40.9, 40.7, '#56698f', 3.9)
    + box(4.5, 2.3, 36.7, 36.8, '#243b60', 2.7) + box(7, 4.1, 32.1, 31.7, '#304d74', 1.9)
    + box(8.5, 5.5, 29, 28.5, '#2c476d', 1.2)
    + `<g transform="rotate(${directions[direction] ?? 0} 22.8 20.6)">`
    + p('m22.8 7.7 12.4 13.1H29v12.4H16.7V20.8h-6.3Z', '#ffc124', '#1b2e45', 1.7) + '</g>';
  if (kind === 'bounty-star') return bountyStar(referenceFamily);
  if (kind === 'crate-spawn') return box(.6, 1.7, 23.2, 26.4, '#844c3355', .7)
    + box(.4, -11.7, 23.1, 35.2, '#a24823', .7)
    + box(2.4, -9.5, 19.3, 12.6, '#f78b42') + box(2.3, 5.5, 19.4, 15.8, '#d6632b')
    + box(4.2, -7.6, 15.4, 8.4, '#e87637') + box(1.5, .1, 21, 3.7, '#5c6669')
    + box(6, -5.7, 12, 16, '#3b464b', 2.1) + box(8, -4.2, 8, 5.3, '#738c9f', 1.2)
    + box(7.9, 2.1, 8.2, 6.3, '#536b7d', 1.5) + circle(12,4.1,1.5,'#a9bec4')
    + p('m10.1 11.2 4.5-.3-1.3 2.2 2.3-.1-4.4 5 .8-3.4h-2.6Z', '#efcfac');
  if (kind === 'basket-side') return basketSide(team);
  if (kind === 'exit') return exitPortal();
  if (kind === 'gift-base-area') return oval(12,12,43,43,color,.33)
    + `<circle cx="12" cy="12" r="42" fill="none" stroke="${color}" stroke-width="3.6"/>`
    + `<circle cx="12" cy="12" r="41.5" fill="none" stroke="${light}" stroke-width="1.6"/>`;
  if (kind === 'gift-base') {
    const ribbon = team === 'blue' ? '#becaff' : team === 'red' ? '#ffa4ae' : '#ffd58a';
    return shadow(13,32,16.5,5) + box(-4.4,-13.5,32.8,48.5,paint.shadow,3.6)
      + box(-2.6,-12.2,29.2,42.3,color,2.8) + box(-1.2,-10.3,26.4,23.4,light,2.1)
      + box(.2,-9.2,23.6,20.9,color,1.5) + box(8.8,-11.6,5.6,41.1,ribbon,1)
      + box(-2.8,17.4,29.6,5.5,ribbon,1)
      + p('M11-1.7C-.6-3.7.7-12.8 6-10.3q4.3 2 6 7 2.6-9.5 7-8.3 6.3 1-1.1 8.4l-4.2 2 5.4 4.5-3.9 2.3L11 1.1 7.2 5.4 3.6 3Z',ribbon)
      + oval(11.9,-1.7,3.1,2.5,light);
  }
  if (kind === 'cart') {
    const rim = paint.shadow;
    const wheels = [3.9,20.1].map(x => oval(x,23.6,6.1,5.4,'#303746') + oval(x,23.9,3.1,2.8,'#58687a')).join('');
    return shadow(12.2,26,16.8,3.5) + wheels
      + p('M-6.9-1.8 3-7.8l10.9-1.1 15.6 4.6 1.9 4v18.9l-6.9 5.2-14.3 1.7L-5.2 19Z', color,rim,2)
      + p('m-5.5 10.4 13.5 3.8 21.5-3.5-.4 7.3-6.3 4.4-12.6 1.1-14-4.8Z',rim)
      + p('M-4.8-.7 3-5.8l10.2-1.3L25-3.5l-3.4 2.4-11.3-2.5-8.2 4.2Z',light)
      + line('M-1.6 1.5v7.1m24.6-9v7.7',light,1.6) + circle(4,3,1.2,light) + circle(23,3.1,1.2,light);
  }
  if (kind === 'arena-creep' || kind === 'arena-boss') {
    const purple = '#ac32f4', dark = '#42234f';
    const emblem = kind === 'arena-creep'
      ? p('M-18 44q-4-10-4-28-.2-27 22-35 16-4 35 9l-9 9L5-5 2 3l23 6 12-10 8 6-2 23q-15 15-34 11Z',purple)
        + p('m11 6 13 4 14-9q-1 21-14 23-14 0-13-18Z',dark) + oval(-9,23,5.2,10,dark)
      : p('M-30-6q16-17 36-5l12 4Q29-18 41-18l-1.2 6 7.6 1.6-7.8 7.5-4.8-.1-2.2 9-6-3.5-7.2 12 8.8 3.3 9-9L48 7l6 4.6Q44 40 12 44-7 45-32 31l13-18Z',purple) + circle(17,-2,5.5,dark);
    const pointers = [0,90,180,270].map(a => `<g transform="rotate(${a} 12 12)">${p('m3-61 9 10 9-10Z',purple)}</g>`).join('');
    return oval(12,12,75,75,'#33213e',.84)
      + '<circle cx="12" cy="12" r="74" fill="none" stroke="#a92cf1" stroke-width="3.5"/>'
      + '<circle cx="12" cy="12" r="49" fill="none" stroke="#613781" stroke-width="3"/>'
      + pointers + emblem;
  }
  if (kind === 'tower') {
    const bolts = [[-14,-17],[38,-17],[-14,33],[38,33]].map(([x,y]) =>
      oval(x,y,6.3,7.1,'#334153') + oval(x-.4,y-1.6,4.7,4.6,'#65768c')).join('');
    return box(-23.5,-21,71.4,70.6,'#3a2539',5.3) + box(-23.5,-25,71,69,paint.shadow,5)
      + box(-21,-22.5,66,62.6,color,4.3) + bolts
      + p('M-10-11q2.7-14 23-15 20-.2 24 16l-4 26q-1 9-12 12H4q-11-4-12-14Z','#a1acbb','#434d65',2)
      + oval(12,-9.6,21.2,18.8,paint.shadow) + oval(12,-11.2,17.7,15.6,color)
      + line('M-.6-13.5q1.7-8.5 11.5-9.3',light,2.7)
      + box(4.2,20.8,16,18.6,'#394454',3.1) + box(6.1,22.1,12.3,13.2,'#71829d',2.2)
      + oval(12.3,31.7,3.5,3.4,'#303e4c');
  }
  if (kind === 'base') {
    const bolts = [[-28,-11],[43,-16],[-29,29],[5,49],[40,28]].map(([x,y]) =>
      oval(x,y,6.1,7.2,'#334456') + oval(x-.4,y-1.7,4.9,4.7,'#647d9d')).join('');
    return p('M-38 38V-6L-6-27 55-6v44L8 66Z','#392535','#342739',2)
      + p('M-37 34V-10L-6-32 52-9l.1 40L7 61Z',color,paint.shadow,3)
      + p('M-24-2-4-20 37-4v25L5 41l-29-13Z','#915bb5',paint.shadow,2.5)
      + bolts + line('M-5 2q-19-2-18 19m0 0q5.7 2.5 2.4 17M47 3q15-1.1 9.7 14', '#30374d',8.5)
      + oval(-.4,-16.7,21.7,23.7,paint.shadow) + oval(-.4,-22.7,20.8,18.3,color)
      + oval(.1,-25.2,14.7,12.6,light) + oval(.1,-28.3,13.2,12.2,color)
      + oval(.3,-34.9,9.5,11.6,paint.shadow) + oval(.3,-40.4,8.7,8.9,'#466695')
      + oval(-.7,-42.1,6.9,6.8,'#77a7da') + line('M16 46l2.3 4m4-7.8 2.1 4m4.4-8.1 2 3.8','#34394a',3.6);
  }
  if (kind === 'bomb' && referenceFamily === 'regular') {
    const casing = box(-7.3, -4, 14.6, 20.5, '#222a54', 4.2)
      + box(-5.6, -.6, 11.2, 15, '#6983c8', 3)
      + box(-5.4, 8.7, 10.8, 3.7, '#44569d', 1.4)
      + oval(0, -1.6, 10.7, 12.1, '#222954') + oval(-.4, -2, 8.7, 10.1, '#7188cf')
      + p('M-8.6-4.2Q-6.8-12 .2-12q5.5.1 7.1 4.5Q1.4-7.4-8.6-4.2Z', '#c8d8f8')
      + p('M-8.7-.3q6.2.5 16.9-2.9Q7.8 4.3.8 6.9q-7.4.5-9.5-7.2Z', '#adc4f1');
    return oval(11.3, 14.7, 10.2, 7.5, '#18152d', .42)
      + `<g transform="translate(10.2 2.9) rotate(-42)">${casing}</g>`;
  }
  if (kind === 'bomb') return shadow(12.7, 20, 7.6, 2.6) + circle(11, 14.2, 7.1, ink) + circle(10.4, 13, 5.5, '#5c6672')
    + box(9, 5.6, 4.8, 3.2, '#9b7856', .8) + line('M11.5 5.8q1.8-4.8 5.3-2.9', '#d9af76', 1.4)
    + p('m17.1 1 .7 1.3 2.2-.2-.9 1.6.7 1.6-1.7-.4-1.2 1.1-.2-1.8-1.2-1 1.6-.2Z', '#ffbd51');
  if (kind === 'heal') {
    const classic = referenceFamily === 'regular';
    const pad = box(.1, -2.9, 46.2, 43.6, '#1d3053', 10.4)
      + box(2.7, -.5, 41, 37.6, '#667397', 8.1)
      + box(5.3, 1.8, 35.9, 33.4, classic ? '#539a02' : '#62a11a', 6.4)
      + p('M18.3 8h10.9v8.3h8v11h-8v8.3H18.3v-8.3h-8v-11h8Z', '#0b5811', '#75a636', 1.2);
    return classic ? `<g transform="translate(0 -.25) scale(1 1.14)">${pad}</g>` : pad;
  }
  if (kind === 'plate') return shadow(12.4,31.6,22.3,6.5)
    + box(-11.5,-10.8,47.4,46.8,'#423521',5.4) + box(-10.2,-12.1,44.8,43.6,'#574a2e',5.1)
    + box(-8.4,-10.2,41,38.8,'#776c46',4.3)
    + line('M-6.5-5.8q.1-2.6 4-2.6h11m17.3 33.5h-7.2','#8c7d52',1.35)
    + p('m12-6.4 4.7 4.6 7.8.4-1.4 7.4 3.2 6.2-7 3.1-6.9 7.3-5.7-6.8-7.7-1 .8-7.8-2.4-6 7.6-2.4Z','#da902d','#79501f',1.9)
    + circle(12,8,8.4,'#f1ab39') + circle(12,8,6.8,'#ac691f')
    + p('M7.5 8c0-5.3 9-5.3 9 0 0 1.6-1.1 2.7-2 3.4v1.3h-5v-1.3C8.4 10.8 7.5 9.5 7.5 8Z','#e6a233')
    + circle(10.2,8,.95,'#8a571d') + circle(13.8,8,.95,'#8a571d');
  if (kind === 'robot-spawn') return circle(12,12,22,'#a1232d') + circle(12,12,19.3,'#db4e48')
    + circle(12,12,14.8,'#fc8977') + line('m7 7 10 10m0-10L7 17', '#ffd1c6', 4)
    + [0,90,180,270].map(a => `<g transform="rotate(${a} 12 12)">${p('m6.6-7.1 5.4 7.4 5.4-7.4-.9-3.4H7.4Z','#f36458','#9c252c',1.7)}</g>`).join('');
  if (kind === 'boss-spawn') {
    if (mode === 'BossFight' || mode === 'Takedown') {
      const crimson = '#a91b1f', enamel = '#fffafa';
      const robot = oval(10.5, -2, 67.3, 67.3, '#e33244', .51)
        + '<circle cx="10.5" cy="-2" r="67" fill="none" stroke="#ad191d" stroke-width="4.6"/>'
        + `<g transform="rotate(-9 11 -2)">`
        + p('M-22 28v-32q.8-23 19-27 14-3.4 27.4 1.4l8 3.7 2.8-4.3 6.5 5.7-1.7 7.6 2.8 8.2-.4 38Z', enamel, crimson, 3.2)
        + p('M-16 22V-.3q.8-9.5 6-9.5 5.9.7 6.2 10.3v22Z', crimson)
        + oval(-9.5, 11.3, 3.4, 7.8, enamel)
        + oval(-6.7, -18.6, 3, 3.7, crimson)
        + p('M-.7-18q12.6 1.5 26.3 7l8.3-3 3.9 4.4Q30.5 1.5 19 1.4 7.2-1 0-5.9Z', crimson)
        + p('M2.5-4q-5.9 23.3 12.3 28 18.3 3.3 21.5-16.4.9-7-2.6-12.5l-4.1 4.3q2.9 16.7-9 17.3Q9.4 17.8 10.8.2Z', crimson)
        + circle(17.3, 4.9, 3.3, crimson)
        + p('m29-25.8 9.8-25.3 11.5 7.1-15.2 18.8Zm12 8.6 12.1-10.7 4.2 9.8-14.2 5.7Z', enamel, crimson, 2.2)
        + '</g>';
      // The classic Takedown sign sits up and left of its logical pickup-code anchor.
      return mode === 'Takedown' && referenceFamily === 'regular' ? `<g transform="translate(-24 -24)">${robot}</g>` : robot;
    }
    const bone = '#fffdf7', rim = '#403e34';
    return oval(12, 0, 47.6, 47.6, '#594c3c', .36)
      + '<circle cx="12" cy="0" r="46.1" fill="none" stroke="#413e33" stroke-width="3.5"/>'
      + '<circle cx="12" cy="0" r="43.3" fill="none" stroke="#ddd9cf" stroke-width="3"/>'
      + p('M27.8-10q8 1.3 7.6-6.3l-2.3-4.4q9.2 1.9 10.5 11.3 2 10.6-8.6 14.1l-7.9-.4Z', bone, rim, 2.3)
      + p('M-9.6-6.3Q-6-22 10.2-22.7q15.6-.8 24 8.9 7.7 11.6-1.9 22.2l-2.1 7.2-5.8-.4-4.1 6.7-6.6-3.1-4.9 3.6-3.9-4.8q-9.8-1.2-12.4-8.4Z', bone, rim, 2.4)
      + p('M-7.3-5.6q-6.2-1.4-6.4-8.5-6.2 3.3-6.1 12.3.5 11.5 10.9 11.5 9.6.3 10.4-9.4-.2-9.2-8.8-5.9Z', bone, rim, 2)
      + p('m2.1-.8 13.2 3.3q-.6 9.1-7.3 8.1Q1.1 8.3 2.1-.8Zm20.1 3.1 8.2-5.9q4.8 9.5-2.3 11.7Zm-5.6 4.5 3.4 4.4-5.7-.7Z', rim)
      + line('m16.9-11.7 4.8 4.5m.8-6.1-.3 5.7m6.1-3.8-4.5 4.3', rim, 2.4);
  }
  const accent = team ? color : '#797087';
  return shadow(12.7, 19.2, 7.9, 2.4) + p('M4 7.2 6.8 4h10.4L20 7.2v8.4l-3 3.6H7l-3-3.6Z', accent, ink, 1.2)
    + `<g transform="translate(2 1.6) scale(.83)" fill-rule="evenodd">${p(glyphs[kind], paper)}</g>`;
}

module.exports = { themesById, knownTerrains, knownObjects, terrainArt, objectArt, goalBanner, reviewMark };
