import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { Club } from "@/domains/club/model";
import type { BattleEvent } from "@/domains/event/model";
import type { Player } from "@/domains/player/model";
import { clubProfile } from "~/queries/club";
import { eventDetail } from "~/queries/event";
import { playerProfile } from "~/queries/player";

export type FoundProfile = { type: "player"; value: Player } | { type: "club"; value: Club } | { type: "event"; value: BattleEvent };

function detailKeyOf({ type, value }: FoundProfile): QueryKey {
  switch (type) {
    case "player":
      return playerProfile(value.tag).queryKey;
    case "club":
      return clubProfile(value.tag).queryKey;
    case "event":
      return eventDetail(value.id).queryKey;
  }
}

/** 찾은 것을 상세의 앞 값으로 둔다. 상세가 첫 그림부터 이름을 보이고, 플레이어와 클럽은 뒤에서 새로 받는다. from 은 그것을 받은 검색의 키다. */
export function seedProfile(client: QueryClient, found: FoundProfile, from: QueryKey): void {
  const queryKey = detailKeyOf(found);
  // 받은 시각도 함께 옮긴다. 두지 않으면 방금 받은 값이 되어 상세가 새로 받지 않는다
  const updatedAt = client.getQueryState(from)?.dataUpdatedAt ?? 0;
  // 비었을 때만 넣으면 앞서 없던 플레이어는 없음 화면이 먼저 보인다
  if ((client.getQueryState(queryKey)?.dataUpdatedAt ?? 0) < updatedAt) client.setQueryData<FoundProfile["value"] | null>(queryKey, found.value, { updatedAt });
}
