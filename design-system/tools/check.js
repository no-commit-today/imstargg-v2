// 미리보기 검사기.
// usage: node design-system/tools/check.js [Comp ...] [--shots] [--no-build]
//   --no-build: 토큰 · bundle.css · 미리보기를 다시 만들지 않는다. 한 번 만든 뒤 묶음을 나눠 동시에 돌릴 때 쓴다(함께 만들면 서로의 파일을 덮는다)
//   인자가 없으면 inventory 25개 + Cover(있으면).
// 출력: 컴포넌트마다 "OK <Comp>" 또는 "FAIL <Comp>: <이유>" (+ 들여쓴 세부), 실패가 있으면 종료 코드 1.
// 렌더: 헤드리스 Chrome 이 host 페이지의 srcdoc iframe(light/dark × 360/743/744/1024/1200/1440)에 미리보기를 띄워 잰다.
'use strict';
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const PROJECT = path.join(ROOT, 'project');
const OUT = path.join(ROOT, 'out');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const THEMES = ['light', 'dark'];
const WIDTHS = [360, 743, 744, 1024, 1200, 1440]; // 1200: breakpoint-side, 옆 칸이 서는 폭
const DESKTOP = 744; // breakpoint-desktop: 이 폭부터 데스크탑 모양
const MARKER = /^<!-- @dsCard(?: group="([^"]+)")? height=(\d+)(?: [^>]*)? -->$/;
const FORBIDDEN = /<(iframe|frame|object|embed|portal|noscript)\b/i;
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

const args = process.argv.slice(2);
const SHOTS = args.includes('--shots');
const BUILD = !args.includes('--no-build');
const inventory = JSON.parse(fs.readFileSync(path.join(ROOT, 'inventory.json'), 'utf8'));
const groupOf = Object.fromEntries(inventory.components.map((c) => [c.name, c.group]));
let targets = args.filter((a) => !a.startsWith('--'));
if (!targets.length) {
  targets = inventory.components.map((c) => c.name);
  if (fs.existsSync(path.join(PROJECT, 'components', 'Cover'))) targets.push('Cover');
  const tdir = path.join(ROOT, 'tests');
  if (fs.existsSync(tdir)) for (const f of fs.readdirSync(tdir)) if (f.endsWith('.html')) targets.push('tests/' + f.replace(/\.html$/, ''));
}

function run(cmd, argv) {
  const r = cp.spawnSync(cmd, argv, { cwd: path.resolve(ROOT, '..'), encoding: 'utf8' });
  return { ok: r.status === 0, out: (r.stdout || '') + (r.stderr || '') };
}

// 1. 토큰과 bundle.css 를 먼저 만든다.
for (const tool of BUILD ? ['tokens.py check', 'build_css.py', 'build_previews.py'] : []) {
  const [f, ...rest] = tool.split(' ');
  const r = run('uv', ['run', '-q', 'python3', '-I', path.join(ROOT, 'tools', f), ...rest]);
  if (!r.ok) {
    console.log(`FAIL tools/${f}:\n${r.out}`);
    process.exit(1);
  }
}

