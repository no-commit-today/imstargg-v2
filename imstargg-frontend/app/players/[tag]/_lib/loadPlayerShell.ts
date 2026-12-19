import { cache } from "react";
import { battleApi } from "@/domains/battle/api";
import { toBattle, type Battle } from "@/domains/battle/model";
import { BATTLES_PAGE_SIZE } from "@/domains/battle/queries";
import { brawlerApi } from "@/domains/brawler/api";
import { playerApi } from "@/domains/player/api";
import { toPlayer, toPlayerBrawler, type Player, type PlayerBrawler } from "@/domains/player/model";
import { renewalApi } from "@/domains/renewal/api";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { statsApi } from "@/domains/statistics/api";
import { toPlayerPercentile, type PlayerPercentile } from "@/domains/statistics/player";
import { CACHE_SECONDS } from "@/lib/cache";
import { ApiError, isNotFound } from "@/lib/http/errors";
import { rethrowIfNextError } from "@/lib/http/rethrow";
import type { SliceResponse } from "@/lib/http/types";
import { isValidTag, normalizeTag } from "@/lib/tag";

/**
 * 두 탭(배틀 · 브롤러)이 함께 쓰는 첫 데이터. 프로필이 404 면 머리 대신 없음 화면(`missing`)이다.
 * 갱신 상태는 응답 그대로(404 는 null)라 RenewalButton · EntityNotFound 가 `useRenewal` 의 initialData 로 넘긴다.
 * 백분위는 꾸밈이라 API 실패 · 시간 초과(본문 읽기 포함) · 모양이 다른 응답은 모두 null("백분위 없음")이고 쪽은 그대로다.
 * 실패마다 경고 한 줄을 남긴다. Next 의 제어 신호만 다시 던진다.
 */
export type PlayerShell =
  | { type: "missing"; tag: string; renewal: RenewalResponse | null }
  | {
      type: "found";
      tag: string;
      player: Player;
      renewal: RenewalResponse | null;
      /**
       * 전투 첫 쪽(25개). `battleQueries.playerBattles` 의 첫 쪽과 같은 모양(모델). 404 밖의 API 실패면 null: 쪽 전체 오류가 아니라
       * 전투 카드 안 상태('전투 기록을 불러오지 못했어요' + 다시 시도)이고 요약 카드를 두지 않는다. 없음(404)은 빈 쪽이다. 배틀 탭만 쓴다.
       */
      battles: SliceResponse<Battle> | null;
      owned: PlayerBrawler[];
      /** 게임의 모든 브롤러 수(탭 개수 '보유/전체'). */
      brawlerCount: number;
      /** 트로피 · 경쟁전 · 브롤러별 트로피 백분위(응답의 글자 그대로). API 실패(404 · JSON 이 아닌 본문 · 모양이 다른 본문 포함) · 시간 초과(본문 읽기 포함)면 null. */
      percentile: PlayerPercentile | null;
    };

/** 갱신으로 바뀌는 값은 캐시하지 않는다(완료 뒤 router.refresh 가 옛 값을 받지 않게, 설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절). */
const FRESH = { cache: "no-store" } as const;

/** 백분위를 기다리는 상한. 넘으면 백분위 없이 답한다(프로필을 붙들지 않는다). */
export const PERCENTILE_TIMEOUT_MS = 1000;

function orEmpty<T>(result: PromiseSettledResult<T>, empty: T): T {
  if (result.status === "fulfilled") return result.value;
  if (isNotFound(result.reason)) return empty;
  throw result.reason;
}

/** 전투 첫 쪽만: 404 는 빈 쪽, 그 밖의 API 실패(재시도 뒤)는 null. API 오류가 아닌 것(Next 의 제어 신호 등)은 다시 던진다. */
function orEmptyOrNull<T>(result: PromiseSettledResult<T>, empty: T): T | null {
  if (result.status === "rejected" && !isNotFound(result.reason) && result.reason instanceof ApiError) return null;
  return orEmpty(result, empty);
}

/**
 * 백분위만: Next 의 제어 신호만 다시 던지고 그 밖의 거절은 모두 null 이다.
 * `ApiError`(404 · 5xx · 네트워크 · 머리 전 시간 초과)뿐 아니라 apiFetch 가 감싸지 않는 본문 읽기 실패
 * (머리 뒤 본문을 읽다 상한에 끊김, JSON 이 아닌 200)와 모델로 옮기다 난 실패(모양이 다른 200)도 백분위 없음이다.
 * 실패는 화면에 드러나지 않으므로(줄이 조용히 없다) 경고 한 줄로 남긴다: 오류의 종류 · 메시지 · 원인(시간 초과는 원인이 TimeoutError).
 */
