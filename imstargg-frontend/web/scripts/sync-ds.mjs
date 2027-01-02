// 디자인 시스템(리포 뿌리 design-system/)을 프런트로 들여온다.
//   node scripts/sync-ds.mjs          생성물을 쓴다
//   node scripts/sync-ds.mjs --check  쓰지 않고 디스크의 생성물과 바이트 비교, 다르면 종료 코드 1
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FRONT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = path.resolve(FRONT, "../..");
const DS = path.join(REPO, "design-system");
const check = process.argv.includes("--check");

const sha = (buf) => createHash("sha256").update(buf).digest("hex");
const header = (source, buf) => `/* source: ${source} sha256:${sha(buf)} */\n`;

// 1) 토큰 컴파일 (표준 라이브러리만 쓰는 파이썬)
const py = spawnSync("python3", ["-I", "design-system/tools/tokens.py", "check"], {
  cwd: REPO,
  encoding: "utf8",
});
if (py.status !== 0) {
  process.stderr.write(py.stdout + py.stderr);
  process.exit(py.status ?? 1);
}

const tokensSrc = fs.readFileSync(path.join(DS, "out/tokens.css"));
const bundleSrc = fs.readFileSync(path.join(DS, "project/components/bundle.css"));

// 2) tokens.css: 글꼴 변수의 첫 글꼴 이름만 next/font 변수로 바꾼다
const FONT_FIRST = {
  "--font-sans": ['"Pretendard Variable"', "var(--font-pretendard)"],
  "--font-game": ['"KoBrawl Gothic"', "var(--font-kobrawl)"],
};
let tokensBody = tokensSrc.toString("utf8");
for (const [name, [from, to]] of Object.entries(FONT_FIRST)) {
  const re = new RegExp(`(${name}:\\s*)${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
  if (!re.test(tokensBody)) throw new Error(`${name} 의 첫 글꼴 ${from} 을 찾지 못했다`);
  tokensBody = tokensBody.replace(re, `$1${to}`);
}
// @font-face 는 next/font 가 대신 선언한다(이름이 바뀌고 woff2 경로가 프런트와 다르다).
tokensBody = tokensBody.replace(/^@font-face\s*\{[^}]*\}\n/gm, "");
if (/@font-face|url\(/.test(tokensBody)) throw new Error("tokens.css 에 @font-face · url() 이 남았다");
const tokensOut = header("design-system/out/tokens.css", tokensSrc) + tokensBody;

// 3) theme.css: tokens.css 의 변수 이름만 Tailwind 별칭으로 잇는다
const lightBlock = /:root,\s*\[data-theme="light"\]\s*\{([^}]*)\}/.exec(tokensBody);
if (!lightBlock) throw new Error("light 토큰 블록을 찾지 못했다");
const declNames = (block) => [...block.matchAll(/^\s*(--[\w-]+)\s*:/gm)].map((m) => m[1]);
const colorNames = declNames(lightBlock[1]).filter((n) => !n.startsWith("--shadow-"));
const shadowNames = declNames(lightBlock[1]).filter((n) => n.startsWith("--shadow-"));
const radiusNames = [...new Set([...tokensBody.matchAll(/^\s*(--radius-[\w-]+)\s*:/gm)].map((m) => m[1]))];
const lines = [
  ...colorNames.map((n) => `  --color-${n.slice(2)}: var(${n});`),
  ...radiusNames.map((n) => `  ${n}: var(${n});`),
  ...shadowNames.map((n) => `  ${n}: var(${n});`),
  "  --font-sans: var(--font-sans);",
  "  --font-game: var(--font-game);",
  "  --spacing: 1px;",
];
const themeBody = `@theme inline {\n${lines.join("\n")}\n}\n`;
const themeOut = header("src/ds/styles/tokens.css", Buffer.from(tokensOut)) + themeBody;

// 4) bundle.css 는 그대로 (머리 주석만)
const bundleOut = header("design-system/project/components/bundle.css", bundleSrc) + bundleSrc.toString("utf8");

// 5) 쓸 파일 목록: [경로, 내용]
const files = [
  ["src/ds/styles/tokens.css", Buffer.from(tokensOut)],
  ["src/ds/styles/theme.css", Buffer.from(themeOut)],
  ["src/ds/styles/bundle.css", Buffer.from(bundleOut)],
];
for (const f of fs.readdirSync(path.join(DS, "project/fonts")).filter((f) => f.endsWith(".woff2"))) {
  files.push([`app/fonts/${f}`, fs.readFileSync(path.join(DS, "project/fonts", f))]);
}
for (const f of fs.readdirSync(path.join(DS, "project/assets/Game")).filter((f) => f !== "README.md")) {
  files.push([`public/assets/${f}`, fs.readFileSync(path.join(DS, "project/assets/Game", f))]);
}

if (check) {
  const stale = files.filter(([p, buf]) => {
    const abs = path.join(FRONT, p);
    return !fs.existsSync(abs) || !fs.readFileSync(abs).equals(buf);
  });
  if (stale.length > 0) {
    console.error(`원본과 다르다 (pnpm ds:sync 로 다시 만든다):\n${stale.map(([p]) => `  ${p}`).join("\n")}`);
    process.exit(1);
  }
  console.log(`ds-sync ok: ${files.length} files`);
} else {
  for (const [p, buf] of files) {
    const abs = path.join(FRONT, p);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, buf);
  }
  console.log(`ds-sync wrote ${files.length} files`);
}
