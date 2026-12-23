import { brawlerApi } from "@/domains/brawler/api";
import { toBrawler, type Brawler } from "@/domains/brawler/model";
import { rankingApi } from "@/domains/ranking/api";
import type { Country } from "@/domains/ranking/country";
import {
  toBrawlerRanking,
  toClubRanking,
  toPlayerRanking,
  type BrawlerRanking,
  type ClubRanking,
  type PlayerRanking,
} from "@/domains/ranking/model";
import type { FetchOpts } from "@/lib/http/client";
import { rethrowIfNextError } from "@/lib/http/rethrow";
import { DEFAULT_COUNTRY } from "./rankingRows";
import { topClubs, topPlayers, type SideRankings } from "./sideRankings";

/*
 * 랭킹 세 주소의 첫 데이터(no-store: 나이는 CDN 시간만으로 정한다, next.config.ts. 국가는 글로벌). 받은 값은 클라이언트 `rankingQueries.*(…, "global")` 과
 * 같은 키 · 같은 모양(도메인 모델 목록)이라 그 쿼리의 initialData 로, 받은 시각(renderedAt)과 함께 넘긴다.
 * 표의 실패는 삼키지 않는다: 서버 GET 은 두 번 다시 시도한 뒤에도 실패하면 던져 오류 화면을 그린다.
 * 옆 칸은 덧붙는 정보라 실패하거나 늦으면 그 카드만 없다(`loadSide`).
 */

const fresh = { cache: "no-store" } as const;
/** 옆 칸 랭킹을 기다리는 상한. */
export const SIDE_TIMEOUT_MS = 2000;

const players = async (country: Country, opts: FetchOpts = fresh): Promise<PlayerRanking[]> =>
  (await rankingApi.players(country, opts)).content.map(toPlayerRanking);
const clubs = async (country: Country, opts: FetchOpts = fresh): Promise<ClubRanking[]> =>
  (await rankingApi.clubs(country, opts)).content.map(toClubRanking);

/** 옆 칸의 랭킹. 표와 함께 그리므로 다시 시도하지 않고 상한까지만 기다린다. 실패하거나 늦으면 빈 목록이고 쪽은 산다. */
const loadSide = <T>(load: (country: Country, opts: FetchOpts) => Promise<T[]>, country: Country): Promise<T[]> =>
  load(country, { ...fresh, retry: 0, signal: AbortSignal.timeout(SIDE_TIMEOUT_MS) }).catch((e: unknown) => {
    rethrowIfNextError(e);
    console.warn(`[rankings] 옆 칸 랭킹 조회 실패: ${e instanceof Error ? e.message : String(e)}`);
    return [];
  });

export interface PlayerRankingPageData {
  rankings: PlayerRanking[];
  side: SideRankings;
  /** 서버 값을 받은 시각(ms). */
  renderedAt: number;
}

export async function loadPlayerRankingPage(): Promise<PlayerRankingPageData> {
  const [rankings, korea, otherClubs] = await Promise.all([
    players(DEFAULT_COUNTRY),
    loadSide(players, "kr"),
    loadSide(clubs, DEFAULT_COUNTRY),
  ]);
  const side = {
    korea: topPlayers(korea, "kr"),
    global: topPlayers(rankings, DEFAULT_COUNTRY),
    other: topClubs(otherClubs, DEFAULT_COUNTRY, "클럽"),
  };
  return { rankings, side, renderedAt: Date.now() };
}

export interface ClubRankingPageData {
  rankings: ClubRanking[];
  side: SideRankings;
  /** 서버 값을 받은 시각(ms). */
  renderedAt: number;
}

export async function loadClubRankingPage(): Promise<ClubRankingPageData> {
  const [rankings, korea, otherPlayers] = await Promise.all([
    clubs(DEFAULT_COUNTRY),
    loadSide(clubs, "kr"),
    loadSide(players, DEFAULT_COUNTRY),
  ]);
  const side = {
    korea: topClubs(korea, "kr"),
    global: topClubs(rankings, DEFAULT_COUNTRY),
    other: topPlayers(otherPlayers, DEFAULT_COUNTRY, "플레이어"),
  };
  return { rankings, side, renderedAt: Date.now() };
}

export interface BrawlerRankingPageData {
  /** 브롤러 셀렉트(받은 순서). 첫 브롤러가 첫 HTML 의 브롤러다. */
  brawlers: Brawler[];
  /** 첫 브롤러의 글로벌 랭킹. 목록이 비면 빈 목록. */
  rankings: BrawlerRanking[];
  /** 브롤러와 상관없는 플레이어 · 클럽 랭킹이라 브롤러를 바꿔도 그대로다. */
  side: SideRankings;
  /** 서버 값을 받은 시각(ms). */
  renderedAt: number;
}

/** 브롤러 목록 → 첫 브롤러의 글로벌 랭킹(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절 '브롤러 목록의 첫 브롤러'). */
async function firstBrawlerRanking(): Promise<Pick<BrawlerRankingPageData, "brawlers" | "rankings">> {
  const list = await brawlerApi.list(fresh);
  const brawlers = list.content.map(toBrawler);
  const first = brawlers[0];
  if (!first) return { brawlers, rankings: [] };
  const res = await rankingApi.brawlers(first.id, DEFAULT_COUNTRY, fresh);
  return { brawlers, rankings: res.content.map(toBrawlerRanking) };
}

export async function loadBrawlerRankingPage(): Promise<BrawlerRankingPageData> {
  const [table, korea, globalPlayers, otherClubs] = await Promise.all([
    firstBrawlerRanking(),
    loadSide(players, "kr"),
    loadSide(players, DEFAULT_COUNTRY),
    loadSide(clubs, DEFAULT_COUNTRY),
  ]);
  const side = {
    korea: topPlayers(korea, "kr"),
    global: topPlayers(globalPlayers, DEFAULT_COUNTRY),
    other: topClubs(otherClubs, DEFAULT_COUNTRY, "클럽"),
  };
  return { ...table, side, renderedAt: Date.now() };
}
