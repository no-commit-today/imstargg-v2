// 디자인 캔버스 보드 원본 검사기.
// usage: node design-mockups/tools/check-boards.mjs <project 폴더> [파일 …]
//   파일을 주지 않으면 폴더 바로 아래의 *.dc.html 과 layout.css 를 본다(ds/ 는 보지 않는다).
// 출력: 파일마다 "OK <파일>" 또는 "FAIL <파일>: <규칙> <줄>:<세부>". 실패가 있으면 종료 코드 1.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SHAPED = ['isg-header', 'isg-table', 'isg-roles'];
// 화면 폭 규칙은 디자인 시스템 부품이 맡는다. 예외는 layout.css 의 1024 하나다(l-from-1024, 결정 기록 79장)
const LAYOUT_MEDIA = /^@media \(max-width: 1023\.98px\) \{ \.l-/;
const SPACE_PROPS = /^(margin|padding)(-(top|right|bottom|left|block|inline)(-(start|end))?)?$|^(gap|row-gap|column-gap|inset|inset-[a-z-]+|top|right|bottom|left)$/;
const COPY = [/30회/, /표본/, /산정/, /집계 기준/, /봇 전투/, /보정/, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u];

// 줄 번호를 유지한 채 구간을 공백으로 지운다
const blank = (text, re) => text.replace(re, (m) => m.replace(/[^\n]/g, ' '));
const lineAt = (text, index) => text.slice(0, index).split('\n').length;

// CSS 영역: [{start, css}] — start 는 원문에서 css 가 시작하는 위치
function cssRegions(fileName, text) {
  if (fileName.endsWith('.css')) return [{ start: 0, css: text }];
  const out = [];
  for (const m of text.matchAll(/\bstyle="([^"]*)"/g)) out.push({ start: m.index + m[0].indexOf('"') + 1, css: m[1] });
  for (const m of text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) out.push({ start: m.index + m[0].indexOf('>') + 1, css: m[1] });
  return out;
}

// 선언 [{prop, value, index}]
function declarations(region) {
  const css = blank(region.css, /\/\*[\s\S]*?\*\//g);
  const out = [];
  for (const m of css.matchAll(/([a-zA-Z-]+)\s*:\s*([^;{}]+)/g)) {
    out.push({ prop: m[1].toLowerCase(), value: m[2].trim(), index: region.start + m.index });
  }
  return out;
}

// var(…)·calc(…) 를 덮은 뒤 남는 길이 토큰
const literalLengths = (value) =>
  value
    .replace(/(var|calc|min|max|clamp)\([^()]*(\([^()]*\)[^()]*)*\)/g, ' ')
    .split(/[\s,/]+/)
    .filter((t) => /^-?\d*\.?\d+(px|rem|em)$/.test(t) && parseFloat(t) !== 0);

export function checkSource(fileName, text) {
  const found = [];
  const add = (rule, index, detail) => found.push({ rule, line: lineAt(text, index), detail });
  const isBoard = fileName.endsWith('.dc.html');

  for (const region of cssRegions(fileName, text)) {
    for (const m of region.css.matchAll(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/g)) add('color', region.start + m.index, m[0]);
    for (const d of declarations(region)) {
      if (['font-size', 'font-weight', 'line-height'].includes(d.prop)) add('type', d.index, `${d.prop}: ${d.value}`);
      if (d.prop === 'font-family' && d.value !== 'var(--font-sans)' && d.value !== 'inherit') add('type', d.index, `${d.prop}: ${d.value}`);
      if (d.prop === 'font' && d.value !== 'inherit') add('type', d.index, `${d.prop}: ${d.value}`);
      if (SPACE_PROPS.test(d.prop) && literalLengths(d.value).length) add('space', d.index, `${d.prop}: ${d.value}`);
      if ((d.prop === 'border-radius' || d.prop === 'box-shadow') && !/^(var\(|0$|none$)/.test(d.value)) add('shape', d.index, `${d.prop}: ${d.value}`);
    }
  }
  if (isBoard) {
    for (const m of text.matchAll(/\b(fill|stroke|color)="(#[0-9a-fA-F]{3,8}|rgba?\([^"]*\))"/g)) add('color', m.index, m[0]);
  }
  for (const m of text.matchAll(/var\(--(brand|p1-[a-z-]*|tier-s-[a-z-]*)\)/g)) add('yellow', m.index, m[0]);

  const noScript = blank(blank(text, /<script\b[^>]*>[\s\S]*?<\/script>/gi), /<!--[\s\S]*?-->/g);
  for (const re of COPY) {
    for (const m of noScript.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'))) add('copy', m.index, m[0]);
  }

  for (const m of text.matchAll(/<(iframe|object|embed)\b|innerHTML|appendChild/gi)) add('tag', m.index, m[0]);
  for (const m of text.matchAll(/@media\b/g)) if (isBoard || !LAYOUT_MEDIA.test(text.slice(m.index, m.index + 60))) add('media', m.index, m[0]);
  for (const m of text.matchAll(/https?:\/\/[^\s"')]+/g)) if (!m[0].startsWith('http://www.w3.org/2000/svg')) add('url', m.index, m[0]);

  if (isBoard) {
    const head = /<head>([\s\S]*?)<\/head>/i.exec(text);
    const h = head ? head[1] : '';
    const pos = ['<script src="./support.js"></script>', 'href="ds/imstargg/tokens.css"', 'href="ds/imstargg/components/bundle.css"', 'href="layout.css"'].map((s) => h.indexOf(s));
    if (!/^<script src="\.\/support\.js"><\/script>$/m.test(text)) add('frame', 0, 'support.js 줄 없음');
    if (!/data-dc-script/.test(text)) add('frame', 0, 'data-dc-script 없음');
    if (!/class Component extends DCLogic/.test(text)) add('frame', 0, 'class Component extends DCLogic 없음');
    if (pos.some((p) => p < 0) || pos.some((p, i) => i > 0 && p < pos[i - 1])) add('frame', head ? head.index : 0, 'head 링크 순서: support.js → tokens.css → bundle.css → layout.css');

    // 옆으로 밀리는 필터 줄(isg-filterbar) 안에는 셀렉트만 둔다. 글자 칸은 줄 밖(isg-filters 묶음)에 둔다
    for (const m of text.matchAll(/<([a-z][a-z0-9-]*)\b[^>]*\bclass="([^"]*)"[^>]*>/gi)) {
      if (!m[2].split(/\s+/).includes('isg-filterbar')) continue;
      const tag = m[1].toLowerCase();
      const re = new RegExp(`<(/?)${tag}\\b[^>]*>|<input\\b`, 'gi');
      re.lastIndex = m.index + m[0].length;
      let depth = 1;
      for (let t; depth > 0 && (t = re.exec(text)); ) {
        if (t[0].toLowerCase().startsWith('<input')) { add('filterinput', t.index, 'isg-filterbar 안의 input'); break; }
        depth += t[1] ? -1 : 1;
      }
    }

    // 태그 여닫기: 템플릿(<x-dc> 안, helmet · script 뺌)에서 닫는 태그가 열린 태그와 맞는지, 링크 · 버튼이 서로 겹치지 않는지 본다.
    // 2026-12-06 이벤트 상세에서 여는 <a> 를 </div> 로 닫아 아래 표가 사라졌다(결정 기록 47장)
    const xdc = /<x-dc>([\s\S]*)<\/x-dc>/i.exec(text);
    if (xdc) {
      const start = xdc.index + xdc[0].indexOf('>') + 1;
      const tpl = blank(blank(blank(xdc[1], /<helmet>[\s\S]*?<\/helmet>/gi), /<script\b[^>]*>[\s\S]*?<\/script>/gi), /<!--[\s\S]*?-->/g);
      const VOID = new Set(['img', 'br', 'input', 'meta', 'link', 'hr', 'source', 'wbr', 'path', 'circle', 'line', 'polyline', 'polygon', 'rect', 'ellipse', 'use', 'stop']);
      const stack = [];
      for (const m of tpl.matchAll(/<(\/?)([a-zA-Z][\w-]*)\b[^>]*?(\/?)>/g)) {
        const [, close, rawTag, selfClose] = m; const tag = rawTag.toLowerCase();
        if (VOID.has(tag) || selfClose) continue;
        if (!close) {
          if ((tag === 'a' || tag === 'button') && stack.some((t) => t === 'a' || t === 'button')) add('nesting', start + m.index, `<${tag}> 가 링크 · 버튼 안에 있음`);
          stack.push(tag);
        } else if (stack[stack.length - 1] === tag) stack.pop();
        else { add('nesting', start + m.index, `</${tag}> 가 열린 <${stack[stack.length - 1] ?? '없음'}> 을 닫음`); break; }
      }
      if (stack.length) add('nesting', start, `닫히지 않은 태그: ${stack.slice(-3).join(' > ')}`);
    }

    const base = path.basename(fileName);
    const want = /Mobile/.test(base) ? 'mobile' : /Desktop/.test(base) || /^Main\b/.test(base) ? 'desktop' : null;
    if (want) {
      for (const m of text.matchAll(/<[a-z][a-z0-9-]*\b[^>]*\bclass="([^"]*)"[^>]*>/gi)) {
        const classes = m[1].split(/\s+/);
        if (!SHAPED.some((c) => classes.includes(c))) continue;
        const shape = /\bdata-shape="([^"]*)"/.exec(m[0]);
        if (!shape || shape[1] !== want) add('shapeattr', m.index, `${classes.find((c) => SHAPED.includes(c))} 에 data-shape="${want}" 필요`);
      }
    }
  }
  return found.sort((a, b) => a.line - b.line);
}

function main(argv) {
  const [dir, ...files] = argv;
  if (!dir) {
    console.log('usage: node check-boards.mjs <project 폴더> [파일 …]');
    return 2;
  }
  const targets = files.length
    ? files
    : readdirSync(dir).filter((f) => f.endsWith('.dc.html') || f === 'layout.css').sort();
  let failed = 0;
  for (const f of targets) {
    const p = path.join(dir, f);
    if (!existsSync(p)) {
      console.log(`FAIL ${f}: 파일 없음`);
      failed++;
      continue;
    }
    const res = checkSource(f, readFileSync(p, 'utf8'));
    if (!res.length) console.log(`OK ${f}`);
    else {
      failed++;
      for (const r of res) console.log(`FAIL ${f}: ${r.rule} ${r.line}:${r.detail}`);
    }
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
