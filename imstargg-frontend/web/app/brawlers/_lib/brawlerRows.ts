import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import type { BrawlerRole } from "@/domains/brawler/dto";
import { BRAWLER_ROLE_ORDER, roleIconUrl, roleLabel } from "@/domains/brawler/labels";
import type { BrawlerStatsRow } from "@/domains/statistics/brawlerRows";
import { hardMatchups } from "@/domains/statistics/matchupRows";
import type { EnemyResultStatsItem } from "@/domains/statistics/model";
import type { StatsTier } from "@/domains/statistics/tier";
import type { Rarity, SelectOption, TablePinItem } from "@/ds/components";
import { formatNumber, formatPercent } from "@/lib/format";
import { routes } from "@/lib/routes";

/** 표 한 줄에 쓰는 값(글자 · 주소 · 그림). */
export interface BrawlerRowView {
  id: number;
  href: string;
  name: string;
  rarity: Rarity | null;
  roleName: string;
  roleIconUrl: string | null;
  portraitUrl: string | null;
  tier: StatsTier;
  winRate: string;
  pickRate: string;
  starPlayerRate: string;
  battles: string;
  /** "63.6%". 값이 없으면 null. */
  banRate: string | null;
}

export function toRowView(row: BrawlerStatsRow): BrawlerRowView {
  const b = row.brawler;
  return {
    id: b.id,
    href: routes.brawler(b.id),
    name: b.name,
    rarity: brawlerRarityKey(b.rarity),
    roleName: roleLabel(b.role),
    roleIconUrl: roleIconUrl(b.role),
    portraitUrl: b.portraitImageUrl,
    tier: row.tier,
    winRate: formatPercent(row.winRate),
    pickRate: formatPercent(row.pickRate),
    starPlayerRate: formatPercent(row.starPlayerRate),
    battles: formatNumber(row.battleCount),
    banRate: row.banRate === null ? null : formatPercent(row.banRate),
  };
}

/** 상대하기 어려운 브롤러(모바일 펼친 행): 상세 '어려운 상대' 카드의 앞 셋을 핀으로. */
export function hardestEnemies(items: readonly EnemyResultStatsItem[], count = 3): TablePinItem[] {
  return hardMatchups(items)
    .slice(0, count)
    .map(({ members: [e] }) => ({ href: routes.brawler(e.id), name: e.name, imageUrl: e.pinImageUrl }));
}

/** 역할 셀렉트 옵션. 값 "" 이 전체(주소에서 뺀다). */
export const ROLE_OPTIONS: readonly SelectOption[] = [
  { value: "", label: "전체 역할" },
  ...BRAWLER_ROLE_ORDER.map((role) => ({ value: role, label: roleLabel(role) })),
];

/** 주소의 `role` 값. 모르는 값 · 빈 값은 전체(null). */
export function parseRole(value: string): BrawlerRole | null {
  const normalized = value.trim().toUpperCase();
  return (BRAWLER_ROLE_ORDER as readonly string[]).includes(normalized) ? (normalized as BrawlerRole) : null;
}
