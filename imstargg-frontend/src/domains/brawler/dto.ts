import type { Messages } from "@/lib/i18n";

export type BrawlerRarity =
  | "STARTING_BRAWLER" | "RARE" | "SUPER_RARE" | "EPIC"
  | "MYTHIC" | "LEGENDARY" | "ULTRA_LEGENDARY";

export type GearRarity = "SUPER_RARE" | "EPIC" | "MYTHIC";

export type BrawlerRole =
  | "DAMAGE_DEALER" | "TANK" | "MARKSMAN" | "ASSASSIN"
  | "SUPPORT" | "CONTROLLER" | "ARTILLERY";

/** 백엔드 buffyType.name. */
export type BuffyType = string;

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
export type MessagesResponse = Messages;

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
  pinImageUrl: string | null;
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
