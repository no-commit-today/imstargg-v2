import type {
  BrawlerResponse,
  BrawlerRole,
  BuffyResponse,
  GadgetResponse,
  GearResponse,
  HyperChargeResponse,
  StarPowerResponse,
} from "@/domains/brawler/dto";
import type { BattleEventResponse } from "@/domains/event/dto";
import type { RankedRank } from "@/domains/enums/rankedRank";

// 모든 타입은 백엔드 com.imstargg.api.{도메인}.controller.response.* DTO와 동일.
// 백엔드 변경 시 이 파일과 매퍼만 수정한다.

// === Player ===
export interface PlayerResponse {
  tag: string;
  name: string;
  nameColor: string | null;
  iconId: number;
  iconImageUrl?: string | null;
  trophies: number;
  highestTrophies: number;
  expLevel: number;
  expPoints: number;
  qualifiedFromChampionshipChallenge: boolean;
  victories3vs3: number;
  victoriesSolo: number;
  victoriesDuo: number;
  bestRoboRumbleTime: number;
  bestTimeAsBigBrawler: number;
  totalPrestigeLevel: number;
  // 아래 새 필드는 프론트·백엔드가 따로 배포되므로 모두 선택이다.
  fame?: number;
  fameTierName?: string;
  fameTier?: FameTier | null;
  fameTierLevel?: number | null;
  fameTierImageUrl?: string | null;
  rankedSeasonId?: number;
  rankedRank?: RankedRank | null;
  rankedElo?: number;
  highestSeasonRankedRank?: RankedRank | null;
  highestSeasonRankedElo?: number;
  highestAllTimeRankedRank?: RankedRank | null;
  highestAllTimeRankedElo?: number;
  club: PlayerClubResponse | null;
}

export type FameTier =
  | "GLOBAL" | "LUNAR" | "MARTIAN" | "SATURNIAN"
  | "SOLAR" | "METEORIC" | "ALIEN" | "STARR_FORCE";

export interface PlayerClubResponse {
  tag: string;
  name: string;
}

export interface PlayerBrawlerItemResponse<T> {
  item: T;
  owned: boolean;
}

export interface PlayerBrawlerBuffiesResponse {
  gadget: PlayerBrawlerItemResponse<BuffyResponse>;
  starPower: PlayerBrawlerItemResponse<BuffyResponse>;
  hyperCharge: PlayerBrawlerItemResponse<BuffyResponse>;
}

export interface PlayerBrawlerResponse {
  brawler: BrawlerResponse | null;
  power: number;
  rank: number;
  trophies: number;
  highestTrophies: number;
  prestigeLevel: number;
  gadgets: PlayerBrawlerItemResponse<GadgetResponse>[];
  gears: PlayerBrawlerItemResponse<GearResponse>[];
  starPowers: PlayerBrawlerItemResponse<StarPowerResponse>[];
  hyperCharge: PlayerBrawlerItemResponse<HyperChargeResponse> | null;
  buffies: PlayerBrawlerBuffiesResponse | null;
}

// === Renewal ===
export type RenewalStatus =
  | "REQUESTED" | "PENDING" | "EXECUTING"
  | "COMPLETED" | "NOT_FOUND" | "FAILED";

export interface RenewalResponse {
  tag: string;
  status: RenewalStatus;
  progressing: boolean;
  canRenew: boolean;
  requestedAt: string;
  executedAt: string | null;
  completedAt: string | null;
  renewedAt: string | null;
}

// === Club ===
export type ClubType = "OPEN" | "INVITE_ONLY" | "CLOSED" | "UNKNOWN";

export type ClubMemberRole =
  | "PRESIDENT"
  | "VICE_PRESIDENT"
  | "SENIOR"
  | "MEMBER"
  | "UNKNOWN";

export interface ClubMemberResponse {
  tag: string;
  name: string;
  nameColor: string | null;
  role: ClubMemberRole | null;
  trophies: number;
  iconId: number;
  iconImageUrl?: string | null;
}

export interface ClubResponse {
  tag: string;
  name: string;
  description: string;
  type: ClubType | null;
  badgeId: number;
  badgeImageUrl?: string | null;
  requiredTrophies: number;
  trophies: number;
  members: ClubMemberResponse[];
}

// === Ranking ===
export interface RankingPlayerResponse {
  tag: string;
  name: string;
  nameColor: string | null;
  iconId: number;
  iconImageUrl?: string | null;
  clubName: string;
}

export interface PlayerRankingResponse {
  country: string;
  rank: number;
  player: RankingPlayerResponse;
  trophies: number;
  rankChange: number | null;
}

export interface BrawlerRankingResponse {
  country: string;
  brawlerId: number;
  rank: number;
  player: RankingPlayerResponse;
  trophies: number;
  rankChange: number | null;
}

export interface ClubRankingResponse {
  country: string;
  tag: string;
  name: string;
  badgeId: number;
  badgeImageUrl?: string | null;
  trophies: number;
  rank: number;
  memberCount: number;
  rankChange: number | null;
}

