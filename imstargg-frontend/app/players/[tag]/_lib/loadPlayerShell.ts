import { cache } from "react";
import { battleApi } from "@/domains/battle/api";
import { toBattle, type Battle } from "@/domains/battle/model";
import { BATTLES_PAGE_SIZE } from "@/domains/battle/queries";
import { brawlerApi } from "@/domains/brawler/api";
import { playerApi } from "@/domains/player/api";
import { toPlayer, toPlayerBrawler, type Player, type PlayerBrawler } from "@/domains/player/model";
import { renewalApi } from "@/domains/renewal/api";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { CACHE_SECONDS } from "@/lib/cache";
import { isNotFound } from "@/lib/http/errors";
import type { SliceResponse } from "@/lib/http/types";
import { normalizeTag } from "@/lib/tag";

/**
 * 두 탭(배틀 · 브롤러)이 함께 쓰는 첫 데이터. 프로필이 404 면 머리 대신 없음 화면(`missing`)이다.
 * 갱신 상태는 응답 그대로(404 는 null)라 RefreshButton · EntityNotFound 가 `useRenewal` 의 initialData 로 넘긴다.
 */
export type PlayerShell =
  | { kind: "missing"; tag: string; renewal: RenewalResponse | null }
  | {
      kind: "found";
      tag: string;
      player: Player;
      renewal: RenewalResponse | null;
      /** 전투 첫 쪽(25개). `battleQueries.playerBattles` 의 첫 쪽과 같은 모양(모델). */
      battles: SliceResponse<Battle>;
      owned: PlayerBrawler[];
      /** 게임의 모든 브롤러 수(탭 개수 '보유/전체'). */
      brawlerCount: number;
    };

/** 갱신으로 바뀌는 값은 캐시하지 않는다(완료 뒤 router.refresh 가 옛 값을 받지 않게, 설계 5절). */
const FRESH = { cache: "no-store" } as const;

function orEmpty<T>(result: PromiseSettledResult<T>, empty: T): T {
  if (result.status === "fulfilled") return result.value;
  if (isNotFound(result.reason)) return empty;
  throw result.reason;
}

/**
 * 프로필 · 갱신 상태 · 전투 첫 쪽 · 보유 브롤러 · 브롤러 목록을 함께 부른다(서로 기대지 않는다).
 * 프로필이 404 면 전투 · 보유 브롤러도 404 라 프로필이 먼저 가른다: 없음이면 갱신 상태만 본다.
 * 그 밖의 실패는 삼키지 않는다(재시도는 apiFetch 가 한다). '없음'은 404 뿐이다.
 */
const loadShell = cache(async (tag: string): Promise<PlayerShell> => {
  const [player, renewal, battles, owned, brawlers] = await Promise.allSettled([
    playerApi.get(tag, FRESH),
    renewalApi.get("player", tag, FRESH),
    battleApi.playerBattles(tag, { offset: 0, limit: BATTLES_PAGE_SIZE }, FRESH),
    playerApi.brawlers(tag, FRESH),
    brawlerApi.list({ next: { revalidate: CACHE_SECONDS.HOUR } }),
  ]);
  if (renewal.status === "rejected") throw renewal.reason;
  if (player.status === "rejected") {
    if (isNotFound(player.reason)) return { kind: "missing", tag, renewal: renewal.value };
    throw player.reason;
  }
  const page = orEmpty(battles, { content: [], hasNext: false });
  if (brawlers.status === "rejected") throw brawlers.reason;
  return {
    kind: "found",
    tag,
    player: toPlayer(player.value),
    renewal: renewal.value,
    battles: { content: page.content.map(toBattle), hasNext: page.hasNext },
    owned: orEmpty(owned, { content: [] }).content.map(toPlayerBrawler),
    brawlerCount: brawlers.value.content.length,
  };
});

/**
 * layout · 두 page · generateMetadata 가 같은 요청 안에서 한 번만 부르게 React `cache()` 로 묶는다.
 * 키는 인자 그대로라 주소의 태그(`%23ABC` · `#abc`)를 정규화해 넘긴다.
 */
export function loadPlayerShell(rawTag: string): Promise<PlayerShell> {
  return loadShell(normalizeTag(rawTag));
}
