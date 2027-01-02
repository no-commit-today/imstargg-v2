import { queryOptions } from "@tanstack/react-query";
import { clubApi } from "@/domains/club/api";
import { toClub, type Club } from "@/domains/club/model";
import { queryKeys } from "@/domains/queryKeys";
import { whenNotFound } from "./whenNotFound";

/** 저장된 적 없는 클럽은 `null` 이다. 까닭은 `playerProfile` 과 같다. 공유 `clubQueries.detail` 을 부르지 않는다. */
export const clubProfile = (tag: string) =>
  queryOptions({
    queryKey: queryKeys.club.detail(tag),
    queryFn: ({ signal }): Promise<Club | null> => clubApi.get(tag, { signal }).then(toClub).catch(whenNotFound(null)),
  });
