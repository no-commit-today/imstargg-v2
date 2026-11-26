"""Draw a test board: every element alone, in front/behind pairs and in blocks, with the art and floor of one theme.

The board is a layout like GameData.layout()'s, so it is drawn by the scene rules.
"""
import argparse
import subprocess
import sys
import tempfile
from pathlib import Path

from layout import GameData
from make_maps import OUTPUT_FORMAT, read_json, run_renderer, write_json
from scene import build_from_layout, library_index

WIDTH, HEIGHT = 21, 33  # a grid size of the output format
MODE = "Knockout"  # a mode that puts no objective in the middle of a map
SINGLES = ("MXTYCFBDIN", "aEWovwzb")
PAIRS = ("FM", "MF", "FY", "YF", "WM", "MW", "NF", "FN", "FC", "CF")


def grid() -> list[str]:
    """The rows: single elements, pairs of the one behind above the one in front, 3x3 blocks and two edges."""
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
    return ["".join(row) for row in rows]


def board(theme: str, data: GameData) -> dict:
    """The board's layout with the theme; ValueError when the theme is not in the data.

    A tile the data gives another function blocks the scene, as it does in GameData.layout().
    """
    if theme not in data.themes:
        raise ValueError(f"Theme {theme} is missing from location_themes.csv")
    rows = grid()
    used = set("".join(rows))
    issues = [{"kind": "changed-tile", "reason": reason, "code": code}
              for code, reason in sorted(data.changed_terrain.items()) if code in used]
    return {"id": 0, "modeId": 0, "mode": MODE, "map": "board", "environment": theme, "rows": rows, "objects": [],
            "issues": issues, "metadata": {}}


def draw(scene: Path, webp: Path, level: Path) -> str | None:
    """Draw the scene file and return the renderer's error, or None."""
    atlas_sha256 = read_json(level / "report.json")["atlas"]["rgbaSha256"]
    with tempfile.TemporaryDirectory() as work:
        replies = run_renderer([{"scene": str(scene), "output": str(webp)}], Path(work), library=level / "library.json",
                               atlas=level / "atlas.png", atlas_sha256=atlas_sha256, format_path=OUTPUT_FORMAT)
    return replies[str(webp)].get("error")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", required=True, type=Path, help="Folder written by get_data.py")
    parser.add_argument("--level", required=True, type=Path, help="Cache folder that decode_level.py prints")
    parser.add_argument("--theme", required=True, help="LocationTheme name of location_themes.csv")
    parser.add_argument("--out", required=True, type=Path, help="Scene JSON to write")
    parser.add_argument("--webp", type=Path, help="Also draw the scene to this WebP")
    args = parser.parse_args(argv)
    data = GameData(args.data)
    scene = build_from_layout(board(args.theme, data), data, library_index(read_json(args.level / "library.json")))
    write_json(args.out, scene)
    problems = [f"{entry['kind']}: {entry['reason']}" for entry in scene["blocked"]]
    if args.webp:
        args.webp.unlink(missing_ok=True)  # a drawing that fails must not leave an earlier board to be taken for it
        if error := draw(args.out, args.webp, args.level):
            problems.append(error)
    for problem in problems:
        print(problem, file=sys.stderr)
    return 1 if problems else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, RuntimeError, ValueError, KeyError, subprocess.SubprocessError) as error:
        sys.exit(str(error))
