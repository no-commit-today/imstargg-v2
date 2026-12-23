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
import { DEFAULT_COUNTRY } from "./rankingRows";

/*
 * 랭킹 세 주소의 첫 데이터(no-store: 나이는 CDN 시간만으로 정한다, next.config.ts. 국가는 글로벌). 받은 값은 클라이언트 `rankingQueries.*(…, "global")` 과
 * 같은 키 · 같은 모양(도메인 모델 목록)이라 그 쿼리의 initialData 로, 받은 시각(renderedAt)과 함께 넘긴다.
 * 실패를 삼키지 않는다: 서버 GET 은 두 번 다시 시도한 뒤에도 실패하면 던져 오류 화면을 그린다.
 */

const fresh = { cache: "no-store" } as const;

export interface PlayerRankingPageData {
  rankings: PlayerRanking[];
  /** 서버 값을 받은 시각(ms). */
  renderedAt: number;
}

export async function loadPlayerRankingPage(): Promise<PlayerRankingPageData> {
  const res = await rankingApi.players(DEFAULT_COUNTRY, fresh);
  return { rankings: res.content.map(toPlayerRanking), renderedAt: Date.now() };
}

export interface ClubRankingPageData {
  rankings: ClubRanking[];
  /** 서버 값을 받은 시각(ms). */
  renderedAt: number;
}

export async function loadClubRankingPage(): Promise<ClubRankingPageData> {
  const res = await rankingApi.clubs(DEFAULT_COUNTRY, fresh);
  return { rankings: res.content.map(toClubRanking), renderedAt: Date.now() };
}

export interface BrawlerRankingPageData {
  /** 브롤러 셀렉트(받은 순서). 첫 브롤러가 첫 HTML 의 브롤러다. */
  brawlers: Brawler[];
  /** 첫 브롤러의 글로벌 랭킹. 목록이 비면 빈 목록. */
  rankings: BrawlerRanking[];
  /** 서버 값을 받은 시각(ms). */
  renderedAt: number;
}

/** 브롤러 목록 → 첫 브롤러의 글로벌 랭킹(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절 '브롤러 목록의 첫 브롤러'). */
export async function loadBrawlerRankingPage(): Promise<BrawlerRankingPageData> {
  const list = await brawlerApi.list(fresh);
  const brawlers = list.content.map(toBrawler);
  const first = brawlers[0];
  if (!first) return { brawlers, rankings: [], renderedAt: Date.now() };
  const res = await rankingApi.brawlers(first.id, DEFAULT_COUNTRY, fresh);
  return { brawlers, rankings: res.content.map(toBrawlerRanking), renderedAt: Date.now() };
}
