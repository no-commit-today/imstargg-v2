import type { BrawlerRarity, BrawlerRole } from "@/domains/brawler/dto";
import { filterBrawlers } from "@/domains/brawler/filters";
import { ROLE_LABEL_KO, ROLE_META } from "@/domains/brawler/labels";
import type { Brawler } from "@/domains/brawler/model";
import type { BrawlerResultStatsItem, EnemyResultStatsItem } from "@/domains/statistics/model";
import { compareBrawlerTier } from "@/domains/statistics/sort";
import type { StatsTier } from "@/domains/statistics/tier";
import type { Rarity, SelectOption, TableSort, TablePinItem } from "@/ds/components";
import { formatNumber, formatPercent } from "@/lib/format";
import { routes } from "@/lib/routes";

/** 표 한 줄: 등급 있는 1인 통계 × 브롤러 기준정보. 정렬 · 거르기는 이 값으로 한다. */
export interface BrawlerStatRow {
  brawler: Brawler;
  tier: StatsTier;
  tierScore: number;
  winRate: number;
  pickRate: number;
  battleCount: number;
}

/**
 * 1인 통계를 응답 순서대로 브롤러에 잇는다. 등급이 없는 행(표본 부족, 기준값은 서버에만 있다)과 브롤러가 빠진 행은 뺀다.
 * 브롤러는 목록(기준정보)의 값을 쓰고, 목록에 아직 없으면 통계에 실린 값을 쓴다.
 */
export function joinBrawlerRows(brawlers: readonly Brawler[], items: readonly BrawlerResultStatsItem[]): BrawlerStatRow[] {
  const byId = new Map(brawlers.map((b) => [b.id, b]));
  const rows: BrawlerStatRow[] = [];
  for (const item of items) {
    if (item.tier === null || item.brawler === null) continue;
    rows.push({
      brawler: byId.get(item.brawler.id) ?? item.brawler,
      tier: item.tier,
      tierScore: item.tierScore,
      winRate: item.winRate,
      pickRate: item.pickRate,
      battleCount: item.battleCount,
    });
  }
  return rows;
}

export interface BrawlerRowFilter {
  /** null 이면 전체 역할. */
  role: BrawlerRole | null;
  /** 이름 일부. 앞뒤 공백은 무시한다. */
  query: string;
}

export function filterBrawlerRows(rows: readonly BrawlerStatRow[], filter: BrawlerRowFilter): BrawlerStatRow[] {
  if (filter.role === null && filter.query.trim() === "") return [...rows];
  const keep = new Set(
    filterBrawlers(
      rows.map((r) => r.brawler),
      { role: filter.role ?? undefined, search: filter.query },
    ).map((b) => b.id),
  );
  return rows.filter((r) => keep.has(r.brawler.id));
}

export type BrawlerSortKey = "tier" | "winRate" | "pickRate" | "battleCount";

/** 처음 정렬: 티어 내림차순(보드의 티어 열 `aria-sort="descending"`). */
export const DEFAULT_BRAWLER_SORT: TableSort<BrawlerSortKey> = { key: "tier", direction: "descending" };

/** 정렬한 새 배열. 같은 값끼리는 받은 순서(응답 순서)를 지킨다. */
export function sortBrawlerRows(rows: readonly BrawlerStatRow[], sort: TableSort<BrawlerSortKey>): BrawlerStatRow[] {
  const sign = sort.direction === "descending" ? -1 : 1;
  const compare = (a: BrawlerStatRow, b: BrawlerStatRow): number => {
    switch (sort.key) {
      case "tier":
        return compareBrawlerTier(a, b, sort.direction === "descending" ? "DESC" : "ASC");
      case "winRate":
        return (a.winRate - b.winRate) * sign;
      case "pickRate":
        return (a.pickRate - b.pickRate) * sign;
      case "battleCount":
        return (a.battleCount - b.battleCount) * sign;
    }
  };
  return [...rows].sort(compare);
}

