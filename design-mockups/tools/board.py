"""canvas.json 에 보드 항목을 더하거나 고친다. usage: python3 board.py <file> <x> <y> <w> <h> <title> [--fill] [--first]"""
import json, sys
from pathlib import Path
p = Path(__file__).resolve().parent.parent / 'project' / 'canvas.json'
c = json.loads(p.read_text())
f, x, y, w, h, title = sys.argv[1], *map(int, sys.argv[2:6]), sys.argv[6]
e = c['boards'].get(f, {})
e.update({'x': x, 'y': y, 'w': w, 'h': h, 'title': title})
if '--fill' in sys.argv: e['expand'] = 'fill'
c['boards'][f] = e
if f not in c['order']:
    c['order'].insert(0, f) if '--first' in sys.argv else c['order'].append(f)
p.write_text(json.dumps(c, ensure_ascii=False, indent=2) + '\n')
print(f, e, c['order'])
