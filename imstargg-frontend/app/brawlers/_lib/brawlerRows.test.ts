import { describe, expect, it } from "vitest";
import type { Brawler } from "@/domains/brawler/model";
import type { BrawlerResultStatsItem, EnemyResultStatsItem } from "@/domains/statistics/model";
import {
  filterBrawlerRows,
  hardestEnemies,
  joinBrawlerRows,
  MATCHUP_MIN_BATTLES,
  parseRole,
  ROLE_OPTIONS,
  sortBrawlerRows,
  toRowView,
  visibleBrawlerSort,
  DEFAULT_BRAWLER_SORT,
  type BrawlerStatRow,
} from "./brawlerRows";

function brawler(id: number, name: string, role: Brawler["role"] = "DAMAGE_DEALER", extra: Partial<Brawler> = {}): Brawler {
  return {
    id,
    name,
    rarity: "RARE",
    role,
    portraitImageUrl: `https://cdn.test/portrait/${id}.webp`,
    pinImageUrl: `https://cdn.test/pin/${id}.webp`,
    ...extra,
  };
}

function stat(b: Brawler | null, tier: BrawlerResultStatsItem["tier"], n: Partial<BrawlerResultStatsItem> = {}): BrawlerResultStatsItem {
  return { brawler: b, battleCount: 100, pickRate: 0.05, winRate: 0.5, starPlayerRate: 0.1, tierScore: 50, tier, banRate: null, ...n };
}

const COLT = brawler(16000001, "콜트");
const PAM = brawler(16000016, "팸", "SUPPORT");
const FRANK = brawler(16000020, "프랭크", "TANK");
const EL_PRIMO = brawler(16000010, "엘 프리모", "TANK");

describe("joinBrawlerRows", () => {
  it("티어 있는 통계 행만 응답 순서대로 남기고, 브롤러는 목록의 값으로 잇는다", () => {
    const listColt = { ...COLT, name: "콜트(목록)" };
    const rows = joinBrawlerRows(
      [listColt, PAM, FRANK],
      [
        stat(COLT, "S", { tierScore: 80, winRate: 0.558, pickRate: 0.094, battleCount: 120640 }),
        stat(PAM, null, { tierScore: 0 }),
        stat(null, "A"),
        stat(FRANK, "A", { tierScore: 60 }),
      ],
    );
    expect(rows.map((r) => r.brawler.name)).toEqual(["콜트(목록)", "프랭크"]);
    expect(rows[0]).toEqual({
      brawler: listColt,
      tier: "S",
      tierScore: 80,
      winRate: 0.558,
      pickRate: 0.094,
      starPlayerRate: 0.1,
      battleCount: 120640,
      banRate: null,
    });
  });

  it("밴률을 그대로 옮긴다", () => {
    const rows = joinBrawlerRows([COLT], [stat(COLT, "S", { banRate: 0.636 })]);
    expect(rows[0].banRate).toBe(0.636);
  });

  it("목록에 없는 브롤러는 통계에 실린 브롤러로 둔다", () => {
    expect(joinBrawlerRows([], [stat(PAM, "B")]).map((r) => r.brawler)).toEqual([PAM]);
  });
});

const ROWS: BrawlerStatRow[] = [
  { brawler: COLT, tier: "S", tierScore: 80, winRate: 0.558, pickRate: 0.094, starPlayerRate: 0.182, battleCount: 120640, banRate: null },
  { brawler: PAM, tier: "S", tierScore: 80, winRate: 0.554, pickRate: 0.079, starPlayerRate: 0.146, battleCount: 101452, banRate: null },
  { brawler: FRANK, tier: "A", tierScore: 60, winRate: 0.551, pickRate: 0.062, starPlayerRate: 0.179, battleCount: 79624, banRate: null },
  { brawler: EL_PRIMO, tier: "D", tierScore: 10, winRate: 0.478, pickRate: 0.124, starPlayerRate: 0.163, battleCount: 30814, banRate: null },
];

