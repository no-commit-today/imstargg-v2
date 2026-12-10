import type {
  BrawlerRarity,
  BrawlerRole,
  BrawlerResponse,
  BrawlerItemsResponse,
  BrawlerWithItemsResponse,
  BuffiesResponse,
  BuffyResponse,
  BuffyType,
  GadgetResponse,
  GearRarity,
  GearResponse,
  HyperChargeResponse,
  StarPowerResponse,
} from "@/domains/brawler/dto";
import { pickName } from "@/lib/i18n";

export interface BrawlerItem {
  id: number;
  name: string;
  imageUrl: string | null;
  rarity: GearRarity | null;
}

export interface Buffy {
  type: BuffyType;
  imageUrl: string | null;
}

export interface Buffies {
  gadget: Buffy;
  starPower: Buffy;
  hyperCharge: Buffy;
}

export interface Brawler {
  id: number;
  name: string;
  rarity: BrawlerRarity;
  role: BrawlerRole;
  portraitImageUrl: string | null;
  pinImageUrl: string | null;
}

export interface BrawlerItems {
  gadgets: BrawlerItem[];
  gears: BrawlerItem[];
  starPowers: BrawlerItem[];
  hyperCharge: BrawlerItem | null;
  buffies: Buffies | null;
}

export interface BrawlerWithItems {
  brawler: Brawler;
  items: BrawlerItems;
}

type ItemDto =
  | GadgetResponse
  | GearResponse
  | StarPowerResponse
  | HyperChargeResponse;

export function toBrawlerItem(dto: ItemDto): BrawlerItem {
  return {
    id: dto.id,
    name: pickName(dto.name),
    imageUrl: dto.imageUrl,
    rarity: null,
  };
}

export function toBuffy(dto: BuffyResponse): Buffy {
  return { type: dto.type, imageUrl: dto.imageUrl };
}

function toBuffies(dto: BuffiesResponse): Buffies {
  return { gadget: toBuffy(dto.gadget), starPower: toBuffy(dto.starPower), hyperCharge: toBuffy(dto.hyperCharge) };
}

export function toBrawler(dto: BrawlerResponse): Brawler {
  return {
    id: dto.id,
    name: pickName(dto.name),
    rarity: dto.rarity,
    role: dto.role,
    portraitImageUrl: dto.portraitImageUrl,
    pinImageUrl: dto.pinImageUrl ?? null,
  };
}

export function toBrawlerItems(dto: BrawlerItemsResponse): BrawlerItems {
  return {
    gadgets: dto.gadgets.map(toBrawlerItem),
    gears: dto.gears.map((g) => ({ ...toBrawlerItem(g), rarity: g.rarity })),
    starPowers: dto.starPowers.map(toBrawlerItem),
    hyperCharge: dto.hyperCharge ? toBrawlerItem(dto.hyperCharge) : null,
    buffies: dto.buffies ? toBuffies(dto.buffies) : null,
  };
}

export function toBrawlerWithItems(dto: BrawlerWithItemsResponse): BrawlerWithItems {
  return {
    brawler: toBrawler(dto.brawler),
    items: toBrawlerItems(dto.items),
  };
}
