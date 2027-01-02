import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * 백엔드 enum(core-enum) 과 프런트 유니온을 손으로 맞춘다. 어긋나면 여기서 짚는다(PR 검사는 core-enum 변경에도 프런트를 돌린다).
 * 프런트에 일부러 없는 값만 INTENDED_MISSING 에 적는다. 모르는 값이 운영에 와도 화면은 찾는 함수가 한 칸만 비운다.
 */
const SHARED = join(__dirname, "../../../shared");
const ENUMS = join(SHARED, "../../imstargg-backend/core/core-enum/src/main/kotlin/com/imstargg/core/enums");

/** enum class 의 상수 이름들(첫 `;` 또는 `}` 앞까지, 들여쓰기 한 단계의 대문자 이름). */
function kotlinEnumValues(file: string): string[] {
  const text = readFileSync(join(ENUMS, file), "utf8");
  const start = text.indexOf("{", text.indexOf("enum class"));
  const rest = text.slice(start + 1);
  const end = Math.min(...[rest.indexOf(";"), rest.indexOf("\n}")].filter((i) => i >= 0));
  return [...rest.slice(0, end).matchAll(/^\s{4}([A-Z][A-Z0-9_]*)\b/gm)].map((m) => m[1]);
}

/** `export type 이름 = "A" | "B" ...;` 의 문자열 값들. */
function tsUnionValues(file: string, name: string): string[] {
  const text = readFileSync(join(SHARED, file), "utf8");
  const body = new RegExp(`export type ${name} =([^;]+);`).exec(text)?.[1];
  if (!body) throw new Error(`${file} 에 ${name} 유니온이 없다`);
  return [...body.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

const PAIRS: { kotlin: string; ts: string; name: string; intendedMissing?: string[] }[] = [
  { kotlin: "BattleMode.kt", ts: "src/domains/battle/dto.ts", name: "BattleMode" },
  { kotlin: "BattleType.kt", ts: "src/domains/battle/dto.ts", name: "BattleType" },
  { kotlin: "BattleResult.kt", ts: "src/domains/battle/dto.ts", name: "BattleResultDto" },
  { kotlin: "BattleEventModeResultType.kt", ts: "src/domains/event/dto.ts", name: "BattleEventModeResultType" },
  { kotlin: "BrawlerRarity.kt", ts: "src/domains/brawler/dto.ts", name: "BrawlerRarity" },
  { kotlin: "GearRarity.kt", ts: "src/domains/brawler/dto.ts", name: "GearRarity" },
  { kotlin: "BrawlerRole.kt", ts: "src/domains/brawler/dto.ts", name: "BrawlerRole" },
  { kotlin: "ClubType.kt", ts: "src/domains/club/dto.ts", name: "ClubType" },
  // 클럽 멤버 응답에는 '멤버 아님' 이 오지 않는다(플레이어의 클럽 소속에만 쓰는 값).
  { kotlin: "ClubMemberRole.kt", ts: "src/domains/club/dto.ts", name: "ClubMemberRole", intendedMissing: ["NOT_MEMBER"] },
  { kotlin: "FameTier.kt", ts: "src/domains/player/dto.ts", name: "FameTier" },
  { kotlin: "RankedRank.kt", ts: "src/domains/enums/rankedRank.ts", name: "RankedRank" },
  { kotlin: "RenewalStatus.kt", ts: "src/domains/renewal/dto.ts", name: "RenewalStatus" },
  { kotlin: "StatsTierRange.kt", ts: "src/domains/statistics/dto.ts", name: "StatsTierRangeDto" },
  { kotlin: "BrawlerTrophyRange.kt", ts: "src/domains/statistics/dto.ts", name: "BrawlerTrophyRangeDto" },
];

describe("백엔드 enum ↔ 프런트 유니온", () => {
  it.each(PAIRS)("$kotlin ↔ $name", ({ kotlin, ts, name, intendedMissing = [] }) => {
    const backend = kotlinEnumValues(kotlin).filter((v) => !intendedMissing.includes(v));
    expect(backend.length).toBeGreaterThan(0);
    expect([...tsUnionValues(ts, name)].sort()).toEqual([...backend].sort());
  });
});
