import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ROLE_LABEL_KO, roleIconUrl } from "@/domains/brawler/labels";

const ROOT = resolve(__dirname, "../..");
const SOURCE_DIRS = ["src", "app"];
const SOURCE_EXTENSIONS = [".ts", ".tsx", ".css"];
const ASSET_PATH = /\/assets\/[A-Za-z0-9_.\- ]+\.(?:png|webp|svg)/g;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return SOURCE_EXTENSIONS.some((ext) => name.endsWith(ext)) ? [path] : [];
  });
}

function referencedAssets(): Map<string, string[]> {
  const references = new Map<string, string[]>();
  for (const dir of SOURCE_DIRS) {
    for (const file of sourceFiles(join(ROOT, dir))) {
      for (const match of readFileSync(file, "utf8").match(ASSET_PATH) ?? []) {
        references.set(match, [...(references.get(match) ?? []), file.slice(ROOT.length + 1)]);
      }
    }
  }
  return references;
}

describe("정적 이미지", () => {
  it("코드가 가리키는 정적 이미지가 모두 public 에 있다", () => {
    const missing = [...referencedAssets()]
      .filter(([path]) => !existsSync(join(ROOT, "public", path)))
      .map(([path, files]) => `${path} ← ${files.join(", ")}`);
    expect(missing).toEqual([]);
  });

  it("역할 아이콘이 모두 public 에 있다", () => {
    const missing = (Object.keys(ROLE_LABEL_KO) as (keyof typeof ROLE_LABEL_KO)[])
      .map(roleIconUrl)
      .filter((url) => !existsSync(join(ROOT, "public", url)));
    expect(missing).toEqual([]);
  });

  it("경쟁전 22단계의 배지 파일이 모두 있다", () => {
    const leagues = ["bronze", "silver", "gold", "diamond", "mythic", "legendary", "masters"];
    const ranks = [...leagues.flatMap((league) => [1, 2, 3].map((tier) => `${league}_${tier}`)), "pro"];

    expect(ranks.filter((rank) => !existsSync(join(ROOT, "public/assets/ranked", `${rank}.png`)))).toEqual([]);
  });

  it("옛 png 를 가리키는 곳이 없다", () => {
    const stale = [...referencedAssets().keys()].filter((path) =>
      ["/assets/icon_trophy.png", "/assets/icon_club_league_masters.png"].includes(path),
    );
    expect(stale).toEqual([]);
  });
});
