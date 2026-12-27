import type { BrawlerResponse } from "@/domains/brawler/dto";

// 백엔드 com.imstargg.api.statistics.controller.response.* DTO와 동일.

// === Stats ===
export type StatsTierRangeDto =
  | "TROPHY_1000_PLUS" | "TROPHY_1500_PLUS" | "TROPHY_2000_PLUS"
  | "TROPHY_2500_PLUS" | "TROPHY_3000_PLUS"
  | "RANKED_MYTHIC_PLUS" | "RANKED_LEGENDARY_PLUS" | "RANKED_MASTERS_PLUS";

export interface StatsPatchResponse {
  /** yyyy-MM-dd */
  patchDate: string;
  lastBattleAt: string;
}

export type BrawlerTrophyRangeDto =
  | "TROPHY_500_PLUS" | "TROPHY_1000_PLUS" | "TROPHY_2000_PLUS" | "TROPHY_3000_PLUS";

export interface BrawlerResultStatsItemResponse {
  brawler: BrawlerResponse | null;
  battleCount: number;
  pickRate: number;
  winRate: number;
  starPlayerRate: number;
  tierScore: number;
  tier: string | null; // "S" | "A" | "B" | "C" | "D", 표본 부족이면 null
  banRate?: number | null; // 0.0 ~ 1.0. 밴 전투가 없는 범위면 null
}

export interface BrawlerResultStatsResponse {
  totalBattleCount: number;
  items: BrawlerResultStatsItemResponse[];
}

export interface BrawlerRankStatsResponse {
  brawler: BrawlerResponse | null;
  totalBattleCount: number;
  averageRank: number;
}

/** 한 브롤러의 이벤트별 결과형 통계 한 줄. 전투가 모자란 이벤트는 서버가 뺀다. 이름 · 모드는 없다(이벤트 목록에 번호로 잇는다). */
export interface BrawlerEventResultStatsItemResponse {
  eventId: number;
  battleCount: number;
  winRate: number;
}

export interface BrawlerPairResultStatsItemResponse {
  brawler: BrawlerResponse | null;
  pairBrawler: BrawlerResponse | null;
  battleCount: number;
  pickRate: number;
  winRate: number;
}

export interface BrawlerTrioResultStatsItemResponse {
  brawler: BrawlerResponse | null;
  pairBrawlers: (BrawlerResponse | null)[];
  battleCount: number;
  pickRate: number;
  winRate: number;
}

export interface BrawlerEnemyResultStatsItemResponse {
  brawler: BrawlerResponse | null;
  enemyBrawler: BrawlerResponse | null;
  battleCount: number;
  pickRate: number;
  winRate: number;
}

export interface BrawlerItemOwnershipStatsItemResponse {
  itemId: number;
  ownershipRate: number;
  ownerCount: number;
  totalCount: number;
}

export interface BrawlerBuffyOwnershipStatsItemResponse {
  buffyType: string;
  ownershipRate: number;
  ownerCount: number;
  totalCount: number;
}

export interface BrawlerItemOwnershipStatsResponse {
  gears: BrawlerItemOwnershipStatsItemResponse[];
  gadgets: BrawlerItemOwnershipStatsItemResponse[];
  starPowers: BrawlerItemOwnershipStatsItemResponse[];
  hyperCharges: BrawlerItemOwnershipStatsItemResponse[];
  buffies: BrawlerBuffyOwnershipStatsItemResponse[];
}

// === Player Stats ===
export interface PlayerBrawlerStatsItemResponse {
  brawler: BrawlerResponse | null;
  totalBattleCount: number;
  victoryCount: number;
  defeatCount: number;
  drawCount: number;
  winRate: number;
}

export interface PlayerBrawlerStatsResponse {
  startBattleDate: string;
  endBattleDate: string;
  totalBattleCount: number;
  items: PlayerBrawlerStatsItemResponse[];
}

/** 백분위는 소수 둘째 자리 글자(`"64.20"`)다. 숫자로 바꾸면 끝 0 을 잃는다. */
export interface PlayerBrawlerPercentileResponse {
  brawlerId: number;
  trophy: string;
}

/** 값이 없으면 null, brawlers 는 값이 있는 브롤러만(브롤러 ID 오름차순). */
export interface PlayerPercentileResponse {
  trophy: string | null;
  ranked: string | null;
  brawlers: PlayerBrawlerPercentileResponse[];
}
