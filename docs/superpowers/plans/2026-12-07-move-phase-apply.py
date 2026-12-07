#!/usr/bin/env python3
"""이동 단계의 파일 옮기는 도구.

저장소 루트에서 돈다.

  python3 docs/superpowers/plans/2026-12-07-move-phase-apply.py --check
  python3 docs/superpowers/plans/2026-12-07-move-phase-apply.py --module <core-api|core-admin|core-worker|core-batch>
  python3 docs/superpowers/plans/2026-12-07-move-phase-apply.py --verify <모듈|all> [--base <커밋>]

대응표(2026-12-07-move-phase-mapping.tsv)가 파일의 자리를 정한다. 이 도구는 대응표를 고치지 않는다.
--root, --mapping 은 시험용이다(기본은 현재 저장소와 이 파일 옆의 대응표).
"""
import argparse
import csv
import difflib
import os
import re
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

APPS = {'core-api': 'api', 'core-admin': 'admin', 'core-worker': 'worker', 'core-batch': 'batch'}
DOMAINS = {'brawlstars', 'renewal', 'statistics', 'operation'}
LAYERS = {
    'api': {'controller', 'application', 'implement', 'domain'},
    'admin': {'controller', 'application', 'implement', 'domain'},
    'worker': {'consumer', 'schedule', 'application', 'implement', 'domain'},
    'batch': {'job', 'implement', 'domain'},
}
SOURCE_SETS = ('main', 'test', 'testFixtures')
MODULE_PREFIX = 'imstargg-backend/core/'
TRACKED_RE = re.compile(
    r'^imstargg-backend/core/(core-api|core-admin|core-worker|core-batch)/src/(main|test|testFixtures)/kotlin/.*\.kt$'
)
DEFAULT_MAPPING = Path(__file__).resolve().parent / '2026-12-07-move-phase-mapping.tsv'


# ---------------------------------------------------------------- 공통

def git(root, *args, check=True):
    result = subprocess.run(['git', *args], cwd=root, capture_output=True, text=True, encoding='utf-8')
    if check and result.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} 실패: {result.stderr.strip()}")
    return result.stdout


def read_mapping(path):
    with open(path, encoding='utf-8', newline='') as f:
        rows = list(csv.DictReader(f, delimiter='\t'))
    return rows


def module_prefix(module, source_set):
    return f'{MODULE_PREFIX}{module}/src/{source_set}/kotlin/'


def read_text(root, rel):
    with open(Path(root) / rel, encoding='utf-8', newline='') as f:
        return f.read()


# ---------------------------------------------------------------- 코틀린 읽기

def scan_state(line, state):
    """줄 하나를 읽고 줄 끝의 상태(None | 'block' | 'raw')를 돌려준다."""
    i, n = 0, len(line)
    while i < n:
        if state == 'block':
            j = line.find('*/', i)
            if j < 0:
                return state
            i, state = j + 2, None
        elif state == 'raw':
            j = line.find('"""', i)
            if j < 0:
                return state
            i = j + 3
            while i < n and line[i] == '"':
                i += 1
            state = None
        else:
            if line.startswith('//', i):
                return state
            if line.startswith('/*', i):
                state, i = 'block', i + 2
            elif line.startswith('"""', i):
                state, i = 'raw', i + 3
            elif line[i] == '"':
                i += 1
                while i < n and line[i] != '"':
                    if line[i] == '\\':
                        i += 1
                    i += 1
                i += 1
            elif line[i] == "'":
                if i + 2 < n and line[i + 1] != '\\' and line[i + 2] == "'":
                    i += 3
                elif i + 1 < n and line[i + 1] == '\\':
                    j = line.find("'", i + 2)
                    i = j + 1 if j > 0 else n
                else:
                    i += 1
            else:
                i += 1
    return state


