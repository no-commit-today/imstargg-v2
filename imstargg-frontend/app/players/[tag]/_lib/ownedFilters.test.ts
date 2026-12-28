import { describe, expect, it } from "vitest";
import type { BrawlerRole } from "@/domains/brawler/dto";
import type { OwnedRow } from "@/features/owned-brawlers/ownedRows";
import { roleCells } from "./ownedFilters";

/** 역할 칸이 읽는 값만 채운 줄. */
const row = (role: BrawlerRole, battles: number, victories: number) => ({ brawler: { role }, battles, victories }) as OwnedRow;

describe("roleCells", () => {
  it("전체 + 역할 일곱(디자인 시스템 차례): 전투 합, 승률 = 승 합 ÷ 전투 합", () => {
    const cells = roleCells([row("TANK", 0, 0), row("DAMAGE_DEALER", 142, 88), row("SUPPORT", 81, 47), row("CONTROLLER", 81, 40)]);
    expect(cells.map((c) => [c.value, c.name, c.battles, c.winRate])).toEqual([
      ["", "전체", 304, "57.6%"],
      ["TANK", "탱커", 0, null],
      ["DAMAGE_DEALER", "대미지 딜러", 142, "62.0%"],
      ["ASSASSIN", "어쌔신", 0, null],
      ["MARKSMAN", "저격수", 0, null],
      ["ARTILLERY", "투척수", 0, null],
      ["CONTROLLER", "컨트롤러", 81, "49.4%"],
      ["SUPPORT", "서포터", 81, "58.0%"],
    ]);
    expect(cells[0].iconUrl).toBeNull();
    // 744 미만의 접힌 줄에서만 '전체 역할' 이다. 다른 역할은 이름 그대로다.
    expect(cells.map((c) => c.lineName).filter(Boolean)).toEqual(["전체 역할"]);
    expect(cells[1].iconUrl).toBe("/assets/icon_class_tank.svg");
  });
});
