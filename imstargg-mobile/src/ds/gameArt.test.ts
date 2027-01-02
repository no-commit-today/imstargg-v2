import { BRAWLER_ROLES, roleIconUrl } from "@/domains/brawler/labels";
import { rankedRankImagePath, type RankedRank } from "@/domains/enums/rankedRank";
import { trophyBadge } from "@/domains/player/ownedBuild";
import { TIER_RANGE_ICONS } from "@/domains/statistics/ranges";
import { siteConfig } from "@/lib/site";
import { GAME_ART } from "./gameArt";

// 랭크가 늘면 타입 검사가 여기서 멈춘다
const RANKS = Object.keys({
  BRONZE_1: 0, BRONZE_2: 0, BRONZE_3: 0,
  SILVER_1: 0, SILVER_2: 0, SILVER_3: 0,
  GOLD_1: 0, GOLD_2: 0, GOLD_3: 0,
  DIAMOND_1: 0, DIAMOND_2: 0, DIAMOND_3: 0,
  MYTHIC_1: 0, MYTHIC_2: 0, MYTHIC_3: 0,
  LEGENDARY_1: 0, LEGENDARY_2: 0, LEGENDARY_3: 0,
  MASTERS_1: 0, MASTERS_2: 0, MASTERS_3: 0,
  PRO: 0,
} satisfies Record<RankedRank, 0>) as RankedRank[];

test("역할 · 랭크 · 트로피 배지 · 티어 구간의 공유 함수가 돌려주는 경로가 모두 표에 있다", () => {
  const paths = [
    siteConfig.logo,
    siteConfig.icon,
    ...BRAWLER_ROLES.map(roleIconUrl),
    ...RANKS.map(rankedRankImagePath),
    ...[0, 250, 500, 750].map((trophies) => trophyBadge(0, trophies).src),
    // 99 는 가장 높은 단계의 그림이다. 단계가 늘면 그 그림이 표에 없다
    ...[1, 2, 3, 99].map((prestige) => trophyBadge(prestige, 0).src),
    ...Object.values(TIER_RANGE_ICONS),
  ];
  expect(paths.filter((path) => !path || !(path in GAME_ART))).toEqual([]);
});
