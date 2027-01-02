import { useInfiniteQuery, useQueryClient, type InfiniteData, type QueryKey, type UseInfiniteQueryOptions } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import type { SliceResponse } from "@/lib/http/types";
import { recheckOnline } from "~/platform/queryManagers";
import { useIsOnline } from "~/platform/useIsOnline";

/** [더 보기]의 상태. busy 에는 첫 쪽부터 다시 받는 때도 든다. retrying 은 받지 못한 다음 쪽을 다시 받는 동안이다. */
export type MoreState = "ready" | "busy" | "failed" | "retrying" | "offline";

type Tagged = { tag: string };
type Received<T> = InfiniteData<SliceResponse<T>, number>;

interface FoundPages<T> {
  /** 지금까지 받은 줄. */
  items: readonly T[];
  /** 다음 쪽이 없으면 null 이다. */
  more: MoreState | null;
  /** 새 줄이 붙었는지를 준다. */
  loadMore: () => Promise<boolean>;
}

/** 쪽을 하나로 잇는다. 쪽 사이에 순위가 바뀌면 같은 것이 두 번 와 목록의 키가 겹치므로 앞의 것만 둔다. */
function listOf<T extends Tagged>({ pages }: Received<T>): T[] {
  const byTag = new Map<string, T>();
  for (const item of pages.flatMap(({ content }) => content)) if (!byTag.has(item.tag)) byTag.set(item.tag, item);
  return [...byTag.values()];
}

/** 결과의 플레이어나 클럽을 쪽마다 이어 받는다. first 는 검색이 준 첫 쪽이고, 받지 못한 묶음에는 없다. */
export function useFoundPages<T extends Tagged, K extends QueryKey>(
  options: UseInfiniteQueryOptions<SliceResponse<T>, Error, Received<T>, K, number>,
  first: readonly T[] | undefined,
): FoundPages<T> {
  const client = useQueryClient();
  const online = useIsOnline();
  // 0건인 묶음에는 이을 쪽이 없다. 켜 두면 새로 생긴 줄이 '결과가 없어요' 와 함께 보인다
  const enabled = first !== undefined && first.length > 0;
  const { data, dataUpdatedAt, fetchStatus, hasNextPage, isFetchNextPageError, fetchNextPage } = useInfiniteQuery({ ...options, enabled });

  const items = useMemo(() => {
    const received = enabled && data ? listOf(data) : [];
    return received.length > 0 ? received : (first ?? []);
  }, [enabled, data, first]);

  let more: MoreState | null = null;
  if (enabled && hasNextPage) {
    if (fetchStatus === "paused" && !online) more = "offline";
    // 다시 받는 동안에도 잠근다. 그때 다음 쪽을 부르면 다시 받기가 취소되고 낡은 첫 쪽이 새것으로 표시된다
    else if (fetchStatus !== "idle") more = isFetchNextPageError ? "retrying" : "busy";
    else more = isFetchNextPageError ? "failed" : "ready";
  }

  const offline = more === "offline";
  const { queryKey } = options;
  const pageCount = data?.pages.length ?? 0;
  const loadMore = useCallback(async () => {
    if (offline) {
      // 연결되면 멈춘 것이 스스로 이어진다
      await recheckOnline();
      return false;
    }
    const { data: received } = await fetchNextPage({ cancelRefetch: false });
    if (!received) return false;
    // 다음 쪽만 받아도 앞 쪽까지 방금 받은 것이 된다. 두면 상세가 그새 받은 새 값을 앞 쪽의 옛 값이 덮는다
    if (received.pages.length > pageCount) client.setQueryData<Received<T>>(queryKey, received, { updatedAt: dataUpdatedAt });
    return listOf(received).length > items.length;
  }, [offline, fetchNextPage, client, queryKey, dataUpdatedAt, pageCount, items]);

  return useMemo(() => ({ items, more, loadMore }), [items, more, loadMore]);
}
