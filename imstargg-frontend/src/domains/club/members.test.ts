import { describe, it, expect } from "vitest";
import {
  clubStats,
  DEFAULT_MEMBER_SORT,
  requiredTrophiesIndex,
  sortMembers,
  trophyDistribution,
} from "@/domains/club/members";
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
  const ms = [
    m({ tag: "#A", role: "MEMBER", trophies: 300 }),
    m({ tag: "#B", role: "PRESIDENT", trophies: 100 }),
    m({ tag: "#C", role: "SENIOR", trophies: 500 }),
    m({ tag: "#D", role: "UNKNOWN", trophies: 200 }),
    m({ tag: "#E", role: "MEMBER", trophies: 400 }),
  ];
  const tags = (list: ClubMember[]) => list.map((x) => x.tag);

  it("기본은 트로피 높은 순(보드 '트로피 ▾')", () => {
    expect(DEFAULT_MEMBER_SORT).toEqual({ key: "trophies", order: "descending" });
    expect(tags(sortMembers(ms, DEFAULT_MEMBER_SORT))).toEqual(["#C", "#E", "#A", "#D", "#B"]);
  });

  it("역할 내림차순은 회장 → 부회장 → 시니어 → 멤버 → 모름, 같으면 트로피 높은 순", () => {
    const everyRole = [
      m({ tag: "#1", role: "MEMBER" }),
      m({ tag: "#2", role: "PRESIDENT" }),
      m({ tag: "#3", role: "UNKNOWN" }),
      m({ tag: "#4", role: "SENIOR" }),
      m({ tag: "#5", role: "VICE_PRESIDENT" }),
    ];
    expect(tags(sortMembers(everyRole, { key: "role", order: "descending" }))).toEqual(["#2", "#5", "#4", "#1", "#3"]);
    expect(tags(sortMembers(ms, { key: "role", order: "descending" }))).toEqual(["#B", "#C", "#E", "#A", "#D"]);
  });

  it("오름차순은 내림차순의 차례를 뒤집는다", () => {
    expect(tags(sortMembers(ms, { key: "trophies", order: "ascending" }))).toEqual(["#B", "#D", "#A", "#E", "#C"]);
    expect(tags(sortMembers(ms, { key: "role", order: "ascending" }))).toEqual(["#D", "#A", "#E", "#C", "#B"]);
  });

  it("트로피가 같으면 내림차순은 받은 차례, 오름차순은 그 반대다", () => {
    const tied = [m({ tag: "#1" }), m({ tag: "#2" }), m({ tag: "#3" })];
    expect(tags(sortMembers(tied, { key: "trophies", order: "descending" }))).toEqual(["#1", "#2", "#3"]);
    expect(tags(sortMembers(tied, { key: "trophies", order: "ascending" }))).toEqual(["#3", "#2", "#1"]);
  });

  it("받은 배열을 바꾸지 않는다", () => {
    sortMembers(ms, { key: "role", order: "ascending" });
    expect(tags(ms)).toEqual(["#A", "#B", "#C", "#D", "#E"]);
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

  const counted = (members: ClubMember[]) => trophyDistribution(members).map((b) => [b.label, b.count]);

  it("바깥 0명 구간은 뺀다", () => {
    expect(counted([m({ trophies: 60500 }), m({ trophies: 45000 }), m({ trophies: 30000 })])).toEqual([
      ["6–8만", 1],
      ["4–6만", 1],
      ["2–4만", 1],
    ]);
  });

  it("사이의 0명 구간은 남긴다(축이 끊기지 않게)", () => {
    expect(counted([m({ trophies: 45000 }), m({ trophies: 5000 })])).toEqual([
      ["4–6만", 1],
      ["2–4만", 0],
      ["2만 미만", 1],
    ]);
  });

  it("한 구간에만 멤버가 있으면 그 구간 하나다", () => {
    expect(counted([m({ trophies: 41000 }), m({ trophies: 59000 })])).toEqual([["4–6만", 2]]);
  });
});

describe("requiredTrophiesIndex", () => {
  /** 6–8만 · 4–6만 · 2–4만. */
  const buckets = trophyDistribution([m({ trophies: 60500 }), m({ trophies: 45000 }), m({ trophies: 30000 })]);

  it("필요 트로피가 0 이면 null", () => {
    expect(requiredTrophiesIndex(buckets, 0)).toBeNull();
  });

  it("필요 트로피 이상인 구간들 바로 아래다. 경계 사이 값이면 그 값을 품은 구간의 위다", () => {
    expect(requiredTrophiesIndex(buckets, 40000)).toBe(2);
    expect(requiredTrophiesIndex(buckets, 50000)).toBe(1);
  });

  it("가장 높은 구간보다 높으면 맨 위, 가장 낮은 구간보다 낮으면 맨 아래(구간 수)", () => {
    expect(requiredTrophiesIndex(buckets, 100000)).toBe(0);
    expect(requiredTrophiesIndex(buckets, 10000)).toBe(3);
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
