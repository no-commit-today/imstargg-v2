// 시안 보드(project/*.dc.html)를 움직이지 않는 HTML 로 푼다. 캔버스의 실행 코드 없이 브라우저로 열어 재거나 찍을 때 쓴다.
// usage: node design-mockups/tools/boards.mjs --port <n>
//   http://127.0.0.1:<n>/AppMeta.dc.html?open=role 처럼 연다. 물음표 뒤는 보드의 조절이다.
// 푸는 문법: <sc-if value> · <sc-for list as> · <dc-import name …> · {{이름}}. 값은 보드의 renderVals() 가 낸다.
import { createReadStream, readFileSync, readdirSync, statSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TOOLS = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.join(TOOLS, '../project');
const FRONT_ASSETS = path.join(TOOLS, '../../imstargg-frontend/web/public/assets');

const escape = (value) => String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const LITERALS = { true: true, false: false };
const lookup = (scope, name) => name.trim().split('.').reduce((value, key) => value?.[key], { ...LITERALS, ...scope });
const WHOLE = /^\{\{([^}]*)\}\}$/;

/** `<name …>` 부터 짝이 맞는 `</name>` 까지. 같은 이름이 안에 또 있을 수 있다. */
function block(html, name, start) {
  const tag = new RegExp(`<(/?)${name}\\b[^>]*>`, 'g');
  tag.lastIndex = start;
  const open = tag.exec(html);
  for (let depth = 1, m; (m = tag.exec(html)); ) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return { attrs: open[0], inner: html.slice(open.index + open[0].length, m.index), end: tag.lastIndex };
  }
  throw new Error(`닫히지 않은 <${name}>`);
}

/** 태그 하나의 속성. 값이 `{{이름}}` 하나면 그 값 그대로(참 · 거짓 · 배열), 아니면 글자다. */
function attributes(tag, scope) {
  const out = {};
  for (const [, name, raw] of tag.matchAll(/\s([a-z-]+)="([^"]*)"/g)) {
    const whole = WHOLE.exec(raw);
    out[name] = whole ? lookup(scope, whole[1]) : raw;
  }
  return out;
}

/** 남은 `{{이름}}` 을 값으로 바꾼다. 거짓이나 없는 값의 속성은 통째로 뺀다(hidden 등). aria-* 는 거짓도 남긴다. */
function fill(html, scope) {
  const text = (raw) => raw.replace(/\{\{([^}]*)\}\}/g, (_, name) => escape(lookup(scope, name) ?? ''));
  return text(
    html.replace(/\s([a-zA-Z-]+)="([^"]*\{\{[^"]*)"/g, (_, name, raw) => {
      const whole = WHOLE.exec(raw);
      if (!whole) return ` ${name}="${text(raw)}"`;
      const value = lookup(scope, whole[1]);
      const aria = name.startsWith('aria-');
      if (value == null || typeof value === 'function' || (value === false && !aria)) return '';
      return ` ${name}="${value === true && !aria ? '' : escape(value)}"`;
    }),
  );
}

/** 표 안의 sc-for 를 브라우저의 HTML 해석기에 맡기면 표 밖으로 밀려나므로 글 단계에서 푼다. */
function expand(html, scope) {
  const next = /<(sc-if|sc-for|dc-import)\b/.exec(html);
  if (!next) return fill(html, scope);
  const { attrs, inner, end } = block(html, next[1], next.index);
  const given = attributes(attrs, scope);
  let body = '';
  if (next[1] === 'sc-if') body = given.value ? expand(inner, scope) : '';
  else if (next[1] === 'sc-for') body = given.list.map((item) => expand(inner, { ...scope, [given.as]: item })).join('');
  else {
    const part = readBoard(given.name, given);
    body = part.styles + part.body;
  }
  return fill(html.slice(0, next.index), scope) + body + expand(html.slice(end), scope);
}

function readBoard(name, props) {
  const source = readFileSync(path.join(PROJECT, `${name}.dc.html`), 'utf8');
  const template = /<x-dc>([\s\S]*)<\/x-dc>/.exec(source)[1];
  const code = /<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/.exec(source)[1];
  const Component = new Function('DCLogic', `${code}\nreturn Component`)(
    class {
      constructor(given) {
        this.props = given;
      }
    },
  );
  const HELMET = /<helmet>([\s\S]*?)<\/helmet>/;
  const markup = template.replace(HELMET, '').replace(/<!--[\s\S]*?-->/g, '');
  return {
    head: /<head>([\s\S]*?)<\/head>/.exec(source)[1],
    styles: HELMET.exec(template)?.[1] ?? '',
    body: expand(markup, new Component(props).renderVals()),
  };
}

/** 보드 하나를 다 푼 HTML 문서로 낸다. props 는 보드의 조절이다. */
export function renderBoard(name, props = {}) {
  const { head, styles, body } = readBoard(name, props);
  // 보드에는 viewport 가 없어 휴대폰 흉내에서 폭이 980 이 된다
  const viewport = '<meta name="viewport" content="width=device-width, initial-scale=1">';
  return `<!doctype html>\n<html lang="ko">\n<head>${viewport}${head.replace(/<script\b[^>]*><\/script>/g, '')}${styles}</head>\n<body>${body}</body>\n</html>\n`;
}

const filesIn = (dir) =>
  readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));
