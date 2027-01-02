import { queryOptions } from "@tanstack/react-query";
import { playerApi } from "@/domains/player/api";
import { toPlayer, toPlayerBrawler, type Player, type PlayerBrawler } from "@/domains/player/model";
import { queryKeys } from "@/domains/queryKeys";
import { statsApi } from "@/domains/statistics/api";
import { toPlayerPercentile } from "@/domains/statistics/player";
import { whenNotFound } from "./whenNotFound";

/**
 * 저장된 적 없는 플레이어는 오류가 아니라 `null` 이라는 값이다. 오류로 두면 다시 받을 때마다 없음 화면이 덩어리로 바뀌었다 돌아온다.
 * 같은 키를 다른 모양으로 쓰는 공유 `playerQueries.detail` 을 부르지 않는다.
 */
export const playerProfile = (tag: string) =>
  queryOptions({
    queryKey: queryKeys.player.detail(tag),
    queryFn: ({ signal }): Promise<Player | null> => playerApi.get(tag, { signal }).then(toPlayer).catch(whenNotFound(null)),
  });

export const ownedBrawlers = (tag: string) =>
  queryOptions({
    queryKey: queryKeys.player.brawlers(tag),
    queryFn: ({ signal }): Promise<PlayerBrawler[]> =>
      playerApi
        .brawlers(tag, { signal })
        .then(({ content }) => content.map(toPlayerBrawler))
        .catch(whenNotFound([])),
  });

/** 꾸밈이라 다시 시도하지 않는다. 모양이 다른 답도 여기서 옮기다 실패해 오류가 된다. */
export const playerPercentile = (tag: string) =>
  queryOptions({
    queryKey: queryKeys.player.percentile(tag),
    queryFn: ({ signal }) => statsApi.playerPercentile(tag, { signal }).then(toPlayerPercentile),
    retry: false,
  });
