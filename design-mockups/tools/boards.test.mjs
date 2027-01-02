import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { renderBoard, serveBoards } from './boards.mjs';

const project = path.join(path.dirname(fileURLToPath(import.meta.url)), '../project');
const names = readdirSync(project)
  .filter((file) => file.endsWith('.dc.html'))
  .map((file) => file.replace('.dc.html', ''));

let server;
let base;
before(async () => {
  server = await serveBoards(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test('모든 보드를 남김없이 푼다', () => {
  for (const name of names) assert.doesNotMatch(renderBoard(name), /\{\{|<\/?(sc-if|sc-for|dc-import|x-dc|helmet)\b/, name);
});

test('조절을 바꾸면 그 모습이 된다', async () => {
  const menu = /<ul class="isg-menu isg-float" role="listbox" aria-label="역할"( hidden="")?>/;
  assert.equal(menu.exec(renderBoard('AppMeta'))[1], ' hidden=""');
  assert.equal(menu.exec(renderBoard('AppMeta', { open: 'role' }))[1], undefined);
  const served = await (await fetch(`${base}/AppMeta.dc.html?open=role`)).text();
  assert.equal(served, renderBoard('AppMeta', { open: 'role' }));
});

test('앱 보드가 부르는 그림과 CSS 가 모두 저장소에 있다', async () => {
  const urls = new Set();
  for (const name of names.filter((n) => n.startsWith('App'))) {
    for (const [, url] of renderBoard(name).matchAll(/<(?:img|link)\b[^>]*?\s(?:src|href)="([^"]+)"/g)) urls.add(url);
  }
  assert.ok(urls.size > 100);
  for (const url of urls) assert.equal((await fetch(new URL(url, base))).status, 200, url);
});

test('초상 자리에는 초상을, 핀 자리에는 핀을 낸다', async () => {
  const map = JSON.parse(readFileSync(new URL('./asset_map.json', import.meta.url), 'utf8'));
  for (const group of ['portrait', 'pin']) {
    const served = Buffer.from(await (await fetch(base + map[group]['16000001'])).arrayBuffer());
    assert.ok(served.equals(readFileSync(path.join(project, `img/brawler/${group}/16000001.webp`))), group);
  }
});

test('없는 것은 404, 풀지 못한 보드는 까닭과 함께 500', async () => {
  assert.equal((await fetch(`${base}/none.css`)).status, 404);
  const board = await fetch(`${base}/None.dc.html`);
  assert.equal(board.status, 500);
  assert.match(await board.text(), /^None: /);
});