MODIFIERS = {
    'public', 'internal', 'private', 'protected', 'open', 'abstract', 'final', 'sealed', 'data', 'enum',
    'annotation', 'value', 'inline', 'inner', 'const', 'lateinit', 'override', 'suspend', 'tailrec',
    'operator', 'infix', 'external', 'expect', 'actual', 'fun', 'vararg', 'noinline', 'crossinline',
}
PACKAGE_RE = re.compile(r'^package\s+([\w.`]+)\s*;?\s*$')
IMPORT_RE = re.compile(r'^import\s+([\w.`]+(?:\.\*)?)(\s+as\s+\w+)?\s*;?\s*$')
NAME_RE = r'(`[^`]+`|\w+)'


def strip_annotations(s):
    """줄 앞의 애너테이션을 지운다(괄호 짝을 센다)."""
    while s.startswith('@'):
        m = re.match(r'@[\w.:]+', s)
        if not m:
            break
        i = m.end()
        if i < len(s) and s[i] == '(':
            depth = 0
            while i < len(s):
                if s[i] == '(':
                    depth += 1
                elif s[i] == ')':
                    depth -= 1
                    if depth == 0:
                        i += 1
                        break
                i += 1
        s = s[i:].lstrip()
    return s


def strip_generics(s):
    prev = None
    while prev != s:
        prev = s
        s = re.sub(r'<[^<>]*>', '', s)
    return s


def parse_declaration(line):
    """열 0 에서 시작하는 줄이 최상위 선언이면 (이름, private 여부, 함수·속성 여부)."""
    s = strip_annotations(line)
    private = False
    while True:
        m = re.match(r'(\w+)\s+', s)
        if m and m.group(1) in MODIFIERS:
            rest = s[m.end():]
            # `fun interface X` 의 fun 은 수정자이고 `fun x()` 의 fun 은 종류다.
            if m.group(1) == 'fun' and not re.match(r'interface\b', rest):
                break
            if m.group(1) == 'private':
                private = True
            s = rest
        else:
            break
    m = re.match(r'(class|interface|object|typealias)\s+' + NAME_RE, s)
    if m:
        return m.group(2).strip('`'), private, False
    m = re.match(r'fun\s+(.*)', s)
    if m:
        head = m.group(1).split('(', 1)[0]
        head = strip_generics(head).strip()
        if not head:
            return None
        return re.split(r'[.\s]+', head)[-1].strip('`'), private, True
    m = re.match(r'(?:val|var)\s+(.*)', s)
    if m:
        if m.group(1).startswith('('):
            return None
        head = re.split(r'[:=]|\s+by\s+', m.group(1), maxsplit=1)[0]
        head = strip_generics(head).strip()
        if not head:
            return None
        return re.split(r'[.\s]+', head)[-1].strip('`'), private, True
    return None


class KotlinFile:
    def __init__(self, text):
        self.lines = text.splitlines(keepends=True)
        self.eol = '\r\n' if '\r\n' in text else '\n'
        self.package = None
        self.package_idx = None
        self.imports = []  # (줄 번호 0 기준, 이름, 별칭 문자열, 줄 끝)
        self.decls = []  # (이름, private 여부, 함수·속성 여부)
        state = None
        for i, raw in enumerate(self.lines):
            clean = state is None
            line = raw.rstrip('\r\n')
            if clean and line and not line[0].isspace():
                m = PACKAGE_RE.match(line)
                if m and self.package is None:
                    self.package, self.package_idx = m.group(1), i
                else:
                    m = IMPORT_RE.match(line)
                    if m:
                        self.imports.append((i, m.group(1), m.group(2) or '', raw[len(line):]))
                    elif self.package is not None:
                        decl = parse_declaration(line)
                        if decl:
                            self.decls.append(decl)
            state = scan_state(line, state)

    def body_tokens(self):
        skip = {self.package_idx} | {imp[0] for imp in self.imports}
        text = ''.join(l for i, l in enumerate(self.lines) if i not in skip)
        return set(re.findall(r'[A-Za-z_]\w*', text))

    def has_top_level_member(self):
        return any(d[2] for d in self.decls)


def declared_full_names(kf, package):
    """check 4 용: 최상위 선언 이름과 파사드 클래스 이름(private 도 JVM 에서는 같은 이름을 쓴다)."""
    return [(package, d[0]) for d in kf.decls if not d[2]]


