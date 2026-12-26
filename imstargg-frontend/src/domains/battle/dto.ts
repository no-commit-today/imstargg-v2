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

/** 팀원의 전투 수치. */
export interface BattlePlayerStatsResponse {
  kills: number;
  deaths: number;
  damageDealt: number;
}

export interface BattlePlayerResponse {
  tag: string;
  name: string;
  rankedRank: RankedRank | null;
  brawler: BattlePlayerBrawlerResponse;
  /** 값이 없는 전투(쇼다운 · 듀얼 · 2026-11-20 전)는 null. core-api 1.9 까지의 응답에는 필드가 없다. */
  stats?: BattlePlayerStatsResponse | null;
  /** 이 팀원이 밴한 브롤러. 밴이 없거나 등록되지 않은 브롤러면 null. core-api 1.9 까지의 응답에는 필드가 없다. */
  bannedBrawler?: BrawlerResponse | null;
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
