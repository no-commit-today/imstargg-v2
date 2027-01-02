import { brawlerRarityKey, type BrawlerRarityKey } from "@/domains/brawler/rarityKey";
import type { BrawlerRole } from "@/domains/brawler/dto";
import { roleIconUrl, roleLabel } from "@/domains/brawler/labels";
import type { Battle } from "@/domains/battle/model";
import { resultCountText, summarizeModes, summarizeRecentBattles } from "@/domains/battle/summary";
import type { EventModeKey } from "@/domains/event/modeKey";
import { formatPercentInt } from "@/lib/format";
import { routes } from "@/lib/routes";

/*
 * 최근 25전투 요약 카드(README RecentSummary)와 모드별 승률 카드의 값. 모두 전투 첫 쪽에서 계산한다(데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md` 2절).
 * 센 전투(결과나 순위가 있는 전투, `summarizeBattles` 와 같은 기준)만 쓴다: 머리 줄 'N전투' 와 막대 · 줄의 합이 맞게.
 */

export interface TopBrawler {
  id: number;
  name: string;
  href: string;
  portraitUrl: string | null;
  rarity: BrawlerRarityKey | null;
  battles: number;
  winRate: string;
  record: string;
}

export interface RoleBar {
  role: BrawlerRole;
  name: string;
  iconUrl: string | null;
  count: number;
  /** 막대 높이(가장 많은 역할 = 100). */
  percent: number;
}

export interface RecentSummaryView {
  counted: number;
  /** '7승 4무 10패'. 무승부가 없으면 '15승 10패'. */
  record: string;
  /** 승 ÷ (승 + 패). 둘 다 0 이면 null. */
  winRate: number | null;
  /** 센 전투의 트로피 변동 합. 트로피가 걸린 판이 없으면 null 이고 머리 줄에 두지 않는다. */
  trophyChange: number | null;
  tops: TopBrawler[];
  roles: RoleBar[];
}

/** 요약 카드. 센 전투가 없으면 null(카드를 두지 않는다, README RecentSummary). */
export function toRecentSummary(battles: readonly Battle[], tag: string): RecentSummaryView | null {
  const summary = summarizeRecentBattles(battles, tag);
  if (summary === null) return null;
  const max = Math.max(0, ...summary.roles.map((r) => r.counted));
  return {
    counted: summary.counted,
    record: resultCountText(summary),
    winRate: summary.winRate,
    trophyChange: summary.trophyChange,
    tops: summary.topBrawlers.map((t) => ({
      id: t.brawler.id,
      name: t.brawler.name,
      href: routes.brawler(t.brawler.id),
      portraitUrl: t.brawler.portraitImageUrl,
      rarity: brawlerRarityKey(t.brawler.rarity),
      battles: t.counted,
      winRate: formatPercentInt(t.winRate),
      record: resultCountText(t),
    })),
    roles: summary.roles.map(({ role, counted }) => ({
      role,
      name: roleLabel(role),
      iconUrl: roleIconUrl(role),
      count: counted,
      percent: max === 0 ? 0 : Math.round((counted / max) * 100),
    })),
  };
}

export interface ModeRow {
  /** 묶는 열쇠: 이벤트 모드 번호, 이벤트가 없으면 전투 모드. */
  key: string;
  name: string;
  modeKey: EventModeKey | null;
  iconUrl: string | null;
  battles: number;
  winRate: string;
}

export interface ModeWinRatesView {
  rows: ModeRow[];
  /** 다섯 줄 밖 모드: '그 외 n개 모드 · m전투'. 없으면 null. */
  rest: { modes: number; battles: number } | null;
}

/** 모드별 승률(보드 사이드 · 744 미만 접는 카드). 센 전투가 없으면 null. */
export function toModeWinRates(battles: readonly Battle[]): ModeWinRatesView | null {
  const summary = summarizeModes(battles);
  if (summary === null) return null;
  const { modes, rest } = summary;
  return {
    rows: modes.map((m) => ({
      key: m.key,
      name: m.name,
      modeKey: m.colorKey,
      iconUrl: m.iconUrl,
      battles: m.counted,
      winRate: formatPercentInt(m.winRate),
    })),
    rest: rest === null ? null : { modes: rest.modes, battles: rest.counted },
  };
}
