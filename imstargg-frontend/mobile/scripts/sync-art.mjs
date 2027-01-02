// 웹의 게임 그림과 디자인 시스템의 선 아이콘을 앱으로 들여온다. 앱에 넣는 것만 아래 목록에 적는다.
//   pnpm art:sync          assets/game · src/ds/gameArt.ts · src/ds/icons.ts 를 쓴다
//   pnpm art:sync --check  쓰지 않고 견주어, 다르거나 남는 파일이 있으면 종료 코드 1
// 울트라 전설의 물결은 design-system/tools/ultra_wave.py 가 만든다. 여기서는 만든 뒤 원본이나 그림이 바뀌었는지만 본다.
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = path.join(APP, "..");
const WEB_SRC = path.join(REPO, "imstargg-frontend/src");
const WEB_ART = path.join(REPO, "imstargg-frontend/public/assets");
const MOCKUP_ART = path.join(REPO, "design-mockups/project/img");
const DS = path.join(REPO, "design-system");
const ART = "assets/game";

const RANKS = ["bronze", "silver", "gold", "diamond", "mythic", "legendary", "masters"];

/** 웹의 public/assets 에서 같은 이름으로 가져온다. */
const FROM_WEB = [
  // 공유 코드가 경로로 돌려주는 것: 로고 · 티어 구간 · 역할 · 트로피 배지 · 랭크
  "logo.svg",
  "icon-small.svg",
  "icon_trophy.webp",
  "ranked_mythic_1.png",
  "ranked_legendary_1.png",
  "ranked_masters_1.png",
  "icon_class_artillery.svg",
  "icon_class_assassin.svg",
  "icon_class_controller.svg",
  "icon_class_damage.svg",
  "icon_class_marksmen.svg",
  "icon_class_support.svg",
  "icon_class_tank.svg",
  "icon_trophy_brawler_wood.webp",
  "icon_trophy_brawler_bronze.webp",
  "icon_trophy_brawler_silver.webp",
  "icon_trophy_brawler_gold.webp",
  "icon_trophy_brawler_prestige_1.webp",
  "icon_trophy_brawler_prestige_2.webp",
  "icon_trophy_brawler_prestige_3.webp",
  ...RANKS.flatMap((rank) => [1, 2, 3].map((step) => `ranked/${rank}_${step}.png`)),
  "ranked/pro.png",
  // 앱의 부품이 부르는 것: 클럽 배지가 없을 때, 상태마다의 핀
  "icon_club_league_masters.webp",
  "8bit_sad_pin.png",
  "crow_phew_pin.png",
  "edgar_sad_pin.png",
  "leon_phew_pin.png",
  "mortis_facepalm_pin.png",
  "otis_pin.png",
  "poco_sad_pin.png",
  "sandy_pin.png",
  "shelly_phew_pin.png",
  "spike_facepalm_pin.png",
  // 앱의 화면이 부르는 것: 홈의 머리, 플레이어의 머리, 경쟁전 맵의 칩, 태그 찾는 법
  "shelly_default.webp",
  "spike_default.webp",
  "icon_leaderboards.png",
  "icon_ranked_front.png",
  "tag-guide-player-1.webp",
  "tag-guide-player-2.webp",
  "tag-guide-club-1.webp",
  "tag-guide-club-2.webp",
  "tag-guide-club-3.webp",
];

/** 웹에는 없고 앱 시안에만 있는 그림: [앱에서의 이름, 시안의 파일] */
const FROM_MOCKUPS = [
  ["gus_sad_pin.png", "fankit/gus_sad_pin.png"],
  ["pam_pin.webp", "brawler/pin/16000016.webp"],
  // 웹이 CSS 로 뒤집는 흰 그림을 뒤집어 둔 것. 그림자가 있어 한 색으로 칠하면 뭉개진다
  ["icon_info_attack_ink.png", "app/icon_info_attack_ink.png"],
  ["icon_info_super_ink.png", "app/icon_info_super_ink.png"],
];

/** 랭크 그림은 Brawlify 의 MIT 라 고지를 함께 둔다. */
const LICENSE = "ranked/LICENSE";

