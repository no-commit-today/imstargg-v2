import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import type { Brawler } from "@/domains/brawler/model";
import type { EnemyResultStatsItem, PairResultStatsItem, TrioResultStatsItem } from "@/domains/statistics/model";
import type { Rarity } from "@/ds/components";
import { formatNumber, formatPercent } from "@/lib/format";
import { routes } from "@/lib/routes";

/**
 * 상대 · 2인 목록에 남기는 전투 수 하한(데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md` 2절 '상대 · 짝 목록의 전투 2,000+ 거르기').
 * 서버는 30판 이상을 승률 차례(상대) · 수축 승률 차례(짝)로 주므로, 표본이 적은 줄이 맨 위에 서지 않게 화면이 거른다.
 * 화면에 이 기준을 풀어 쓰지 않는다(DataTable README '표 안에 산정 방식을 풀어 쓰지 않는다').
 */
export const MATCHUP_MIN_BATTLES = 2000;
/** 3인 목록의 전투 수 하한(시안 결정 기록 `design-mockups/project/docs/DECISIONS.md` 29장). 3인 조합은 줄마다 전투가 적다. */
export const TRIO_MIN_BATTLES = 300;
/** 카드에 보이는 줄 수. '전체 보기' 대화상자는 거른 줄 전부다. */
export const CARD_ROWS = 5;

/** 상대 · 조합 표 한 줄. members 는 상대 한 명, 팀원 한 명, 또는 3인의 짝 둘이다. */
export interface MatchupRow {
  key: string;
  members: Brawler[];
  winRate: number;
  battleCount: number;
}

/** 안정 정렬(같은 승률이면 받은 차례). */
function byWinRate(rows: MatchupRow[], order: "asc" | "desc"): MatchupRow[] {
  const sign = order === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => (a.winRate - b.winRate) * sign);
}

function enemyRows(items: readonly EnemyResultStatsItem[]): MatchupRow[] {
  const rows: MatchupRow[] = [];
  for (const i of items) {
    if (i.enemyBrawler === null || i.battleCount < MATCHUP_MIN_BATTLES) continue;
    rows.push({ key: String(i.enemyBrawler.id), members: [i.enemyBrawler], winRate: i.winRate, battleCount: i.battleCount });
  }
  return rows;
}

/** 상대하기 어려운 브롤러: 이 브롤러의 승률이 낮은 차례. */
export function hardMatchups(items: readonly EnemyResultStatsItem[]): MatchupRow[] {
  return byWinRate(enemyRows(items), "asc");
}

/** 상대하기 쉬운 브롤러: 이 브롤러의 승률이 높은 차례. */
export function easyMatchups(items: readonly EnemyResultStatsItem[]): MatchupRow[] {
  return byWinRate(enemyRows(items), "desc");
}

/** 함께하면 좋은 브롤러(2인): 조합 승률이 높은 차례. */
export function pairMatchups(items: readonly PairResultStatsItem[]): MatchupRow[] {
  const rows: MatchupRow[] = [];
  for (const i of items) {
    if (i.pairBrawler === null || i.battleCount < MATCHUP_MIN_BATTLES) continue;
    rows.push({ key: String(i.pairBrawler.id), members: [i.pairBrawler], winRate: i.winRate, battleCount: i.battleCount });
  }
  return byWinRate(rows, "desc");
}

/** 함께하면 좋은 3인 조합: 짝 둘이 다 있는 줄을 조합 승률이 높은 차례로 다시 정렬(데이터 공백 문서 2절). */
export function trioMatchups(items: readonly TrioResultStatsItem[]): MatchupRow[] {
  const rows: MatchupRow[] = [];
  for (const i of items) {
    if (i.pairBrawlers.length !== 2 || i.battleCount < TRIO_MIN_BATTLES) continue;
    rows.push({
      key: i.pairBrawlers.map((b) => b.id).join("-"),
      members: i.pairBrawlers,
      winRate: i.winRate,
      battleCount: i.battleCount,
    });
  }
  return byWinRate(rows, "desc");
}

export interface MatchupMemberView {
  id: number;
  href: string;
  name: string;
  rarity: Rarity | null;
  portraitUrl: string | null;
}

/** 표 한 줄의 글자 · 주소 · 그림. */
export interface MatchupRowView {
  key: string;
  /** 한 명이면 그 브롤러 상세(행 링크). 3인(짝 둘)은 갈 곳이 둘이라 행 링크 없이 members 마다 링크다(사람 요청 2026-12-19). */
  href: string | null;
  /** 이름. 짝 둘은 쉼표로 잇는다(BrawlerAvatar README). */
  name: string;
  members: MatchupMemberView[];
  winRate: string;
  battles: string;
}

export function toMatchupView(row: MatchupRow): MatchupRowView {
  return {
    key: row.key,
    href: row.members.length === 1 ? routes.brawler(row.members[0].id) : null,
    name: row.members.map((m) => m.name).join(", "),
    members: row.members.map((m) => ({ id: m.id, href: routes.brawler(m.id), name: m.name, rarity: brawlerRarityKey(m.rarity), portraitUrl: m.portraitImageUrl })),
    winRate: formatPercent(row.winRate),
    battles: formatNumber(row.battleCount),
  };
}
