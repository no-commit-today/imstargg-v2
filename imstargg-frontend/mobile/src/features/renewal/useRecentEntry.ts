import { useEffect, useRef } from "react";
import type { RenewalType } from "@/domains/renewal/model";
import type { RecentInput } from "@/features/search/recentOf";
import { addRecent, updateRecent } from "~/platform/recents";

/** 사람이 불러오기를 누른 것. 화면을 닫고 다시 열어도 끝나면 최근 검색에 남게 화면 밖에 둔다. */
const requested = new Set<string>();

/**
 * 플레이어나 클럽의 상세가 최근 검색에 하는 일. 있으면 이름과 그림을 새것으로 고치고, 사람이 눌러 불러온 것은 맨 앞에 더한다.
 * `toEntry` 는 `recentOf` 의 것이다. 불러오기를 누를 때 부를 함수를 돌려준다.
 */
export function useRecentEntry<T>(type: RenewalType, tag: string, entity: T | null | undefined, toEntry: (entity: T) => RecentInput): () => void {
  // 플레이어와 클럽의 태그는 같을 수 있다
  const id = `${type}:${tag}`;
  const last = useRef<RecentInput | null>(null);
  useEffect(() => {
    if (!entity) return;
    const entry = toEntry(entity);
    const { name, imageUrl } = entry;
    // 효과는 화면으로 돌아올 때 앞 값으로 먼저 돈다. 또 쓰면 그사이 위의 화면이 고친 이름을 되돌린다
    const changed = last.current?.name !== name || last.current.imageUrl !== imageUrl;
    last.current = entry;
    if (requested.delete(id)) addRecent(entry);
    else if (changed) updateRecent(type, tag, { name, imageUrl });
  }, [id, type, tag, entity, toEntry]);
  return () => void requested.add(id);
}