# ---------------------------------------------------------------- --check

def cmd_check(root, rows):
    errors = []
    tracked = {p for p in git(root, 'ls-files', 'imstargg-backend/core').splitlines() if TRACKED_RE.match(p)}

    claimed = {}
    for r in rows:
        cur, tgt = r['current_path'], r['target_path']
        # 옮기기 전이면 current_path, 옮긴 뒤면 target_path 가 추적된다.
        if cur in tracked:
            actual = cur
        elif tgt in tracked:
            actual = tgt
        else:
            errors.append(f'1: 추적되는 파일이 없다: {cur}')
            continue
        if actual in claimed:
            errors.append(f'1: 대응표에 두 번 나온다: {actual}')
        claimed[actual] = r
    for p in sorted(tracked - set(claimed)):
        errors.append(f'1: 대응표에 없는 파일: {p}')
    seen_current = defaultdict(int)
    for r in rows:
        seen_current[r['current_path']] += 1
    for p, n in seen_current.items():
        if n > 1:
            errors.append(f'1: current_path 가 {n}번 나온다: {p}')

    seen_target = defaultdict(list)
    for r in rows:
        module, sset = r['module'], r['source_set']
        cur, tgt, pkg = r['current_path'], r['target_path'], r['target_package']
        if module not in APPS:
            errors.append(f'1: 모르는 모듈 {module}: {cur}')
            continue
        prefix = module_prefix(module, sset)
        if not cur.startswith(prefix):
            errors.append(f'1: current_path 가 모듈·소스 세트와 맞지 않는다: {cur}')
        if not tgt.startswith(prefix):
            errors.append(f'2: target_path 가 모듈·소스 세트와 맞지 않는다: {tgt}')
        seen_target[tgt].append(cur)
        if os.path.basename(tgt) != os.path.basename(cur):
            errors.append(f'2: 파일 이름이 바뀌었다: {cur} -> {tgt}')
        expected_dir = prefix + pkg.replace('.', '/')
        if os.path.dirname(tgt) != expected_dir:
            errors.append(f'2: target_path 의 폴더가 target_package 와 다르다: {tgt} (패키지 {pkg})')
        if r['basis'] == 'stay' and tgt != cur:
            errors.append(f'2: stay 줄의 target_path 가 current_path 와 다르다: {cur}')

        parts = pkg.split('.')
        app = APPS[module]
        if pkg == 'com.imstargg':
            pass
        elif parts[:3] != ['com', 'imstargg', app] or len(parts) < 4:
            errors.append(f'3: 패키지가 com.imstargg.{app}.… 가 아니다: {pkg} ({cur})')
        elif parts[3] in DOMAINS:
            if len(parts) < 5 or parts[4] not in LAYERS[app]:
                errors.append(f'3: 도메인 다음 마디가 {app} 의 계층이 아니다: {pkg} ({cur})')
        elif parts[3] not in ('support', 'config'):
            errors.append(f'3: 앱 이름 다음 자리가 도메인·support·config 가 아니다: {pkg} ({cur})')
    for tgt, curs in seen_target.items():
        if len(curs) > 1:
            errors.append(f'2: target_path 가 겹친다: {tgt} <- {", ".join(curs)}')

    names = defaultdict(list)
    for r in rows:
        actual = r['current_path'] if r['current_path'] in tracked else r['target_path']
        try:
            text = read_text(root, actual)
        except OSError as e:
            errors.append(f'4: 읽을 수 없다: {actual} ({e})')
            continue
        kf = KotlinFile(text)
        pkg = r['target_package']
        for p, n in declared_full_names(kf, pkg):
            names[f'{p}.{n}'].append(actual)
        if kf.has_top_level_member():
            stem = os.path.basename(r['target_path'])[:-3]
            names[f'{pkg}.{stem}Kt'].append(actual)
    for full, files in sorted(names.items()):
        if len(files) > 1:
            errors.append(f'4: 옮긴 뒤 전체 이름이 겹친다: {full} <- {", ".join(files)}')

    if errors:
        for e in errors:
            print(e)
        print(f'FAIL {len(errors)} errors')
        return 1
    print(f'OK {len(rows)} rows')
    return 0