const fontUrl = 'file://' + path.join(PROJECT, 'fonts') + '/';
const tokensCss = fs
  .readFileSync(path.join(OUT, 'tokens.css'), 'utf8')
  .replace(/url\("\.\.\/project\/fonts\//g, `url("${fontUrl}`);
const bundleCss = fs.readFileSync(path.join(PROJECT, 'components', 'bundle.css'), 'utf8');
const assets = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'assets.json'), 'utf8'));
const blobMap = Object.fromEntries(
  Object.entries(assets).flatMap(([group, files]) => Object.values(files).map((a) => [a.blob, 'file://' + path.join(PROJECT, 'assets', group, a.name)]))
);
// 시험 파일은 build_previews.py 를 거치지 않으므로 견본 그림 자리표시(@portrait/이름, @pin/이름)를 여기서 푼다
const samples = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'samples.json'), 'utf8'));
const sampleBlob = (kind, name) => {
  const b = samples.find((x) => x.name === name);
  const a = b && assets.Samples[`brawler/${kind}/${b[kind]}`];
  if (!a) throw new Error(`견본 그림 없음: ${kind}/${name}`);
  return '/_blob/' + a.blob;
};
const sampleImages = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'sample_images.json'), 'utf8'));
const otherBlob = (kind, key) => {
  const a = kind === 'role' ? assets.Game[`icon_class_${key}.svg`]
    : kind === 'game' || kind === 'logo' ? Object.entries(kind === 'game' ? assets.Game : assets.Logos).filter(([k]) => k.replace(/\.[^.]+$/, '') === key).map(([, v]) => v)[0]
    : sampleImages[key] && assets.Samples[sampleImages[key].file];
  if (!a) throw new Error(`그림 없음: @${kind}/${key}`);
  return '/_blob/' + a.blob;
};
const expandSamples = (src) =>
  src.replace(/@(portrait|pin)\/([^"']+)/g, (all, kind, name) => sampleBlob(kind, name)).replace(/@(sample|role|game|logo)\/([^"']+)/g, (all, kind, key) => otherBlob(kind, key));

// 2. 정적 검사
function staticCheck(comp) {
  const errs = [];
  if (comp.startsWith('tests/')) {
    // 게시하지 않는 시험 파일: 렌더 검사만 한다
    const src = expandSamples(fs.readFileSync(path.join(ROOT, comp + '.html'), 'utf8'));
    return { errs, src, height: 120 };
  }
  const dir = path.join(PROJECT, 'components', comp);
  const pv = path.join(dir, 'preview.html');
  const rd = path.join(dir, 'README.md');
  if (!fs.existsSync(pv)) return { errs: ['preview.html 없음'], src: null };
  const src = fs.readFileSync(pv, 'utf8');
  const first = src.split('\n')[0];
  const m = MARKER.exec(first);
  if (!m) errs.push(`1행 표시 형식 틀림: ${first.slice(0, 80)}`);
  if (comp === 'Cover') {
    if (fs.existsSync(rd)) errs.push('Cover 폴더에 README.md 가 있으면 안 됨');
  } else {
    if (m && m[1] !== groupOf[comp]) errs.push(`그룹 "${m && m[1]}" ≠ inventory "${groupOf[comp]}"`);
    if (!fs.existsSync(path.join(ROOT, 'css', `${comp}.css`))) errs.push(`css/${comp}.css 없음`);
    if (!fs.existsSync(rd)) errs.push('README.md 없음');
    else {
      const r = fs.readFileSync(rd, 'utf8');
      const lines = r.split('\n');
      if (lines[0] !== `# ${comp}`) errs.push(`README 1행이 "# ${comp}" 가 아님`);
      const body = lines.slice(1).join('\n').trim();
      if (!/[.다]/.test(body.split('\n')[0] || '')) errs.push('README 첫 문장 없음');
      if (EMOJI.test(r)) errs.push('README 에 이모지');
    }
  }
  if (FORBIDDEN.test(src)) errs.push('금지 태그 사용');
  if (/<html[^>]*data-theme/i.test(src)) errs.push('<html> 에 data-theme');
  if (EMOJI.test(src)) errs.push('미리보기에 이모지');
  if (/https?:\/\//.test(src.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, ''))) errs.push('외부 주소 사용');
  return { errs, src, height: m ? +m[2] : 300 };
}

function frameDoc(comp, src, theme, natural) {
  let s = src.split('\n').slice(1).join('\n');
  if (natural) s = s.replace(/\sdata-shape="(?:mobile|desktop)"/g, '');
  s = s.replace(/\/_blob\/([0-9a-f]{32})/g, (all, id) => blobMap[id] || all);
  const base = 'file://' + path.join(PROJECT, 'components', comp.startsWith('tests/') ? 'Button' : comp) + '/';
  // 문자 집합 선언은 문서 앞 1024 바이트 안에 있어야 한다. 아래 CSS 가 원래 <meta charset> 을 뒤로 밀어내므로 먼저 둔다
  const inject =
    `<meta charset="utf-8"><base href="${base}">` +
    `<script>window.__errs=[];addEventListener('error',function(e){if(e instanceof ErrorEvent)__errs.push(String(e.message))},true);</script>` +
    `<style>${tokensCss}\n${bundleCss}</style>`;
  s = s.replace(/<head>/i, `<head>${inject}`);
  s = s.replace(/<html\b/i, `<html data-theme="${theme}"`);
  return s;
}

