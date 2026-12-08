"""tokens.json 을 한 줄에 토큰 하나 모양으로 쓴다(사람이 읽고 diff 보기 쉽게)."""
import json, sys

def one(x):
    return json.dumps(x, ensure_ascii=False, separators=(', ', ': '))

def fmt(t):
    L = ['{']
    L.append(f'  "name": {one(t["name"])},')
    L.append(f'  "version": {one(t["version"])},')
    c = t['color']
    L.append('  "color": {')
    L.append('    "themes": [')
    L.append(',\n'.join('      ' + one(x) for x in c['themes']))
    L.append('    ],')
    L.append('    "tokens": [')
    L.append(',\n'.join('      ' + one(x) for x in c['tokens']))
    L.append('    ]')
    L.append('  },')
    ty = t['type']
    L.append('  "type": {')
    L.append('    "fonts": [')
    L.append(',\n'.join('      ' + one(x) for x in ty['fonts']))
    L.append('    ],')
    L.append('    "families": {')
    L.append(',\n'.join(f'      {one(k)}: {one(v)}' for k, v in ty['families'].items()))
    L.append('    },')
    L.append('    "groups": [')
    groups = []
    for g in ty['groups']:
        head = {k: v for k, v in g.items() if k != 'styles'}
        h = one(head)[:-1] + ', "styles": ['
        body = ',\n'.join('        ' + one(s) for s in g['styles'])
        groups.append('      ' + h + '\n' + body + '\n      ]}')
    L.append(',\n'.join(groups))
    L.append('    ]')
    L.append('  },')
    rest = [k for k in t if k not in ('name', 'version', 'color', 'type')]
    blocks = []
    for k in rest:
        sec = t[k]
        b = [f'  {one(k)}: {{']
        if 'note' in sec:
            b.append(f'    "note": {one(sec["note"])},')
        b.append('    "tokens": [')
        b.append(',\n'.join('      ' + one(x) for x in sec['tokens']))
        b.append('    ]')
        b.append('  }')
        blocks.append('\n'.join(b))
    L.append(',\n'.join(blocks))
    L.append('}')
    return '\n'.join(L) + '\n'

if __name__ == '__main__':
    p = sys.argv[1] if len(sys.argv) > 1 else 'project/tokens.json'
    t = json.load(open(p))
    open(p, 'w').write(fmt(t))
