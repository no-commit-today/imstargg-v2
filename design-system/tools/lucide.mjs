// lucide-react 1.11.0 아이콘 → design-system/icons/<name>.svg
// usage: node design-system/tools/lucide.mjs <name> [<name> ...]
// 원본: imstargg-frontend/web/node_modules/lucide-react (ISC). 다른 곳에 설치돼 있으면 LUCIDE_ICONS 로 icons 폴더를 준다
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, '..', 'icons');
const SRC =
  process.env.LUCIDE_ICONS ||
  path.join(here, '..', '..', 'imstargg-frontend', 'web', 'node_modules', 'lucide-react', 'dist', 'esm', 'icons');

const names = process.argv.slice(2);
if (!names.length) {
  console.error('usage: node lucide.mjs <name> ...');
  process.exit(2);
}
fs.mkdirSync(OUT, { recursive: true });
let failed = 0;
for (const name of names) {
  const file = path.join(SRC, `${name}.mjs`);
  if (!fs.existsSync(file)) {
    console.error(`FAIL: 아이콘 없음 ${name}`);
    failed++;
    continue;
  }
  const { __iconNode } = await import(file);
  const body = __iconNode
    .map(([tag, attrs]) => {
      const a = Object.entries(attrs)
        .filter(([k]) => k !== 'key')
        .map(([k, v]) => `${k}="${v}"`)
        .join(' ');
      return `<${tag} ${a}/>`;
    })
    .join('');
  const svg =
    `<svg class="isg-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" ` +
    `stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  fs.writeFileSync(path.join(OUT, `${name}.svg`), svg + '\n');
}
console.log(`icons: ${names.length - failed}/${names.length}`);
process.exit(failed ? 1 : 0);
