import { COUNTRY_LABELS, type Country } from "@/domains/ranking/country";
import type { ClubRanking, PlayerRanking } from "@/domains/ranking/model";
import { buildQuery } from "@/lib/http/client";
import { routes } from "@/lib/routes";
import { DEFAULT_COUNTRY, clubRankingRow, playerRankingRow, type RankingRowView } from "./rankingRows";

/** 옆 칸 카드의 줄 수. 응답(200줄)은 서버에서 잘라 클라이언트에는 이만큼만 넘긴다. */
const TOP_COUNT = 5;

/** 옆 칸 카드 하나: 제목 · 그 목록 전체의 주소 · 앞의 다섯 줄(받지 못했거나 0건이면 빈 목록). */
export interface TopRanking {
  title: string;
  href: string;
  rows: RankingRowView[];
}

/** 옆 칸(1200 이상). 첫 칸은 국가를 바꾼 같은 랭킹, 둘째 칸은 다른 대상의 글로벌 랭킹이다. */
export interface SideRankings {
  /** 첫 칸. 표가 한국이면 겹치므로 `global` 이 대신 선다. */
  korea: TopRanking;
  global: TopRanking;
  /** 둘째 칸: 클럽 탭은 플레이어, 그 밖은 클럽. */
  other: TopRanking;
}

/** 주소의 국가는 글로벌이면 뺀다(화면의 셀렉트와 같다). */
const hrefOf = (path: string, country: Country) => `${path}${buildQuery({ country: country === DEFAULT_COUNTRY ? null : country })}`;

function topRanking(name: string, href: string, rows: RankingRowView[]): TopRanking {
  return { title: `${name} TOP ${TOP_COUNT}`, href, rows };
}

/** `name` 은 제목 앞의 말이다. 첫 칸은 국가 이름, 둘째 칸은 대상('플레이어' · '클럽'). */
export function topPlayers(rankings: readonly PlayerRanking[], country: Country, name: string = COUNTRY_LABELS[country]): TopRanking {
  return topRanking(name, hrefOf(routes.rankings(), country), rankings.slice(0, TOP_COUNT).map(playerRankingRow));
}

export function topClubs(rankings: readonly ClubRanking[], country: Country, name: string = COUNTRY_LABELS[country]): TopRanking {
  return topRanking(name, hrefOf(routes.clubRankings(), country), rankings.slice(0, TOP_COUNT).map(clubRankingRow));
}
