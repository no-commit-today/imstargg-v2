export interface DashboardSummary {
  brawlerTotal: number;
  brawlerWithName: number;
  brawlerWithImage: number;
  gearTotal: number;
  gearWithName: number;
  gearWithImage: number;
  eventModeTotal: number;
  eventModeWithName: number;
  eventModeWithIcon: number;
  eventMapTotal: number;
  eventMapWithName: number;
  playerIconTotal: number;
  playerIconWithImage: number;
  clubBadgeTotal: number;
  clubBadgeWithImage: number;
}

export type Language = "KOREAN" | "ENGLISH";

// 아래 값 목록은 core-enum 의 같은 이름 enum 과 같아야 한다.
export const BRAWLER_RARITIES = [
  "STARTING_BRAWLER",
  "RARE",
  "SUPER_RARE",
  "EPIC",
  "MYTHIC",
  "LEGENDARY",
  "ULTRA_LEGENDARY",
] as const;
export type BrawlerRarity = (typeof BRAWLER_RARITIES)[number];

export const BRAWLER_ROLES = [
  "TANK",
  "ASSASSIN",
  "SUPPORT",
  "CONTROLLER",
  "DAMAGE_DEALER",
  "MARKSMAN",
  "ARTILLERY",
] as const;
export type BrawlerRole = (typeof BRAWLER_ROLES)[number];

export const GEAR_RARITIES = ["SUPER_RARE", "EPIC", "MYTHIC"] as const;
export type GearRarity = (typeof GEAR_RARITIES)[number];

export interface BrawlerListItem {
  brawlStarsId: number;
  names: Record<Language, string>;
  rarity: BrawlerRarity;
  role: BrawlerRole;
  imageUrl: string | null;
}

export interface StarPower {
  brawlStarsId: number;
  names: Record<Language, string>;
  imageUrl: string | null;
}

export interface Gadget {
  brawlStarsId: number;
  names: Record<Language, string>;
  imageUrl: string | null;
}

export interface HyperCharge {
  brawlStarsId: number;
  names: Record<Language, string>;
  imageUrl: string | null;
}

export interface Gear {
  brawlStarsId: number;
  names: Record<Language, string>;
  rarity: GearRarity;
  imageUrl: string | null;
}

export type BuffyType = "GADGET" | "STAR_POWER" | "HYPER_CHARGE";

export interface Buffy {
  type: BuffyType;
  imageUrl: string | null;
}

export interface BrawlerDetail {
  brawlStarsId: number;
  names: Record<Language, string>;
  rarity: BrawlerRarity;
  role: BrawlerRole;
  imageUrl: string | null;
  buffies: Buffy[];
  starPowers: StarPower[];
  gadgets: Gadget[];
  hyperCharges: HyperCharge[];
  linkedGearBrawlStarsIds: number[];
}

export interface BattleEvent {
  brawlStarsId: number;
  modeBrawlStarsName: string | null;
  mapName: string | null;
  mapNames: Record<Language, string>;
  mapImageUrl: string | null;
  createdAt: string | null;
}

export type CollectionEventModeType = "RESULT_3VS3" | "SOLO_SHOWDOWN" | "DUO_SHOWDOWN" | "TRIO_SHOWDOWN";

export const COLLECTION_EVENT_MODE_TYPE_LABELS: Record<CollectionEventModeType, string> = {
  RESULT_3VS3: "3대3 결과형 (2팀 × 3명)",
  SOLO_SHOWDOWN: "솔로 쇼다운 (10팀 × 1명)",
  DUO_SHOWDOWN: "듀오 쇼다운 (5팀 × 2명)",
  TRIO_SHOWDOWN: "트리오 쇼다운 (4팀 × 3명)",
};

export interface BattleEventMode {
  brawlStarsId: number;
  brawlStarsName: string;
  names: Record<Language, string>;
  iconImageUrl: string | null;
  // 통계 수집 유형. 통계를 모으지 않는 모드는 null
  collectionType: CollectionEventModeType | null;
}

export interface Maintenance {
  id: number;
  startTime: string;
  endTime: string;
  createdAt: string | null;
}

export const FEEDBACK_RATINGS = [
  "VERY_SATISFIED",
  "SATISFIED",
  "NEUTRAL",
  "DISSATISFIED",
  "VERY_DISSATISFIED",
] as const;
export type FeedbackRating = (typeof FEEDBACK_RATINGS)[number];

export const FEEDBACK_RATING_LABELS: Record<FeedbackRating, string> = {
  VERY_SATISFIED: "매우 만족",
  SATISFIED: "만족",
  NEUTRAL: "보통",
  DISSATISFIED: "불만족",
  VERY_DISSATISFIED: "매우 불만족",
};

export interface FeedbackItem {
  id: number;
  rating: FeedbackRating;
  content: string;
  checked: boolean;
  submittedAt: string;
}

export interface FeedbackListResponse {
  content: FeedbackItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface FeedbackSearchParams {
  rating?: FeedbackRating;
  checked?: boolean;
  page?: number;
  size?: number;
}

export interface ApiSpecListItem {
  id: number;
  collectedAt: string;
  sizeBytes: number;
  lineCount: number;
}

export interface ApiSpecDetail {
  id: number;
  collectedAt: string;
  content: string;
  previousId: number | null;
  previousCollectedAt: string | null;
  previousContent: string | null;
}

export interface BrawlStarsPatch {
  id: number;
  patchDate: string;
  memo: string;
}

export interface BrawlStarsPatchList {
  today: string;
  earliestRegistrableDate: string;
  patches: BrawlStarsPatch[];
}

export type NewsArticleType = "RELEASE_NOTE" | "OTHER";

export interface NewsArticleListItem {
  id: number;
  articleKey: string;
  linkUrl: string;
  title: string;
  type: NewsArticleType;
  publishedAt: string;
  seenAt: string;
  versionCount: number;
}

export interface NewsArticleDetail {
  id: number;
  articleKey: string;
  linkUrl: string;
  title: string;
  type: NewsArticleType;
  publishedAt: string;
  seenAt: string;
  content: string;
  previousId: number | null;
  previousSeenAt: string | null;
  previousContent: string | null;
}

export interface NewsArticleVersion {
  id: number;
  linkUrl: string;
  title: string;
  publishedAt: string;
  seenAt: string;
}