// 프레임 안에서 도는 검사 (host 페이지에 문자열로 들어간다)
const AUDIT = String(function audit(win, doc, meta) {
  const R = { overflow: [], blank: false, errs: (win.__errs || []).slice(), contrast: [], unchecked: [], focus: [], focusWarn: [], touch: [], shape: [], motion: [], clip: [], num: [], align: [], type: [], hero: [], aria: [], state: [], img: [], height: 0 };
  const cs = (el, p) => win.getComputedStyle(el, p);
  const desc = (el) => {
    const cls = (el.getAttribute('class') || '').split(/\s+/).filter(Boolean).slice(0, 2).join('.');
    const t = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24);
    return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}${t ? ' "' + t + '"' : ''}`;
  };
  const parse = (c) => {
    const m = /^rgba?\(([^)]+)\)$/.exec(c || '');
    if (m) {
      const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    }
    // color-mix(in srgb, …) 의 계산값은 color(srgb r g b / a) 꼴(0–1)이다. 못 읽으면 그 층을 건너뛰어 바탕을 잘못 잰다
    const s = /^color\(srgb ([^)]+)\)$/.exec(c || '');
    if (!s) return null;
    const q = s[1].split(/[ /]+/).filter(Boolean).map(Number);
    return [q[0] * 255, q[1] * 255, q[2] * 255, q.length > 3 ? q[3] : 1];
  };
  const mix = (top, bot) => [0, 1, 2].map((i) => top[i] * top[3] + bot[i] * (1 - top[3])).concat(1);
  const lum = (c) => {
    const f = (x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const visible = (el) => {
    if (!el.checkVisibility({ visibilityProperty: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const effBg = (el) => {
    const layers = [];
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const s = cs(n);
      if (s.backgroundImage && s.backgroundImage !== 'none') return { unchecked: 'background-image ' + desc(n) };
      let c = parse(s.backgroundColor);
      if (!(c && c[3] > 0)) {
        // 비스듬한 배지·작은 셀렉트처럼 채움을 글자 뒤 ::before(z-index -1)에 깐 요소
        const b = cs(n, '::before');
        if (b.content !== 'none' && b.position === 'absolute' && b.zIndex === '-1') c = parse(b.backgroundColor);
      }
      if (c && c[3] > 0) { layers.push(c); if (c[3] >= 1) break; }
    }
    let base = [255, 255, 255, 1];
    for (let i = layers.length - 1; i >= 0; i--) base = i === layers.length - 1 && layers[i][3] >= 1 ? layers[i] : mix(layers[i], base);
    return { color: base };
  };
  const opacityOf = (el) => { let o = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= parseFloat(cs(n).opacity); return o; };
  const body = doc.body;
  const clippers = (el) => { const out = []; for (let n = el.parentElement; n && n !== doc.documentElement && n !== body; n = n.parentElement) { const o = cs(n); if (o.overflowX !== 'visible' || o.overflowY !== 'visible') out.push(n); } return out; };
  // 스크롤 상자가 그쪽으로 더 밀리면(내용이 이어지면) 그 가장자리의 잘림은 지금 스크롤 위치의 우연이라 결함으로 세지 않는다. 더 밀 수 없는 내용 끝의 잘림만 센다
  const scrollsToward = (n, b, x, y) => {
    const o = cs(n), sx = /auto|scroll/.test(o.overflowX), sy = /auto|scroll/.test(o.overflowY);
    if (x > b.right) return sx && n.scrollLeft + n.clientWidth < n.scrollWidth - 0.5;
    if (x < b.left) return sx && n.scrollLeft > 0.5;
    if (y > b.bottom) return sy && n.scrollTop + n.clientHeight < n.scrollHeight - 0.5;
    if (y < b.top) return sy && n.scrollTop > 0.5;
    return false;
  };
  const clipperOf = (el, x, y) => clippers(el).find((n) => { const b = n.getBoundingClientRect(); return (x < b.left || x > b.right || y < b.top || y > b.bottom) && !scrollsToward(n, b, x, y); }) || null;
  const fullyShown = (el) => { const r = el.getBoundingClientRect(); return clippers(el).every((n) => { const b = n.getBoundingClientRect(); return r.left >= b.left - 0.5 && r.right <= b.right + 0.5 && r.top >= b.top - 0.5 && r.bottom <= b.bottom + 0.5; }); };
  const cw = doc.documentElement.clientWidth;
  R.height = Math.ceil(body.getBoundingClientRect().bottom);
  // 넘침
  if (doc.documentElement.scrollWidth > cw + 1) R.overflow.push(`문서 폭 ${doc.documentElement.scrollWidth} > ${cw}`);
  const clipped = (el) => { for (let n = el.parentElement; n && n !== doc.documentElement; n = n.parentElement) { const o = cs(n).overflowX; if (o !== 'visible') return true; } return false; };
  const all = Array.from(body.querySelectorAll('*'));
  for (const el of all) {
    if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.right > cw + 0.5 && !clipped(el) && cs(el).position !== 'fixed') R.overflow.push(`${desc(el)} 오른쪽 ${Math.round(r.right)} > ${cw}`);
  }
  R.overflow = R.overflow.slice(0, 8);
  // 빈 화면
  R.blank = !all.some((el) => visible(el));
  // 대비
  const skip = (el) => el.closest('[aria-hidden="true"],[aria-busy="true"],script,style,svg');
  for (const el of all) {
    if (skip(el)) continue;
    const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim());
    const isPh = (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && el.placeholder && !el.value;
    if ((!own && !isPh) || !visible(el)) continue;
    const s = cs(el);
    // 외곽선 글자(게임 결 글자): 글자 뒤에 칠한 불투명 외곽선이 바깥으로 1px 이상 보이면 외곽선이 글자의 바탕이다. 채움과 외곽선으로 잰다
    const sw = parseFloat(s.getPropertyValue('-webkit-text-stroke-width')) || 0;
    const sc = sw >= 2 && s.getPropertyValue('paint-order').trim().startsWith('stroke') ? parse(s.getPropertyValue('-webkit-text-stroke-color')) : null;
    const halo = sc && sc[3] === 1 ? sc : null;
    const bg = halo ? { color: halo } : effBg(el);
    if (bg.unchecked) { R.unchecked.push(`${desc(el)}: ${bg.unchecked}`); continue; }
    const check = (colorStr, label) => {
      const fg = parse(colorStr);
      if (!fg) { R.unchecked.push(`${desc(el)}: 색 형식 ${colorStr}`); return; }
      const op = opacityOf(el);
      const eff = mix([fg[0], fg[1], fg[2], fg[3] * op], bg.color);
      const size = parseFloat(s.fontSize), weight = parseInt(s.fontWeight, 10);
      const min = size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5;
      const r = ratio(eff, bg.color);
      if (r < min - 0.005) R.contrast.push(`${label}${halo ? '외곽선 ' : ''}${desc(el)} ${r.toFixed(2)} < ${min} (${colorStr} on rgb(${bg.color.slice(0, 3).map(Math.round).join(',')}))`);
    };
    if (own) check(s.color, '');
    if (isPh) check(cs(el, '::placeholder').color, 'placeholder ');
  }
  // 포커스 · 터치
  const focusables = Array.from(body.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])'))
    .filter((el) => !el.closest('[aria-hidden="true"]') && visible(el));
  for (const el of focusables) {
    el.focus({ preventScroll: true });
    if (doc.activeElement !== el) { R.focusWarn.push(`${desc(el)}: focus() 안 됨`); continue; }
    if (!el.matches(':focus-visible')) { R.focusWarn.push(`${desc(el)}: :focus-visible 아님`); el.blur(); continue; }
    let ringEl = null;
    for (let n = el, i = 0; n && i < 4; n = n.parentElement, i++) {
      const s = cs(n);
      if (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2) { ringEl = n; break; }
    }
    if (!ringEl) R.focus.push(`${desc(el)}: 포커스 표시 없음`);
    else {
      const s = cs(ringEl);
      const rc = parse(s.outlineColor);
      if (s.outlineStyle !== 'solid') R.focus.push(`${desc(el)}: 실선 아님 (${s.outlineStyle})`);
      else if (!rc) R.focusWarn.push(`${desc(el)}: 링 색 못 읽음`);
      else if (meta.pass !== 'natural' && fullyShown(ringEl)) {
        // 링 네 변의 가운데를 찍어, 조상에게 잘리는지와 그 자리의 실제 바탕을 본다
        const w = parseFloat(s.outlineWidth), d = (parseFloat(s.outlineOffset) || 0) + w / 2;
        const r = ringEl.getBoundingClientRect();
        const cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
        const ch = doc.documentElement.clientHeight;
        for (const [side, x, y] of [['위', cx, r.top - d], ['아래', cx, r.bottom + d], ['왼쪽', r.left - d, cy], ['오른쪽', r.right + d, cy]]) {
          if (x < 0 || y < 0 || x > cw || y > ch) continue;
          const clip = clipperOf(ringEl, x, y);
          if (clip) { R.focus.push(`${desc(el)}: 링 ${side} 변이 ${desc(clip)} 에 잘림`); continue; }
          const under = doc.elementsFromPoint(x, y)[0];
          if (!under) continue;
          const bg = effBg(under);
          if (bg.unchecked) { R.focusWarn.push(`${desc(el)}: 링 ${side} 변 바탕 못 잼`); continue; }
          const rr = ratio(mix(rc, bg.color), bg.color);
          if (rr < 3) R.focus.push(`${desc(el)}: 링 ${side} 변 대비 ${rr.toFixed(2)} < 3`);
        }
      }
    }
    el.blur();
    if (meta.width < meta.desktop && !el.closest('[data-touch-exempt]')) {
      const t = el.closest('label') || el;
      const r = t.getBoundingClientRect();
      const iconOnly = el.classList.contains('isg-btn--icon') || !(el.textContent || '').trim();
      if (r.height < 43.5) R.touch.push(`${desc(el)} 높이 ${r.height.toFixed(1)}`);
      if ((iconOnly || el.tagName === 'BUTTON') && r.width < 43.5) R.touch.push(`${desc(el)} 너비 ${r.width.toFixed(1)}`);
    }
  }
  // 모양
  if (meta.assertShape) {
    const shape = meta.width < meta.desktop ? 'mobile' : 'desktop';
    for (const el of body.querySelectorAll('[data-only]')) {
      const v = el.getAttribute('data-only');
      const want = v === 'all' || v === shape;
      const got = visible(el);
      if (want !== got) R.shape.push(`${desc(el)}: data-only=${el.getAttribute('data-only')} 인데 ${got ? '보임' : '숨음'}`);
    }
    for (const el of body.querySelectorAll('[data-cols]')) {
      const [m, d] = el.getAttribute('data-cols').split(',').map(Number);
      const n = cs(el).gridTemplateColumns.split(' ').filter(Boolean).length;
      const want = shape === 'mobile' ? m : d;
      if (n !== want) R.shape.push(`${desc(el)}: 열 ${n} ≠ ${want}`);
    }
  }
  // 키보드로 움직인 줄: 포커스가 입력에 남으므로 이 표시가 유일한 위치 표시다
  for (const el of body.querySelectorAll('[data-active]')) {
    if (!visible(el)) continue;
    const s = cs(el), rc = parse(s.outlineColor), bg = effBg(el);
    const ok = s.outlineStyle === 'solid' && parseFloat(s.outlineWidth) >= 2 && rc && !bg.unchecked && ratio(mix(rc, bg.color), bg.color) >= 3;
    if (!ok) R.focus.push(`${desc(el)}: data-active 표시가 2px 실선 3:1 아님`);
  }
  // 칸 안 잘림·넘침 (말줄임이 아닌 것). natural 패스는 강제 판이 틀 상자와 어긋나 인위적이라 뺀다
  if (meta.pass !== 'natural') for (const el of all) {
    if (el.closest('svg') || el.closest('.isg-sr')) continue;
    const s = cs(el);
    if (s.display === 'inline' || s.display === 'contents' || !visible(el)) continue;
    if (s.overflowX === 'auto' || s.overflowX === 'scroll' || s.textOverflow === 'ellipsis') continue;
    if (el.classList.contains('isg-hero__art')) continue; // 초상 창은 그림을 일부러 자른다
    if (el.classList.contains('isg-nowrail')) continue; // 흐르는 줄은 스크롤되지 않고 줄 밖을 자른다(HomeStrip README)
    // 트리거 아래로 띄운 목록(절대 위치 isg-float)은 틀 밖으로 나오는 것이 맞다. 넘침은 문서 폭 검사가 본다
    if (Array.from(el.children).some((c) => c.classList.contains('isg-float') && cs(c).position === 'absolute')) continue;
    // 물음표 단추는 숫자 열 머리에서 다음 열과의 사이에 걸린다(MetricDescription README): 빼고 잰다. 화면 밖으로 나가는 것은 문서 폭 검사가 본다
    const metricBtns = Array.from(el.querySelectorAll('.isg-metric-btn'));
    for (const b of metricBtns) b.style.display = 'none';
    const clipped = el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1;
    for (const b of metricBtns) b.style.display = '';
    if (clipped) R.clip.push(`${desc(el)}: 내용 ${el.scrollWidth} > 칸 ${el.clientWidth}`);
  }
  R.clip = R.clip.slice(0, 8);
  // 숫자는 잘리지 않는다: 작은 줄에 덧붙인 숫자가 잘리는 조상(넘침 숨김) 밖으로 나가면 실패. 말줄임은 글자 쪽만 한다
  for (const el of body.querySelectorAll('.isg-table__sub-num, .isg-table__sub-mobile')) {
    if (!visible(el)) continue;
    const r = el.getBoundingClientRect();
    if (!r.width) continue;
    for (let p = el.parentElement; p && p !== body; p = p.parentElement) {
      if (cs(p).overflowX === 'visible') continue;
      const pr = p.getBoundingClientRect();
      if (r.right > pr.right + 0.5 || r.left < pr.left - 0.5) R.num.push(`${desc(el)}: ${desc(p)} 밖 ${Math.round(r.right - pr.right)}px`);
      break;
    }
  }
  // 강조 숫자는 칸 안쪽 폭에 든다: 넘치면 열 제목과 오른쪽 끝이 어긋나고 옆 열에 붙는다
  for (const el of body.querySelectorAll('td .isg-table__strong')) {
    if (!visible(el)) continue;
    const td = el.closest('td'), s = cs(td);
    const box = td.getBoundingClientRect().width - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    const rg = doc.createRange(); rg.selectNodeContents(el);
    const w = rg.getBoundingClientRect().width;
    if (w > box + 0.5) R.num.push(`${desc(el)}: 숫자 ${w.toFixed(1)} > 칸 안쪽 ${box.toFixed(1)}`);
  }
  // 펼친 행의 내용은 그 행의 얼굴과 같은 왼쪽 선에서 시작한다
  for (const d of body.querySelectorAll('.isg-table__detail')) {
    if (!visible(d)) continue;
    const row = d.previousElementSibling, who = row && row.querySelector('.isg-table__who'), dl = d.querySelector('.isg-table__dl');
    if (!who || !dl || !visible(who)) continue;
    const a = who.getBoundingClientRect().left, b = dl.getBoundingClientRect().left;
    if (Math.abs(a - b) > 0.5) R.align.push(`${desc(d)}: 행 ${a.toFixed(1)} ≠ 펼친 내용 ${b.toFixed(1)}`);
  }
  // 744 미만의 글자: 옛 본문 15px·작은 글자 13px·표 강조 16px 이 남지 않는다 (탭과 상단 바 메뉴 15px, 24px 배지 13px 은 정한 값)
  // 13px 은 행의 주 정보를 맡는 data 단계(--fs-data)를 쓰는 자리에서만 맞다(2026-12-07 사람 선택 '합의안')
  const DATA13 = '.isg-tier, .isg-result, .isg-keys__sub, .isg-table__sub, .isg-metric-desc, .data, .data-strong';
  if (meta.width < meta.desktop) for (const el of all) {
    if (skip(el) || !visible(el) || !el.closest('[class*="isg-"]') || el.closest('[data-shape="desktop"]')) continue;
    if (!Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const size = parseFloat(cs(el).fontSize);
    const bad = (size === 13 && !el.closest(DATA13)) || (size === 15 && !el.closest('.isg-tabs, .isg-header__nav')) || (size === 16 && el.matches('.isg-table__strong, .isg-roles__wr'));
    if (bad) R.type.push(`${desc(el)}: ${size}px`);
  }
  R.type = R.type.slice(0, 8);
  // 색 면 머리: 이름과 보조 줄이 비스듬한 가장자리를 넘지 않는다
  if (meta.pass !== 'natural') for (const h of body.querySelectorAll('.isg-hero')) {
    const plane = h.querySelector('.isg-hero__plane');
    if (!plane || !visible(plane)) continue;
    const pr = plane.getBoundingClientRect(), cut = parseFloat(cs(h).getPropertyValue('--hero-cut')) || 0;
    // 1024 미만은 색이 초상 창과 끝에만 있어(::after 덮개 없음) 오른쪽 끝이 비스듬하지 않다: 면의 오른쪽 안쪽 여백까지가 자리다
    const slanted = cs(plane, '::after').content !== 'none';
    const padR = parseFloat(cs(plane).paddingRight) || 0;
    for (const t of h.querySelectorAll('.isg-hero__name, .isg-hero__meta')) {
      const rg = doc.createRange(); rg.selectNodeContents(t);
      const tr = rg.getBoundingClientRect();
      if (!tr.width) continue;
      const edge = slanted ? pr.right - cut * ((tr.bottom - pr.top) / pr.height) : pr.right - padR + 4;
      if (tr.right > edge - 4) R.hero.push(`${desc(t)}: 오른쪽 ${tr.right.toFixed(1)} > 면 가장자리 ${edge.toFixed(1)} − 4`);
    }
  }
  // ARIA 구조
  for (const lb of body.querySelectorAll('[role="listbox"]'))
    for (const d of lb.querySelectorAll('a,button,input,select,textarea,h1,h2,h3,h4,h5,h6,section,p')) {
      const role = d.getAttribute('role');
      if (!['option', 'presentation', 'none', 'group'].includes(role)) R.aria.push(`${desc(d)}: listbox 안의 ${d.tagName.toLowerCase()}`);
    }
  for (const o of body.querySelectorAll('a[role="option"],button[role="option"]')) R.aria.push(`${desc(o)}: ${o.tagName.toLowerCase()} 에 role=option`);
  for (const el of body.querySelectorAll('span[aria-label],div[aria-label],p[aria-label],i[aria-label]'))
    if (!el.getAttribute('role')) R.aria.push(`${desc(el)}: 역할 없는 요소의 aria-label`);
  for (const rg of body.querySelectorAll('[role="radiogroup"]')) {
    const on = rg.querySelectorAll('[role="radio"][aria-checked="true"]').length;
    if (on !== 1) R.aria.push(`${desc(rg)}: 고른 radio ${on}개`);
  }
  // 상태 표시: 켜진 아이콘 버튼은 모양이 바뀌고, 고른 칸은 잉크로 채운다
  for (const ic of body.querySelectorAll('.isg-btn--icon[aria-pressed="true"] .isg-icon'))
    if (cs(ic).fill === 'none') R.state.push(`${desc(ic.closest('button'))}: 켜짐인데 아이콘 모양이 꺼짐과 같음`);
  // 잉크색은 그 칸이 놓인 테마의 값으로 푼다(안쪽 요소에 단 테마가 바깥과 다를 수 있다)
  const inkAt = (el) => {
    const probe = doc.createElement('i');
    probe.style.cssText = 'position:absolute;width:0;height:0;background:var(--ink)';
    el.parentElement.appendChild(probe);
    const c = cs(probe).backgroundColor;
    probe.remove();
    return c;
  };
  for (const el of body.querySelectorAll('.isg-chip[aria-pressed="true"],.isg-chip[aria-checked="true"],.isg-seg__opt[aria-checked="true"],.isg-roles__cell[aria-pressed="true"],.isg-roles__cell[aria-checked="true"]'))
    if (visible(el) && cs(el).backgroundColor !== inkAt(el)) R.state.push(`${desc(el)}: 고른 상태인데 잉크 채움 아님`);
  // 그림 로드 실패가 화면에 남는지
  for (const img of body.querySelectorAll('img'))
    if (visible(img) && img.complete && img.naturalWidth === 0 && img.naturalHeight === 0) R.img.push(`${desc(img)}: 그림 로드 실패가 보임 (${(img.getAttribute('src') || '').slice(0, 40)})`);
  // 그림이 든 얼굴 칸에서 밑에 깐 첫 글자가 보이는지: 초상은 바탕이 투명하고 칸을 다 덮지 않아 글자·울트라 원판이 옆으로 비친다
  for (const ini of body.querySelectorAll('.isg-avatar > .isg-avatar__initial')) {
    const img = ini.parentElement.querySelector(':scope > .isg-avatar__img');
    if (img && img.complete && img.naturalWidth > 0 && cs(ini).visibility !== 'hidden' && cs(ini).display !== 'none') R.img.push(`${desc(ini.parentElement)}: 그림 밑의 첫 글자가 가려지지 않음`);
  }
  // 팬 키트 그림(목록 머리 띠 · 홈)은 자르지도 눌러 그리지도 않는다(팬 콘텐츠 정책): 비율이 원본과 같고, 넘침을 숨기는 조상 밖으로 나가지 않는다
  for (const img of body.querySelectorAll('.isg-pagehead__art img, .isg-home__art')) {
    if (!visible(img) || !img.naturalWidth) continue;
    const r = img.getBoundingClientRect(), want = img.naturalWidth / img.naturalHeight;
    if (Math.abs(r.width / r.height / want - 1) > 0.02) R.img.push(`${desc(img)}: 그림 비율 ${(r.width / r.height).toFixed(3)} ≠ 원본 ${want.toFixed(3)}`);
    const cut = clippers(img).find((n) => { const b = n.getBoundingClientRect(); return r.left < b.left - 0.5 || r.right > b.right + 0.5 || r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5; });
    if (cut) R.img.push(`${desc(img)}: 그림이 ${desc(cut)} 에 잘림`);
  }
  // 옆으로 밀리는 필터 줄 안의 입력 칸은 좁은 화면에서 줄 끝과 함께 화면 밖으로 밀린다(360·390 에서 이름 칸이 x=391 에서 시작했다). 이름 거르기 칸은 줄 밖 isg-filters 에 둔다
  for (const inp of body.querySelectorAll('.isg-filterbar input')) R.shape.push(`${desc(inp)}: 필터 줄 안의 입력 칸`);
  // 움직임
  for (const u of body.querySelectorAll('.isg-ultra')) {
    const want = cs(u).getPropertyValue(meta.reduced ? '--ultra-still' : '--ultra-wave').trim();
    if (!want.startsWith('url(') || cs(u).backgroundImage.replace(/["']/g, '') !== want.replace(/["']/g, '')) R.motion.push(`${desc(u)}: 울트라 물결이 ${meta.reduced ? '멈춘' : '흐르는'} 그림이 아님`);
    if (u.childElementCount) R.motion.push(`${desc(u)}: 울트라 안에 칸 요소가 있음(그림 한 장으로 그린다)`);
    if (!u.closest('.isg-rarity__swatch') && cs(u).backgroundSize !== 'auto 100%') R.motion.push(`${desc(u)}: 울트라 격자가 높이에 9칸이 아님 (${cs(u).backgroundSize})`);
  }
  return R;
});

function hostPage(frames) {
  const data = JSON.stringify(frames).replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  return `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0">
<pre id="result"></pre>
<script>
const FRAMES = ${data};
const audit = ${AUDIT};
const out = [];
let loaded = 0;
FRAMES.forEach((f, i) => {
  const ifr = document.createElement('iframe');
  ifr.width = f.width; ifr.height = 1600; ifr.style.display = 'block'; ifr.style.border = '0';
  ifr.onload = () => { loaded++; if (loaded === FRAMES.length) go(); };
  document.body.appendChild(ifr);
  ifr.srcdoc = f.html;
});
async function go() {
  const frames = Array.from(document.querySelectorAll('iframe'));
  await Promise.all(frames.map((fr) => fr.contentDocument.fonts.ready));
  await new Promise((r) => setTimeout(r, 400));
  frames.forEach((fr, i) => {
    const f = FRAMES[i];
    let res;
    try { res = audit(fr.contentWindow, fr.contentDocument, Object.assign({ desktop: ${DESKTOP} }, f)); } catch (e) { res = { crash: String(e && e.stack || e) }; }
    out.push(Object.assign({ theme: f.theme, width: f.width, pass: f.pass }, res));
  });
  document.getElementById('result').textContent = btoa(unescape(encodeURIComponent(JSON.stringify(out))));
}
</script></body></html>`;
}

function chrome(argv) {
  return cp.spawnSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', '--virtual-time-budget=9000', ...argv], {
    encoding: 'utf8',
    maxBuffer: 256 << 20,
  });
}

const widthsFor = (comp) => (comp === 'Cover' ? [960] : WIDTHS); // cover.md: 960 폭 한 배치, 페이지가 줄여 보인다

function renderCheck(comp, src) {
  const hasShape = /data-shape="/.test(src);
  const frames = [];
  for (const theme of THEMES)
    for (const width of widthsFor(comp)) {
      frames.push({ theme, width, pass: 'normal', assertShape: !hasShape, reduced: false, html: frameDoc(comp, src, theme, false) });
      if (hasShape) frames.push({ theme, width, pass: 'natural', assertShape: true, reduced: false, html: frameDoc(comp, src, theme, true) });
    }
  const results = [];
  const runs = [{ flags: [], frames }];
  if (/isg-ultra/.test(src))
    runs.push({ flags: ['--force-prefers-reduced-motion'], frames: THEMES.map((theme) => ({ theme, width: 1024, pass: 'reduced', assertShape: false, reduced: true, html: frameDoc(comp, src, theme, false) })) });
  runs.forEach((run, i) => {
    const host = path.join(OUT, 'host', `${comp.replace('/', '-')}.${i}.html`);
    fs.mkdirSync(path.dirname(host), { recursive: true });
    fs.writeFileSync(host, hostPage(run.frames));
    const prof = path.join(OUT, 'prof', `${comp.replace('/', '-')}-${i}`);
    const r = chrome([...run.flags, `--user-data-dir=${prof}`, '--window-size=1600,1200', '--dump-dom', 'file://' + host]);
    const m = /<pre id="result">([^<]*)<\/pre>/.exec(r.stdout || '');
    if (!m || !m[1]) results.push({ pass: run.flags.length ? 'reduced' : 'normal', crash: '결과 없음 (렌더 시간 초과?)' });
    else results.push(...JSON.parse(Buffer.from(m[1], 'base64').toString('utf8')));
  });
  return results;
}

function shots(comp, src, heights) {
  const dir = path.join(OUT, 'shots');
  fs.mkdirSync(dir, { recursive: true });
  const name = comp.replace(/\//g, '-'); // tests/BrokenImage → tests-BrokenImage (out 아래에 하위 폴더를 만들지 않는다)
  for (const theme of THEMES)
    for (const width of widthsFor(comp)) {
      const h = Math.min(Math.max(heights[`${theme}.${width}`] || 600, 200), 3000);
      const page = path.join(OUT, 'host', `${name}.shot.${theme}.${width}.html`);
      const html = frameDoc(comp, src, theme, false);
      fs.writeFileSync(
        page,
        `<!doctype html><html><body style="margin:0;background:#808080"><iframe id="f" width="${width}" height="${h}" style="border:0;display:block"></iframe><script>document.getElementById('f').srcdoc=${JSON.stringify(html).replace(/<\/script/gi, '<\\/script')};</script></body></html>`
      );
      // 캡처는 움직임을 끈 채 찍는다: 펼침·자리 바꿈이 중간 프레임으로 찍히지 않게
      chrome(['--force-prefers-reduced-motion', `--user-data-dir=${path.join(OUT, 'prof', name + '-shot')}`, `--window-size=${Math.max(width, 500)},${h}`, `--screenshot=${path.join(dir, `${name}.${theme}.${width}.png`)}`, 'file://' + page]);
    }
}

let failed = 0;
{
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  // var() 가 든 선언은 모르는 함수가 있어도 버려지지 않고 값이 비어 앞줄로 돌아가지 않는다. round() 는 @supports 안에서만 쓴다
  {
    let css = bundleCss.replace(/\/\*[\s\S]*?\*\//g, '');
    for (let i = css.indexOf('@supports'); i !== -1; i = css.indexOf('@supports')) {
      let j = css.indexOf('{', i), depth = 1;
      for (j += 1; j < css.length && depth; j++) depth += css[j] === '{' ? 1 : css[j] === '}' ? -1 : 0;
      css = css.slice(0, i) + css.slice(j);
    }
    const n = (css.match(/\bround\(/g) || []).length;
    if (n) { failed++; console.log(`FAIL global: @supports 밖의 round() ${n}곳 (모르는 브라우저에서 앞줄 값으로 돌아가지 않음) — bundle.css`); }
  }
  const hits = walk(PROJECT).filter((f) => /\.(md|json|html|css)$/.test(f) && fs.readFileSync(f, 'utf8').includes('표본'));
  if (hits.length) { failed++; console.log(`FAIL global: '표본' 문구 (와이어프레임: 표본 부족은 백엔드가 빼고 화면에 쓰지 않음) — ${hits.map((f) => path.relative(PROJECT, f)).join(', ')}`); }
}
for (const comp of targets) {
  const st = staticCheck(comp);
  const problems = st.errs.slice();
  const detail = [];
  let results = [];
  if (st.src) {
    results = renderCheck(comp, st.src);
    const heights = {};
    for (const r of results) {
      const tag = `[${r.pass} ${r.theme || ''} ${r.width || ''}]`;
      if (r.crash) { problems.push(`렌더 실패 ${tag}`); detail.push(`${tag} ${r.crash}`); continue; }
      if (r.pass === 'normal') heights[`${r.theme}.${r.width}`] = r.height;
      const cats = [['overflow', '넘침'], ['errs', '스크립트 오류'], ['contrast', '대비'], ['focus', '포커스'], ['touch', '터치 크기'], ['shape', '모양'], ['motion', '움직임'], ['clip', '잘림'], ['num', '숫자 잘림'], ['align', '줄 맞춤'], ['type', '글자 크기'], ['hero', '색 면 머리'], ['aria', 'ARIA'], ['state', '상태 표시'], ['img', '그림']];
      for (const [k, label] of cats) if (r[k] && r[k].length) { problems.push(`${label} ${tag}`); r[k].slice(0, 6).forEach((x) => detail.push(`${tag} ${label}: ${x}`)); }
      if (r.blank) problems.push(`빈 화면 ${tag}`);
    }
    const warns = new Set();
    results.forEach((r) => (r.focusWarn || []).forEach((w) => warns.add(w)));
    const unchecked = new Set();
    results.forEach((r) => (r.unchecked || []).forEach((w) => unchecked.add(w)));
    if (warns.size) detail.push(`경고(포커스 못 잼) ${warns.size}: ${[...warns].slice(0, 3).join(' | ')}`);
    if (unchecked.size) detail.push(`unchecked ${unchecked.size}: ${[...unchecked].slice(0, 3).join(' | ')}`);
    if (SHOTS) shots(comp, st.src, heights);
    fs.writeFileSync(path.join(OUT, `check-${comp.replace('/', '-')}.json`), JSON.stringify({ problems, results: results.map(({ html, ...r }) => r) }, null, 1));
  }
  const uniq = [...new Set(problems)];
  if (uniq.length) {
    failed++;
    console.log(`FAIL ${comp}: ${uniq.slice(0, 6).join(', ')}${uniq.length > 6 ? ` 외 ${uniq.length - 6}` : ''}`);
  } else console.log(`OK ${comp}`);
  [...new Set(detail)].slice(0, 14).forEach((d) => console.log('    ' + d));
}
console.log(`${targets.length - failed}/${targets.length} ok`);
process.exit(failed ? 1 : 0);
