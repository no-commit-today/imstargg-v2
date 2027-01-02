// 앱에 든 남의 라이브러리 · 글꼴 · 그림의 저작권 줄과 라이선스 글을 모아 src/screens/about/licenses.json 을 만든다.
//   pnpm licenses:sync          목록을 쓴다
//   pnpm licenses:sync --check  쓰지 않고 견주어, 다르면 종료 코드 1
// npm 꾸러미는 마지막 `pnpm bundle` 이 남긴 안드로이드 번들의 소스맵에서 읽는다.
// 네이티브 라이브러리 · 글꼴 · 그림 · 꾸러미가 품은 코드는 licenses.extra.json 에 원문에서 옮겨 적는다(`from` 이 옮겨 온 자리다).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(APP, "src/screens/about/licenses.json");
const MAPS = "dist/_expo/static/js/android/*.map";

/** 배포할 때 저작권 줄과 글을 함께 실으면 되는 것만 둔다. */
const ALLOWED = ["MIT", "ISC"];

/** 라이선스 글을 함께 싣지 않은 꾸러미가 나온 저장소의 다른 꾸러미. 거기에 같은 글이 있다. */
const sameRepo = (name) => (name === "expo-router" ? "expo" : name.startsWith("@react-native/") ? "react-native" : name);

/** 까닭을 적고 멈춘다. */
function stop(reason) {
  console.error(`[licenses] ${reason}`);
  process.exit(1);
}

const read = (file) => fs.readFileSync(path.resolve(APP, file), "utf8");

/** 저작권 줄과, 그 뒤의 글. 둘을 가르지 못하면 null. */
function split(text) {
  const notice = text.search(/^.*copyright/im);
  const body = text.search(/^(Permission (is hereby granted|to use)|Redistribution and use|This Font Software is licensed)/m);
  return notice < 0 || body < notice ? null : { notice: text.slice(notice, body).trim().replace(/\s*\n\s*/g, "\n"), body: text.slice(body) };
}

/** 원문의 줄바꿈은 80자에 맞춘 것이라 좁은 화면에서 줄마다 한 번 더 꺾인다. 제목 · 문단 · 항목의 앞만 남기고 잇는다. */
const reflow = (text) =>
  text
    .replace(/^\s*[-=]{4,}\s*$/gm, "")
    .replace(/(\n\n[A-Z &]{4,40})\n(?=\S)/g, "$1\n\n")
    .trim()
    .split(/\n\s*\n|\n(?=\s*(?:[*-]|\d+\.|\(\w\))\s)/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .join("\n\n");

// ── 모으기 ─────────────────────────────────────────────────

const groups = new Map();
function add({ license, names, notice, text }) {
  const group = groups.get(text) ?? { license, notices: new Map(), text };
  group.notices.set(notice, [...(group.notices.get(notice) ?? []), ...names]);
  groups.set(text, group);
}

const extra = JSON.parse(read("scripts/licenses.extra.json"));
const written = new Set(extra.flatMap(({ names }) => names));

const maps = fs.globSync(MAPS, { cwd: APP });
if (maps.length !== 1) stop(`안드로이드 번들의 소스맵이 ${maps.length}개다. pnpm bundle 로 다시 만든 뒤 pnpm licenses:sync`);
const folders = new Map();
for (const source of JSON.parse(read(maps[0])).sources) {
  const [, folder] = /^\/?(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(source) ?? [];
  if (folder && !folders.has(folder)) folders.set(folder, JSON.parse(read(`${folder}/package.json`)));
}
if (!folders.size) stop("소스맵에 npm 꾸러미가 없다. 이 스크립트가 경로를 읽는 법을 고친다");
const packages = new Map([...folders].map(([folder, { name, license }]) => [name, { folder, license }]));

for (const name of [...packages.keys()].filter((one) => !written.has(one)).sort()) {
  const { license } = packages.get(name);
  if (!ALLOWED.includes(license)) {
    stop(`처음 보는 라이선스다: ${name} (${license}). 앱에 넣어도 되면 scripts/licenses.mjs 의 ALLOWED 에 더하고 pnpm licenses:sync`);
  }
  const folder = packages.get(sameRepo(name))?.folder ?? packages.get(name).folder;
  const file = fs.readdirSync(path.resolve(APP, folder)).find((one) => /^licen[sc]e(\.(md|txt))?$/i.test(one));
  const parts = file && split(read(`${folder}/${file}`));
  if (!parts) stop(`라이선스 글을 찾지 못했다: ${name}. 저장소의 원문에서 scripts/licenses.extra.json 에 옮겨 적고 pnpm licenses:sync`);
  add({ license, names: [name], notice: parts.notice, text: reflow(parts.body) });
}
for (const { license, names, notice, file } of extra) {
  const parts = notice ? { notice, body: read(file) } : split(read(file));
  if (!parts) stop(`저작권 줄을 찾지 못했다: ${file}. scripts/licenses.extra.json 에 notice 로 적는다`);
  add({ license, names, notice: parts.notice, text: reflow(parts.body) });
}

// ── 쓰기 ───────────────────────────────────────────────────

const list = [...groups.values()].map(({ license, notices, text }) => ({
  license,
  libraries: [...notices].map(([notice, names]) => ({ names, notice })),
  text,
}));
const out = `${JSON.stringify(list, null, 2)}\n`;

if (process.argv.includes("--check")) {
  const listed = fs.existsSync(OUT) ? new Set(JSON.parse(fs.readFileSync(OUT, "utf8")).flatMap(({ libraries }) => libraries.flatMap(({ names }) => names))) : new Set();
  const now = new Set([...packages.keys(), ...written]);
  const changes = [...[...now].filter((name) => !listed.has(name)).map((name) => `+ ${name}`), ...[...listed].filter((name) => !now.has(name)).map((name) => `- ${name}`)];
  if (!fs.existsSync(OUT) || fs.readFileSync(OUT, "utf8") !== out) {
    stop(`라이선스 목록이 번들과 다르다. pnpm bundle 뒤에 pnpm licenses:sync 로 다시 만든다${changes.map((change) => `\n  ${change}`).join("")}`);
  }
} else fs.writeFileSync(OUT, out);
console.log(`licenses ok: ${packages.size} packages, ${written.size} written by hand, ${list.length} texts`);
