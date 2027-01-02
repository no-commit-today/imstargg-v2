import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "..");
const DS = path.resolve(ROOT, "../../design-system");
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");

describe("디자인 시스템 동기화", () => {
  it.skipIf(!fs.existsSync(DS))("생성물이 원본과 같다", () => {
    const r = spawnSync("node", ["scripts/sync-ds.mjs", "--check"], { cwd: ROOT, encoding: "utf8" });
    expect(r.stderr + r.stdout).toBeDefined();
    expect(r.status).toBe(0);
  }, 60_000);

  it("머리에 원본 sha256 이 있다", () => {
    expect(read("src/ds/styles/bundle.css")).toMatch(
      /^\/\* source: design-system\/project\/components\/bundle\.css sha256:[0-9a-f]{64} \*\//,
    );
  });

  it("글꼴 이름을 next/font 변수로 바꿨다", () => {
    const t = read("src/ds/styles/tokens.css");
    expect(t).toMatch(/--font-sans:\s*var\(--font-pretendard\)/);
    expect(t).toMatch(/--font-game:\s*var\(--font-kobrawl\)/);
  });

  it("theme.css 는 이름만 잇는다", () => {
    const t = read("src/ds/styles/theme.css");
    expect(t).toContain("@theme inline");
    expect(t).toContain("--spacing: 1px");
    expect(t).not.toMatch(/#[0-9a-fA-F]{3,8}/);
  });
});
