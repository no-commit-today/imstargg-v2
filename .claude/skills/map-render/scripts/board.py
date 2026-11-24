"""Build a test board layout that shows every terrain symbol alone and in front/behind pairs."""

import argparse
import json

from layout import TERRAIN

WIDTH, HEIGHT = 21, 20
SINGLES = ("MXTYCFBDIN", "aEWovwzb")
PAIRS = ("FM", "MF", "FY", "YF", "WM", "MW", "NF", "FN", "FC", "CF")


def board(tile_set: str, environment: str, floor: list[int] | None) -> dict:
    rows = [["."] * WIDTH for _ in range(HEIGHT)]
    for y, symbols in ((1, SINGLES[0]), (4, SINGLES[1])):
        for i, symbol in enumerate(symbols):
            rows[y][1 + 2 * i] = symbol
    for i, (behind, front) in enumerate(PAIRS):
        rows[8][1 + 2 * i], rows[9][1 + 2 * i] = behind, front
    for i, symbol in enumerate("MFWYX"):
        for y in range(12, 15):
            for x in range(1 + 4 * i, 4 + 4 * i):
                rows[y][x] = symbol
    for x in range(1, 8):
        rows[17][x] = "F"
    for x in range(2, 7):
        rows[18][x] = "M"
    for x in range(9, 16):
        rows[17][x] = "M"
    for x in range(10, 15):
        rows[18][x] = "F"
    grid = ["".join(row) for row in rows]
    return {
        "id": 0, "modeId": 0, "mode": "GemGrab", "map": "board", "environment": environment,
        "themeArt": {"tileSet": tile_set, "floor": floor, "ball": None, "goal": None, "gemSpawn": None},
        "sourceType": "game-csv", "rows": grid,
        "legend": {char: TERRAIN[char][1] if char in TERRAIN else "ground" for char in sorted(set("".join(grid)))},
        "objects": [], "issues": [], "metadata": {},
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tile-set", required=True, help="TileSetPrefix of the theme ('' for the default tile set)")
    parser.add_argument("--environment", required=True, help="LocationTheme name")
    parser.add_argument("--floor", help="preview floor colour as r,g,b")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    floor = [int(part) for part in args.floor.split(",")] if args.floor else None
    if floor is not None and (len(floor) != 3 or any(not 0 <= part <= 255 for part in floor)):
        parser.error("--floor must be r,g,b with values 0-255")
    with open(args.out, "w", encoding="utf-8") as file:
        json.dump(board(args.tile_set, args.environment, floor), file, ensure_ascii=False)


if __name__ == "__main__":
    main()
