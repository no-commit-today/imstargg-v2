import { describe, it, expect } from "vitest";
import { clubStats, sortMembers, trophyDistribution } from "@/domains/club/members";
import type { ClubMember } from "@/domains/club/model";

const m = (overrides: Partial<ClubMember> = {}): ClubMember => ({
  tag: "#M",
  name: "n",
  nameColor: null,
  role: "MEMBER",
  trophies: 10000,
  iconId: 0,
  iconImageUrl: null,
  ...overrides,
});

describe("sortMembers", () => {
  it("orders by role rank PRESIDENT > VICE_PRESIDENT > SENIOR > MEMBER > UNKNOWN", () => {
    const input = [
      m({ tag: "#1", role: "MEMBER" }),
      m({ tag: "#2", role: "PRESIDENT" }),
      m({ tag: "#3", role: "UNKNOWN" }),
      m({ tag: "#4", role: "SENIOR" }),
      m({ tag: "#5", role: "VICE_PRESIDENT" }),
    ];
    expect(sortMembers(input).map((x) => x.tag)).toEqual([
      "#2", "#5", "#4", "#1", "#3",
    ]);
  });

  it("breaks ties by trophies descending", () => {
    const input = [
      m({ tag: "#a", role: "MEMBER", trophies: 100 }),
      m({ tag: "#b", role: "MEMBER", trophies: 300 }),
      m({ tag: "#c", role: "MEMBER", trophies: 200 }),
    ];
    expect(sortMembers(input).map((x) => x.tag)).toEqual(["#b", "#c", "#a"]);
  });

  it("does not mutate the input array", () => {
    const input = [m({ tag: "#a", role: "MEMBER" }), m({ tag: "#b", role: "PRESIDENT" })];
    const original = input.map((x) => x.tag);
    sortMembers(input);
    expect(input.map((x) => x.tag)).toEqual(original);
  });
});

describe("trophyDistribution", () => {
  it("구간은 20만+ 부터 2만 미만까지 열하나, 이름은 보드 글자 꼴('5만+' · '4.5–5만' · '2만 미만')", () => {
    const result = trophyDistribution([]);
    expect(result.map((b) => b.label)).toEqual([
      "20만+", "18–20만", "16–18만", "14–16만", "12–14만",
      "10–12만", "8–10만", "6–8만", "4–6만", "2–4만", "2만 미만",
    ]);
    expect(result.every((b) => b.count === 0)).toBe(true);
  });

  it("counts boundary values across new bucket boundaries", () => {
    const members = [
      m({ trophies: 19999 }),    // 2만 미만
      m({ trophies: 20000 }),    // 2–4만
      m({ trophies: 39999 }),    // 2–4만
      m({ trophies: 40000 }),    // 4–6만
      m({ trophies: 199999 }),   // 18–20만
      m({ trophies: 200000 }),   // 20만+
      m({ trophies: 250000 }),   // 20만+
    ];
    const counts = Object.fromEntries(
      trophyDistribution(members).map((b) => [b.label, b.count]),
    );
    expect(counts["2만 미만"]).toBe(1);
    expect(counts["2–4만"]).toBe(2);
    expect(counts["4–6만"]).toBe(1);
    expect(counts["18–20만"]).toBe(1);
    expect(counts["20만+"]).toBe(2);
  });
});

describe("clubStats", () => {
  it("0명이면 평균 null, 빈자리 30", () => {
    expect(clubStats([])).toEqual({ average: null, vacancies: 30 });
  });

  it("평균 트로피와 빈자리를 센다", () => {
    const members = [m({ trophies: 1000 }), m({ trophies: 2000 }), m({ trophies: 3000 })];
    expect(clubStats(members)).toEqual({ average: 2000, vacancies: 27 });
  });

  it("30명이면 빈자리 0", () => {
    const members = Array.from({ length: 30 }, () => m({ trophies: 10 }));
    expect(clubStats(members)).toEqual({ average: 10, vacancies: 0 });
  });

  it("30명을 넘어도 빈자리는 음수가 되지 않는다", () => {
    const members = Array.from({ length: 31 }, () => m());
    expect(clubStats(members).vacancies).toBe(0);
  });
});
