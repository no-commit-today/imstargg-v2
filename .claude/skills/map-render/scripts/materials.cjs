// Each tile occupies 24 units on the ground. Raised props are drawn upright in
// a 24 × 36 frame; the compositor projects the upper 12 units into the row above.
const path = (d, fill) => `<path d="${d}" fill="${fill}"/>`;
const line = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const rect = (x, y, w, h, fill, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const oval = (x, y, rx, ry, fill) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
// Fixed gradient names have identical definitions in every sprite in a batch.
function gradient(name, stops, diagonal = false) {
  const points = stops.map(([position, color]) => `<stop offset="${position}%" stop-color="${color}"/>`).join('');
  return `<defs><linearGradient id="${name}" x2="${diagonal ? 1 : 0}" y2="1">${points}</linearGradient></defs>`;
}
const upright = art => `<g transform="scale(1 .666667)">${art}</g>`;

const green = ['#38b038','#249824','#10741c','#0c5414'];
const gold = ['#ffb814','#f09c2c','#e06c14','#a85010'];
const teal = ['#20a0d0','#2890b4','#246094','#13486e'];
const cyan = ['#14b4dc','#18a8c8','#147cac','#10688c'];
const sand = ['#ec9e6f','#f9a675'];
const pitch = ['#398e53','#3c9657'];
const night = ['#2f2a4b','#322c4f'];
// The tile set table (tilesets.cjs) does not pick mortuary, scrapyard, neon, temple or gray yet; the second plan revives or deletes them.
const themes = {
  canyon: { floor: sand, grass: green },
  badlands: { floor: sand, grass: gold },
  stadium: { floor: pitch, grass: green },
  stadiumModern: { floor: pitch, grass: green },
  mine: { floor: ['#5b4150','#604454'], grass: teal },
  glacier: { floor: ['#7caddf','#83b6eb'], grass: ['#f08c9e','#df6d83','#c2485e','#953046'] },
  mortuary: { floor: ['#46314e','#4a3452'], grass: cyan },
  scrapyard: { floor: ['#2e284b','#302a4f'], grass: teal },
  factory: { floor: ['#79324f','#7f3553'], grass: gold },
  neon: { floor: ['#224179','#244580'], grass: ['#ab519a','#a3468f','#9b368b','#762669'] },
  rooftopPink: { floor: ['#96516b','#9e5571'], grass: cyan },
  temple: { floor: ['#7e4252','#854656'], grass: ['#7c9864','#6c805c','#485c38','#34432b'] },
  rooftop: { floor: night, grass: green },
  arcade: { floor: night, grass: green },
  gray: { floor: ['#797979','#808080'], grass: green },
};
themes.courtyard = themes.canyon;
themes.lagoon = themes.canyon;

function bushes(colors, regrowing) {
  const [light, mid, dark, base] = colors;
  // Three blade tips repeat across a cell. The next row overpaints the front
  // face, producing alternating light and dark teeth within a patch.
  let art = rect(0, 8, 24, 25.8, mid) + rect(0,33.6,24,2.4,base);
  for (const x of [0,8,16]) {
    art += path(`M${x} 8Q${x+1.2} 3.4 ${x+3.1} .65Q${x+4} -.55 ${x+4.9} .65Q${x+6.8} 3.4 ${x+8} 8Q${x+5.5} 11.8 ${x+4} 16.5Q${x+2.5} 11.8 ${x} 8Z`,light)
      + path(`M${x} 24Q${x+1.3} 18.6 ${x+4} 15.9Q${x+6.5} 18.6 ${x+8} 24V33.7H${x}Z`,dark);
  }
  if (regrowing) art += path('m11.5 28 .1-4.1-3.4-1.6-.8-2.3q3.8.4 4.4 2.9 1.6-3.9 5.5-3.7-.3 3.3-4.5 4.8v4Z','#bade79');
  return art;
}

// Air hockey blocks stand apart: a blue top inside a red rim, and a blue panel on the red front.
function hockeyBlock() {
  return gradient('hockeyIce', [[0,'#2c8cf8'],[100,'#0b54cf']])
    + rect(0,0,24,36,'#6a1d33',3.4) + rect(.9,.9,22.2,34.2,'#a92836',2.8)
    + rect(.9,.9,22.2,22,'#c0303c',2.8) + rect(1.6,1.5,20.8,2,'#df5a65',1)
    + rect(3.7,3.6,16.6,16.6,'url(#hockeyIce)',1.6) + rect(3.7,3.6,16.6,1.4,'#4aa2ff',.7)
    + rect(.9,22.4,22.2,1.1,'#7d1f30') + rect(5.4,25.6,13.2,6,'#1462da',1.3);
}

function rock(theme) {
  if (theme === 'glacier') return hockeyBlock();
  if (theme === 'arcade' || theme === 'stadiumModern' || theme === 'temple') {
    return rect(.3,.1,23.4,35.6,'#19376b',4) + rect(2.2,2.1,19.6,29.9,'#5566ae',3)
      + rect(2.3,2.4,19.4,20.5,theme === 'temple' ? '#6e78b8' : '#a19ae9',3)
      + rect(5.3,6.4,13.4,12.1,'#8782d1',3.8)
      + path('M6 11q1-5 4.2-5h4.1q3.5 0 4.1 4.9-2.4-2.9-6.1-2.9-4 0-6.3 3Z','#726fbd')
      + rect(9,32,6,3.7,'#19376b',1.8);
  }
  if (theme === 'mine' || theme === 'scrapyard' || theme === 'mortuary') {
    const mine = theme === 'mine', yard = theme === 'scrapyard';
    const edge = mine ? '#153c89' : yard ? '#353961' : '#1c385a';
    const face = mine ? '#6877c6' : yard ? '#555887' : '#41456f';
    const top = mine ? '#c99ced' : yard ? '#8790cc' : '#898ed7';
    let art = (mine ? gradient('mineStone', [[0,'#dbb5f7'],[46,'#c99ced'],[100,'#bb90e8']], true) : '')
      + rect(.15,0,23.7,35.9,edge,2.5) + rect(2,2.2,20,30.9,face,1.9)
      + rect(2.4,2.2,19.2,19.7,mine ? 'url(#mineStone)' : top,1.3);
    if (mine) {
      art += path('M3.5 3.1 7 2.8 5.4 4l.4 1.7-1.1-1-1.5.5ZM21.2 11l-4.6 1.7 4.6 1.2ZM8.2 32.7l1.6-8.8 1.6 8.8Z','#9d7dcf')
        + path('M3 3.2h.9v16.7h-.9Z','#e0b6fa') + rect(2.8,20.9,18.6,1.2,'#af8bdb');
    } else if (yard) {
      art += rect(4.1,4.4,11,11.8,'#5b649c',2.3) + oval(9.6,10,4,4.3,'#a6b0e3')
        + oval(9.6,10,1.4,1.5,'#52587d') + path('m11.9 19.4 3.8-3 .5-5.8 3.3-4.2 1.3 1.4-2.7 5.8.1 5.5Z','#626a9f');
    } else art += rect(4.2,3.9,15.6,14.3,'#6872af',1.7) + rect(3.1,22.5,17.8,2.4,'#515687');
    return art;
  }
  if (theme === 'neon') {
    return rect(0,0,24,36,'#053260',3) + rect(2,14,20,19,'#009b31',3)
      + path('M1.8 13Q2 4 7 2.2h10q5.5 1.8 5.2 10.8L12 24Z','#45b2e6')
      + oval(12,6.4,9.2,5.1,'#087c1e') + oval(12,6.2,4.6,2.5,'#06335b')
      + path('M3.4 19Q10 21 11 31.4q-6.2-2.2-7.6-12.4m17.2 0q-6 2.4-7.6 12.4 6-1.5 7.6-12.4','#00bc44');
  }
  return rect(0,0,24,36,'#88401c') + rect(2.5,2.5,19,30.9,'#984925')
    + rect(2.5,2.4,19,18.9,'#a3654e') + rect(2.6,2.4,18.8,16.5,'#ec8464')
    + path('M2.6 29q9.4-8.5 18.8 0v2.5q-9.3-6.7-18.8.2Z','#75401f')
    + path('M3.7 31.4q8.6-5.1 16.8-.1-8.5-3.5-16.8.1Z','#ac684c');
}

function brick() {
  let art = rect(0,0,24,36,'#a93825') + rect(2.5,2.5,19,18.9,'#cf4734');
  for (const [y, split] of [[2.5,true],[9.8,false],[17,true]]) {
    const h = y===17 ? 4.1 : 5.4;
    if (split) art += rect(2.5,y,8.3,h,'#ec6050') + rect(13.1,y,8.4,h,'#ec6050');
    else art += rect(2.5,y,19,h,'#ec6050');
  }
  art += rect(2.4,21.3,19.2,.75,'#e08d64') + rect(2.4,22.1,8.4,3.5,'#cf4734')
    + rect(13.1,22.1,8.5,3.5,'#cf4734') + rect(2.4,26.4,19.2,3.7,'#cf4734')
    + rect(2.4,31.1,8.4,2.1,'#cf4734') + rect(13.1,31.1,8.5,2.1,'#cf4734');
  return art;
}

function insetFace(edge, side, top, inset) {
  return rect(0,0,24,36,edge) + rect(2.5,2.4,19,31.1,side) + rect(2.5,2.4,19,19.6,top)
    + rect(5.8,5.7,12.4,11.4,inset) + rect(5.8,6,12.4,1.1,side)
    + rect(5.8,24.1,12.4,5.2,inset) + rect(5.8,24.1,12.4,1.3,side);
}

function metal() {
  let art = insetFace('#3c4864','#637292','#9799b7','#556282')
    + rect(2.5,2.7,19,2.2,'#b4b6cc') + rect(4.8,5.1,14.4,12.6,'#556282')
    + path('M6.1 7.8l2.5-2 2.3.4 1.2 1.4 1.6-1.5 2.2-.2 2.1 2.3-.9 2.3-1.5 1.2 1.7 1.5.6 2.1-2.3 1.9-2.3-1.2-1.1-1.3-2 1.6-1.8.5-2-2.4 1-2.1 1.4-1-1.7-1.6Z','#9799b7')
    + path('M6.5 8.3Q7.5 4.8 10 6l2.1 1.6L14.4 6q2-.9 3.4 1.8l-1 .7q-1.2-1.6-2.8-.4l-2 1.1-2.3-1.7q-1.4-.7-2.4 1.2Z','#b4b6cc')
    + rect(2.6,20,18.8,1.1,'#8589ab') + rect(5,24.6,14,2.5,'#54617f');
  for (let x=5.6; x<19; x+=2.1) art += rect(x,27.6,.8,1.7,'#566381');
  return art;
}

function crystals() {
  const outline = '#5c1c86';
  return gradient('gemCrown', [[0,'#ffc0ff'],[20,'#f85afc'],[70,'#ed44fc'],[100,'#d32bfa']], true)
    + path('M2.6 10.3Q4.9 2.3 10.3 1.6h6.2q3.4 1.1 5.6 7l-.8 5.6q2.6 2.5 2.4 7l-5.9 12.7q-1 1.7-2.4 1.7H8.8q-2.2-.3-3.2-2.8L.7 21.4q-.5-4.2 2.5-6.8Z',outline)
    + path('M4.6 10.1q1.6-6.4 6.9-6.5h4.3q3.4 1.5 4.3 5.7l-.4 5.3-6.6 3.8-7.4-2.1Z','url(#gemCrown)')
    + path('M7.1 7.2q3.2-4.4 8.4-3.7l3.3 2.3-5.1-.5-2.6.3Z','#ffa1ff')
    + path('M2.5 19q.6-4.1 4.6-6.6l8-1.1 4.1 1q2.8 3.4 2.6 7.1l-5.8 13.8-7.5.3Z','url(#gemCrown)')
    + path('M3.1 17.8q1.8-4.2 4.7-4.8l5.8-1.1-2 2.7-3.8 3.1-2.7 4.3Z','#ff83ff')
    + path('m4.2 17.1 3.3-3.5 3-.6-1.8 1.9-2.2.8-.3 1.7Z','#ffd7ff')
    + path('m13.3 12.3 4.3-.2 2.5 2.2.7 3.8-2.5-2.2-3.3-.8Z','#f979ff')
    + path('m8.6 33.2 2.4-8.8 1.6-2.9 3.4 11.7Z','#df2af6');
}

// A navy booth with a light lid and four dark window panes on its front.
function rooftopBooth() {
  let art = rect(.3,.3,23.4,35.4,'#1d2c63',2.4) + rect(1.9,1.9,20.2,31.6,'#4352a0',1.8)
    + rect(1.9,1.9,20.2,5.4,'#8599d6',1.6) + rect(2.4,7.6,19.2,2.6,'#a2b2ec')
    + rect(1.9,28.4,20.2,5.1,'#20346a',1.2);
  for (const [x, y] of [[4.6,12],[12.6,12],[4.6,19.6],[12.6,19.6]]) art += rect(x,y,6.8,6.6,'#1e2850',.8);
  return art;
}

// Hub stone: a maroon rim, a light pink top with a deeper inset, a darker lip and a mauve front.
// Wall 2 carves a relief into the same block in place of the inset: a light cross in a darker ring,
// with a point breaking the rim above it.
function hubStone(carved) {
  let art = rect(0,0,24,36,'#772244',1.8) + rect(2.4,16,19.2,9.2,'#cc6688')
    + rect(2.4,25.2,19.2,2.4,'#994455') + rect(2.4,27.6,19.2,6,'#995566')
    + rect(2.4,carved ? 1.2 : 2.4,19.2,carved ? 18 : 16.8,'#ee99aa',2.4);
  if (!carved) return art + rect(4.8,4.8,14.4,12,'#ee8899',1.2);
  return art + path('M10.2 1.8 12 0l1.8 1.8Z','#ee99aa') + oval(12,10.2,7.6,7.2,'#dd8899') + oval(12,10.2,5.8,5.4,'#ee99aa')
    + rect(10.8,3,2.4,9,'#ffbbcc',.6) + rect(8,4.6,8,2.2,'#ffbbcc',.6) + oval(12,15.2,1.3,1.2,'#ffbbcc')
    + oval(8.4,10.6,1.4,1.2,'#cc7788') + oval(15.6,10.6,1.4,1.2,'#cc7788')
    + path('M5 21.4l2.4-1.2 1.6 1.6-2 1.4Zm9.6 1.8 2.6-1.6 1.8 1.2-2.4 1.6Z','#dd6688');
}

// A navy mailbox: a domed violet lid lit on its right, a slot under its rim, a door and two feet.
function hubMailbox() {
  return rect(1.6,29,6,6.4,'#221166',1.2) + rect(16.4,29,6,6.4,'#221166',1.2)
    + rect(3,29,3.2,4.6,'#332288') + rect(17.8,29,3.2,4.6,'#332288')
    + path('M0 31.2V9.6Q0 .2 7.2 0h9.6Q24 .2 24 9.6v21.6Z','#221166')
    + path('M2.2 14.4V9.8Q2.2 2.4 8.2 2.2h7.6q6 .2 6 7.6v4.6Z','#5544dd')
    + rect(2.4,6,2.4,8.4,'#4433aa',1.2) + rect(16.4,4.8,2.6,7.4,'#9999ff',1.3)
    + rect(2.4,16.8,19.2,14.4,'#332288')
    + path('M2.2 31.2V15.4q0-2.2 2.2-2.2h15.2q2.2 0 2.2 2.2v15.8h-2.6V17.6q0-1.2-1.2-1.2H6q-1.2 0-1.2 1.2v13.6Z','#445599')
    + rect(4.2,13.8,15.6,1.4,'#446699',.7)
    + rect(5.4,17.6,13.2,2.8,'#000011',1.4) + rect(5.4,21.6,13.2,3,'#5544bb',.8);
}

// A pink box: a light lid around a hot pink inset, a pale lip and a darker panel on its front.
function hubBox() {
  return rect(0,0,24,36,'#772244',1) + rect(2.4,1.2,19.2,19.2,'#ff99aa') + rect(4.8,4.8,14.4,12,'#ff88aa')
    + rect(6,6,12,1.2,'#dd5577') + rect(6,7.2,12,9.6,'#ff7788') + rect(7.2,7.2,9.6,8.4,'#ff6688')
    + rect(2.4,20.4,19.2,1.2,'#ffaabb') + rect(2.4,21.6,19.2,12,'#ee7799')
    + rect(4.8,24,13.2,6,'#cc4466') + rect(6,25.2,10.8,3.6,'#dd5566') + rect(4.8,30,13.2,1.2,'#ff99bb');
}

// A violet bin seen from above: a navy rim round a lit lid with a dark opening, over a ribbed body.
function hubBin() {
  return path('M1.2 12.6V24.4q0 5.2 3.2 7.4 3 1.8 7.6 1.8t7.6-1.8q3.2-2.2 3.2-7.4V12.6Z','#332277')
    + path('M3 14V24.2q0 4 2.6 5.6 2.6 1.6 6.4 1.6t6.4-1.6Q21 28.2 21 24.2V14Z','#333377')
    + path('M3 19q9 5.4 18 0v1.6q-9 5.2-18 0Zm0 5.6q9 5.4 18 0v1.6q-9 5.2-18 0Z','#444477')
    + oval(12,10,11.4,10,'#332277') + oval(12,9.4,9.6,8,'#6655dd')
    + path('M4.4 8.6Q5.6 3 12 2.6q-5 1.4-6.4 6.6Z','#7766ee')
    + oval(12,10.2,5.4,4.4,'#4433aa') + path('M6.8 9.6Q8 6 12 6t5.2 3.6Q15 8 12 8T6.8 9.6Z','#332288');
}

// The breakable hub prop is a low barricade in its own cell: a striped board on two orange legs.
function hubBarricade() {
  let art = rect(2.4,24,7.2,8.4,'#662200',1.2) + rect(14.4,24,7.2,8.4,'#662200',1.2)
    + rect(3.6,24,4.8,6.6,'#cc7711') + rect(15.6,24,4.8,6.6,'#cc7711')
    + rect(3.6,29.4,4.8,1.2,'#773300') + rect(15.6,29.4,4.8,1.2,'#773300')
    + rect(0,12,24,13.4,'#772200',2.4) + rect(2.2,14.2,19.6,9.6,'#ee7700',1) + rect(2.2,14.2,19.6,3.6,'#ffbb44',1);
  for (const x of [3.2, 10.4, 17.6]) art += path(`M${x+2} 14.2h3.4l-3.4 9.6h-3.4Z`,'#992200');
  return art;
}

// Coin factory wall 1 is a stack of gold coins: a pale coin on top with a face in a brown ring,
// and the rims of the coins below as lighter bands.
function coinFactoryCoinStack() {
  return rect(.4,.2,23.2,35.4,'#663300',9) + rect(2,10,20,24,'#dd9922',7.6) + rect(2,10,20,21.6,'#eeaa22',7.6)
    + path('M2 20.4q10 5.4 20 0v2q-10 5.4-20 0Zm0 6.4q10 5.4 20 0v2q-10 5.4-20 0Z','#ffbb44')
    + oval(12,10,10,8.6,'#ffcc66') + oval(12,10.4,9.2,7.6,'#eeaa33')
    + oval(12,10.4,7,5.8,'#885522') + oval(12,10.6,5.4,4.4,'#dd9933')
    + oval(10.2,10,1.1,1.3,'#663300') + oval(13.8,10,1.1,1.3,'#663300') + line('M10.2 12.6q1.8 1.4 3.6 0','#663300',.9)
    + path('M4.4 8.2Q6 3.4 12 2.8q-4.6 1.4-5.8 5.6Z','#ffdd88');
}

// Coin factory wall 2 is a pale pink egg in a green rim, with a rainbow ring round a white spot
// at its top and a mint patch low on its right.
function coinFactoryEgg() {
  return rect(1.2,.4,21.6,34.8,'#337755',10.4) + rect(2.6,1.8,18.8,32,'#eebbee',9.4)
    + rect(2.6,22,18.8,11.8,'#ddbbee',6) + oval(17,27.6,3.6,4.6,'#77eeaa') + oval(6.2,21.6,2.4,3.2,'#eedd99')
    + oval(12,10.4,7.4,7,'#ffeeff') + line('M6 11.6Q5.6 5 11.4 4.4','#8877ee',2.4)
    + line('M5.8 13.6q.6 3.4 3.2 4.8','#66ddee',2.4) + line('M13.4 4.4q4.6.6 5 6','#ff99cc',2.4)
    + oval(12,11,3.8,3.6,'#ffffee');
}

// The coin factory decoration wall is a navy pot holding a curled purple plant and green leaves.
function coinFactoryPlant() {
  return rect(.6,13.2,22.8,22.2,'#223355',2.4) + rect(2.4,14.8,19.2,12.6,'#555588',1.2)
    + rect(4.2,16.6,15.6,9.6,'#223355') + oval(8.4,23,3.6,2.4,'#3355bb')
    + rect(2.4,27.4,19.2,2.6,'#8888bb') + rect(2.4,30,19.2,3.6,'#555588')
    + path('M11 24q1.4-7.6 9.6-10.4 1.4 1.4.6 3.6-3.4 5-10.2 6.8Z','#335522') + path('M12.4 22.4q2-5.6 7.4-7.8.4 1.2-.6 2.8-2.8 3.4-6.8 5Z','#66aa44')
    + path('M13 25.6q3.6-3.8 9-2.6-.2 1.8-2.2 2.6-3.6 1.2-6.8 0Z','#447733')
    + rect(.6,0,14.4,20.4,'#662288',5.6) + rect(2.2,1.4,11.2,17.4,'#bb55dd',4.4)
    + rect(2.2,1.4,11.2,9.6,'#dd66ff',4.4) + rect(.6,9,7.6,3,'#662288',1.4)
    + oval(6.6,4.4,2.6,1.6,'#ee99ff') + oval(5.6,15.4,1.8,1.2,'#ee77cc');
}

// The coin factory crate is an orange box filled with purple gems that rise above its rim.
function coinFactoryGemBox() {
  return rect(.6,13,22.8,22.4,'#663311',1.6) + rect(2.2,14.4,19.6,19.6,'#dd7711',.8)
    + rect(2.2,14.4,19.6,2.2,'#ffaa66') + rect(2.2,31.4,19.6,2.6,'#cc6611')
    + rect(5.4,22.6,13.2,7.2,'#993311',.6) + rect(6.6,24.2,10.8,4,'#cc3322')
    + path('M.4 18.4V9.8Q.4 6 3.4 5.4 5 5.2 6 6.4 6.6 2.6 9.4 1.2L12 0l2.6 1.2q2.8 1.4 3.4 5.2 1-1.2 2.6-1 3 .6 3 4.4v8.6Z','#662288')
    + path('M2 16.8V10.2q0-2.8 1.8-3.2 1.8-.2 2.8 2.2L7.8 5.6Q8.8 3 12 1.8q3.2 1.2 4.2 3.8l1.2 3.6q1-2.4 2.8-2.2 1.8.4 1.8 3.2v6.6Z','#aa44cc')
    + path('M9.4 4.8Q10.6 3 12 2.6l1.6 1.4.6 5.4-2.2 1.8-2.4-1.6Z','#cc66ee') + path('M3 9.2q.8-1.4 2-.6l.4 4.2-1.8 1.4L3 12Z','#cc66ee')
    + path('M17.6 10.4q1-2 2.4-1.6l.6 3.2-1.8 1.6Z','#9944bb')
    + oval(11.2,5.6,.9,1.6,'#ee99ff') + oval(4.2,9.8,.7,1.1,'#ee99ff') + oval(18.8,10.6,.7,1,'#ee99ff');
}

// The coin factory barrel is a pink orb marked with a white lightning bolt, on a navy stand.
function coinFactoryOrb() {
  return rect(4.4,21.6,15.2,13.8,'#223355',6.4) + rect(5.8,23,12.4,10.4,'#445588',5)
    + oval(12,24.6,6.2,2.4,'#8888bb') + oval(12,30.2,6,2.4,'#334477')
    + oval(12,11.6,11.4,11.4,'#772255') + oval(12,11.6,9.8,9.8,'#dd55dd') + oval(12,13.8,8.8,7.4,'#cc55dd')
    + oval(10,8,6.2,5,'#dd77ee')
    + path('M8 6l8.4 4.8-3.6 1.4 4 4.8-9.2-4.6 3.6-1.4Z','#ffffff');
}

// The breakable coin factory prop is a lamp in its own cell: a yellow bulb, pale at its top, on a navy stand.
function coinFactoryLamp() {
  return rect(4,26,16,9.6,'#223355',4.8) + rect(5.4,27.2,13.2,7.2,'#445588',3.6)
    + oval(12,28.4,6.4,1.8,'#8888bb') + oval(12,32.4,6.2,1.6,'#334477')
    + path('M12 29Q9 25.4 6 21 4 18.2 4.2 15.2 4.8 8.2 12 8q7.2.2 7.8 7.2.2 3-1.8 5.8-3 4.4-6 8Z','#664422')
    + path('M12 26.6Q9.4 23.6 7.2 20.2 5.8 18 6 15.4 6.4 9.8 12 9.6q5.6.2 6 5.8.2 2.6-1.2 4.8-2.2 3.4-4.8 6.4Z','#ffbb55')
    + path('M6 15.4Q6.4 9.8 12 9.6q5.6.2 6 5.8.1 1.6-.4 2.8Q12 16.4 6.4 18.2 6 17 6 15.4Z','#eecc88')
    + oval(9.6,12.2,1.8,1.4,'#ffeedd');
}

// Arcade wall 2 is a yellow machine shaped like a seat: a light back above a deeper face
// with a slot and two lips, standing on a blue base.
function arcadeMachine() {
  return rect(0,0,24,35.4,'#333388',4) + rect(1.2,1.2,21.6,33.6,'#443333',3.4) + rect(2.4,2.4,19.2,24,'#bb8844',3)
    + rect(3.6,2.4,16.8,23.8,'#ee9900',2.6) + rect(3.6,2.4,16.8,6.4,'#ffbb11',2.6) + rect(4.8,2.4,14.4,1.2,'#eebb33',.6)
    + rect(8.4,11.2,7.2,2.6,'#cc8800',.6) + rect(3.6,17.6,16.8,2.4,'#cc7700') + rect(3.6,21.2,16.8,2.4,'#cc8800')
    + rect(3.6,23.6,16.8,2.6,'#ff9900') + rect(2.4,26.2,19.2,1.4,'#ddaa44')
    + rect(2.4,27.6,19.2,1.2,'#446699') + rect(2.4,28.8,19.2,1.4,'#2266ee') + rect(2.4,30.2,19.2,1.4,'#0044aa')
    + rect(2.4,31.6,19.2,2.4,'#224477',1);
}

// The arcade decoration wall is an orange sign box with a light arrow on its front,
// a hazard-striped panel along its top and two dark wheels below.
function arcadeArrowBox() {
  return rect(.6,0,22.8,34,'#884400',2.4) + rect(2.4,2.4,19.2,8.8,'#ffcc00',1)
    + path('M4.8 5h4.6l2.2 6.2H7Zm8.4 0h4.6l1.6 6.2h-4.6Z','#553300')
    + rect(2.4,13.8,19.2,13.8,'#ff6600',1) + rect(2.4,13.8,19.2,2.4,'#ff8833',1)
    + path('M4.8 22.5 10.8 17.6V20h8.4v5h-8.4v2.4Z','#ff9955')
    + rect(2.4,27.6,19.2,1.2,'#dd6611') + rect(2.4,28.8,19.2,3.6,'#aa3300')
    + oval(7.2,30.6,2.4,1.8,'#333366') + oval(16.8,30.6,2.4,1.8,'#333366');
}

// The arcade barrel is a basket: orange contents inside a golden rim, a checkered side and a golden foot.
function arcadeBasket() {
  const body = 'M9.6 0h4.8Q24 3 24 14.4V24q0 8.4-9.6 12H9.6Q0 32.4 0 24v-9.6Q0 3 9.6 0Z';
  let art = path(body,'#884400') + `<g transform="translate(12 18) scale(.88 .92) translate(-12 -18)">${path(body,'#dd9911')}</g>`
    + path('M2.4 19.2h19.2V27q-.4 2-2 3.2H4.4Q2.8 29 2.4 27Z','#cc7744');
  for (let row = 0; row < 4; row++) {
    for (let x = 2.4 + (row % 2) * 2.4; x < 21.6; x += 4.8) {
      if (row === 3 && x > 18) continue;
      art += rect(x,19.2 + row * 2.4,2.4,2.4,'#995522');
    }
  }
  return art + rect(2.4,15.8,19.2,3.4,'#ffaa11',1) + rect(2.4,18.2,19.2,1,'#dd8800')
    + path('M4.2 30.2h15.6l-2.8 3.4q-.8.8-2 .8H9q-1.2 0-2-.8Z','#cc7700')
    + oval(12,9.4,8.4,7,'#eeaa11') + oval(12,9.8,5,5,'#cc4400') + oval(12,9.4,4.6,4.4,'#ee5500') + oval(11,8.2,2,1.6,'#ff7722');
}

// Rooftop wall 1 is an air conditioner: a yellow box whose lid holds a blue panel with a dark round fan,
// over a blue-violet body.
function rooftopAirConditioner() {
  return rect(0,0,24,36,'#333399',2.4) + rect(1.2,1.2,21.6,33.6,'#443355',1.6)
    + rect(2.4,26.4,19.2,1.2,'#555588') + rect(2.4,27.6,19.2,6,'#6666bb')
    + rect(2.4,2.4,19.2,22.8,'#eecc77',1.6) + rect(2.4,15.6,19.2,3.6,'#ffcc22') + rect(2.4,19.2,19.2,4.8,'#ee8800')
    + rect(2.4,24,19.2,1.2,'#cc8844')
    + rect(4.8,2.4,14.4,14.4,'#7788dd',3.6) + rect(6,2.4,12,1.6,'#99aaff',.8)
    + oval(12,9.6,4.8,4.2,'#333366') + oval(12,9.6,3.2,2.8,'#444477') + oval(12,9.6,1.6,1.4,'#6677cc');
}

// Rooftop wall 2 is a pot of pink flowers: a big pink bloom over an orange planter with a dark brown rim
// and green leaves hanging over its left side.
function rooftopFlowerPot() {
  const bloom = 'M3.6 1.2Q8.4-.4 14.4 1.2q5.4 2 7.2 6.6.6 3.6-1.8 7.2-3.6 4.2-9.6 4.6-4.8-.2-7.6-2.2Q.4 15 0 10.8-.2 4.2 3.6 1.2Z';
  return rect(0,16.8,24,18,'#772200',1.2) + rect(2.4,32.4,19.2,3.6,'#662200',1.2)
    + rect(2.4,19.2,19.2,9.6,'#ee8833') + rect(2.4,28.8,19.2,3.6,'#bb5511') + rect(2.4,19.2,6,1.2,'#cc7744')
    + path('M2.4 20.4q3-1.2 6 .6 3.6 1.2 4.8 4.8-2.4 3.6-6 3.6H2.4Z','#225533')
    + path('M2.4 21.6q2.6-.8 5.2.6 3 1.2 3.8 3.6-2 2.4-4.8 2.4H2.4Z','#33aa66') + oval(6.2,23.4,1.8,1.2,'#44bb66')
    + path('M18 14.4q3-1.2 5.4.4l-1.2 3.4q-2.6.8-4.6-.8Z','#448866')
    + path(bloom,'#772255') + `<g transform="translate(11 10) scale(.86 .84) translate(-11 -10)">${path(bloom,'#dd66aa')}</g>`
    + oval(5.6,5.4,3,2.4,'#ffaaee') + oval(17.6,9.6,2,2.6,'#ffaaee') + oval(8.4,16.2,2.8,1.8,'#ffaadd');
}

// Grass field wall 2 is a wooden crate under a cover of green leaves: a dark green rim round the leaves,
// a lit leaf or two on top, and the crate's brown front with a slot and a light board below them.
function grassFieldLeafyCrate() {
  return rect(0,21.6,24,14.4,'#8e4b36') + rect(2.4,24,19.2,9.6,'#ce785e') + rect(4.8,25.2,14.4,6,'#c0684b')
    + rect(8.4,27.6,7.2,1.2,'#935335') + rect(4.8,31.2,14.4,1.2,'#f3a288') + rect(2.4,22.8,19.2,1.4,'#1c510c')
    + rect(0,0,24,22.8,'#0d5f1b',1.2) + rect(2.4,2.4,19.2,16.8,'#29a63b') + rect(2.4,19.2,19.2,2.4,'#3d9542')
    + path('M12 6.6q1.8-3.4 6.2-3.2 1.2 3.4-2.2 6-2.6 1.4-4-2.8Z','#41c054')
    + path('M2.4 8.4q4.2-.8 8.6.6-2.6 2.4-8.6 1.4Z','#43c055')
    + line('M3.4 12.4q2.2 2.8 5.8 3.2M17.8 10.2q-.8 2-3 2.6','#18892a',1.2);
}

// The Brawl Ball arena's wall 2 is a stack of black tyres: the top tyre seen from above with a grey rim
// round a blue hub, and the lighter edge of the tyre below showing on the stack's dark side.
function arenaTyreStack() {
  return rect(0,6,24,30,'#20232e',8.4) + rect(1.6,7.6,20.8,26.8,'#2a2c34',7.2)
    + path('M3.2 25.6q8.8 6.4 17.6 0v1.6q-8.8 6-17.6 0Z','#3b3c49')
    + oval(12,10.4,12,10.4,'#20232e') + oval(12,10.6,9.8,8.4,'#3b3c49')
    + oval(12,11,7.2,6,'#666e77') + oval(12,11.2,4.6,3.8,'#47505e') + oval(12,11.4,4,3.2,'#5b7299')
    + path('M10.6 9q3.6-.8 5 2.4-1.6-1.4-5-2.4Z','#8f9ec1');
}

// The Brawl Ball arena's decoration wall is a square green shrub in a lavender pot,
// with brown soil showing between the shrub and the pot's rim.
function arenaPottedShrub() {
  return path('M0 22h24v3.2q0 10.8-9.6 10.8h-4.8Q0 36 0 25.2Z','#3a355f')
    + path('M1.6 22h20.8v3.6q0 8.8-8 8.8h-4.8q-8 0-8-8.8Z','#3a4888')
    + oval(12,25,10,5,'#9896f4') + oval(12,22.6,5.2,3,'#8a4c1f') + oval(12.4,22.4,2.4,1.2,'#b8663f')
    + rect(0,0,24,21.4,'#154d1b',4.4) + rect(2,2,20,17.4,'#177e20',3.2)
    + rect(2.8,2.8,18.4,15.8,'#2b933c',2.4) + rect(2.8,2.8,18.4,8.6,'#31a93c',2.4)
    + path('M4.4 6.4q3.6-2.4 8.4-.8-3.6 1.6-8.4.8Zm9.2-1.4q3.8-1.6 6.4 1-3.4-.2-6.4-1Z','#3ab94d')
    + rect(2.8,11.4,18.4,.8,'#248b36');
}

function cactus() {
  const art = gradient('cactusSkin', [[0,'#69c183'],[34,'#369953'],[75,'#269030'],[100,'#257928']],true)
    + oval(12,20.8,10.8,14.1,'#185c13') + oval(12,20.3,8.7,11.9,'url(#cactusSkin)')
    + path('M1.1 19.6Q.3 13.2 5.2 12q5 1.4 2.9 9.7-2.3 4.7-4.6 3.2Z','#369953')
    + path('M16.5 14.7q5.2-3.5 6 .6.5 5.9-5.3 8.6-3.9.1-3.1-3.2Z','#45a768')
    + oval(4.8,18.7,1.5,2.3,'#8add8a') + oval(18.9,16.6,1.4,2.1,'#84d88a')
    + path('m3.5 10.4 2.4-4.7L7 1.6l4.5.6 2.1-1.1L16 3l3 .7 1.2 4.5 2.2 2.3-1.8 3.5-3.3-.5-3.3 3.2-2.1-2.4-4 1.2-2.4-3.3-2.8-.2Z','#c91e30')
    + path('m6.1 10 2-3.8 1-2.3 2.7 1.4 2.1-1.8 1.7 2.4 2.1.2 1.2 3.4-3.3 1.3-1.5 2.9-2.4-1.9-3 .7-.6-2.5Z','#ef3f4f')
    + oval(10.2,6.5,1.6,1.9,'#e82d3e') + oval(15.8,7,1.9,2,'#e82d3e')
    + oval(12.4,8.8,2.6,2,'#ffab38') + oval(11.8,8.4,1.1,.9,'#ffd064');
  return art;
}

// One cone per cell: a dark outline, a mauve body lit at its tip and a blue core.
function hockeyCone() {
  return path('M12 1.6Q8 4.2 5.4 11.4L2.2 30.4q-.6 4.4 3.4 4.4h12.8q4 0 3.4-4.4L18.6 11.4Q16 4.2 12 1.6Z','#45233f')
    + path('M12 3.4Q9 5.6 6.8 11.8L3.9 30.2q-.3 2.8 2.2 2.8h11.8q2.5 0 2.2-2.8L17.2 11.8Q15 5.6 12 3.4Z','#a35c8c')
    + path('M12 3.4Q9.6 5.2 7.8 9.6q4.2-1.8 8.4 0Q14.4 5.2 12 3.4Z','#d06c98')
    + path('M3.9 30.2q-.3 2.8 2.2 2.8h11.8q2.5 0 2.2-2.8l-.3-2.2q-7.8 2.2-15.6 0Z','#93355c')
    + path('M12 6.4q-1.4 0-2.2 2.6L6.2 29.4h11.6L14.2 9q-.8-2.6-2.2-2.6Z','#7d5cb2')
    + path('M12 9q-1.1 0-1.7 2.2L7.6 28.4h8.8l-2.7-17.2Q13.1 9 12 9Z','#3f5fd0')
    + path('M12 9q-1.1 0-1.7 2.2L8.3 24q1.7-7.2 3.7-11.6Z','#5c86ec');
}

// A navy-rimmed stadium seat: lavender back, a slot below its lip, and an orange front rail.
function rooftopSeat() {
  return rect(.3,.3,23.4,35.4,'#2a2963',3) + rect(1.9,1.9,20.2,31.6,'#3f40a0',2.4)
    + rect(1.9,1.9,20.2,21.4,'#5d5fce',2.4) + rect(2.6,2.4,18.8,3.2,'#9094fb',1.4)
    + rect(5.2,16.6,13.6,2.2,'#34337a',1) + rect(2.4,21.4,19.2,2,'#7d81e8')
    + rect(2.4,27.4,19.2,5.4,'#7a4416',1);
}

function crate(theme) {
  if (theme === 'glacier') return hockeyCone();
  if (theme === 'rooftopPink') return hubBox();
  if (theme === 'factory') return coinFactoryGemBox();
  if (theme === 'rooftop') return rooftopSeat();
  if (theme === 'stadiumModern') return rect(.4,.3,23.2,35.1,'#864526',4) + rect(2.3,2.2,19.4,30.5,'#e9762a',3)
    + rect(2.3,2.2,19.4,18.1,'#ffac38',3) + oval(16,8,3.2,3,'#ffd28b') + rect(3.7,27,3.2,2.8,'#aa5426') + rect(17.1,27,3.2,2.8,'#aa5426');
  const colors=theme==='mortuary' ? ['#6d294b','#a93d69','#ce628a','#bb507f','#91345c','#db7499']
    : ['#693c14','#d58741','#ffb165','#e78a49','#bc6e37','#ffc080'];
  const [edge,side,top,inset,shade,lip] = colors;
  const grain = theme === 'mortuary' ? 'maroonPanel' : 'woodPanel';
  return gradient(grain, [[0,shade],[55,inset],[100,side]]) + rect(0,0,24,36,edge) + rect(2.4,2.4,19.2,31.2,side) + rect(2.4,2.4,19.2,19.2,top)
    + rect(5.9,5.6,12.2,11.2,inset) + rect(5.9,5.6,12.2,1.2,shade) + rect(2.4,20.9,19.2,.8,lip)
    + rect(5.9,24.1,12.2,6.5,`url(#${grain})`) + rect(5.9,24.1,12.2,.8,shade);
}

// The rooftop drum stands taller than a keg: a small lid over a ribbed blue side.
function rooftopDrum() {
  return rect(1.2,1.4,21.6,34.2,'#22396f',10) + rect(2.8,9,18.4,25,'#485e94',8.4)
    + path('M2.8 18.6q9.2 6.4 18.4 0v2.2q-9.2 6.2-18.4 0Zm0 6.6q9.2 6.4 18.4 0v2.2q-9.2 6.2-18.4 0Z','#5f7bbb')
    + path('M6.4 19.6q5.6 2.6 11.2 0v1.6q-5.6 2.4-11.2 0Z','#2a2a4c') + oval(14.6,21,1.6,.8,'#b2603e')
    + oval(12,10.4,9.6,8.4,'#2b4478') + oval(12,10,8.2,7,'#7292e2')
    + rect(6.2,9.4,11.6,1.3,'#5672bf',.6) + oval(9.2,6.4,2.4,1.2,'#9ab2f4');
}

function barrel(theme) {
  if (theme === 'rooftop') return rooftopDrum();
  if (theme === 'rooftopPink') return hubBin();
  if (theme === 'factory') return coinFactoryOrb();
  if (theme === 'arcade') return arcadeBasket();
  const wood = ['#693c14','#ad6633','#d58741','#f4a06b','#595a5a'];
  const palettes = {
    stadiumModern: ['#253366','#4554ad','#6371e3','#7e8af6','#38489b'],
    scrapyard: ['#253366','#4655ab','#6371dc','#7e8af6','#3f51af'],
    mortuary: ['#64304b','#a33f68','#ab4f79','#ce6289','#684c71'],
    neon: ['#003d2c','#00883d','#00ad45','#00c844','#006f43'],
  };
  const [edge,side,mid,top,hoop] = palettes[theme] ?? wood;
  const grain = `barrelLid${Object.hasOwn(palettes, theme) ? theme : 'Wood'}`;
  let art = gradient(grain, [[0,side],[38,side],[100,mid]]) + oval(12,23,11.5,12,edge) + path('M.5 14Q.5 3.7 12 2.3q11.5 1.4 11.5 11.7l-.4 9.5q-1 9.5-11.1 10.3Q2.1 33 .9 23.5Z',edge)
    + oval(12,21,9.45,11.3,side) + oval(12,16.2,9.5,10.2,mid)
    + path('M2.2 15.8q9.8 12.3 19.6 0v2.9q-9.8 12.4-19.6 0Zm.6 7.5q9.2 11.4 18.4 0l-.5 3q-9 10.5-17.6 0Z',hoop)
    + oval(12,12.9,11.1,11,edge) + oval(12,12.9,8.9,8.7,top) + oval(12,12.1,4.65,4.7,`url(#${grain})`)
    + path('M7.4 12.1q0-4.9 4.8-5 4.6.2 4.7 4.7-2-2.1-4.8-2.1t-4.7 2.4Z',side);
  if(theme==='neon') art += oval(12,12.5,6.1,6.4,'#d921ad');
  return art;
}

function candle(x, y) {
  return rect(x, y + 9, 10.6, 14.8, '#05317c', 3.5)
    + rect(x + 1.3, y + 8.1, 8, 13.1, '#0545ad', 3)
    + oval(x + 5.3, y + 10, 5.1, 4.1, '#0a56c1') + oval(x + 5.3, y + 9, 3.6, 3, '#1368ea')
    + path(`M${x+5.6} ${y}q.5 3.3 2.3 5.8 2.7 4.9-1.3 6.3-4.8 1.1-4.5-3.1.1-2.6 3.5-9Z`, '#53a818')
    + path(`M${x+5.8} ${y+4}q.3 2 1.8 4.4 1 2.4-1.7 3.3-2.9.2-2.2-2.7Z`, '#61b712');
}

function spikeTrap() {
  let art = '';
  for (const y of [6, 18]) {
    for (const x of [6.5, 17.5]) {
      art += path(`M${x-1} ${y+.8}q1-1.8 2 0l4.6 11.9q1.2 2.5-1.4 3.8-4.3 2-8.6-.2-2.3-1.3-1.6-3.4Z`, '#0b1f3f')
        + path(`M${x} ${y+2.6}l3.9 10.1q-.6 2.9-3.6 3-3.2-.2-3.9-2.3Z`, '#413c5d')
        + path(`M${x} ${y+2.6}l3.9 10.1q-.7 1.6-2.2 1.8l-1.8-5.1Z`, '#695d95');
    }
  }
  return art;
}

function vase(theme) {
  if (theme === 'rooftopPink') return hubBarricade();
  if (theme === 'factory') return coinFactoryLamp();
  if (theme === 'mortuary') return candle(10.5, 5.8) + candle(2.2, 10);
  if (theme === 'mine' || theme === 'badlands') {
    return oval(12,23.5,11,10.8,'#714421') + oval(12,22.4,9.6,9.3,'#f5d9a5')
      + path('M4 25q3 1.6 5.4 1.1l6.6 1.2 3.7-.7-1.3 4.1-3.4 1.4-2-.8-3 1-2.5-2.5-2.7-1.1Z','#efcf99')
      + oval(8.1,21.9,2.7,3.1,'#714421') + oval(15.5,25,3.1,3,'#714421')
      + path('m9.5 26.2 2.1-1.6.8 3.2Z','#714421');
  }
  // The Brawl Ball arena's fragile decoration is the arcade's traffic cone sprite.
  if (theme === 'arcade' || theme === 'scrapyard' || theme === 'stadiumModern') {
    return oval(12,27,10.9,7.8,'#923e16') + oval(12,25.7,9,6.4,'#e3640b')
      + path('M5.6 25.5 9.1 5q2.9-3.3 5.8 0l3.6 20.5q-6.5 5-12.9 0Z','#f27e08')
      + path('m7.8 12.1 8.5.1 1.1 6.2q-5.1 2.8-10.8 0Z','#f8dfc9') + oval(12,5.2,3,2.3,'#af4315');
  }
  return oval(12,21.5,11.1,12.7,'#a5161a') + oval(12,21.2,9.3,10.9,'#eb5359')
    + path('M3.1 18.8q4.2-2.6 8.9 1.9 4.7-4.4 8.9-1.9l-.2 3.7q-3.8-1-6.9 3.1l-1.8 2.2-1.7-2.3q-3.3-4.5-7-3.1Z','#ffa568')
    + rect(5.2,8.2,13.6,9.5,'#ae2126',3) + oval(12,9.6,7.5,6.9,'#a5161a')
    + oval(12,9.3,6,5.5,'#eb5359') + oval(12,9,3.3,3.1,'#a5161a') + oval(11.5,8.5,1.6,1.2,'#8e1821');
}

function woodPost(x, y, w, h, rings) {
  const cut=Math.min(w*.2,3.5), cap=w*.78;
  let art=rect(x,y,w,h,'#703a13',cut) + rect(x+1.55,y+1.65,w-3.1,h-3.5,'#b96834',cut*.72)
    + rect(x+1.75,y+1.7,w-3.5,cap,'#efa987',cut*.72);
  art += line(`M${x+w*.32} ${y+cap+2.5}v${h-cap-5.4}m${w*.4} -${h-cap-5.4}v${h-cap-5.4}`,'#a45e30',.6);
  if (rings) {
    art += rect(x+4.8,y+4.3,w-9.6,cap-5.8,'#e29972',3.8)
      + rect(x+6,y+5.3,w-12,cap-7.8,'#ecaa81',3)
      + line(`M${x+w*.72} ${y+cap*.42}q-4-2.3-7.5-.7-2.3 1.5-.4 3.5 2.7 2.4 5.3.6`, '#e39a72', .75);
  }
  return art;
}
// Between the end posts of a north–south run the fence is a narrow rail with a joint every half cell.
function fenceRail() {
  return rect(4.8,0,14.4,36,'#703a13',3) + rect(6.8,1.6,10.4,32.8,'#b96834',2)
    + rect(6.8,2.4,10.4,7.6,'#efa987',2) + rect(6.8,14.4,10.4,7.6,'#efa987',2);
}
// A fence cell with no fence beside it is one small post, lower and narrower than the end of a run.
function thinFencePost() {
  return rect(4.8,8.4,14.4,27.6,'#703a13',3) + rect(6.8,10,10.4,24.4,'#b96834',2) + rect(6.8,10.8,10.4,7.8,'#efa987',2);
}
// Rope fence posts follow the tile set: a grey stanchion in the mine, a sun-headed post in the hub,
// a wrench with a gold band in the coin factory and a thin red stick on a blue foot at air hockey.
function minePost() {
  return oval(12,28.2,8.4,7.6,'#333344') + oval(12,28,7,6.2,'#555566') + oval(12,27,5.6,4.2,'#777788')
    + oval(12,27.4,3.6,2.6,'#444455') + rect(7.2,11,9.6,17,'#333344',2) + rect(8.6,11,6.8,16.4,'#555566',1.6)
    + rect(11,11,2.4,16,'#666677') + oval(12,6.6,7.8,6.2,'#333344') + oval(12,6.4,6.4,4.9,'#666677')
    + oval(13.4,4.8,3.2,2.3,'#9999aa') + oval(14,4.4,1.4,1,'#bbbbcc');
}
function hubPost() {
  const sun = 'M12 .4l2.6 3.9 4.5-1.3-.2 4.7 4.2 2-3.3 3.4 1.7 4.4-4.6.3-2.1 4.2-2.8-3.7-2.8 3.7-2.1-4.2-4.6-.3 1.7-4.4-3.3-3.4 4.2-2-.2-4.7 4.5 1.3Z';
  return oval(12,29.2,7.2,6.4,'#553300') + oval(12,28.8,5.8,5,'#bb7700') + oval(12,29.6,4,3.4,'#ffaa22')
    + rect(7.6,16,8.8,12,'#553300',1.6) + rect(9,16,6,11.6,'#aa6600') + rect(11,16,2,11,'#cc8811')
    + path(sun,'#553300') + `<g transform="translate(12 10.6) scale(.8) translate(-12 -10.6)">${path(sun,'#aa6600')}</g>`
    + oval(12,10.6,4.8,4.6,'#663300') + oval(12,10.4,4,3.8,'#ee9911')
    + oval(10.3,9.6,.8,1,'#553300') + oval(13.7,9.6,.8,1,'#553300') + line('M10.4 12.4q1.6 1.2 3.2 0','#553300',.8);
}
function coinFactoryPost() {
  const head = 'M2.6 3.2 7.6.6l2 6.4h4.8l2-6.4 5 2.6q2 8.2-2.6 12.6-6.8 5.4-13.6 0Q.6 11.4 2.6 3.2Z';
  return oval(12,31,7.2,4.6,'#223355') + oval(12,30.4,5.8,3.4,'#5577aa') + oval(11,29.8,2.6,1.4,'#8899bb')
    + rect(7.8,22.6,8.4,7.4,'#223355',1.2) + rect(9.2,22.6,5.6,7,'#556688')
    + path(head,'#223355') + `<g transform="translate(12 9) scale(.78) translate(-12 -9)">${path(head,'#5577aa')}</g>`
    + oval(12,12.4,3.4,2.6,'#334466') + oval(7.8,6.8,1.4,1.8,'#8899bb')
    + rect(6.4,17.6,11.2,6.4,'#553300',1.2) + rect(7.6,18.6,8.8,4.4,'#cc9922',.8) + rect(7.6,18.6,8.8,1.4,'#ffbb22',.6);
}
function hockeyPost() {
  return oval(12,28.6,6.2,4.4,'#552233') + oval(12,28.2,5,3.4,'#5577bb') + oval(12,27.4,3.6,2,'#4466aa')
    + rect(7.2,3,9.6,26,'#661122',4.8) + rect(8.6,4.2,6.8,24.2,'#aa4455',3.4)
    + rect(10.4,4.6,3.6,23,'#cc5566',1.8) + rect(11.2,5.6,1.6,8,'#dd7788',.8) + oval(12,28.2,2.6,1.4,'#aa2244');
}
// [edge, fill, edge width, fill width] of the rope, and the post it hangs from.
const ropeFences = {
  mine: [['#333388','#5555aa',6.4,4], minePost],
  rooftopPink: [['#883300','#ee6622',6,4], hubPost],
  factory: [['#223355','#5577aa',6,4], coinFactoryPost],
  glacier: [['#772233','#dd5577',5.6,3.6], hockeyPost],
};
function goldPost() {
  return oval(12,25.5,7.4,9.7,'#8c5527') + oval(12,24.7,5.9,8,'#b47636')
    + rect(7.7,8.5,8.6,17.5,'#995c2b',3.8) + rect(9.3,9.5,5.4,15,'#bf803e',2.6)
    + oval(12,7.6,6.4,7,'#98602d') + oval(12,7.1,4.7,5.2,'#c38b45') + oval(13.2,5.5,2.5,2.7,'#e2b360');
}
function ropeFence(mask, theme) {
  const tileSetRope = ropeFences[theme];
  const [[edge, fill, edgeWidth, fillWidth], post] = tileSetRope ?? [['#945b2a','#d3984c',3.5,2], goldPost];
  let art='';
  for(const [bit,x,y] of [[1,12,0],[2,24,11],[4,12,36],[8,0,11]]) {
    if(mask & bit) continue;
    // A tile set's rope hangs in one curve between two posts, lowest where their cells meet.
    const segment = tileSetRope && y === 11 ? `M12 11Q${(x+12)/2} 15 ${x} 15` : `M12 11Q${(x+12)/2} ${(y+11)/2+4} ${x} ${y}`;
    art+=line(segment,edge,edgeWidth)+line(segment,fill,fillWidth);
  }
  return art + post();
}
function scrapyardPipe(mask) {
  const stroke = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round"/>`;
  const tube = d => stroke(d,'#003014',24) + stroke(d,'#238c52',19.6)
    + stroke(d,'#137c41',15) + stroke(d,'#056d31',10);
  const seam = '<path d="M.2 15.3v17" stroke="#075c36" stroke-width="1.6"/>'
    + oval(2.4,16.4,.65,.8,'#4ca670') + oval(2.4,30.8,.65,.8,'#4ca670');
  // Masks mark exposed edges. The tube runs between the remaining edge midpoints.
  const turn = {3:0, 6:90, 12:180, 9:270}[mask];
  if (turn !== undefined) return `<g transform="rotate(${turn} 12 24)">`
    + tube('M0 24q12 0 12 12') + seam + '</g>';
  if (mask === 5 || mask === 13 || mask === 7) {
    const straight = tube('M0 24h24') + seam + `<g transform="translate(24 0) scale(-1 1)">${seam}</g>`;
    if (mask === 5) return straight;
    const cap = rect(0,10,4.2,25.8,'#002f17',1.3) + rect(.4,11.8,2,22.4,'#168046',.8);
    return straight + `<g transform="${mask===7?'translate(24 0) scale(-1 1)':''}">${cap}</g>`;
  }
  const vertical = tube('M12 12v24') + `<g transform="rotate(90 12 24)">${seam}</g>`;
  if (mask === 10) return vertical;
  if (mask === 11) return path('M0 36V22a12 12 0 0 1 24 0v14Z','#003017')
    + path('M2 36V23q0-10 10-10t10 10v13Z','#188046')
    + path('M5.9 36V24q.1-8.1 6.1-8.1t6.1 8.1v12Z','#046c30')
    + path('M0 23a12 13.5 0 0 1 24 0q-3.8-9.8-12-10Q3.7 13.2 0 23Z','#024723');
  if (mask === 14) return vertical + oval(12,28,12,8.3,'#023017') + oval(12,28,9.2,6.2,'#188046') + oval(12,28.2,7.2,4.9,'#003017');
  const arms = [[1,'M12 24V12'],[2,'M12 24h12'],[4,'M12 24v12'],[8,'M12 24H0']]
    .filter(([bit]) => !(mask & bit)).map(([,arm]) => arm).join(' ');
  return (arms ? tube(arms) : '') + oval(12,24,10,9,'#003017') + oval(12,23.6,7.7,6.8,'#167c43');
}

function templeSkullPanel() {
  return path('M.2 10q0-4.8 4.6-4.8h14.4q4.6 0 4.6 4.8v20.9q0 2.9-2.6 2.9h-5.5l-2-2.5h-3.6l-2 2.5H2.8Q.2 33.8.2 31Z','#102c64')
    + rect(2.4,7.1,19.2,23.8,'#323c80',2.9) + rect(2.5,7.3,19,18.1,'#5463b2',2.8)
    + rect(4,7.7,16,16.2,'#65910d',2.6) + rect(4.1,7.7,15.8,12.3,'#9ad721',2.7)
    + oval(8.2,12.5,2.4,2.5,'#030500') + oval(15.8,12.5,2.4,2.5,'#030500')
    + oval(12,17,3.4,2.2,'#030500');
}

// A navy rooftop box with an orange lamp on its lid and a hazard panel on its front.
function rooftopLampBox() {
  return rect(.4,.3,23.2,35.4,'#1f2858',2.6) + rect(2,2,20,31.6,'#314777',2)
    + rect(2,2,20,19.8,'#8e98d2',2) + rect(4.4,4.4,15.2,15,'#5b67ad',1.4)
    + oval(12,11.6,6,5.8,'#9a3a12') + oval(12,11.1,5,4.8,'#eb6927') + oval(10.6,9.6,1.8,1.4,'#ffa262')
    + rect(5,24.4,14,7.4,'#c4891f',1) + path('M5 31.8 13.2 24.4h4L9 31.8Zm9.4 0 4.6-4.2v4.2Z','#3a2306');
}

// A box whose corners round by [top-left, top-right, bottom-right, bottom-left].
function roundedBox(x0, y0, x1, y1, [tl, tr, br, bl], fill) {
  return path(`M${x0+tl} ${y0}H${x1-tr}Q${x1} ${y0} ${x1} ${y0+tr}V${y1-br}Q${x1} ${y1} ${x1-br} ${y1}`
    + `H${x0+bl}Q${x0} ${y1} ${x0} ${y1-bl}V${y0+tl}Q${x0} ${y0} ${x0+tl} ${y0}Z`, fill);
}
const leafBlob = (x, y) => oval(x, y + .4, 2.3, 1.9, '#006a50') + oval(x - .3, y, 1.9, 1.5, '#18946a');
// The hub fence is a dark green hedge on a purple base. An east–west run is a wide band that sits in
// its own cell; a north–south run is a narrow band between purple sides, joined at the corners.
function hubHedge(mask) {
  const n = mask & 1, e = mask & 2, s = mask & 4, w = mask & 8;
  if ((mask & 10) !== 10) {
    const x0 = w ? 1 : 0, x1 = e ? 23 : 24, hx0 = w ? 1.5 : 0, hx1 = e ? 22.5 : 24;
    return roundedBox(x0, 25.5, x1, 35, [w?3:0, e?3:0, e?3:0, w?3:0], '#1e0e74')
      + roundedBox(x0 + (w ? 1 : 0), 26.5, x1 - (e ? 1 : 0), 34, [w?2:0, e?2:0, e?2:0, w?2:0], '#281088')
      + rect(x0 + (w ? 2 : 0), 30, x1 - x0 - (w ? 2 : 0) - (e ? 2 : 0), 1.5, '#3a34a8')
      + roundedBox(hx0, 10.5, hx1, 29.5, [w?4:0, e?4:0, e?4:0, w?4:0], '#00463f')
      + roundedBox(hx0 + (w ? 1 : 0), 11.5, hx1 - (e ? 1 : 0), 28.5, [w?3:0, e?3:0, e?3:0, w?3:0], '#00684f')
      + roundedBox(hx0 + (w ? 1 : 0), 11.5, hx1 - (e ? 1 : 0), 23, [w?3:0, e?3:0, 0, 0], '#008058')
      + leafBlob(5, 15) + leafBlob(11, 20.5) + leafBlob(17, 14.5) + leafBlob(19.5, 21.5);
  }
  const y0 = n ? 11.5 : 12, y1 = s ? 35 : 36, bandEnd = s ? 29.5 : 36;
  return roundedBox(1.5, y0, 22.5, y1, [n?4:0, n?4:0, s?3:0, s?3:0], '#281088')
    + rect(2.5, y0 + (n ? 3 : 0), 1, y1 - y0 - (n ? 3 : 0) - (s ? 3 : 0), '#3a34a8')
    + rect(20.5, y0 + (n ? 3 : 0), 1, y1 - y0 - (n ? 3 : 0) - (s ? 3 : 0), '#3a34a8')
    + (s ? rect(4, 30, 16, 1.5, '#3a34a8') : '')
    + roundedBox(4, y0, 20, bandEnd, [n?4:0, n?4:0, s?3:0, s?3:0], '#00463f')
    + roundedBox(5, y0 + (n ? 1 : 0), 19, bandEnd - (s ? 1 : 0), [n?3:0, n?3:0, s?2:0, s?2:0], '#00684f')
    + roundedBox(5, y0 + (n ? 1 : 0), 16.5, bandEnd - (s ? 1 : 0), [n?3:0, 0, 0, s?2:0], '#008058')
    + leafBlob(9, 16.5) + leafBlob(14.5, 22.5) + leafBlob(9.5, 28);
}
// The coin factory fence is a navy-grey slab with two rows of studs on top, a darker navy front and an
// orange line at its foot. A run joins without a gap and rounds at its open ends; a north–south run
// shows only the studded top, two studs across.
const factoryStud = (x, y) => oval(x, y + .75, 3.75, 3.5, '#303858') + oval(x, y, 3.5, 3.25, '#8080b0') + oval(x - 1.2, y - 1.2, .9, .7, '#a0a0c8');
function coinFactorySlab(mask) {
  const n = mask & 1, e = mask & 2, s = mask & 4, w = mask & 8;
  const front = (x0, x1) => rect(x0, 19.5, x1 - x0, 1.25, '#8088b8') + rect(x0, 20.75, x1 - x0, 9.75, '#303858')
    + rect(x0, 30.5, x1 - x0, 2.75, '#a05008') + rect(x0, 30.5, x1 - x0, .75, '#c87030');
  if ((mask & 10) !== 10) {
    const x0 = w ? .5 : 0, x1 = e ? 23.5 : 24, ix0 = w ? 1.75 : 0, ix1 = e ? 22.25 : 24;
    const studs = w && e ? [12] : w ? [18.5] : e ? [5.5] : [5.5, 18.5];
    return roundedBox(x0, 1, x1, 35.5, [w?3.5:0, e?3.5:0, e?1.5:0, w?1.5:0], '#282838')
      + roundedBox(ix0, 2.25, ix1, 20.5, [w?2.5:0, e?2.5:0, 0, 0], '#586088') + front(ix0, ix1)
      + (w ? '' : rect(0, 2.25, .75, 17.25, '#7078a0') + rect(0, 22.5, .75, 6.5, '#24243a'))
      + studs.map(x => factoryStud(x, 7) + factoryStud(x, 15)).join('');
  }
  const y0 = n ? 1 : 0, y1 = s ? 35.5 : 36, topEnd = s ? 20.5 : 36;
  return roundedBox(1, y0, 23, y1, [n?3.5:0, n?3.5:0, s?1.5:0, s?1.5:0], '#282838')
    + roundedBox(2.25, n ? 2.25 : 0, 21.75, topEnd, [n?2.5:0, n?2.5:0, 0, 0], '#586088')
    + (s ? front(2.25, 21.75) : '') + (n ? '' : rect(2.25, 11.75, 19.5, .75, '#7078a0'))
    + (s ? [6, 15.5] : [6, 18, 30]).map(y => factoryStud(7, y) + factoryStud(17, y)).join('');
}
// The brawl ball arena fence: lavender arch panels with black and yellow hazard stripes between
// face posts, a green face in a red cap on a blue base inside a lavender capsule.
function arenaHazardPanel() {
  const opening = 'M4 31V20Q4 15.5 12 15.5Q20 15.5 20 20V31Z';
  return path('M.5 34V14.5Q.5 5.5 12 5.5Q23.5 5.5 23.5 14.5V34Q23.5 35.75 21.75 35.75H2.25Q.5 35.75 .5 34Z', '#262a5a')
    + path('M1.75 33.5V14.75Q1.75 6.75 12 6.75Q22.25 6.75 22.25 14.75V33.5Q22.25 34.5 21.25 34.5H2.75Q1.75 34.5 1.75 33.5Z', '#9c9cd8')
    + path('M1.75 31.5V14.75Q1.75 6.75 12 6.75Q22.25 6.75 22.25 14.75V31.5Z', '#c8c8e0')
    + path('M4 12.5Q5.5 8 12 8Q18.5 8 20 12.5Q16 10 12 10Q8 10 4 12.5Z', '#e4e6f4')
    + `<defs><clipPath id="arenaHazard">${path(opening, '#000')}</clipPath></defs>` + path(opening, '#604000')
    + `<g clip-path="url(#arenaHazard)">${path('M1 14h3l8 18H9ZM9 14h3l8 18h-3ZM17 14h3l8 18h-3Z', '#f0a008')}</g>`;
}
function arenaFacePost() {
  return rect(.25, .25, 23.5, 35.5, '#262a5a', 7) + rect(1.5, 1.5, 21, 33, '#9c9cd8', 6)
    + rect(1.5, 1.5, 19.5, 30, '#c8c8e8', 6) + oval(8, 4.5, 4.5, 2.2, '#e4e6f4')
    + rect(6.5, 6.5, 11, 3.75, '#70300f', 1.5) + rect(7.25, 7, 9.5, 2.5, '#f03830', 1)
    + rect(5, 9, 14, 13, '#587f30', 3.5) + rect(5.75, 9.5, 12.5, 11.75, '#98d818', 3) + rect(6.5, 10, 6, 3, '#a8f020', 1.5)
    + oval(9.5, 14, 1.6, 1.8, '#081008') + oval(14.5, 14, 1.6, 1.8, '#081008') + rect(10.5, 16.75, 3, 2.25, '#081008', 1)
    + path('M3.5 22H20.5L19.25 31.5H4.75Z', '#2840a0') + path('M4.5 23H19.5L18.5 30.5H5.5Z', '#3850d0') + rect(4.5, 23, 15, 2, '#4068e8');
}
// Between the face posts of a north–south run a narrow lavender rail stays in its own cell.
function arenaFenceRail() {
  return rect(6.25, 12, 11.5, 24, '#262a5a') + rect(7.5, 12, 9, 24, '#9c9cd8')
    + rect(7.5, 12, 6, 24, '#c8c8e0') + rect(8.5, 12, 2, 24, '#e4e6f4');
}

function fence(kind, mask, theme) {
  if (kind === 'rope-fence') return ropeFence(mask, theme);
  if(kind === 'solid-fence') {
    return rect(.2,0,23.6,35.8,'#0b244f',2.5) + rect(2.3,3.1,19.4,28.3,'#182f5b',3)
      + rect(.7,.6,22.6,26.9,'#274785',4) + rect(2.5,2.4,19,23,'#7490d4',3.5)
      + rect(2.6,2.5,18.8,16.3,'#b3c3e5',3.2) + oval(16.5,8.1,1.35,1.55,'#cadddf');
  }
  if(theme === 'rooftop') return rooftopLampBox();
  if(theme === 'rooftopPink') return hubHedge(mask);
  if(theme === 'scrapyard') return scrapyardPipe(mask);
  if(theme === 'factory') return coinFactorySlab(mask);
  if(theme === 'mortuary') return rect(.2,1,23.6,34.5,'#233664',2.7)
    + rect(1.7,2.2,20.6,27,'#606693',2.2) + oval(17.7,7,3.7,4,'#414770') + oval(17.6,6.8,2.7,2.8,'#828cb5')
    + rect(1.7,27,20.6,5.4,'#3f487c');
  if(theme === 'stadiumModern') {
    if((mask & 10)===0) return arenaHazardPanel();
    if((mask & 5)===0) return arenaFenceRail();
    return arenaFacePost();
  }
  if((mask & 10)===0) return woodPost(0,9.5,12,26,false)+woodPost(12,9.5,12,26,false);
  if((mask & 5)===0) return fenceRail();
  if(mask === 15) return thinFencePost();
  return woodPost(.1,0,23.8,35.8,true);
}

// Air hockey bumpers are gold rings stacked into a column; the base ring shows its open front.
function hockeyBumper() {
  return rect(1,.6,22,35,'#6c1a31',10.6) + rect(2.4,16,19.2,18.4,'#9c2b3e',9)
    + oval(12,26.6,7.4,3.6,'#4a3146') + path('M3 25.4q9 10.4 18 0v3.2q-9 9-18 0Z','#e6a43a')
    + rect(2,18.4,2.4,5.4,'#f0866c',1.2) + rect(19.6,18.4,2.4,5.4,'#f0866c',1.2)
    + oval(12,11,10,10.2,'#7d1d34') + oval(12,10.6,8.7,9,'#cb9d31') + oval(12,9.8,7.2,7.4,'#ddb244')
    + path('M7 7.2q5-6 10 0l-.8 1.6q-4.2-4.4-8.4 0Z','#f2d27a');
}

function bumper(theme) {
  if (theme === 'glacier') return hockeyBumper();
  return rect(.3,2.1,23.4,33.3,'#780d40',10.5) + rect(2.5,8.2,19,23.9,'#e68e1f',8.6)
    + rect(1.7,2.2,20.6,24.7,'#921746',9.7) + oval(12,12.2,9,10.6,'#780d40')
    + oval(12,11.7,7.4,8.6,'#ab651d') + oval(12,11,6.5,7.1,'#cca02c')
    + path('M7.4 7.6q4.3-6 9.6.4l-.6 2q-3.4-4.8-8.8-1Z','#e5bd61');
}

// Successive shoreline contours share their straight runs across wet cells.
// Only open corners turn inwards; the ground remains visible outside the curve.
function shore(mask, inset, radius) {
  const n=Boolean(mask&1), e=Boolean(mask&2), s=Boolean(mask&4), w=Boolean(mask&8);
  const x=w?inset:0,y=n?inset:0,r=e?24-inset:24,b=s?24-inset:24;
  const nw=n&&w?radius:0, ne=n&&e?radius:0, se=s&&e?radius:0, sw=s&&w?radius:0;
  return `M${x+nw} ${y}H${r-ne}Q${r} ${y} ${r} ${y+ne}V${b-se}Q${r} ${b} ${r-se} ${b}H${x+sw}Q${x} ${b} ${x} ${b-sw}V${y+nw}Q${x} ${y} ${x+nw} ${y}Z`;
}
// Coin factory water is navy inside an orange rim with a dark brown outer line on its open sides.
function coinFactoryWater(mask) {
  return [['#553300',0,2.4],['#ff9922',.9,2],['#cc7711',4.4,1.4],['#002255',5.2,1.2]]
    .map(([color, inset, radius]) => path(shore(mask, inset, radius), color)).join('');
}
function water(mask, theme) {
  if (theme === 'factory') return coinFactoryWater(mask);
  const palette = ['mortuary','scrapyard'].includes(theme) ? ['#332549','#05543f','#007c52','#00b761','#00935d']
    : theme === 'neon' ? ['#222462','#880b62','#cc177b','#ea358f','#9d2799']
    : ['#89412b','#ae6044','#bb8073','#4eb9f6','#1f97df'];
  return palette.map((color,i)=>path(shore(mask,[0,1.7,2.8,3.8,5.2][i],Math.max(1.3,5.5-i*.8)),color)).join('');
}
function movementPanel(fast) {
  const [edge, surface, corner, side, center] = fast
    ? ['#018101', '#008c00', '#11ff11', '#00dd00', '#00c200']
    : ['#9e0609', '#a40101', '#d7181b', '#e52525', '#f62e2e'];
  let art = rect(0, 0, 24, 24, edge) + rect(1.4, 1.4, 21.2, 21.2, surface);
  const lamps = [[corner, side, corner], [side, center, side], [corner, side, corner]];
  lamps.forEach((row, y) => row.forEach((color, x) => {
    art += rect(2.65 + x * 7.2, 2.65 + y * 7.2, 4.95, 4.95, color, .6);
  }));
  return art;
}

function track(mask) {
  const ends = [[12,0], [24,12], [12,24], [0,12]];
  const sides = [0,1,2,3].filter(side => !(mask & (1 << side)));
  const [first, second] = sides.map(side => ends[side]);
  let route = 'M12 0V24';
  if (sides.length === 2) route = `M${first}Q12 12 ${second}`;
  if (sides.length === 1) route = `M12 12L${first}`;
  if (sides.length > 2) route = sides.map(side => `M12 12L${ends[side]}`).join('');
  // In order from the outer guard to the central belt. Flat-ended strokes
  // meet at the same width across straight pieces, bends and terminal tiles.
  let art = '';
  for (const [width, color] of [[24,'#700000'], [19.2,'#ff0000'], [14.4,'#363b71'], [9.6,'#666db9'], [4.8,'#4f5593']]) {
    art += `<path d="${route}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
  }
  if (sides.length === 1) {
    const cap = rect(.35,.4,23.3,18.7,'#700000',4) + rect(2.6,2.8,18.8,13.7,'#de0001',2.8)
      + rect(3.8,7.7,16.4,8.7,'#c91221',1.4) + oval(17.4,5.7,2.3,2.25,'#ff8068')
      + rect(.2,15.5,23.6,4.4,'#2a2b3f',1.4) + rect(2.2,17.2,19.6,3.7,'#313b54',.9);
    art += `<g transform="rotate(${(sides[0]-2)*90} 12 12)">${cap}</g>`;
  }
  return art;
}

function terrainArt(kind, theme, mask = 15, variant = 0, symbol = '', band = 0, floorPatch = 0, transparent = false, floorColors) {
  // The workshop mode theme is drawn as the coin factory.
  if (theme === 'workshop') theme = 'factory';
  const palette = themes[theme] ?? themes.canyon;
  const floor = transparent ? '' : rect(0,0,24,24,(floorColors ?? palette.floor)[band]);
  let art='';
  switch (kind) {
    case 'wall':
      if (symbol === 'T') {
        if (theme === 'mine') art = rect(7.2,14,9.6,19.1,'#88505a',4.5) + oval(12,16.2,10.6,13.6,'#a32740')
          + oval(10.2,12,2.7,3.7,'#e6a5aa') + oval(16.6,18.6,2.1,2.8,'#e6a5aa');
        else if (theme === 'mortuary') art = barrel('mortuary');
        else if (theme === 'arcade') art = arcadeArrowBox();
        else if (theme === 'stadiumModern') art = arenaPottedShrub();
        else if (theme === 'scrapyard') art = barrel(theme);
        else if (theme === 'neon') art=rock(theme)+oval(12,8,6,6.1,'#f3ab24')+oval(13,7,3.3,3.8,'#31293c');
        else if (theme === 'rooftop') art=rooftopBooth();
        else if (theme === 'rooftopPink') art=hubMailbox();
        else if (theme === 'factory') art=coinFactoryPlant();
        else art=cactus();
      } else if (theme === 'rooftopPink') art=hubStone(symbol === 'X');
      else if (theme === 'factory') art=symbol === 'X' ? coinFactoryEgg() : coinFactoryCoinStack();
      else if (theme === 'rooftop') art=symbol === 'X' ? rooftopFlowerPot() : rooftopAirConditioner();
      else if (symbol === 'X' && theme === 'stadium') art=grassFieldLeafyCrate();
      else if (symbol === 'X' && theme === 'stadiumModern') art=arenaTyreStack();
      else if (symbol === 'X' && theme === 'mine') art=crystals();
      else if(symbol === 'X' && theme==='temple') art=templeSkullPanel();
      else if(symbol === 'X' && theme==='arcade') art=arcadeMachine();
      else if(symbol === 'X' && theme==='scrapyard') art=rock('arcade');
      else art=rock(theme);
      break;
    case 'solid-wall':
      if (symbol === 'J') return floor;
      art=theme==='stadium' || theme==='stadiumModern' ? brick() : metal();
      break;
    case 'bush':
    case 'regrowing-bush': art=bushes(palette.grass,kind==='regrowing-bush'); break;
    case 'crate': art=crate(theme); break;
    case 'barrel': art=barrel(theme); break;
    case 'fragile': art=vase(theme); break;
    case 'clutter':
      if (symbol==='D') return floor;
      art=path('m2 23 4.5-6 5 .5 3.2 4.1-1.4 5.1-6.6 2.1-4.5-2.5Z','#984925')
        + path('m3 22.4 4-4.2 3.9.5 2.5 2.8-4.2 3-4.6-.2Z','#ec8464')
        + path('m14 12 3.1-3.4 3.6.7 1.1 3.1-2.7 2.3-3.9-.3Z','#ac6143');
      break;
    case 'fence':
    case 'solid-fence':
    case 'rope-fence': art=fence(kind,mask,theme); break;
    case 'bumper': art=bumper(theme); break;
    case 'water':
      if (symbol === 'V') return floor;
      return floor+water(mask,theme);
    case 'track': return floor+track(mask);
    case 'ice': return floor+path(shore(mask,.3,1.3),'#b3e3f4')+path(shore(mask,1,1),'#97cfe9')
      +(variant%3===0?path('m3.6 15.8 9-10h3l-9.9 10.6Zm9 .1 6-6.5h1.5l-5.4 6.5Z','#c4e9f3'):'');
    case 'snow': return floor+path(shore(mask,.3,2),'#e4f3f6')+(variant%3===2?line('m5 15 3-1.1m5-6 4-.9','#b9dce9',1.2):'');
    case 'damage':
      return floor + path(shore(mask, 0, 7.4), '#78ee92')
        + path('M.1 15.2q1.2 1.9 3.3 1.6 1.4 5.5 6.9 6.8-7.9-.1-10.2-6.1Z','#73e48a')
        + path('M14.5 1.1q6.2-.5 8.2 5.4-2.8-4.5-8.2-5.4Z','#7df999');
    case 'spikes': art = spikeTrap(); break;
    case 'slow': return floor + movementPanel(false);
    case 'speed': return floor + movementPanel(true);
    case 'arena-path': return floor+rect(0,0,24,24,'#d1b98f')+line('M0 10h24M8 0v10m8 0v14','#b99f80',1.1);
    case 'decoration': return symbol ? floor : floor+path('m5 17.8 3.5-4.1 1.9 2.2 3-6.5 1.1 4.5 3.4-1.1-3.2 4.8-5.9 1Z',palette.grass[1]);
    default: return floor;
  }
  return floor + (art ? upright(art) : '');
}

// The gas plume is taller and wider than the damaging cell at its foot.
function damageCloud() {
  const cloud = 'M0-14C2-20 10-21 16-19c6-.4 10 4.8 9 11 5 1.6 5.8 6.4 4.2 10.4C36 8.8 31.4 17 24.5 17.9c-.8 4.6-7.2 5.8-12.8 4.6C4.2 23.1-3.7 21.6-5.6 16c-1-4.6 2-7.4 4.4-9.2-2.9-1.3-3.3-3.8-1.6-6C-10.2-2.1-10-12-2.1-13Z';
  return path(cloud,'#72df84') + `<g transform="translate(.3 -.5) scale(.985 .965)">${path(cloud,'#78ee92')}</g>`;
}

module.exports = { terrainArt, damageCloud };
