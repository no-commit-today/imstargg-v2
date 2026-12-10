import { brawlerApi } from "@/domains/brawler/api";
import { toBrawler, type Brawler } from "@/domains/brawler/model";
import { rankingApi } from "@/domains/ranking/api";
import {
  toBrawlerRanking,
  toClubRanking,
  toPlayerRanking,
  type BrawlerRanking,
  type ClubRanking,
  type PlayerRanking,
} from "@/domains/ranking/model";
import { CACHE_SECONDS } from "@/lib/cache";
import { DEFAULT_COUNTRY } from "./rankingRows";

/*
 * 랭킹 세 주소의 첫 데이터(ISR 60초, 국가는 글로벌). 받은 값은 클라이언트 `rankingQueries.*(…, "global")` 과
 * 같은 키 · 같은 모양(도메인 모델 목록)이라 그 쿼리의 initialData 로, 받은 시각(renderedAt)과 함께 넘긴다.
 * 실패를 삼키지 않는다: 서버 GET 은 두 번 다시 시도한 뒤에도 실패하면 던지고, 빌드 · 다시 그리기가 실패해 앞 쪽이 남는다.
 */

const short = { next: { revalidate: CACHE_SECONDS.SHORT } };

export interface PlayerRankingPageData {
  rankings: PlayerRanking[];
  /** 서버 값을 받은 시각(ms, ISR 이 그린 시각). */
  renderedAt: number;
}

export async function loadPlayerRankingPage(): Promise<PlayerRankingPageData> {
  const res = await rankingApi.players(DEFAULT_COUNTRY, short);
  return { rankings: res.content.map(toPlayerRanking), renderedAt: Date.now() };
}

export interface ClubRankingPageData {
  rankings: ClubRanking[];
  /** 서버 값을 받은 시각(ms, ISR 이 그린 시각). */
  renderedAt: number;
}

export async function loadClubRankingPage(): Promise<ClubRankingPageData> {
  const res = await rankingApi.clubs(DEFAULT_COUNTRY, short);
  return { rankings: res.content.map(toClubRanking), renderedAt: Date.now() };
}

export interface BrawlerRankingPageData {
  /** 브롤러 셀렉트(받은 순서). 첫 브롤러가 첫 HTML 의 브롤러다. */
  brawlers: Brawler[];
  /** 첫 브롤러의 글로벌 랭킹. 목록이 비면 빈 목록. */
  rankings: BrawlerRanking[];
  /** 서버 값을 받은 시각(ms, ISR 이 그린 시각). */
  renderedAt: number;
}

/** 브롤러 목록 → 첫 브롤러의 글로벌 랭킹(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절 '브롤러 목록의 첫 브롤러'). */
export async function loadBrawlerRankingPage(): Promise<BrawlerRankingPageData> {
  const list = await brawlerApi.list({ next: { revalidate: CACHE_SECONDS.HOUR } });
  const brawlers = list.content.map(toBrawler);
  const first = brawlers[0];
  if (!first) return { brawlers, rankings: [], renderedAt: Date.now() };
  const res = await rankingApi.brawlers(first.id, DEFAULT_COUNTRY, short);
  return { brawlers, rankings: res.content.map(toBrawlerRanking), renderedAt: Date.now() };
}