describe("filterBrawlerRows", () => {
  it("역할로 거른다", () => {
    expect(filterBrawlerRows(ROWS, { role: "TANK", query: "" }).map((r) => r.brawler.name)).toEqual(["프랭크", "엘 프리모"]);
  });

  it("이름 일부로 거르고 앞뒤 공백은 무시한다", () => {
    expect(filterBrawlerRows(ROWS, { role: null, query: " 프리 " }).map((r) => r.brawler.name)).toEqual(["엘 프리모"]);
  });

  it("역할과 이름을 함께 건다", () => {
    expect(filterBrawlerRows(ROWS, { role: "SUPPORT", query: "콜" })).toEqual([]);
  });

  it("조건이 없으면 그대로다", () => {
    expect(filterBrawlerRows(ROWS, { role: null, query: "" })).toEqual(ROWS);
  });
});

describe("sortBrawlerRows", () => {
  const names = (rows: BrawlerStatRow[]) => rows.map((r) => r.brawler.name);

  it("티어 내림차순은 티어 점수가 큰 것부터, 같은 점수는 응답 순서를 지킨다", () => {
    const shuffled = [ROWS[3], ROWS[1], ROWS[2], ROWS[0]];
    expect(names(sortBrawlerRows(shuffled, { key: "tier", order: "descending" }))).toEqual([
      "팸",
      "콜트",
      "프랭크",
      "엘 프리모",
    ]);
  });

  it("티어 오름차순", () => {
    expect(names(sortBrawlerRows(ROWS, { key: "tier", order: "ascending" }))).toEqual([
      "엘 프리모",
      "프랭크",
      "콜트",
      "팸",
    ]);
  });

  it("승률 · 픽률 · 스타플레이어 · 전투로 정렬한다", () => {
    expect(names(sortBrawlerRows(ROWS, { key: "winRate", order: "ascending" }))).toEqual([
      "엘 프리모",
      "프랭크",
      "팸",
      "콜트",
    ]);
    expect(names(sortBrawlerRows(ROWS, { key: "pickRate", order: "descending" }))).toEqual([
      "엘 프리모",
      "콜트",
      "팸",
      "프랭크",
    ]);
    expect(names(sortBrawlerRows(ROWS, { key: "starPlayerRate", order: "descending" }))).toEqual([
      "콜트",
      "프랭크",
      "엘 프리모",
      "팸",
    ]);
    expect(names(sortBrawlerRows(ROWS, { key: "battleCount", order: "descending" }))).toEqual([
      "콜트",
      "팸",
      "프랭크",
      "엘 프리모",
    ]);
  });

  it("받은 배열을 바꾸지 않는다", () => {
    const copy = [...ROWS];
    sortBrawlerRows(ROWS, { key: "winRate", order: "ascending" });
    expect(ROWS).toEqual(copy);
  });
});

describe("밴률 정렬", () => {
  const names = (rows: BrawlerStatRow[]) => rows.map((r) => r.brawler.name);
  const withBan: BrawlerStatRow[] = [
    { ...ROWS[0], banRate: 0.2 },
    { ...ROWS[1], banRate: null },
    { ...ROWS[2], banRate: 0.6 },
    { ...ROWS[3], banRate: 0.2 },
  ];

  it("내림차순은 큰 것부터, 같은 값은 받은 순서, 없는 행은 끝", () => {
    expect(names(sortBrawlerRows(withBan, { key: "banRate", order: "descending" }))).toEqual(["프랭크", "콜트", "엘 프리모", "팸"]);
  });

  it("오름차순도 없는 행은 끝", () => {
    expect(names(sortBrawlerRows(withBan, { key: "banRate", order: "ascending" }))).toEqual(["콜트", "엘 프리모", "프랭크", "팸"]);
  });

  it("밴률 열이 없으면 밴률 정렬은 기본 정렬로 보인다", () => {
    expect(visibleBrawlerSort({ key: "banRate", order: "ascending" }, false)).toEqual(DEFAULT_BRAWLER_SORT);
    expect(visibleBrawlerSort({ key: "banRate", order: "ascending" }, true)).toEqual({ key: "banRate", order: "ascending" });
    expect(visibleBrawlerSort({ key: "winRate", order: "ascending" }, false)).toEqual({ key: "winRate", order: "ascending" });
  });
});