# ---------------------------------------------------------------- --module

def cmd_module(root, rows, module):
    if module not in APPS:
        print(f'모르는 모듈: {module}')
        return 2
    mrows = [r for r in rows if r['module'] == module]
    if not mrows:
        print(f'대응표에 {module} 줄이 없다')
        return 2

    # 1. 선언 표
    files = {}  # current_path -> (row, KotlinFile)
    entries = defaultdict(list)  # 옛 패키지 -> [(이름, 새 패키지, 선언한 파일)]
    old_to_new = defaultdict(set)  # 옛 전체 이름 -> {새 전체 이름}
    for r in mrows:
        try:
            kf = KotlinFile(read_text(root, r['current_path']))
        except OSError as e:
            print(f'읽을 수 없다(이미 옮겼나?): {r["current_path"]} ({e})')
            return 2
        if kf.package is None:
            print(f'package 줄이 없다: {r["current_path"]}')
            return 2
        files[r['current_path']] = (r, kf)
        for name, private, _ in kf.decls:
            if private:
                continue
            new_pkg = r['target_package']
            entries[kf.package].append((name, new_pkg, r['current_path']))
            if new_pkg != kf.package:
                old_to_new[f'{kf.package}.{name}'].add(f'{new_pkg}.{name}')
    moving_packages = {p for p, es in entries.items() if any(e[1] != p for e in es)}

    # 와일드카드 import: 하나라도 있으면 아무것도 쓰지 않고 끝난다.
    wildcard_errors = []
    for path, (r, kf) in files.items():
        for idx, name, alias, eol in kf.imports:
            if name.endswith('.*') and name[:-2] in moving_packages:
                wildcard_errors.append(f'{path}:{idx + 1}: 와일드카드 import 를 손으로 푼다: {kf.lines[idx].rstrip()}')
    if wildcard_errors:
        print('\n'.join(wildcard_errors))
        return 1

    old_pkg_pattern = None
    if moving_packages:
        old_pkg_pattern = re.compile(
            r'(?<![\w.])(' + '|'.join(re.escape(p) for p in sorted(moving_packages, key=len, reverse=True)) + r')\.\w'
        )

    # 2. 파일마다 내용을 만든다.
    new_contents = {}
    added_total = 0
    for path, (r, kf) in files.items():
        lines = list(kf.lines)
        new_pkg = r['target_package']
        replacements = {}  # 줄 번호 -> 줄 목록
        if new_pkg != kf.package:
            replacements[kf.package_idx] = [f'package {new_pkg}{kf.eol}']

        existing = set()
        for idx, name, alias, eol in kf.imports:
            new_lines = None
            parts = name.split('.')
            for k in range(len(parts), 0, -1):
                cand = '.'.join(parts[:k])
                if cand in old_to_new:
                    rest = name[len(cand):]
                    targets = sorted(n + rest for n in old_to_new[cand])
                    new_lines = [f'import {t}{alias}{eol or kf.eol}' for t in targets]
                    for t in targets:
                        if not alias:
                            existing.add(t)
                    break
            if new_lines is not None:
                replacements[idx] = new_lines
            elif not alias:
                existing.add(name)

        # 같은 옛 패키지에서 새 패키지가 갈린 선언을 부르면 import 를 더한다.
        tokens = kf.body_tokens()
        added = []
        for name, e_pkg, declarer in entries.get(kf.package, []):
            if e_pkg == new_pkg or declarer == path or name not in tokens:
                continue
            full = f'{e_pkg}.{name}'
            if full in existing or full in added:
                continue
            added.append(full)
        added.sort()
        added_total += len(added)

        if not replacements and not added:
            continue
        out = []
        last_import = max((imp[0] for imp in kf.imports), default=None)
        for i, line in enumerate(lines):
            out.extend(replacements.get(i, [line]))
            if added and i == (last_import if last_import is not None else kf.package_idx):
                if last_import is None:
                    out.append(kf.eol)
                out.extend(f'import {a}{kf.eol}' for a in added)
        new_contents[path] = ''.join(out)

        if old_pkg_pattern is not None:
            for i, line in enumerate(out):
                if line.startswith(('import ', 'package ')):
                    continue
                if old_pkg_pattern.search(line):
                    print(f'WARN {r["target_path"]}:{i + 1}: 옛 전체 이름이 남아 있다(손으로 본다): {line.strip()}')

    # 3. 쓰고 옮긴다.
    edited = 0
    for path, content in new_contents.items():
        with open(Path(root) / path, 'w', encoding='utf-8', newline='') as f:
            f.write(content)
        edited += 1
    moved = 0
    source_dirs = set()
    for r in mrows:
        if r['basis'] == 'stay':
            continue
        cur, tgt = Path(root) / r['current_path'], Path(root) / r['target_path']
        tgt.parent.mkdir(parents=True, exist_ok=True)
        git(root, 'mv', r['current_path'], r['target_path'])
        source_dirs.add(cur.parent)
        moved += 1
    for d in source_dirs:
        while d.is_dir() and not any(d.iterdir()) and d.name != 'kotlin':
            d.rmdir()
            d = d.parent
    print(f'{module}: 옮긴 파일 {moved}, 내용을 고친 파일 {edited}, 더한 import {added_total}')
    return 0