const stem = (file) => path.basename(file, path.extname(file));

/** asset_map.json 의 묶음 가운데 폴더 이름이 묶음과 다른 것. 이름만으로 찾으면 초상 자리에 핀이 온다. */
const DIRS = { pin: 'brawler/pin', portrait: 'brawler/portrait', map: 'event/map', mode: 'event/mode' };
/** asset_map.json 에 없는 태그 안내 그림. */
const TAG_GUIDE = {
  '5e47be151a83f812712ce364ccafa0a0': 'player-1',
  '631f8ea0643f38f8f8307270cf13b403': 'player-2',
  cfc49c046ed9674ad096c2a9b7ae6f5c: 'club-1',
  '148a3d85e8aad7542bca9c485888304b': 'club-2',
  afb591dfb8dc907f71711048330c58ad: 'club-3',
};

/** 캔버스의 그림 번호 → 저장소의 파일. */
function assetFiles() {
  const files = {};
  const put = (url, file) => {
    if (file) files[url.replace('/_blob/', '')] = file;
  };
  const { logo, ...groups } = JSON.parse(readFileSync(path.join(TOOLS, 'asset_map.json'), 'utf8'));
  put(logo.full, path.join(FRONT_ASSETS, 'logo.svg'));
  put(logo.icon, path.join(FRONT_ASSETS, 'icon-small.svg'));
  for (const [id, name] of Object.entries(TAG_GUIDE)) put(id, path.join(PROJECT, `img/tag-guide/tag-guide-${name}.webp`));

  const front = filesIn(FRONT_ASSETS); // 웹이 쓰는 그림은 시안 폴더에 사본을 두지 않은 것이 있다
  for (const [group, names] of Object.entries(groups)) {
    const dir = path.join(PROJECT, 'img', DIRS[group] ?? group);
    if (!statSync(dir, { throwIfNoEntry: false })) continue; // 지난 비교 보드(trial · art)의 그림은 저장소에 없다
    const all = [...filesIn(dir), ...front];
    for (const [name, url] of Object.entries(names)) {
      // 파일 이름에는 종류가 앞에 붙은 것이 있다(gadget-23000245, icon_class_tank). 버피 상태 그림은 같은 번호의 다른 그림이다
      const prefixed = (file) => new RegExp(`[-_]${name}$`).test(stem(file)) && !stem(file).startsWith('buffystate-');
      put(url, all.find((file) => stem(file) === name) ?? all.find(prefixed));
    }
  }
  return files;
}

const TYPES = { '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

/** 보드와 그 그림 · CSS 를 낸다. */
export function serveBoards(port) {
  const assets = assetFiles();
  const server = http.createServer((req, res) => {
    const { pathname, searchParams } = new URL(req.url, 'http://127.0.0.1');
    const name = /^\/(\w+)\.dc\.html$/.exec(pathname)?.[1];
    if (name) {
      try {
        const html = renderBoard(name, Object.fromEntries([...searchParams].map(([key, value]) => [key, LITERALS[value] ?? value])));
        return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      } catch (error) {
        return res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end(`${name}: ${error.message}`);
      }
    }
    const file = pathname.startsWith('/_blob/') ? assets[pathname.slice(7)] : path.join(PROJECT, pathname);
    if (!file || !statSync(file, { throwIfNoEntry: false })?.isFile()) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[process.argv.indexOf('--port') + 1]);
  if (!port) {
    console.error('usage: node design-mockups/tools/boards.mjs --port <n>');
    process.exit(2);
  }
  await serveBoards(port);
  console.log(`[boards] http://127.0.0.1:${port}/AppHome.dc.html`);
}
