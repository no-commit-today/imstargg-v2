import type {
  BuffyResponse,
  GadgetResponse,
  GearResponse,
  HyperChargeResponse,
  StarPowerResponse,
} from "@/domains/brawler/dto";
import { displayName } from "@/domains/enums/displayName";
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

/** 명성 이름이 비면 경쟁전 · 명성 정보가 아직 없는 계정이다(둘을 함께 뺀다). */
function hasFameAndRanked(dto: PlayerResponse): boolean {
  return dto.fameTierName !== "";
}

function toRanked(dto: PlayerResponse): PlayerRanked {
  return {
    seasonId: dto.rankedSeasonId,
    current: { rank: dto.rankedRank, elo: dto.rankedElo },
    highestSeason: { rank: dto.highestSeasonRankedRank, elo: dto.highestSeasonRankedElo },
    highestAllTime: { rank: dto.highestAllTimeRankedRank, elo: dto.highestAllTimeRankedElo },
  };
}

function toFame(dto: PlayerResponse): PlayerFame {
  return {
    fame: dto.fame,
    tierName: dto.fameTierName,
    tier: dto.fameTier,
    tierLevel: dto.fameTierLevel,
    tierImageUrl: dto.fameTierImageUrl,
  };
}

export function toPlayer(dto: PlayerResponse): Player {
  return {
    tag: dto.tag,
    name: displayName(dto.name, dto.tag),
    nameColor: dto.nameColor,
    iconId: dto.iconId,
    iconImageUrl: dto.iconImageUrl,
    trophies: dto.trophies,
    highestTrophies: dto.highestTrophies,
    expLevel: dto.expLevel,
    expPoints: dto.expPoints,
    victories3vs3: dto.victories3vs3,
    victoriesSolo: dto.victoriesSolo,
    victoriesDuo: dto.victoriesDuo,
    totalPrestigeLevel: dto.totalPrestigeLevel,
    ranked: hasFameAndRanked(dto) ? toRanked(dto) : null,
    fame: hasFameAndRanked(dto) ? toFame(dto) : null,
    club: dto.club ? { tag: dto.club.tag, name: displayName(dto.club.name, dto.club.tag) } : null,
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
