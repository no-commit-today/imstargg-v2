import { describe, expect, it } from "vitest";
import { toBrawlerWithItems } from "@/domains/brawler/model";
import { toItemOwnership } from "@/domains/statistics/model";
import coltDetail from "../../../../../shared/tests/fixtures/api/brawlers/16000001.json";
import coltOwnership from "../../../../../shared/tests/fixtures/api/statistics/item-ownership/16000001.json";
import { GEAR_ROWS_MOBILE, TROPHY_OPTIONS, buildGroups } from "./buildRows";

const { items } = toBrawlerWithItems(coltDetail as Parameters<typeof toBrawlerWithItems>[0]);
const ownership = toItemOwnership(coltOwnership as Parameters<typeof toItemOwnership>[0]);

describe("buildGroups", () => {
  const groups = buildGroups(items, ownership);
  const view = (key: string) =>
    groups.find((g) => g.key === key)?.rows.map((r) => `${r.name} ${r.rate ?? "없음"}${r.info ? "" : " (창 없음)"}`);

  it("묶음 차례는 가젯 → 스타파워 → 하이퍼차지 → 기어 → 버피(ItemSlots)", () => {
    expect(groups.map((g) => g.title)).toEqual(["가젯", "스타파워", "하이퍼차지", "기어", "버피"]);
  });

  it("보유율은 아이템 id 로 잇고, 묶음 안은 보유율 높은 차례", () => {
    expect(view("gadgets")).toEqual(["쾌속 장전기 97.8%", "실버 불렛 89.1%"]);
    expect(view("starPowers")).toEqual(["스피드 부츠 95.7%", "매그넘 스페셜 87.0%"]);
    expect(view("hyperCharge")).toEqual(["쌍권총 60.9%"]);
    expect(view("gears")?.slice(0, GEAR_ROWS_MOBILE)).toEqual([
      "속도 80.4% (창 없음)",
      "시야 73.9% (창 없음)",
      "회복 65.2% (창 없음)",
    ]);
    expect(view("gears")).toHaveLength(7);
  });

  it("버피는 버피 유형으로 잇고 가젯 · 스타파워 · 하이퍼차지 차례 그대로, 보유율이 없으면 0% 가 아니라 없음", () => {
    expect(view("buffies")).toEqual(["가젯 버피 30.0%", "스타파워 버피 20.0%", "하이퍼차지 버피 없음"]);
  });

  it("아이템이 없는 묶음은 두지 않는다", () => {
    const none = buildGroups({ gadgets: [], gears: [], starPowers: [], hyperCharge: null, buffies: null }, ownership);
    expect(none).toEqual([]);
  });
});

describe("TROPHY_OPTIONS", () => {
  it("값 글자에 '브롤러' 를 붙여 쪽 필터 '트로피 1,000+' 와 가른다", () => {
    expect(TROPHY_OPTIONS.map((o) => o.label)).toEqual(["브롤러 500+", "브롤러 1,000+", "브롤러 2,000+", "브롤러 3,000+"]);
  });
});
