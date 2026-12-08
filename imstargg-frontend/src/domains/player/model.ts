import type {
  BuffyResponse,
  GadgetResponse,
  GearResponse,
  HyperChargeResponse,
  StarPowerResponse,
} from "@/domains/brawler/dto";
import type { RankedRank } from "@/domains/enums/rankedRank";
import { toBrawler, toBrawlerItem, toBuffy, type Brawler, type BrawlerItem, type Buffy } from "@/domains/brawler/model";
import type {
  FameTier,
  PlayerBrawlerItemResponse,
  PlayerBrawlerResponse,
  PlayerResponse,
} from "@/domains/player/dto";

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
  item: Buffy;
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

type BuffyItemDto = GadgetResponse | StarPowerResponse | HyperChargeResponse;

function toOwnedItem(
  dto: PlayerBrawlerItemResponse<BuffyItemDto>,
  buffyOwned: boolean,
): PlayerBrawlerOwnedItem {
  const item = toBrawlerItem(dto.item);
  const buffyStateImageUrl = dto.item.buffyStateImageUrl;
  return {
    item:
      buffyOwned && buffyStateImageUrl
        ? { ...item, imageUrl: buffyStateImageUrl }
        : item,
    owned: dto.owned,
  };
}

function toOwnedGearItem(
  dto: PlayerBrawlerItemResponse<GearResponse>,
): PlayerBrawlerOwnedItem {
  return {
    item: { ...toBrawlerItem(dto.item), rarity: dto.item.rarity },
    owned: dto.owned,
  };
}

function toOwnedBuffy(
  dto: PlayerBrawlerItemResponse<BuffyResponse>,
): PlayerBrawlerOwnedBuffy {
  return { item: toBuffy(dto.item), owned: dto.owned };
}

function toRanked(dto: PlayerResponse): PlayerRanked | null {
  if (dto.fameTierName === undefined || dto.fameTierName === "") return null;
  if (dto.rankedSeasonId === undefined) return null;
  return {
    seasonId: dto.rankedSeasonId,
    current: { rank: dto.rankedRank ?? null, elo: dto.rankedElo ?? 0 },
    highestSeason: {
      rank: dto.highestSeasonRankedRank ?? null,
      elo: dto.highestSeasonRankedElo ?? 0,
    },
    highestAllTime: {
      rank: dto.highestAllTimeRankedRank ?? null,
      elo: dto.highestAllTimeRankedElo ?? 0,
    },
  };
}

function toFame(dto: PlayerResponse): PlayerFame | null {
  if (dto.fameTierName === undefined || dto.fameTierName === "") return null;
  return {
    fame: dto.fame ?? 0,
    tierName: dto.fameTierName,
    tier: dto.fameTier ?? null,
    tierLevel: dto.fameTierLevel ?? null,
    tierImageUrl: dto.fameTierImageUrl ?? null,
  };
}

export function toPlayer(dto: PlayerResponse): Player {
  return {
    tag: dto.tag,
    name: dto.name,
    nameColor: dto.nameColor,
    iconId: dto.iconId,
    iconImageUrl: dto.iconImageUrl ?? null,
    trophies: dto.trophies,
    highestTrophies: dto.highestTrophies,
    expLevel: dto.expLevel,
    expPoints: dto.expPoints,
    victories3vs3: dto.victories3vs3,
    victoriesSolo: dto.victoriesSolo,
    victoriesDuo: dto.victoriesDuo,
    totalPrestigeLevel: dto.totalPrestigeLevel,
    ranked: toRanked(dto),
    fame: toFame(dto),
    club: dto.club ? { tag: dto.club.tag, name: dto.club.name } : null,
  };
}

export function toPlayerBrawler(dto: PlayerBrawlerResponse): PlayerBrawler {
  return {
    brawler: dto.brawler ? toBrawler(dto.brawler) : null,
    power: dto.power,
    rank: dto.rank,
    trophies: dto.trophies,
    highestTrophies: dto.highestTrophies,
    prestigeLevel: dto.prestigeLevel,
    gadgets: dto.gadgets.map((g) => toOwnedItem(g, dto.buffies?.gadget.owned ?? false)),
    gears: dto.gears.map(toOwnedGearItem),
    starPowers: dto.starPowers.map((s) =>
      toOwnedItem(s, dto.buffies?.starPower.owned ?? false),
    ),
    hyperCharge: dto.hyperCharge
      ? toOwnedItem(dto.hyperCharge, dto.buffies?.hyperCharge.owned ?? false)
      : null,
    buffies: dto.buffies
      ? {
          gadget: toOwnedBuffy(dto.buffies.gadget),
          starPower: toOwnedBuffy(dto.buffies.starPower),
          hyperCharge: toOwnedBuffy(dto.buffies.hyperCharge),
        }
      : null,
  };
}