// === Statistics ===
export type StatsTierRangeDto =
  | "TROPHY_1000_PLUS" | "TROPHY_1500_PLUS" | "TROPHY_2000_PLUS"
  | "TROPHY_2500_PLUS" | "TROPHY_3000_PLUS"
  | "RANKED_MYTHIC_PLUS" | "RANKED_LEGENDARY_PLUS" | "RANKED_MASTERS_PLUS";

export interface StatisticsPatchResponse {
  /** yyyy-MM-dd */
  patchDate: string;
  lastBattleAt: string;
}

export type BrawlerTrophyRangeDto =
  | "TROPHY_500_PLUS" | "TROPHY_1000_PLUS" | "TROPHY_2000_PLUS" | "TROPHY_3000_PLUS";

export interface BrawlerResultStatisticsItemResponse {
  brawler: BrawlerResponse | null;
  battleCount: number;
  pickRate: number;
  winRate: number;
  starPlayerRate: number;
  tierScore: number;
  tier: string | null; // "S" | "A" | "B" | "C" | "D", 표본 부족이면 null
}

export interface BrawlerResultStatisticsResponse {
  totalBattleCount: number;
  items: BrawlerResultStatisticsItemResponse[];
}

export interface BrawlerRankStatisticsResponse {
  brawler: BrawlerResponse | null;
  totalBattleCount: number;
  averageRank: number;
}

export interface BrawlerPairResultStatisticsItemResponse {
  brawler: BrawlerResponse | null;
  pairBrawler: BrawlerResponse | null;
  battleCount: number;
  pickRate: number;
  winRate: number;
}

export interface BrawlerTrioResultStatisticsItemResponse {
  brawler: BrawlerResponse | null;
  pairBrawlers: (BrawlerResponse | null)[];
  battleCount: number;
  pickRate: number;
  winRate: number;
}

export interface BrawlerEnemyResultStatisticsItemResponse {
  brawler: BrawlerResponse | null;
  enemyBrawler: BrawlerResponse | null;
  battleCount: number;
  pickRate: number;
  winRate: number;
}

export interface BrawlerItemOwnershipStatisticsItemResponse {
  itemId: number;
  ownershipRate: number;
  ownerCount: number;
  totalCount: number;
}

export interface BrawlerBuffyOwnershipStatisticsItemResponse {
  buffyType: string;
  ownershipRate: number;
  ownerCount: number;
  totalCount: number;
}

export interface BrawlerItemOwnershipStatisticsResponse {
  gears: BrawlerItemOwnershipStatisticsItemResponse[];
  gadgets: BrawlerItemOwnershipStatisticsItemResponse[];
  starPowers: BrawlerItemOwnershipStatisticsItemResponse[];
  hyperCharges: BrawlerItemOwnershipStatisticsItemResponse[];
  buffies: BrawlerBuffyOwnershipStatisticsItemResponse[];
}

// === Player Statistics ===
export interface PlayerBrawlerStatisticsItemResponse {
  brawler: BrawlerResponse | null;
  totalBattleCount: number;
  victoryCount: number;
  defeatCount: number;
  drawCount: number;
  winRate: number;
}

export interface PlayerBrawlerStatisticsResponse {
  startBattleDate: string;
  endBattleDate: string;
  totalBattleCount: number;
  items: PlayerBrawlerStatisticsItemResponse[];
}

export interface PlayerBrawlerRoleStatisticsItemResponse {
  role: BrawlerRole;
  totalBattleCount: number;
  victoryCount: number;
  defeatCount: number;
  drawCount: number;
  winRate: number;
}

export interface PlayerBrawlerRoleStatisticsResponse {
  startBattleDate: string;
  endBattleDate: string;
  totalBattleCount: number;
  items: PlayerBrawlerRoleStatisticsItemResponse[];
}

// === Battle ===
export type BattleMode =
  | "KNOCKOUT" | "GEM_GRAB" | "HEIST" | "HOT_ZONE" | "SIEGE" | "BOUNTY"
  | "BRAWL_BALL" | "DUELS" | "SOLO_SHOWDOWN" | "DUO_SHOWDOWN" | "WIPEOUT"
  | "VOLLEY_BRAWL" | "TROPHY_THIEVES" | "BOSS_FIGHT" | "BIG_GAME" | "BASKET_BRAWL"
  | "ROBO_RUMBLE" | "PAYLOAD" | "TAKEDOWN" | "HUNTERS" | "BOT_DROP"
  | "HOLD_THE_TROPHY" | "UNKNOWN";

export type BattleType =
  | "RANKED" | "SOLO_RANKED" | "FRIENDLY" | "CHALLENGE"
  | "TOURNAMENT" | "CHAMPIONSHIP_CHALLENGE";

export type BattleResult = "VICTORY" | "DEFEAT" | "DRAW";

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
  result: BattleResult | null;
  duration: number | null;
  starPlayerTag: string | null;
  rank: number | null;
  trophyChange: number | null;
  teams: BattlePlayerResponse[][];
}
