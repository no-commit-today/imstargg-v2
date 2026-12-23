import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { checkSource } from './check-boards.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const good = readFileSync(path.join(here, 'fixtures', 'good-Mobile.dc.html'), 'utf8');

const rules = (name, text) => checkSource(name, text).map((f) => f.rule);
// good 보드의 한 곳을 바꿔 위반 한 줄을 넣는다
const bad = (from, to) => {
  assert.ok(good.includes(from), `fixture 에 "${from}" 이 없음`);
  return good.replace(from, to);
};

test('통과하는 보드', () => {
  assert.deepEqual(checkSource('good-Mobile.dc.html', good), []);
});

test('color', () => {
  assert.ok(rules('XMobile.dc.html', bad('margin: 0"', 'margin: 0; color:#fff"')).includes('color'));
  assert.ok(rules('layout.css', '.a { background: rgba(0,0,0,.1); }').includes('color'));
});

test('type', () => {
  assert.ok(rules('XMobile.dc.html', bad('margin: 0"', 'margin: 0; font-size:14px"')).includes('type'));
  assert.ok(rules('layout.css', '.a { font-family: Arial; }').includes('type'));
  assert.ok(!rules('layout.css', '.a { font-family: var(--font-sans); }').includes('type'));
});

test('space', () => {
  assert.ok(rules('XMobile.dc.html', bad('margin: 0"', 'margin: 0; gap:12px"')).includes('space'));
  assert.ok(rules('layout.css', '.a { padding: var(--space-8) 10px; }').includes('space'));
});

test('shape', () => {
  assert.ok(rules('XMobile.dc.html', bad('margin: 0"', 'margin: 0; border-radius:6px"')).includes('shape'));
  assert.ok(rules('layout.css', '.a { box-shadow: 0 1px 2px black; }').includes('shape'));
});

test('yellow', () => {
  assert.ok(rules('XMobile.dc.html', bad('margin: 0"', 'margin: 0; background: var(--p1-bg)"')).includes('yellow'));
  assert.ok(rules('layout.css', '.a { color: var(--brand); }').includes('yellow'));
});

test('copy', () => {
  assert.ok(rules('XMobile.dc.html', bad('<h1 class="title-2">브롤러</h1>', '<p>전투 30회 이상</p>')).includes('copy'));
  assert.ok(rules('XMobile.dc.html', bad('<h1 class="title-2">브롤러</h1>', '<p>표본 부족</p>')).includes('copy'));
  assert.ok(rules('XMobile.dc.html', bad('<h1 class="title-2">브롤러</h1>', '<p>최고 🔥</p>')).includes('copy'));
});

test('tag', () => {
  assert.ok(rules('XMobile.dc.html', bad('<h1 class="title-2">브롤러</h1>', '<iframe src="a"></iframe>')).includes('tag'));
  assert.ok(rules('XMobile.dc.html', bad("return {", 'this.el.innerHTML = 1; return {')).includes('tag'));
});

test('media', () => {
  assert.ok(rules('layout.css', '@media (min-width:1px){ .a{} }').includes('media'));
  const wide = '@media (max-width: 1023.98px) { .l-from-1024 { display: none !important; } }';
  assert.ok(!rules('layout.css', wide).includes('media'));
  assert.ok(rules('XMobile.dc.html', bad('body{margin:0}', `body{margin:0}\n${wide}`)).includes('media'));
});

test('url', () => {
  assert.ok(rules('XMobile.dc.html', bad('<h1 class="title-2">브롤러</h1>', '<a href="https://x.y">x</a>')).includes('url'));
});

test('frame', () => {
  assert.ok(rules('XMobile.dc.html', bad('<script src="./support.js"></script>\n', '')).includes('frame'));
  assert.ok(rules('XMobile.dc.html', bad('class Component extends DCLogic', 'class Component')).includes('frame'));
  const swapped = bad(
    '<link rel="stylesheet" href="ds/imstargg/tokens.css">\n<link rel="stylesheet" href="ds/imstargg/components/bundle.css">',
    '<link rel="stylesheet" href="ds/imstargg/components/bundle.css">\n<link rel="stylesheet" href="ds/imstargg/tokens.css">'
  );
  assert.ok(rules('XMobile.dc.html', swapped).includes('frame'));
});

test('shapeattr', () => {
  assert.ok(rules('XMobile.dc.html', bad('<table class="isg-table" data-shape="mobile">', '<table class="isg-table">')).includes('shapeattr'));
  assert.ok(rules('XDesktop.dc.html', good).includes('shapeattr'));
  assert.ok(rules('Main.dc.html', good).includes('shapeattr'));
});

test('filterinput', () => {
  // 옆으로 밀리는 필터 줄 안에 글자 칸을 두면 360·390 에서 화면 밖으로 밀린다(디자인 시스템 FilterBar)
  const inside = '<div class="isg-filterbar" data-shape="mobile" role="group" aria-label="거르기"><button class="isg-select" type="button">전체</button><div class="isg-filterbar__end"><label class="isg-search"><input class="isg-search__input" type="search"></label></div></div>';
  assert.ok(rules('XMobile.dc.html', bad('</x-dc>', inside + '\n</x-dc>')).includes('filterinput'));
  const outside = '<div class="isg-filters"><div class="isg-filterbar" data-shape="mobile" role="group" aria-label="거르기"><button class="isg-select" type="button">전체</button></div><label class="isg-search"><input class="isg-search__input" type="search"></label></div>';
  assert.ok(!rules('XMobile.dc.html', bad('</x-dc>', outside + '\n</x-dc>')).includes('filterinput'));
});

test('허용', () => {
  const ok = bad('margin: 0"', 'margin: 0; gap: var(--space-8); top: 0; border-radius: var(--radius-12); box-shadow: none"');
  assert.deepEqual(checkSource('XMobile.dc.html', ok), []);
});

test('줄 번호', () => {
  const f = checkSource('XMobile.dc.html', bad('margin: 0"', 'margin: 0; color:#fff"')).find((x) => x.rule === 'color');
  assert.equal(f.line, good.split('\n').findIndex((l) => l.includes('margin: 0"')) + 1);
});

// 2026-12-06 이벤트 상세: 여는 <a> 를 </div> 로 닫아 아래 표가 링크 안으로 빨려 들어가 사라졌다(결정 기록 47장)
test('nesting', () => {
  const h1 = '<h1 class="title-2">브롤러</h1>';
  assert.ok(rules('XMobile.dc.html', bad(h1, '<div><a href="#">카드</div></div>')).includes('nesting'));
  assert.ok(rules('XMobile.dc.html', bad(h1, '<a href="#">바깥<a href="#">안</a></a>')).includes('nesting'));
  assert.ok(rules('XMobile.dc.html', bad(h1, '<a href="#"><button type="button">x</button></a>')).includes('nesting'));
  assert.ok(!rules('XMobile.dc.html', bad(h1, '<div><a href="#"><img src="a" alt=""><span>카드</span></a></div>')).includes('nesting'));
});
