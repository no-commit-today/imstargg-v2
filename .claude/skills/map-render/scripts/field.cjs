// Find the cells outside the playable field: invisible walls (J) reachable from the grid
// border through other J cells. An enclosed J is an ordinary invisible wall inside the field.
function outOfField(rows) {
  const grid = rows.map(row => Array.from(row));
  const height = grid.length, width = height ? grid[0].length : 0;
  const cells = new Set(), queue = [];
  const visit = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height || grid[y][x] !== 'J') return;
    const index = y * width + x;
    if (cells.has(index)) return;
    cells.add(index);
    queue.push([x, y]);
  };
  for (let x = 0; x < width; x++) { visit(x, 0); visit(x, height - 1); }
  for (let y = 0; y < height; y++) { visit(0, y); visit(width - 1, y); }
  while (queue.length) {
    const [x, y] = queue.pop();
    visit(x, y - 1); visit(x + 1, y); visit(x, y + 1); visit(x - 1, y);
  }
  const rowOut = y => grid[y].every((_, x) => cells.has(y * width + x));
  const colOut = (x, top, bottom) => {
    for (let y = top; y <= bottom; y++) if (!cells.has(y * width + x)) return false;
    return true;
  };
  let top = 0, bottom = height - 1, left = 0, right = width - 1;
  while (top <= bottom && rowOut(top)) top++;
  while (bottom >= top && rowOut(bottom)) bottom--;
  while (left <= right && colOut(left, top, bottom)) left++;
  while (right >= left && colOut(right, top, bottom)) right--;
  if (top > bottom || left > right) return { cells, crop: { left: 0, top: 0, width, height } };
  return { cells, crop: { left, top, width: right - left + 1, height: bottom - top + 1 } };
}

const decorations = new Set(['È', 'É', 'Ê', 'Ë']);

// Find the decoration cells that lie in the sea. The game draws no decoration there, only water.
// A group of decoration cells joined side to side counts as sea only if everything around it is water or the grid edge.
function seaDecorations(rows) {
  const grid = rows.map(row => Array.from(row));
  const height = grid.length, width = height ? grid[0].length : 0;
  const sea = new Set(), seen = new Set();
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!decorations.has(grid[y][x]) || seen.has(y * width + x)) continue;
    const group = [], queue = [[x, y]];
    let surrounded = true;
    seen.add(y * width + x);
    while (queue.length) {
      const [cx, cy] = queue.pop();
      group.push(cy * width + cx);
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const ch = grid[ny][nx], index = ny * width + nx;
        if (decorations.has(ch)) {
          if (!seen.has(index)) { seen.add(index); queue.push([nx, ny]); }
        } else if (ch !== 'W') surrounded = false;
      }
    }
    if (surrounded) group.forEach(index => sea.add(index));
  }
  return sea;
}

// An island map has water (or decoration standing in it) all along the grid edge.
function isIsland(rows) {
  const grid = rows.map(row => Array.from(row));
  const height = grid.length, width = height ? grid[0].length : 0;
  if (!width) return false;
  const water = (x, y) => grid[y][x] === 'W' || decorations.has(grid[y][x]);
  for (let x = 0; x < width; x++) if (!water(x, 0) || !water(x, height - 1)) return false;
  for (let y = 0; y < height; y++) if (!water(0, y) || !water(width - 1, y)) return false;
  return true;
}

module.exports = { outOfField, seaDecorations, isIsland };