function percentileOrNull(result: PromiseSettledResult<PlayerPercentile>, tag: string): PlayerPercentile | null {
  if (result.status === "fulfilled") return result.value;
  rethrowIfNextError(result.reason);
  console.warn(`[loadPlayerShell] ${tag} 백분위 조회 실패, 백분위 없이 그린다: ${describeError(result.reason)}`);
  return null;
}

function describeError(e: unknown): string {
  if (!(e instanceof Error)) return String(e);
  const cause = e.cause instanceof Error ? ` (원인 ${e.cause.name}: ${e.cause.message})` : "";
  return `${e.name}: ${e.message}${cause}`;
}

/**
 * 프로필 · 갱신 상태 · 전투 첫 쪽 · 보유 브롤러 · 브롤러 목록 · 백분위를 함께 부른다(서로 기대지 않는다).
 * 백분위는 다시 시도하지 않고 PERCENTILE_TIMEOUT_MS 를 넘으면 끊는다: Next 의 제어 신호 밖의 실패 · 시간 초과 · 모델로 옮기기의 실패는
 * 경고 한 줄과 null 이고, 프로필이 404 면 기록 없이 버린다.
 * 프로필이 404 면 전투 · 보유 브롤러도 404 라 프로필이 먼저 가른다: 없음이면 갱신 상태만 본다.
 * 그 밖의 실패는 삼키지 않는다(재시도는 apiFetch 가 한다). '없음'은 404 뿐이다. 예외는 전투 첫 쪽 하나: 카드 안 상태라 null 로 넘긴다.
 * 주소의 태그가 게임 태그 꼴이 아니면(영숫자 밖 문자는 백엔드 500, 게임 문자 밖 영숫자는 404) 부르지 않고 없음이다:
 * 갱신 상태가 null 이라 없음 화면(EntityNotFound)이 태그를 보고 '게임에 없는 태그'를 그린다.
 */
const loadShell = cache(async (tag: string): Promise<PlayerShell> => {
  if (!isValidTag(tag)) return { type: "missing", tag, renewal: null };
  const [player, renewal, battles, owned, brawlers, percentile] = await Promise.allSettled([
    playerApi.get(tag, FRESH),
    renewalApi.get("player", tag, FRESH),
    battleApi.playerBattles(tag, { offset: 0, limit: BATTLES_PAGE_SIZE }, FRESH),
    playerApi.brawlers(tag, FRESH),
    brawlerApi.list({ next: { revalidate: CACHE_SECONDS.HOUR } }),
    // 신호는 부를 때마다 새로 만든다(모듈 수준에 두면 첫 요청 뒤 이미 끊긴 신호다).
    // 모델로 옮기기도 호출에 잇는다: 모양이 다른 200 의 실패도 거절이 되어 백분위 없음으로 간다.
    statsApi
      .playerPercentile(tag, { ...FRESH, retry: 0, signal: AbortSignal.timeout(PERCENTILE_TIMEOUT_MS) })
      .then(toPlayerPercentile),
  ]);
  if (renewal.status === "rejected") throw renewal.reason;
  if (player.status === "rejected") {
    if (isNotFound(player.reason)) return { type: "missing", tag, renewal: renewal.value };
    throw player.reason;
  }
  const page = orEmptyOrNull(battles, { content: [], hasNext: false });
  if (brawlers.status === "rejected") throw brawlers.reason;
  return {
    type: "found",
    tag,
    player: toPlayer(player.value),
    renewal: renewal.value,
    battles: page && { content: page.content.map(toBattle), hasNext: page.hasNext },
    owned: orEmpty(owned, { content: [] }).content.map(toPlayerBrawler),
    brawlerCount: brawlers.value.content.length,
    percentile: percentileOrNull(percentile, tag),
  };
});

/**
 * layout · 두 page · generateMetadata 가 같은 요청 안에서 한 번만 부르게 React `cache()` 로 묶는다.
 * 키는 인자 그대로라 주소의 태그(`%23ABC` · `#abc`)를 정규화해 넘긴다.
 */
export function loadPlayerShell(rawTag: string): Promise<PlayerShell> {
  return loadShell(normalizeTag(rawTag));
}
