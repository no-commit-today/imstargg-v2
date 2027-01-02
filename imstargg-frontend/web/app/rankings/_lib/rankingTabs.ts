import { routes } from "@/lib/routes";

export type RankingTab = "players" | "clubs" | "brawlers";

/** 랭킹 종류 탭 셋. `desc` 는 목록 머리의 한 줄이고 탭마다 다르다(README PageHead). */
export const RANKING_TABS: readonly { key: RankingTab; label: string; href: string; desc: string }[] = [
  { key: "players", label: "플레이어", href: routes.rankings(), desc: "트로피가 가장 많은 플레이어 200명이에요" },
  { key: "clubs", label: "클럽", href: routes.clubRankings(), desc: "트로피가 가장 많은 클럽 200곳이에요" },
  { key: "brawlers", label: "브롤러별", href: routes.brawlerRankings(), desc: "브롤러마다 트로피가 가장 높은 플레이어 200명이에요" },
];
