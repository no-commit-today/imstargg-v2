import { describe, expect, it } from "vitest";
import type { BattleType } from "@/domains/battle/dto";
import { battleTypeLabel } from "@/domains/battle/typeLabels";

describe("battleTypeLabel: 다섯 유형의 글자, RANKED · 모르는 값 · null 은 null", () => {
  it.each<[BattleType | null, string | null]>([
    ["SOLO_RANKED", "경쟁전"],
    ["FRIENDLY", "친선"],
    ["CHALLENGE", "챌린지"],
    ["TOURNAMENT", "토너먼트"],
    ["CHAMPIONSHIP_CHALLENGE", "챔피언십"],
    ["RANKED", null],
    ["NEW_TYPE" as BattleType, null],
    [null, null],
  ])("%s → %s", (type, label) => {
    expect(battleTypeLabel(type)).toBe(label);
  });
});
