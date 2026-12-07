import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * 광고는 데이터가 있는 화면에만 둔다(설계 7절). 홈 · 문서 · 404 · 오류와 모든 화면을 감싸는 루트 레이아웃은
 * 광고 부품(`src/web/ads`)을 직접이든 거쳐서든 import 하지 않는다.
 * 슬롯 값이 모두 빈 글자라 렌더 결과로는 광고가 있는지 가릴 수 없어 import 그래프로 본다.
 */
const ROOT = path.resolve(__dirname, "../..");
const ENTRIES = [
  "app/layout.tsx",
  "app/page.tsx",
  "app/about/page.tsx",
  "app/terms/page.tsx",
  "app/privacy/page.tsx",
  "app/not-found.tsx",
  "app/error.tsx",
  "app/global-error.tsx",
  "app/search/page.tsx",
];
const ADS = "src/web/ads/";

function resolveLocal(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith(".")) base = path.resolve(path.dirname(from), spec);
  else if (spec.startsWith("@/")) base = path.join(ROOT, "src", spec.slice(2));
  else if (spec.startsWith("@app/")) base = path.join(ROOT, "app", spec.slice(5));
  else return null;
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
    if (existsSync(candidate) && statSync(candidate).isFile() && /\.tsx?$/.test(candidate)) return candidate;
  }
  return null;
}

/** entry 에서 닿는 저장소 안 파일 가운데 광고 폴더의 것(경로). */
function adsReachableFrom(entry: string): string[] {
  const seen = new Set<string>();
  const hits: string[] = [];
  const stack = [path.join(ROOT, entry)];
  while (stack.length) {
    const file = stack.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const rel = path.relative(ROOT, file).split(path.sep).join("/");
    if (rel.startsWith(ADS)) hits.push(rel);
    const info = ts.preProcessFile(readFileSync(file, "utf8"), true, true);
    for (const ref of info.importedFiles) {
      const next = resolveLocal(file, ref.fileName);
      if (next) stack.push(next);
    }
  }
  return hits;
}

describe("광고 없는 화면", () => {
  it.each(ENTRIES)("%s 는 광고 부품에 닿지 않는다", (entry) => {
    expect(existsSync(path.join(ROOT, entry))).toBe(true);
    expect(adsReachableFrom(entry)).toEqual([]);
  });

  it("검사기는 광고를 쓰는 화면을 잡는다", () => {
    expect(adsReachableFrom("app/events/page.tsx")).toContain("src/web/ads/AdUnit.tsx");
  });
});
