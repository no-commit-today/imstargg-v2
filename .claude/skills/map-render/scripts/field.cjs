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

module.exports = { outOfField };
