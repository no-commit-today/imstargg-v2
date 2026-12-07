import type { FameTier } from "@/api/types";
import type { BuffyResponse } from "@/domains/brawler/dto";
import type { RankedRank } from "@/domains/enums/rankedRank";
import type { Brawler, BrawlerItem } from "@/domains/brawler/model";

export interface PlayerClub {
  tag: string;
  name: string;
}

export interface RankedRankElo {
  rank: RankedRank | null;
  elo: number;
}

export interface PlayerRanked {
  seasonId: number;
  current: RankedRankElo;
  highestSeason: RankedRankElo;
  highestAllTime: RankedRankElo;
}

export interface PlayerFame {
  fame: number;
  tierName: string;
  tier: FameTier | null;
  tierLevel: number | null;
  tierImageUrl: string | null;
}

export interface Player {
  tag: string;
  name: string;
  nameColor: string | null;
  iconId: number;
  iconImageUrl: string | null;
  trophies: number;
  highestTrophies: number;
  expLevel: number;
  expPoints: number;
  victories3vs3: number;
  victoriesSolo: number;
  victoriesDuo: number;
  totalPrestigeLevel: number;
  ranked: PlayerRanked | null;
  fame: PlayerFame | null;
  club: PlayerClub | null;
}

export interface PlayerBrawlerOwnedItem {
  item: BrawlerItem;
  owned: boolean;
}

export interface PlayerBrawlerOwnedBuffy {
  item: BuffyResponse;
  owned: boolean;
}

export interface PlayerBrawlerBuffies {
  gadget: PlayerBrawlerOwnedBuffy;
  starPower: PlayerBrawlerOwnedBuffy;
  hyperCharge: PlayerBrawlerOwnedBuffy;
}

export interface PlayerBrawler {
  brawler: Brawler | null;
  power: number;
  rank: number;
  trophies: number;
  highestTrophies: number;
  prestigeLevel: number;
  gadgets: PlayerBrawlerOwnedItem[];
  gears: PlayerBrawlerOwnedItem[];
  starPowers: PlayerBrawlerOwnedItem[];
  hyperCharge: PlayerBrawlerOwnedItem | null;
  buffies: PlayerBrawlerBuffies | null;
}

