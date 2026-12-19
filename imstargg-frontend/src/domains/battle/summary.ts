import type { Battle, BattlePlayer, BattleResult } from "@/domains/battle/model";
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
  /** 승 ÷ (승 + 패). 무승부만 있으면 null. */
  winRate: number | null;
}

export function summarizeBattles(
  battles: Battle[],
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
