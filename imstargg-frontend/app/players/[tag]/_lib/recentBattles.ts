import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import type { BrawlerRole } from "@/domains/brawler/dto";
import type { Brawler } from "@/domains/brawler/model";
import { BRAWLER_ROLE_ORDER, roleIconUrl, roleLabel } from "@/domains/brawler/labels";
import type { Battle, BattleResult } from "@/domains/battle/model";
import { modeLabel } from "@/domains/battle/modeLabels";
import { countedBattleResult, findPlayerInBattle, playerTrophyChange, summarizeBattles, SUMMARY_BATTLE_LIMIT } from "@/domains/battle/summary";
import type { EventModeKey } from "@/domains/event/modeKey";
import type { Rarity } from "@/ds/components";
import { formatPercentInt } from "@/lib/format";
import { routes } from "@/lib/routes";
import { decidedRate } from "./labels";

/*
 * 최근 25전투 요약 카드(README RecentSummary)와 모드별 승률 카드의 값. 모두 전투 첫 쪽에서 계산한다(데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md` 2절).
 * 센 전투(결과나 순위가 있는 전투, `summarizeBattles` 와 같은 기준)만 쓴다: 머리 줄 'N전투' 와 막대 · 줄의 합이 맞게.
 */

export interface TopBrawler {
  id: number;
  name: string;
  href: string;
  portraitUrl: string | null;
  rarity: Rarity | null;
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

type Counted = { battle: Battle; result: BattleResult };

function countedBattles(battles: readonly Battle[]): Counted[] {
  const out: Counted[] = [];
  for (const battle of battles.slice(0, SUMMARY_BATTLE_LIMIT)) {
    const result = countedBattleResult(battle);
    if (result !== null) out.push({ battle, result });
  }
  return out;
}

type Tally = { battles: number; victories: number; draws: number; defeats: number };

const EMPTY_TALLY: Tally = { battles: 0, victories: 0, draws: 0, defeats: 0 };

/** 승패 글자. 무승부는 있을 때만 사이에 적는다: 전투 수와 승패의 합이 어긋나 보이지 않게. */
function recordText({ victories, draws, defeats }: Omit<Tally, "battles">): string {
  return draws > 0 ? `${victories}승 ${draws}무 ${defeats}패` : `${victories}승 ${defeats}패`;
}

function bump(t: Tally, result: BattleResult): void {
  t.battles += 1;
  if (result === "victory") t.victories += 1;
  else if (result === "draw") t.draws += 1;
  else t.defeats += 1;
}

/** 많은 차례(같으면 먼저 나온 차례 — Map 은 넣은 차례를 지키고 sort 는 안정 정렬이다). */
function byCount<T>(map: Map<string, T & Tally>): [string, T & Tally][] {
  return [...map.entries()].sort((a, b) => b[1].battles - a[1].battles);
}

/** 요약 카드. 센 전투가 없으면 null(카드를 두지 않는다, README RecentSummary). */
export function toRecentSummary(battles: readonly Battle[], tag: string): RecentSummaryView | null {
  const counted = countedBattles(battles);
  if (counted.length === 0) return null;
  const summary = summarizeBattles(counted.map((c) => c.battle));

  const brawlers = new Map<string, Tally & { brawler: Brawler }>();
  const roles = new Map<BrawlerRole, number>();
  for (const { battle, result } of counted) {
    const b = findPlayerInBattle(battle, tag)?.brawler.brawler;
    if (!b) continue;
    const key = String(b.id);
    if (!brawlers.has(key)) brawlers.set(key, { ...EMPTY_TALLY, brawler: b });
    bump(brawlers.get(key)!, result);
    roles.set(b.role, (roles.get(b.role) ?? 0) + 1);
  }

  const tops = byCount(brawlers)
    .slice(0, 3)
    .map(([, t]): TopBrawler => {
      const b = t.brawler;
      return {
        id: b.id,
        name: b.name,
        href: routes.brawler(b.id),
        portraitUrl: b.portraitImageUrl,
        rarity: brawlerRarityKey(b.rarity),
        battles: t.battles,
        winRate: formatPercentInt(decidedRate(t.victories, t.defeats)),
        record: recordText(t),
      };
    });

  const changes = counted.map((c) => playerTrophyChange(c.battle, tag)).filter((n): n is number => n !== null);
  const max = Math.max(0, ...roles.values());
  return {
    counted: summary.counted,
    record: recordText(summary),
    winRate: summary.winRate,
    trophyChange: changes.length === 0 ? null : changes.reduce((sum, n) => sum + n, 0),
    tops,
    roles: BRAWLER_ROLE_ORDER.map((role) => {
      const count = roles.get(role) ?? 0;
      return {
        role,
        name: roleLabel(role),
        iconUrl: roleIconUrl(role),
        count,
        percent: max === 0 ? 0 : Math.round((count / max) * 100),
      };
    }),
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

const MODE_ROWS = 5;

/** 모드별 승률(보드 사이드 · 744 미만 접는 카드). 센 전투가 없으면 null. */
export function toModeWinRates(battles: readonly Battle[]): ModeWinRatesView | null {
  const counted = countedBattles(battles);
  if (counted.length === 0) return null;
  const modes = new Map<string, Tally & { name: string; modeKey: EventModeKey | null; iconUrl: string | null }>();
  for (const { battle, result } of counted) {
    const modeId = battle.event?.modeId ?? null;
    const key = modeId !== null ? String(modeId) : battle.mode;
    if (!modes.has(key)) {
      modes.set(key, {
        ...EMPTY_TALLY,
        name: battle.event?.modeName ?? modeLabel(battle.mode),
        modeKey: battle.event?.modeColorKey ?? null,
        iconUrl: battle.event?.modeIconUrl ?? null,
      });
    }
    bump(modes.get(key)!, result);
  }
  const sorted = byCount(modes);
  const rest = sorted.slice(MODE_ROWS);
  return {
    rows: sorted.slice(0, MODE_ROWS).map(([key, m]) => ({
      key,
      name: m.name,
      modeKey: m.modeKey,
      iconUrl: m.iconUrl,
      battles: m.battles,
      winRate: formatPercentInt(decidedRate(m.victories, m.defeats)),
    })),
    rest: rest.length === 0 ? null : { modes: rest.length, battles: rest.reduce((sum, [, m]) => sum + m.battles, 0) },
  };
}
