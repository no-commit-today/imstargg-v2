import { useInfiniteQuery } from "@tanstack/react-query";
import type { Battle } from "@/domains/battle/model";
import { battleQueries } from "@/domains/battle/queries";
import type { SliceResponse } from "@/lib/http/types";

/**
 * 플레이어 전투 무한 쿼리(25개씩)를 보는 곳들(전투 목록 · 요약 · 모드별 승률 · 머리 최근 지표)이 함께 쓰는 옵션.
 * 첫 쪽은 서버 값이다(같은 키 · 같은 모양이라 initialData). 서버가 첫 쪽을 받지 못했으면(null) 마운트에 저절로 부르지 않는다:
 * 서버가 이미 다시 시도했다(서버 HTML 과 수화 첫 그림이 같다). 그때는 목록의 [다시 시도](refetch)가 받고, 같은 캐시를 보는 곳이
 * 모두 그 데이터로 그린다. 옵션을 한 곳에 두어 보는 곳마다 initialData · enabled 가 어긋나지 않게 한다(어긋나면 꺼야 할 곳이
 * 마운트에 부른다).
 */
export function usePlayerBattles(tag: string, firstPage: SliceResponse<Battle> | null) {
  return useInfiniteQuery({
    ...battleQueries.playerBattles(tag),
    initialData: firstPage ? { pages: [firstPage], pageParams: [0] } : undefined,
    enabled: firstPage !== null,
  });
}
