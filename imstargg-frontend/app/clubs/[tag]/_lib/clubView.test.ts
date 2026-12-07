import { describe, expect, it } from "vitest";
import type { Club, ClubMember } from "@/domains/club/model";
import {
  DEFAULT_MEMBER_SORT,
  sortMemberRows,
  toClubHead,
  toClubKpis,
  toDistribution,
  toMemberRow,
} from "./clubView";

const member = (o: Partial<ClubMember> = {}): ClubMember => ({
  tag: "#M",
  name: "n",
  nameColor: null,
  role: "MEMBER",
  trophies: 10000,
  iconId: 0,
  iconImageUrl: null,
  ...o,
});

const club = (o: Partial<Club> = {}): Club => ({
  tag: "#CQRRY22LV",
  name: "푸른 하늘 모임",
  description: "같이 즐겁게 해요",
  type: "INVITE_ONLY",
  badgeId: 8000000,
  badgeImageUrl: "https://cdn.test/club/badge/8000000.webp",
  requiredTrophies: 30000,
  trophies: 1024330,
  members: [member({ trophies: 1000 }), member({ trophies: 2000 }), member({ trophies: 2001 })],
  ...o,
});

describe("toClubHead", () => {
  it("유형은 develop 글자(가입 가능 · 가입 신청 필요 · 비공개), 모르는 유형은 칩을 두지 않는다", () => {
    expect(toClubHead(club({ type: "OPEN" })).typeLabel).toBe("가입 가능");
    expect(toClubHead(club({ type: "INVITE_ONLY" })).typeLabel).toBe("가입 신청 필요");
    expect(toClubHead(club({ type: "CLOSED" })).typeLabel).toBe("비공개");
    expect(toClubHead(club({ type: "UNKNOWN" })).typeLabel).toBeNull();
  });

  it("소개가 비었으면 null(소개 줄 · 접는 카드를 두지 않는다)", () => {
    expect(toClubHead(club()).description).toBe("같이 즐겁게 해요");
    expect(toClubHead(club({ description: "  " })).description).toBeNull();
  });

  it("보드 값과 백엔드 응답(ClubResponse)이 같다: 이름 · 태그 · 유형 · 소개 · 배지만 둔다", () => {
    expect(Object.keys(toClubHead(club())).sort()).toEqual(["badgeUrl", "description", "name", "tag", "typeLabel"]);
  });
});

describe("toClubKpis", () => {
  it("총 트로피 · 멤버 n/30 · 빈자리 · 평균(반올림) · 필요 트로피", () => {
    expect(toClubKpis(club())).toEqual({
      trophies: "1,024,330",
      members: "3/30",
      vacancies: "빈자리 27",
      average: "1,667",
      required: "30,000",
    });
  });

  it("멤버 0명이면 평균은 null('–', 분모 0 승률과 같은 규칙) · 0/30 · 빈자리 30", () => {
    const k = toClubKpis(club({ members: [] }));
    expect(k.average).toBeNull();
    expect(k.members).toBe("0/30");
    expect(k.vacancies).toBe("빈자리 30");
  });
});

describe("sortMemberRows", () => {
  const ms = [
    member({ tag: "#A", role: "MEMBER", trophies: 300 }),
    member({ tag: "#B", role: "PRESIDENT", trophies: 100 }),
    member({ tag: "#C", role: "SENIOR", trophies: 500 }),
    member({ tag: "#D", role: "UNKNOWN", trophies: 200 }),
    member({ tag: "#E", role: "MEMBER", trophies: 400 }),
  ];
  const tags = (list: ClubMember[]) => list.map((m) => m.tag);

  it("기본은 트로피 높은 순(보드 '트로피 ▾')", () => {
    expect(DEFAULT_MEMBER_SORT).toEqual({ key: "trophies", direction: "descending" });
    expect(tags(sortMemberRows(ms, DEFAULT_MEMBER_SORT))).toEqual(["#C", "#E", "#A", "#D", "#B"]);
  });

  it("역할 내림차순은 회장 → 부회장 → 시니어 → 멤버 → 모름, 같으면 트로피 높은 순", () => {
    expect(tags(sortMemberRows(ms, { key: "role", direction: "descending" }))).toEqual(["#B", "#C", "#E", "#A", "#D"]);
  });

  it("오름차순은 내림차순의 차례를 뒤집는다", () => {
    expect(tags(sortMemberRows(ms, { key: "trophies", direction: "ascending" }))).toEqual(["#B", "#D", "#A", "#E", "#C"]);
    expect(tags(sortMemberRows(ms, { key: "role", direction: "ascending" }))).toEqual(["#D", "#A", "#E", "#C", "#B"]);
  });

  it("받은 배열을 바꾸지 않는다", () => {
    const before = tags(ms);
    sortMemberRows(ms, { key: "role", direction: "ascending" });
    expect(tags(ms)).toEqual(before);
  });
});