describe("toRowView", () => {
  it("표에 쓰는 글자 · 주소 · 그림으로 바꾼다", () => {
    expect(toRowView(ROWS[0])).toEqual({
      id: 16000001,
      href: "/brawlers/16000001",
      name: "콜트",
      rarity: "rare",
      roleName: "대미지 딜러",
      roleIconUrl: "/assets/icon_class_damage.svg",
      portraitUrl: "https://cdn.test/portrait/16000001.webp",
      tier: "S",
      winRate: "55.8%",
      pickRate: "9.4%",
      starPlayerRate: "18.2%",
      battles: "120,640",
      banRate: null,
    });
  });

  it("밴률 글자는 소수 한 자리 %, 0 은 0.0%, 없으면 null", () => {
    expect(toRowView({ ...ROWS[0], banRate: 0.636 }).banRate).toBe("63.6%");
    expect(toRowView({ ...ROWS[0], banRate: 0 }).banRate).toBe("0.0%");
    expect(toRowView(ROWS[0]).banRate).toBeNull();
  });
});

describe("hardestEnemies", () => {
  const enemy = (e: Brawler | null, winRate: number, battleCount = 2500): EnemyResultStatsItem => ({
    brawler: COLT,
    enemyBrawler: e,
    battleCount,
    pickRate: 0.01,
    winRate,
  });

  it("전투 하한은 상세 '상대하기 어려운 브롤러' 카드와 같은 2,000(데이터 공백 문서 2절, app/brawlers/[id]/_lib/matchupRows 와 같은 값)", () => {
    expect(MATCHUP_MIN_BATTLES).toBe(2000);
  });

  it("응답 순서(어려운 상대 먼저)의 앞 셋을 핀 링크로, 상대가 빠진 줄은 건너뛴다", () => {
    const items = [enemy(FRANK, 0.3), enemy(null, 0.31), enemy(PAM, 0.32), enemy(EL_PRIMO, 0.4), enemy(COLT, 0.45)];
    expect(hardestEnemies(items)).toEqual([
      { href: "/brawlers/16000020", name: "프랭크", imageUrl: "https://cdn.test/pin/16000020.webp" },
      { href: "/brawlers/16000016", name: "팸", imageUrl: "https://cdn.test/pin/16000016.webp" },
      { href: "/brawlers/16000010", name: "엘 프리모", imageUrl: "https://cdn.test/pin/16000010.webp" },
    ]);
  });

  it("전투 2,000 미만 줄은 거른다(상세와 같은 규칙): 표본이 적은 상대가 맨 앞에 서지 않는다", () => {
    const items = [enemy(FRANK, 0.2, 500), enemy(PAM, 0.3, 1999), enemy(EL_PRIMO, 0.35, 2000), enemy(COLT, 0.4)];
    expect(hardestEnemies(items).map((p) => p.name)).toEqual(["엘 프리모", "콜트"]);
  });

  it("없으면 빈 목록", () => {
    expect(hardestEnemies([])).toEqual([]);
  });
});

describe("역할", () => {
  it("셀렉트는 '전체 역할' 다음 탱커 · 대미지 딜러 · 어쌔신 · 저격수 · 투척수 · 컨트롤러 · 서포터", () => {
    expect(ROLE_OPTIONS.map((o) => o.label)).toEqual([
      "전체 역할",
      "탱커",
      "대미지 딜러",
      "어쌔신",
      "저격수",
      "투척수",
      "컨트롤러",
      "서포터",
    ]);
    expect(ROLE_OPTIONS[0].value).toBe("");
  });

  it("주소 값은 역할 이름(대문자)이고, 모르는 값은 전체(null)", () => {
    expect(parseRole("TANK")).toBe("TANK");
    expect(parseRole("tank")).toBe("TANK");
    expect(parseRole("")).toBeNull();
    expect(parseRole("HEALER")).toBeNull();
  });
});