const ICONS = [
  "arrow-down-wide-narrow",
  "arrow-up-narrow-wide",
  "check",
  "chevron-down",
  "chevron-left",
  "chevron-right",
  "chevrons-up-down",
  "circle-alert",
  "circle-dashed",
  "circle-question-mark",
  "copy",
  "flame",
  "hourglass",
  "info",
  "loader-circle",
  "refresh-cw",
  "search",
  "shield",
  "star",
  "swords",
  "trophy",
  "user",
  "x",
];

/** 그림 경로를 돌려주는 공유 코드. src/ds/gameArt.test.ts 가 이 파일들의 함수를 부른다. */
const PATH_SOURCES = [
  "domains/brawler/labels.ts",
  "domains/enums/rankedRank.ts",
  "domains/player/ownedBuild.ts",
  "domains/statistics/ranges.ts",
  "lib/site.ts",
];

/** 까닭을 적고 멈춘다. */
function stop(reason) {
  console.error(reason);
  process.exit(1);
}

// ── 그림 ───────────────────────────────────────────────────

const pathSources = ["domains", "features", "lib"].flatMap((dir) =>
  fs
    .readdirSync(path.join(WEB_SRC, dir), { recursive: true })
    .map((file) => `${dir}/${file}`)
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
    .filter((file) => fs.readFileSync(path.join(WEB_SRC, file), "utf8").includes("/assets/")),
);
const moved = [...new Set([...pathSources, ...PATH_SOURCES])].filter((file) => pathSources.includes(file) !== PATH_SOURCES.includes(file));
if (moved.length) {
  stop(`그림 경로를 돌려주는 공유 코드가 늘거나 줄었다: ${moved.join(", ")}. 이 스크립트의 PATH_SOURCES 와 src/ds/gameArt.test.ts 를 함께 고친다`);
}

const art = [
  ...FROM_WEB.map((name) => [name, fs.readFileSync(path.join(WEB_ART, name))]),
  ...FROM_MOCKUPS.map(([name, source]) => [name, fs.readFileSync(path.join(MOCKUP_ART, source))]),
];