describe("toMemberRow", () => {
  it("이름 · 태그 · 플레이어 주소 · 아이콘 · 역할 글자 · 트로피", () => {
    expect(
      toMemberRow(member({ tag: "#2LYV0CGPJ", name: "고래", role: "VICE_PRESIDENT", trophies: 52410, iconImageUrl: "https://cdn.test/i.webp" })),
    ).toEqual({
      key: "#2LYV0CGPJ",
      name: "고래",
      tag: "#2LYV0CGPJ",
      href: "/players/%232LYV0CGPJ",
      iconUrl: "https://cdn.test/i.webp",
      role: "부회장",
      trophies: "52,410",
    });
  });

  it("역할 글자: 회장 · 부회장 · 시니어 · 멤버, 모르면 null", () => {
    const role = (r: ClubMember["role"]) => toMemberRow(member({ role: r })).role;
    expect(["PRESIDENT", "VICE_PRESIDENT", "SENIOR", "MEMBER", "UNKNOWN"].map((r) => role(r as ClubMember["role"]))).toEqual([
      "회장",
      "부회장",
      "시니어",
      "멤버",
      null,
    ]);
  });
});

describe("toDistribution", () => {
  const ms = [
    member({ trophies: 45000 }),
    member({ trophies: 41000 }),
    member({ trophies: 30500 }),
    member({ trophies: 25000 }),
    member({ trophies: 21000 }),
    member({ trophies: 5000 }),
  ];

  const labels = (d: { rows: { label: string }[] }) => d.rows.map((r) => r.label);
  /** clubOk 모양: 6–8만 2명 · 4–6만 11명 · 2–4만 12명(위 일곱 · 아래 하나가 0명). */
  const okShape = [
    ...Array.from({ length: 2 }, () => member({ trophies: 60500 })),
    ...Array.from({ length: 11 }, () => member({ trophies: 45000 })),
    ...Array.from({ length: 12 }, () => member({ trophies: 30000 })),
  ];

  it("인원은 'N명', 막대 폭은 가장 많은 구간에 대한 비율(보드 '인원 ÷ 9'), 위가 높은 구간", () => {
    const d = toDistribution(ms, 0);
    expect(d.rows).toEqual([
      { label: "4–6만", count: "2명", width: "66.7%" },
      { label: "2–4만", count: "3명", width: "100.0%" },
      { label: "2만 미만", count: "1명", width: "33.3%" },
    ]);
  });

  it("바깥 0명 구간은 뺀다(조정자 판정): clubOk 모양은 위 일곱 · 아래 하나를 빼고 셋만 남는다", () => {
    expect(labels(toDistribution(okShape, 0))).toEqual(["6–8만", "4–6만", "2–4만"]);
  });

  it("사이의 0명 구간은 남긴다(축이 끊기지 않게)", () => {
    const d = toDistribution([member({ trophies: 45000 }), member({ trophies: 5000 })], 0);
    expect(d.rows).toEqual([
      { label: "4–6만", count: "1명", width: "100.0%" },
      { label: "2–4만", count: "0명", width: "0.0%" },
      { label: "2만 미만", count: "1명", width: "100.0%" },
    ]);
  });

  it("한 구간에만 멤버가 있으면 그 줄 하나다", () => {
    const d = toDistribution([member({ trophies: 41000 }), member({ trophies: 59000 })], 0);
    expect(d.rows).toEqual([{ label: "4–6만", count: "2명", width: "100.0%" }]);
  });

  it("필요 트로피가 0 이면 점선 줄이 없다", () => {
    expect(toDistribution(ms, 0).line).toBeNull();
  });

  it("점선 줄은 남은 구간 가운데 필요 트로피 이상인 구간들 바로 아래다(경계에 맞으면 보드와 같은 자리)", () => {
    const d = toDistribution(ms, 40000);
    expect(d.line).toEqual({ index: 1, text: "필요 트로피 40,000" });
    expect(d.rows[d.line!.index].label).toBe("2–4만");
  });

  it("경계 사이 값이면 그 값을 품은 구간은 줄 아래다(줄 위는 모두 필요 트로피를 넘는다)", () => {
    expect(toDistribution(ms, 30000).line).toEqual({ index: 1, text: "필요 트로피 30,000" });
  });

  it("필요 트로피가 남은 가장 높은 구간보다 높으면 줄은 맨 위, 남은 가장 낮은 구간보다 낮으면 맨 아래(rows 길이)", () => {
    expect(toDistribution(okShape, 100000).line).toEqual({ index: 0, text: "필요 트로피 100,000" });
    expect(toDistribution(okShape, 10000).line).toEqual({ index: 3, text: "필요 트로피 10,000" });
  });

  it("한 구간만 남아도 같은 규칙: 필요 트로피가 그 구간의 아래 경계 이하면 맨 아래, 넘으면 맨 위", () => {
    const one = [member({ trophies: 41000 })];
    expect(toDistribution(one, 40000).line?.index).toBe(1);
    expect(toDistribution(one, 50000).line?.index).toBe(0);
  });

  it("멤버가 없으면 지금처럼 열한 구간 모두 0명 · 폭 0(자를 기준이 없다)", () => {
    const d = toDistribution([], 1000);
    expect(d.rows).toHaveLength(11);
    expect(d.rows.every((r) => r.count === "0명" && r.width === "0.0%")).toBe(true);
  });
});