# ---------------------------------------------------------------- --verify

def significant(text):
    result = []
    for n, line in enumerate(text.splitlines(), 1):
        stripped = line.strip()
        if not stripped or stripped.startswith('package ') or stripped.startswith('import '):
            continue
        result.append((n, line.rstrip()))
    return result


def cmd_verify(root, rows, target, base):
    if target != 'all' and target not in APPS:
        print(f'모르는 모듈: {target}')
        return 2
    for r in rows:
        if r['basis'] == 'stay' or (target != 'all' and r['module'] != target):
            continue
        tgt = r['target_path']
        old = subprocess.run(['git', 'show', f'{base}:{r["current_path"]}'], cwd=root, capture_output=True)
        if old.returncode != 0:
            print(f'{tgt}: {base} 에 {r["current_path"]} 가 없다')
            continue
        try:
            new_text = read_text(root, tgt)
        except OSError:
            print(f'{tgt}: 작업 트리에 없다')
            continue
        a = significant(old.stdout.decode('utf-8'))
        b = significant(new_text)
        sm = difflib.SequenceMatcher(None, [x[1] for x in a], [x[1] for x in b], autojunk=False)
        for tag, i1, i2, j1, j2 in sm.get_opcodes():
            if tag == 'equal':
                continue
            if j1 < len(b):
                lineno = b[j1][0]
            else:
                lineno = (b[-1][0] + 1) if b else 1
            print(f'{tgt}:{lineno}')
            for _, text in a[i1:i2]:
                print(f'- {text}')
            for _, text in b[j1:j2]:
                print(f'+ {text}')
    return 0


# ---------------------------------------------------------------- 진입점

def main():
    ap = argparse.ArgumentParser(description='이동 단계의 파일 옮기는 도구')
    group = ap.add_mutually_exclusive_group(required=True)
    group.add_argument('--check', action='store_true')
    group.add_argument('--module')
    group.add_argument('--verify')
    ap.add_argument('--base', default='HEAD')
    ap.add_argument('--root', default=None)
    ap.add_argument('--mapping', default=str(DEFAULT_MAPPING))
    args = ap.parse_args()

    root = args.root or git('.', 'rev-parse', '--show-toplevel').strip()
    rows = read_mapping(args.mapping)
    if args.check:
        return cmd_check(root, rows)
    if args.module:
        return cmd_module(root, rows, args.module)
    return cmd_verify(root, rows, args.verify, args.base)


if __name__ == '__main__':
    sys.exit(main())
