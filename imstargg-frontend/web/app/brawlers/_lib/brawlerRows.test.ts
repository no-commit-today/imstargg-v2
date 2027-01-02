import { describe, expect, it } from "vitest";
import type { Brawler } from "@/domains/brawler/model";
import type { BrawlerStatsRow } from "@/domains/statistics/brawlerRows";
import type { EnemyResultStatsItem } from "@/domains/statistics/model";
import { hardestEnemies, parseRole, ROLE_OPTIONS, toRowView } from "./brawlerRows";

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

const COLT = brawler(16000001, "콜트");
const PAM = brawler(16000016, "팸", "SUPPORT");
const FRANK = brawler(16000020, "프랭크", "TANK");
const EL_PRIMO = brawler(16000010, "엘 프리모", "TANK");

const ROWS: BrawlerStatsRow[] = [
  { brawler: COLT, tier: "S", tierScore: 80, winRate: 0.558, pickRate: 0.094, starPlayerRate: 0.182, battleCount: 120640, banRate: null },
];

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
