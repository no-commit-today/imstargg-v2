import type { Battle, BattlePlayer, BattleResult } from "@/domains/battle/model";
import { modeLabel } from "@/domains/battle/modeLabels";
import type { BrawlerRole } from "@/domains/brawler/dto";
import { BRAWLER_ROLE_ORDER } from "@/domains/brawler/labels";
import type { Brawler } from "@/domains/brawler/model";
import type { EventModeKey } from "@/domains/event/modeKey";
import { isSameTag } from "@/lib/tag";

export const SUMMARY_BATTLE_LIMIT = 25;

/** 승패로 센 결과: 결과형은 응답 그대로, 순위형은 윗 절반이면 승리 · 아니면 패배. 셀 수 없으면 null. */
export function countedBattleResult(b: Battle): BattleResult | null {
  if (b.result !== null) return b.result;
  if (b.rank != null) {
    return b.rank <= Math.floor((b.teams.length - 1) / 2) ? "victory" : "defeat";
  }
  return null;
}

export interface BattleSummary {
  counted: number;
  victories: number;
  draws: number;
  defeats: number;
  /** 승 ÷ (승 + 패). 무승부만 있으면 null(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절: 무승부는 승패에서 뺀다). */
  winRate: number | null;
}

export function summarizeBattles(
  battles: readonly Battle[],
  limit: number = SUMMARY_BATTLE_LIMIT,
): BattleSummary {
  let counted = 0;
  let victories = 0;
  let draws = 0;
  let defeats = 0;
  for (const b of battles.slice(0, limit)) {
    const result = countedBattleResult(b);
    if (result === null) continue;
    counted += 1;
    if (result === "victory") victories += 1;
    else if (result === "draw") draws += 1;
    else defeats += 1;
  }
  const decided = victories + defeats;
  return { counted, victories, draws, defeats, winRate: decided === 0 ? null : victories / decided };
}

export function findPlayerInBattle(b: Battle, tag: string): BattlePlayer | null {
  for (const team of b.teams) {
    for (const p of team) {
      if (isSameTag(p.tag, tag)) return p;
    }
  }
  return null;
}

/**
 * 그 플레이어의 트로피 변동. 듀얼은 전투에 값이 없고 브롤러마다 있어(한 사람이 같은 태그로 셋) 그 합이다.
 * 합이 0 이면 null: 친선 듀얼은 브롤러마다 0 으로 온다.
 */
export function playerTrophyChange(b: Battle, tag: string): number | null {
  if (b.trophyChange !== null) return b.trophyChange;
  const mine = b.teams.flat().filter((p) => isSameTag(p.tag, tag));
  return mine.reduce((sum, p) => sum + (p.brawler.trophyChange ?? 0), 0) || null;
}

/** 승패 글자: '7승 4무 10패'. 무승부는 있을 때만 사이에 적는다: 전투 수와 승패의 합이 어긋나 보이지 않게. */
export function resultCountText({ victories, draws, defeats }: Pick<BattleSummary, "victories" | "draws" | "defeats">): string {
  return draws > 0 ? `${victories}승 ${draws}무 ${defeats}패` : `${victories}승 ${defeats}패`;
}

/** 앞의 25판에서 센 전투(결과나 순위가 있는 전투). 자른 뒤에 거른다. */
function countedBattles(battles: readonly Battle[]): Battle[] {
  return battles.slice(0, SUMMARY_BATTLE_LIMIT).filter((b) => countedBattleResult(b) !== null);
}

/** 열쇠마다 묶어 많은 차례로(같으면 먼저 나온 차례 — Map 은 넣은 차례를 지키고 sort 는 안정 정렬이다). 열쇠가 null 이면 뺀다. */
function groupByCount(battles: readonly Battle[], keyOf: (b: Battle) => string | null): [string, Battle[]][] {
  const groups = new Map<string, Battle[]>();
  for (const b of battles) {
    const key = keyOf(b);
    if (key === null) continue;
    const group = groups.get(key);
    if (group) group.push(b);
    else groups.set(key, [b]);
  }
  return [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
}

export interface BrawlerBattleSummary extends BattleSummary {
  brawler: Brawler;
}

/** 최근 25전투 요약. 센 전투만 쓴다: 전투 수와 브롤러 · 역할의 합이 맞게. */
export interface RecentBattleSummary extends BattleSummary {
  /** 센 전투의 트로피 변동 합. 트로피가 걸린 판이 없으면 null. */
  trophyChange: number | null;
  /** 많이 쓴 브롤러 셋. */
  topBrawlers: BrawlerBattleSummary[];
  /** 역할 일곱의 전투 수(`BRAWLER_ROLE_ORDER` 차례). 쓰지 않은 역할은 0. */
  roles: { role: BrawlerRole; counted: number }[];
}

const TOP_BRAWLERS = 3;

/** 센 전투가 없으면 null. */
export function summarizeRecentBattles(battles: readonly Battle[], tag: string): RecentBattleSummary | null {
  const counted = countedBattles(battles);
  if (counted.length === 0) return null;
  const brawlerIn = (b: Battle) => findPlayerInBattle(b, tag)?.brawler.brawler ?? null;
  const changes = counted.map((b) => playerTrophyChange(b, tag)).filter((n): n is number => n !== null);
  const roles = counted.map((b) => brawlerIn(b)?.role);
  return {
    ...summarizeBattles(counted),
    trophyChange: changes.length === 0 ? null : changes.reduce((sum, n) => sum + n, 0),
    topBrawlers: groupByCount(counted, (b) => brawlerIn(b)?.id.toString() ?? null)
      .slice(0, TOP_BRAWLERS)
      .map(([, group]) => ({ ...summarizeBattles(group), brawler: brawlerIn(group[0])! })),
    roles: BRAWLER_ROLE_ORDER.map((role) => ({ role, counted: roles.filter((r) => r === role).length })),
  };
}

export interface ModeBattleSummary extends BattleSummary {
  /** 묶는 열쇠: 이벤트 모드 번호, 이벤트가 없으면 전투 모드. */
  key: string;
  name: string;
  colorKey: EventModeKey | null;
  iconUrl: string | null;
}

export interface ModeBattleSummaries {
  /** 전투가 많은 다섯 모드. */
  modes: ModeBattleSummary[];
  /** 다섯 밖의 모드 수와 전투 수. 없으면 null. */
  rest: { modes: number; counted: number } | null;
}

const TOP_MODES = 5;

/** 최근 25전투의 모드별 요약. 센 전투가 없으면 null. */
export function summarizeModes(battles: readonly Battle[]): ModeBattleSummaries | null {
  const groups = groupByCount(countedBattles(battles), (b) => b.event?.modeId?.toString() ?? b.mode);
  if (groups.length === 0) return null;
  const rest = groups.slice(TOP_MODES);
  return {
    modes: groups.slice(0, TOP_MODES).map(([key, group]) => {
      const { event, mode } = group[0];
      return {
        ...summarizeBattles(group),
        key,
        name: event?.modeName ?? modeLabel(mode),
        colorKey: event?.modeColorKey ?? null,
        iconUrl: event?.modeIconUrl ?? null,
      };
    }),
    rest: rest.length === 0 ? null : { modes: rest.length, counted: rest.reduce((sum, [, group]) => sum + group.length, 0) },
  };
}
