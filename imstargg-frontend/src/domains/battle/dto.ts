import type { BrawlerResponse } from "@/domains/brawler/dto";
import type { BattleEventResponse } from "@/domains/event/dto";
import type { RankedRank } from "@/domains/enums/rankedRank";

export type BattleMode =
  | "KNOCKOUT" | "GEM_GRAB" | "HEIST" | "HOT_ZONE" | "SIEGE" | "BOUNTY"
  | "BRAWL_BALL" | "DUELS" | "SOLO_SHOWDOWN" | "DUO_SHOWDOWN" | "WIPEOUT"
  | "VOLLEY_BRAWL" | "TROPHY_THIEVES" | "BOSS_FIGHT" | "BIG_GAME" | "BASKET_BRAWL"
  | "ROBO_RUMBLE" | "PAYLOAD" | "TAKEDOWN" | "HUNTERS" | "BOT_DROP"
  | "HOLD_THE_TROPHY" | "UNKNOWN";

export type BattleType =
  | "RANKED" | "SOLO_RANKED" | "FRIENDLY" | "CHALLENGE"
  | "TOURNAMENT" | "CHAMPIONSHIP_CHALLENGE";

export type BattleResultDto = "VICTORY" | "DEFEAT" | "DRAW";

export interface BattlePlayerBrawlerResponse {
  brawler: BrawlerResponse | null;
  power: number;
  trophies: number | null;
  trophyChange: number | null;
}

export interface BattlePlayerResponse {
  tag: string;
  name: string;
  rankedRank: RankedRank | null;
  brawler: BattlePlayerBrawlerResponse;
}

export interface BattleResponse {
  battleTime: string;
  event: BattleEventResponse | null;
  mode: BattleMode;
  type: BattleType | null;
  result: BattleResultDto | null;
  duration: number | null;
  starPlayerTag: string | null;
  rank: number | null;
  trophyChange: number | null;
  teams: BattlePlayerResponse[][];
}
