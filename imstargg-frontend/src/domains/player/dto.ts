import type {
  BrawlerResponse,
  BuffyResponse,
  GadgetResponse,
  GearResponse,
  HyperChargeResponse,
  StarPowerResponse,
} from "@/domains/brawler/dto";
import type { RankedRank } from "@/domains/enums/rankedRank";

// 백엔드 com.imstargg.api.player.controller.response.* DTO 와 동일.
export type FameTier =
  | "GLOBAL" | "LUNAR" | "MARTIAN" | "SATURNIAN"
  | "SOLAR" | "METEORIC" | "ALIEN" | "STARR_FORCE";

export interface PlayerClubResponse {
  tag: string;
  name: string;
}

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
