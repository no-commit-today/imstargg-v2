// 웹의 글꼴이 앱의 글꼴을 만들 때 읽은 것과 같은지, 앱의 글꼴이 만든 것 그대로인지, 게임 글꼴이 원본과 같은지 본다. 다르면 종료 코드 1. 파이썬 없이 돈다.
// 사용: node scripts/check-fonts.mjs
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = path.join(APP, "../imstargg-frontend/app/fonts");
const GAME_SOURCE = path.join(APP, "../imstargg-frontend/src/web/og/fonts/KoBrawl_Gothic40.otf");
const BUILT = path.join(APP, "src/ds/fonts");
const GAME = "KoBrawlGothic40.otf";

/** 파일 이름 → sha256. make_fonts.py 가 적는다. */
const { sources, built } = JSON.parse(fs.readFileSync(path.join(BUILT, "sources.json"), "utf8"));

/** 폴더에 있는 글꼴 가운데 적힌 것과 다르거나, 적히지 않았거나, 사라진 것. */
function changed(recorded, folder, pattern) {
  const current = Object.fromEntries(
    fs
      .readdirSync(folder)
      .filter((file) => pattern.test(file))
      .map((file) => [file, createHash("sha256").update(fs.readFileSync(path.join(folder, file))).digest("hex")]),
  );
  return [...new Set([...Object.keys(recorded), ...Object.keys(current)])].filter((file) => recorded[file] !== current[file]);
}

const sameGame = fs.readFileSync(path.join(BUILT, GAME)).equals(fs.readFileSync(GAME_SOURCE));
const problems = [
  ["웹의 글꼴이 앱의 글꼴을 만든 뒤 바뀌었다", changed(sources, SOURCE, /^Pretendard.*\.woff2$/)],
  ["앱의 게임 글꼴이 웹에 있는 원본과 다르다", sameGame ? [] : [GAME]],
  ["앱의 글꼴이 만든 것과 다르다", changed(built, BUILT, /\.[to]tf$|^gameAdvance\.json$/)],
].filter(([, files]) => files.length);
if (problems.length) {
  for (const [reason, files] of problems) console.error(`${reason}: ${files.join(", ")}. scripts/make_fonts.py 로 다시 만든다`);
  process.exit(1);
}
console.log("check-fonts ok");
