import type { BrawlerRarity, BrawlerRole } from "@/domains/brawler/dto";
import { roleIconUrl, roleLabel } from "@/domains/brawler/labels";
import type { Brawler } from "@/domains/brawler/model";
import type { PlayerBrawler } from "@/domains/player/model";
import type { PlayerBrawlerStatsItem } from "@/domains/statistics/player";
import type { RoleFilterCell, SelectOption } from "@/ds/components";
import { formatPercent } from "@/lib/format";
import type { TableSort } from "@/lib/sort";
import { ROLE_ORDER } from "./labels";

/*
 * 플레이어의 브롤러 탭: 보유 브롤러 × 그 시즌 통계(데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md` 2절 '보유 × 시즌 통계 조인').
 * 역할 칸도 이 줄들의 합이다(결정 기록 `design-mockups/project/docs/DECISIONS.md` 33장 '행의 역할로 더한 값'). 역할별 통계 API 는 부르지 않는다.
 */

export interface OwnedRow {
  brawler: Brawler;
  owned: PlayerBrawler;
  battles: number;
  victories: number;
  defeats: number;
  draws: number;
  /** 응답의 승률(승 ÷ 전체 전투). 전투가 없으면 null. */
  winRate: number | null;
}

/** 보유 브롤러 차례대로 시즌 통계를 브롤러 id 로 잇는다. 통계가 없으면(받는 중 · 실패) 모두 0전투. 브롤러가 빠진 줄은 뺀다. */
export function joinOwnedWithSeason(owned: readonly PlayerBrawler[], stats: readonly PlayerBrawlerStatsItem[] | null): OwnedRow[] {
  const byId = new Map<number, PlayerBrawlerStatsItem>();
  for (const item of stats ?? []) if (item.brawler) byId.set(item.brawler.id, item);
  const rows: OwnedRow[] = [];
  for (const o of owned) {
    if (!o.brawler) continue;
    const s = byId.get(o.brawler.id);
    const battles = s?.totalBattleCount ?? 0;
    rows.push({
      brawler: o.brawler,
      owned: o,
      battles,
      victories: s?.victoryCount ?? 0,
      defeats: s?.defeatCount ?? 0,
      draws: s?.drawCount ?? 0,
      winRate: s && battles > 0 ? s.winRate : null,
    });
  }
  return rows;
}

export type RoleValue = BrawlerRole | "";

/** 역할 칸 여덟(전체 + 역할 일곱, 디자인 시스템 차례). 승률 = 승 합 ÷ 전투 합(응답 승률과 같은 정의). */
export function roleCells(rows: readonly OwnedRow[]): RoleFilterCell<RoleValue>[] {
  const sum = (list: readonly OwnedRow[]) => {
    const battles = list.reduce((n, r) => n + r.battles, 0);
    const victories = list.reduce((n, r) => n + r.victories, 0);
    return { battles, winRate: battles === 0 ? null : formatPercent(victories / battles) };
  };
  return [
    { value: "", name: "전체", lineName: "전체 역할", iconUrl: null, ...sum(rows) },
    ...ROLE_ORDER.map((role) => ({
      value: role,
      name: roleLabel(role),
      iconUrl: roleIconUrl(role),
      ...sum(rows.filter((r) => r.brawler.role === role)),
    })),
  ];
}

/** 역할 · 이름(앞뒤 공백 · 대소문자 무시)으로 거른다. 순서는 그대로. */
export function filterOwnedRows(rows: readonly OwnedRow[], f: { role: BrawlerRole | null; query: string }): OwnedRow[] {
  const q = f.query.trim().toLowerCase();
  return rows.filter((r) => (f.role === null || r.brawler.role === f.role) && (q === "" || r.brawler.name.toLowerCase().includes(q)));
}

export type OwnedSortKey = "battles" | "winRate" | "trophies" | "power" | "rarity" | "name" | "latest";

export const DEFAULT_OWNED_SORT: TableSort<OwnedSortKey> = { key: "battles", order: "descending" };

/** 정렬 셀렉트(보드 일곱 가지, 결정 기록 33장 사람 결정 B). 표 머리 정렬 버튼도 같은 키를 쓴다. */
export const OWNED_SORT_OPTIONS: readonly SelectOption<OwnedSortKey>[] = [
  { value: "battles", label: "전투" },
  { value: "winRate", label: "승률" },
  { value: "trophies", label: "트로피" },
  { value: "power", label: "파워레벨" },
  { value: "rarity", label: "희귀도" },
  { value: "name", label: "이름" },
  { value: "latest", label: "최신순" },
];

const RARITY_ORDER: Record<BrawlerRarity, number> = {
  STARTING_BRAWLER: 0,
  RARE: 1,
  SUPER_RARE: 2,
  EPIC: 3,
  MYTHIC: 4,
  LEGENDARY: 5,
  ULTRA_LEGENDARY: 6,
};

function compareKey(a: OwnedRow, b: OwnedRow, key: OwnedSortKey): number {
  switch (key) {
    case "battles":
      return a.battles - b.battles;
    case "winRate":
      return (a.winRate ?? -1) - (b.winRate ?? -1);
    case "trophies":
      return a.owned.trophies - b.owned.trophies;
    case "power":
      return a.owned.power - b.owned.power;
    case "rarity":
      return RARITY_ORDER[a.brawler.rarity] - RARITY_ORDER[b.brawler.rarity];
    case "name":
      return a.brawler.name.localeCompare(b.brawler.name, "ko");
    case "latest":
      // 출시 순 값이 응답에 없어 브롤러 id 순으로 대신한다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절).
      return a.brawler.id - b.brawler.id;
  }
}

/**
 * 새 배열로 정렬한다. 이번 시즌 전투가 없는 줄은 어느 기준이든 끝에 둔다(README DataTable `data-dim`).
 * 같은 값이면 트로피, 그다음 브롤러 id 를 같은 방향으로 본다(기본 '전투 많은 순, 같으면 트로피 높은 순').
 */
export function sortOwnedRows(rows: readonly OwnedRow[], sort: TableSort<OwnedSortKey>): OwnedRow[] {
  const sign = sort.order === "descending" ? -1 : 1;
  return [...rows].sort((a, b) => {
    const dim = Number(a.battles === 0) - Number(b.battles === 0);
    if (dim !== 0) return dim;
    return (
      sign *
      (compareKey(a, b, sort.key) || compareKey(a, b, "trophies") || compareKey(a, b, "latest"))
    );
  });
}
