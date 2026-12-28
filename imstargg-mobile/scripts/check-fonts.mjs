// 웹의 글꼴이 앱의 글꼴을 만들 때 읽은 것과 같은지 본다. 다르면 종료 코드 1. 파이썬 없이 돈다.
// 사용: node scripts/check-fonts.mjs
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = path.join(APP, "../imstargg-frontend/app/fonts");
const RECORD = path.join(APP, "src/ds/fonts/sources.json");

/** 파일 이름 → sha256. make_fonts.py 가 적는다. */
const recorded = JSON.parse(fs.readFileSync(RECORD, "utf8"));
const current = Object.fromEntries(
  fs
    .readdirSync(SOURCE)
    .filter((file) => file.endsWith(".woff2"))
    .map((file) => [file, createHash("sha256").update(fs.readFileSync(path.join(SOURCE, file))).digest("hex")]),
);

const changed = [...new Set([...Object.keys(recorded), ...Object.keys(current)])].filter((file) => recorded[file] !== current[file]);
if (changed.length) {
  console.error(`웹의 글꼴이 앱의 글꼴을 만든 뒤 바뀌었다: ${changed.join(", ")}. scripts/make_fonts.py 로 다시 만든다`);
  process.exit(1);
}
console.log("check-fonts ok");
