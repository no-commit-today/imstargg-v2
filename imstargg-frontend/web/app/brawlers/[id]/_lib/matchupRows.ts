import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import type { MatchupRow } from "@/domains/statistics/matchupRows";
import type { Rarity } from "@/ds/components";
import { formatNumber, formatPercent } from "@/lib/format";
import { routes } from "@/lib/routes";

/** 카드에 보이는 줄 수. '전체 보기' 대화상자는 거른 줄 전부다. */
export const CARD_ROWS = 5;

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
