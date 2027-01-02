import { describe, expect, it } from "vitest";
import type { Brawler } from "@/domains/brawler/model";
import { toMatchupView } from "./matchupRows";

const b = (id: number, name: string): Brawler => ({
  id,
  name,
  rarity: "EPIC",
  role: "TANK",
  portraitImageUrl: `https://cdn.test/portrait/${id}.webp`,
  pinImageUrl: null,
});

describe("toMatchupView", () => {
  it("한 명이면 행이 그 브롤러 상세 링크, 둘이면 행 링크 없이 사람마다 링크", () => {
    const one = toMatchupView({ key: "1", members: [b(1, "가")], winRate: 0.5, battleCount: 1234 });
    expect(one).toMatchObject({ href: "/brawlers/1", name: "가", winRate: "50.0%", battles: "1,234" });
    expect(one.members).toEqual([{ id: 1, href: "/brawlers/1", name: "가", rarity: "epic", portraitUrl: "https://cdn.test/portrait/1.webp" }]);
    const two = toMatchupView({ key: "1-2", members: [b(1, "가"), b(2, "나")], winRate: 0.5, battleCount: 1 });
    expect(two.href).toBeNull();
    expect(two.members.map((m) => m.href)).toEqual(["/brawlers/1", "/brawlers/2"]);
    expect(two.name).toBe("가, 나");
  });
});
