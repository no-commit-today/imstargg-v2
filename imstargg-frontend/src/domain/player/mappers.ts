import type {
  PlayerResponse,
  PlayerBrawlerResponse,
  PlayerBrawlerItemResponse,
  GadgetResponse,
  GearResponse,
  StarPowerResponse,
  HyperChargeResponse,
  BuffyResponse,
} from "@/api/types";
import type {
  Player,
  PlayerBrawler,
  PlayerBrawlerOwnedItem,
  PlayerBrawlerOwnedBuffy,
} from "@/domain/player/types";
import { toBrawler, toBrawlerItem } from "@/domain/brawler/mappers";

type AnyItemDto =
  | GadgetResponse
  | GearResponse
  | StarPowerResponse
  | HyperChargeResponse;

function toOwnedItem(
  dto: PlayerBrawlerItemResponse<AnyItemDto>,
): PlayerBrawlerOwnedItem {
  return { item: toBrawlerItem(dto.item), owned: dto.owned };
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
  return { item: dto.item, owned: dto.owned };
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
    gadgets: dto.gadgets.map(toOwnedItem),
    gears: dto.gears.map(toOwnedGearItem),
    starPowers: dto.starPowers.map(toOwnedItem),
    hyperCharge: dto.hyperCharge ? toOwnedItem(dto.hyperCharge) : null,
    buffies: dto.buffies
      ? {
          gadget: toOwnedBuffy(dto.buffies.gadget),
          starPower: toOwnedBuffy(dto.buffies.starPower),
          hyperCharge: toOwnedBuffy(dto.buffies.hyperCharge),
        }
      : null,
  };
}
