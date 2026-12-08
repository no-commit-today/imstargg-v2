import type { Battle, BattlePlayer } from "@/domains/battle/model";
import { isSameTag } from "@/lib/tag";

export type BattleOutcome = "win" | "loss" | "draw" | null;

export const SUMMARY_BATTLE_LIMIT = 25;

export function battleOutcome(b: Battle): BattleOutcome {
  if (b.result === "VICTORY") return "win";
  if (b.result === "DEFEAT") return "loss";
  if (b.result === "DRAW") return "draw";
  if (b.rank != null) {
    return b.rank <= Math.floor((b.teams.length - 1) / 2) ? "win" : "loss";
  }
  return null;
}

export interface BattleSummary {
  counted: number;
  wins: number;
  losses: number;
  winRate: number | null;
}

export function summarizeBattles(
  battles: Battle[],
  limit: number = SUMMARY_BATTLE_LIMIT,
): BattleSummary {
  let counted = 0;
  let wins = 0;
  let losses = 0;
  for (const b of battles.slice(0, limit)) {
    const outcome = battleOutcome(b);
    if (outcome === null) continue;
    counted += 1;
    if (outcome === "win") wins += 1;
    else if (outcome === "loss") losses += 1;
  }
  const decided = wins + losses;
  return { counted, wins, losses, winRate: decided === 0 ? null : wins / decided };
}

export function findPlayerInBattle(b: Battle, tag: string): BattlePlayer | null {
  for (const team of b.teams) {
    for (const p of team) {
      if (isSameTag(p.tag, tag)) return p;
    }
  }
  return null;
}
