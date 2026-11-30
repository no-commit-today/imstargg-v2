// 모든 타입은 백엔드 com.imstargg.core.api.controller.v1.response.* DTO와 동일.
// 백엔드 변경 시 이 파일과 매퍼만 수정한다.

export interface ListResponse<T> {
  content: T[];
}

export interface SliceResponse<T> {
  content: T[];
  hasNext: boolean;
}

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

// === Brawler ===
export type BrawlerRarity =
  | "STARTING_BRAWLER" | "RARE" | "SUPER_RARE" | "EPIC"
  | "MYTHIC" | "LEGENDARY" | "ULTRA_LEGENDARY";

export type GearRarity = "SUPER_RARE" | "EPIC" | "MYTHIC";

export type BrawlerRole =
  | "DAMAGE_DEALER" | "TANK" | "MARKSMAN" | "ASSASSIN"
  | "SUPPORT" | "CONTROLLER" | "ARTILLERY";

export type BuffyType = "MYTHIC_GEAR" | string;

export interface BuffyResponse {
  type: BuffyType;
  imageUrl: string | null;
}

export interface BuffiesResponse {
  gadget: BuffyResponse;
  starPower: BuffyResponse;
  hyperCharge: BuffyResponse;
}

export type Language = "ko" | "en";
/** 백엔드는 번역이 없는 언어를 키째 뺀다. */
export type MessagesResponse = Partial<Record<Language, string>>;

export interface GadgetResponse { id: number; name: MessagesResponse; imageUrl: string | null; buffyStateImageUrl?: string | null; }
export interface GearResponse { id: number; name: MessagesResponse; rarity: GearRarity; imageUrl: string | null; }
export interface StarPowerResponse { id: number; name: MessagesResponse; imageUrl: string | null; buffyStateImageUrl?: string | null; }
export interface HyperChargeResponse { id: number; name: MessagesResponse; imageUrl: string | null; buffyStateImageUrl?: string | null; }

export interface BrawlerResponse {
  id: number;
  name: MessagesResponse;
  rarity: BrawlerRarity;
  role: BrawlerRole;
  portraitImageUrl: string | null;
}

export interface BrawlerItemsResponse {
  gadgets: GadgetResponse[];
  gears: GearResponse[];
  starPowers: StarPowerResponse[];
  hyperCharge: HyperChargeResponse | null;
  buffies: BuffiesResponse | null;
}

export interface BrawlerWithItemsResponse {
  brawler: BrawlerResponse;
  items: BrawlerItemsResponse;
}

/**
 * 브롤러 정보 문서(판 1). 백엔드는 겉의 네 키만 확인하고 속은 그대로 내려 주므로
 * 모든 키가 선택이다. 모양은 `.claude/skills/brawler-info/references/document.md`.
 */
export interface BrawlerInfoResponse {
  brawlStarsId?: number;
  documentVersion?: number;
  gameVersion?: string;
  level?: number;
  description?: BrawlerInfoSentenceResponse;
  health?: number | null;
  movementSpeed?: MessagesResponse | null;
  attack?: BrawlerInfoSkillResponse;
  super?: BrawlerInfoSkillResponse;
  gadgets?: BrawlerInfoGadgetResponse[];
  starPowers?: BrawlerInfoStarPowerResponse[];
  hyperCharge?: BrawlerInfoHyperChargeResponse | null;
}

/** 글 토막(`text`) 또는 빈칸 토막(`placeholder`). */
export interface BrawlerInfoSegmentResponse {
  text?: string;
  placeholder?: string;
  emphasis?: boolean;
}

/** 한 언어에 문장이 없으면 `segments` 에서 그 언어 키가 빠진다. 값의 null 은 모름이다. */
export interface BrawlerInfoSentenceResponse {
  segments?: Partial<Record<Language, BrawlerInfoSegmentResponse[]>>;
  values?: Record<string, number | null>;
}

export interface BrawlerInfoFigureResponse {
  name?: MessagesResponse;
  value?: number | MessagesResponse | null;
}

export interface BrawlerInfoSkillResponse {
  name?: MessagesResponse;
  description?: BrawlerInfoSentenceResponse;
  figures?: BrawlerInfoFigureResponse[];
}

/** 버피가 적용된 상태의 문장과 값. `cooldown`·`duration` 은 그 아이템에 있을 때만 온다. */
export interface BrawlerInfoBuffyResponse {
  description?: BrawlerInfoSentenceResponse;
  difference?: BrawlerInfoSentenceResponse;
  cooldown?: number | null;
  duration?: number | null;
}

export interface BrawlerInfoGadgetResponse {
  brawlStarsId?: number;
  description?: BrawlerInfoSentenceResponse;
  cooldown?: number | null;
  buffy?: BrawlerInfoBuffyResponse;
}

export interface BrawlerInfoStarPowerResponse {
  brawlStarsId?: number;
  description?: BrawlerInfoSentenceResponse;
  buffy?: BrawlerInfoBuffyResponse;
}

export interface BrawlerInfoHyperChargeResponse {
  brawlStarsId?: number;
  description?: BrawlerInfoSentenceResponse;
  duration?: number | null;
  speedPercent?: number | null;
  damagePercent?: number | null;
  shieldPercent?: number | null;
  buffy?: BrawlerInfoBuffyResponse;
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

// === BattleEvent ===
export type BattleEventModeResultType = "RESULT" | "RANK";

export interface BattleEventModeResponse {
  id: number;
  name: MessagesResponse;
  iconImageUrl: string | null;
  /** 통계 수집 유형. 통계를 모으지 않는 모드는 본래 결과형이어도 null. */
  resultType: BattleEventModeResultType | null;
}

export interface BattleEventResponse {
  id: number;
  mode: BattleEventModeResponse | null;
  mapName: MessagesResponse;
  /** 게임 API 가 주는 맵 이름. mapName 에 고를 언어가 없을 때 마지막으로 쓴다. */
  brawlStarsMapName: string | null;
}

export interface RotationBattleEventResponse {
  event: BattleEventResponse;
  startTime: string;  // OffsetDateTime serialized as ISO 8601
  endTime: string;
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

// === Season ===
export interface BrawlPassSeasonResponse {
  number: number;
  startAt: string;
  endAt: string;
}

export interface RankedSeasonResponse {
  id: number;
  startAt: string;
  endAt: string;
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

export type RankedRank =
  | "BRONZE_1" | "BRONZE_2" | "BRONZE_3"
  | "SILVER_1" | "SILVER_2" | "SILVER_3"
  | "GOLD_1" | "GOLD_2" | "GOLD_3"
  | "DIAMOND_1" | "DIAMOND_2" | "DIAMOND_3"
  | "MYTHIC_1" | "MYTHIC_2" | "MYTHIC_3"
  | "LEGENDARY_1" | "LEGENDARY_2" | "LEGENDARY_3"
  | "MASTERS_1" | "MASTERS_2" | "MASTERS_3"
  | "PRO";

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
