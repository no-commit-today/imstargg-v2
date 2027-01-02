// 내보낸 앱에 갤러리(부품을 늘어놓는 화면)가 들어가지 않았는지 본다. GALLERY=1 인 채로 만들면 앱 대신 갤러리가 나간다.
// 사용: node scripts/check-bundle.mjs <폴더>
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

/** gallery/Gallery.tsx 의 testID. 안드로이드의 바이트코드에도 글자 그대로 남는다. */
const MARK = "parts-gallery";

const [dir] = process.argv.slice(2);
if (!dir) {
  console.error("사용: node scripts/check-bundle.mjs <폴더>");
  process.exit(2);
}
const bundles = readdirSync(dir, { recursive: true }).filter((file) => /\.(js|hbc|bundle)$/.test(file));
if (!bundles.length) {
  console.error(`[check-bundle] ${dir} 에 번들이 없다`);
  process.exit(1);
}
const found = bundles.filter((file) => readFileSync(path.join(dir, file)).includes(MARK));
if (found.length) {
  console.error(`[check-bundle] 갤러리가 들어 있다: ${found.join(", ")}`);
  process.exit(1);
}
console.log(`check-bundle ok: ${bundles.length} files`);