// 함수가 만드는 경로는 시험이 보고, 글자로 적힌 경로는 여기서 본다. 앱은 모르는 경로를 말없이 비워 둔다
const written = PATH_SOURCES.flatMap((file) =>
  [...fs.readFileSync(path.join(WEB_SRC, file), "utf8").matchAll(/["'`]\/assets\/([^"'`$]+\.\w+)["'`]/g)].map(([, name]) => ({ file, name })),
);
const unknown = written.filter(({ name }) => !art.some(([known]) => known === name));
if (unknown.length) {
  stop(`공유 코드가 부르는데 앱에 없는 그림이다: ${unknown.map(({ file, name }) => `${name}(${file})`).join(", ")}. FROM_WEB 에 더한다`);
}

/** 안드로이드 빌드가 그림에 붙이는 이름. 폴더의 `/` 가 `_` 로 바뀌고 확장자가 빠진다. */
const resourceName = (name) => name.replace(/\.\w+$/, "").toLowerCase().replaceAll("/", "_").replace(/[^a-z0-9_]/g, "");
const resources = new Map();
for (const [name, body] of art) {
  const [taken, other] = resources.get(resourceName(name)) ?? [name, body];
  if (!other.equals(body)) stop(`안드로이드에서 이름이 겹치는데 그림이 다르다. 한쪽이 다른 쪽을 덮는다: ${taken}, ${name}`);
  resources.set(resourceName(name), [name, body]);
}

// ── 아이콘 ─────────────────────────────────────────────────

/** 도형 하나를 path 의 d 로 바꾼다. 아이콘마다 path 가 하나면 표의 줄마다 그리는 네이티브 뷰가 준다. */
function toPath(tag, a) {
  // 이어 붙이면 앞 도형의 끝에서 재므로 원점으로 돌린다
  if (tag === "path") return a.d.startsWith("m") ? `M0 0${a.d}` : a.d;
  if (tag === "line") return `M${a.x1} ${a.y1}L${a.x2} ${a.y2}`;
  if (tag === "polyline") return `M${a.points}`;
  if (tag === "circle") return `M${a.cx - a.r} ${a.cy}a${a.r} ${a.r} 0 1 0 ${2 * a.r} 0a${a.r} ${a.r} 0 1 0 ${-2 * a.r} 0z`;
  if (tag === "rect") {
    const [x, y, r] = [Number(a.x), Number(a.y), Number(a.rx)];
    const [w, h] = [a.width - 2 * r, a.height - 2 * r];
    const corner = (dx, dy) => `a${r} ${r} 0 0 1 ${dx} ${dy}`;
    return `M${x + r} ${y}h${w}${corner(r, r)}v${h}${corner(-r, r)}h${-w}${corner(-r, -r)}v${-h}${corner(r, -r)}z`;
  }
  return stop(`아이콘에 다루지 않는 도형이 있다: ${tag}`);
}

function iconPath(name) {
  const svg = fs.readFileSync(path.join(DS, "icons", `${name}.svg`), "utf8");
  return [...svg.matchAll(/<(?!svg|\/)([\w-]+)([^>]*)>/g)]
    .map(([, tag, attrs]) => toPath(tag, Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]))))
    .join("");
}

// ── 쓰기 ───────────────────────────────────────────────────

const header = (source) => `// 만든 파일이다. 고치지 않는다(pnpm art:sync). 원본: ${source}\n\n`;
const table = (note, name, rows, type) => `/** ${note} */\nexport const ${name} = {\n${rows.map((row) => `  ${row},\n`).join("")}}${type};\n`;

const gameArt =
  header("imstargg-frontend/public/assets · design-mockups/project/img") +
  table(
    "공유 코드가 돌려주는 웹 경로 → 앱에 넣은 그림.",
    "GAME_ART",
    art.map(([name]) => `"/assets/${name}": require("../../${ART}/${name}")`),
    " satisfies Record<string, number>",
  );
const icons =
  header("design-system/icons, lucide (ISC)") +
  table("선 아이콘의 path. 24 × 24 칸에 선 2 로 그린다.", "ICONS", ICONS.map((name) => `"${name}": "${iconPath(name)}"`), "");

/** 앱에서의 자리 → 내용 */
const outputs = new Map([
  ...art.map(([name, body]) => [`${ART}/${name}`, body]),
  [`${ART}/${LICENSE}`, fs.readFileSync(path.join(WEB_ART, LICENSE))],
  ["src/ds/gameArt.ts", Buffer.from(gameArt)],
  ["src/ds/icons.ts", Buffer.from(icons)],
]);

const inApp = (file) => path.join(APP, file);
const existing = fs
  .globSync(`${ART}/**/*`, { cwd: APP, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(APP, path.join(entry.parentPath, entry.name)));
const extra = existing.filter((file) => !outputs.has(file));
const stale = [...outputs.keys()].filter((file) => !fs.existsSync(inApp(file)) || !fs.readFileSync(inApp(file)).equals(outputs.get(file)));

if (process.argv.includes("--check")) {
  if (stale.length || extra.length) {
    stop(`앱의 그림 · 아이콘이 원본과 다르다. pnpm art:sync 로 다시 만든다\n${[...stale, ...extra].map((file) => `  ${file}`).join("\n")}`);
  }
} else {
  for (const file of extra) fs.rmSync(inApp(file));
  for (const file of stale) {
    fs.mkdirSync(path.dirname(inApp(file)), { recursive: true });
    fs.writeFileSync(inApp(file), outputs.get(file));
  }
  console.log(`art-sync wrote ${stale.length}, removed ${extra.length}`);
}

const [, wave] = /^ {2}--ultra-wave: (.*);$/m.exec(fs.readFileSync(path.join(DS, "css/BrawlerAvatar.css"), "utf8")) ?? stop("BrawlerAvatar.css 에 --ultra-wave 가 없다");
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const [waveHash, imageHash] = fs.readFileSync(inApp("assets/ultra_wave.sha256"), "utf8").split("\n");
const REMAKE = "uv run -q design-system/tools/ultra_wave.py 로 다시 만든다";
if (sha256(wave) !== waveHash) stop(`울트라 전설의 물결이 앱의 그림을 만든 뒤 바뀌었다. ${REMAKE}`);
if (sha256(fs.readFileSync(inApp("assets/ultra_wave.webp"))) !== imageHash) stop(`앱의 물결 그림(assets/ultra_wave.webp)이 만든 것과 다르다. ${REMAKE}`);
console.log(`art-sync ok: ${outputs.size} files`);