// BrawlerAvatar README 의 희귀도 대응
const RARITY: Record<BrawlerRarity, Rarity> = {
  STARTING_BRAWLER: "starting",
  RARE: "rare",
  SUPER_RARE: "super-rare",
  EPIC: "epic",
  MYTHIC: "mythic",
  LEGENDARY: "legendary",
  ULTRA_LEGENDARY: "ultra",
};

/** 표 한 줄에 쓰는 값(글자 · 주소 · 그림). 응답에 없는 값(데스크탑 '상대하기 어려운 3명' 묶음)은 두지 않는다. */
export interface BrawlerRowView {
  id: number;
  href: string;
  name: string;
  rarity: Rarity;
  /** 역할 이름: 화면에 쓰지 않고 아이콘의 alt · title 이다. */
  roleName: string;
  roleIconUrl: string;
  portraitUrl: string | null;
  tier: StatsTier;
  winRate: string;
  pickRate: string;
  battles: string;
}

export function toRowView(row: BrawlerStatRow): BrawlerRowView {
  const b = row.brawler;
  return {
    id: b.id,
    href: routes.brawler(b.id),
    name: b.name,
    rarity: RARITY[b.rarity],
    roleName: ROLE_LABEL_KO[b.role],
    roleIconUrl: `/assets/${ROLE_META[b.role].icon}`,
    portraitUrl: b.portraitImageUrl,
    tier: row.tier,
    winRate: formatPercent(row.winRate),
    pickRate: formatPercent(row.pickRate),
    battles: formatNumber(row.battleCount),
  };
}

/**
 * 상대 줄에 남기는 전투 수 하한(데이터 공백 문서 2절 '상대 · 짝 목록의 전투 2,000+ 거르기'). 상세 `app/brawlers/[id]/_lib/matchupRows`
 * 의 같은 이름 상수와 같은 값이어야 한다(어긋나면 목록과 상세의 '상대하기 어려운 브롤러'가 달라진다 — 두 테스트가 값을 고정한다).
 * 화면 `_lib` 의 작은 상수라 복제한다(중복 > 추상화).
 */
export const MATCHUP_MIN_BATTLES = 2000;

/**
 * 상대하기 어려운 브롤러(모바일 펼친 행): 응답 순서(서버가 어려운 상대부터 준다)의 앞 셋. 상대가 빠진 줄과 전투가 하한보다 적은 줄은
 * 건너뛴다(상세와 같은 규칙).
 */
export function hardestEnemies(items: readonly EnemyResultStatsItem[], count = 3): TablePinItem[] {
  const pins: TablePinItem[] = [];
  for (const item of items) {
    if (pins.length >= count) break;
    const e = item.enemyBrawler;
    if (e === null || item.battleCount < MATCHUP_MIN_BATTLES) continue;
    pins.push({ href: routes.brawler(e.id), name: e.name, imageUrl: e.pinImageUrl });
  }
  return pins;
}

/** 역할 셀렉트 순서(RoleFilter README 와 같은 한 가지 순서). */
const ROLE_ORDER: readonly BrawlerRole[] = [
  "TANK",
  "DAMAGE_DEALER",
  "ASSASSIN",
  "MARKSMAN",
  "ARTILLERY",
  "CONTROLLER",
  "SUPPORT",
];

/** 역할 셀렉트 옵션. 값 "" 이 전체(주소에서 뺀다). */
export const ROLE_OPTIONS: readonly SelectOption[] = [
  { value: "", label: "전체 역할" },
  ...ROLE_ORDER.map((role) => ({ value: role, label: ROLE_LABEL_KO[role] })),
];

/** 주소의 `role` 값. 모르는 값 · 빈 값은 전체(null). */
export function parseRole(value: string): BrawlerRole | null {
  const normalized = value.trim().toUpperCase();
  return (ROLE_ORDER as readonly string[]).includes(normalized) ? (normalized as BrawlerRole) : null;
}
