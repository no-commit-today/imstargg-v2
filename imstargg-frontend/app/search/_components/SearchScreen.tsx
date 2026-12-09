"use client";

import { useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { StateView } from "@/ds/components";
import { useRecentSearches } from "@/features/search/recents";
import type { SearchView } from "@/features/search/runSearch";
import type { SearchGroupKey } from "@/features/search/groupText";
import { visibleGroups } from "../_lib/searchRows";
import { ClubTable, PlayerTable } from "./PagedGroups";
import { BrawlerTable, EventTable, GroupCard, GroupError, LoadTable } from "./SearchGroups";

/**
 * 통합 검색 결과(보드 SearchDesktop · SearchMobile). 서버가 `runSearch(q, 서버 fetchers, 20)` 로 받은 값을 그린다.
 * - 0건: 묶음 없이 StateView '‘…’ 검색 결과가 없어요'(태그 찾는 법은 쪽 머리의 버튼).
 * - 묶음: 데스크탑은 본문 열(브롤러 · 이벤트 · 플레이어) + 옆 열(클럽, 1024 에서도 두 단), 1024 미만은 같은 차례로 쌓인다.
 *   결과가 없는 묶음은 숨기고, 그 묶음만 실패하면 카드 안 오류. 태그 검색의 없는 쪽은 '불러오기 ›' 줄.
 * - 결과 줄을 누르면 최근 검색에 더한다. 줄 링크는 미리 받지 않는다. 광고는 없다.
 * 검색어가 바뀌면 부르는 쪽이 key 로 새로 세운다(더 보기 · 실패 상태가 앞 검색어에 남지 않게).
 */
export function SearchScreen({ view }: { view: SearchView }) {
  const router = useRouter();
  const { add } = useRecentSearches();
  // 쪽을 다시 받는 동안(전환) [다시 시도] 가 진행 중이다.
  const [retrying, startTransition] = useTransition();
  const retry = () => startTransition(() => router.refresh());

  if (view.empty) {
    return (
      // 끊기지 않는 긴 검색어도 칸 안에서 줄을 바꾼다.
      <div className="isg-card [overflow-wrap:anywhere]">
        <StateView type="search-empty" query={view.query} />
      </div>
    );
  }

  const group = (key: SearchGroupKey): ReactNode => {
    const state = view[key];
    return (
      <GroupCard key={key} group={key}>
        {(titleId) => {
          if (state.status === "error") return <GroupError group={key} onRetry={retry} retrying={retrying} />;
          if (state.status === "hidden") return null;
          if (key === "brawlers" && view.brawlers.status === "ok")
            return <BrawlerTable titleId={titleId} rows={view.brawlers.items} query={view.query} onPick={add} />;
          if (key === "events" && view.events.status === "ok")
            return <EventTable titleId={titleId} events={view.events.items} query={view.query} onPick={add} />;
          if (key === "players" && view.players.status === "ok") {
            if (view.players.items.length === 0 && view.tag) return <LoadTable titleId={titleId} type="player" tag={view.tag} />;
            return <PlayerTable view={view} titleId={titleId} items={view.players.items} hasMore={view.players.hasMore} onPick={add} />;
          }
          if (key === "clubs" && view.clubs.status === "ok") {
            if (view.clubs.items.length === 0 && view.tag) return <LoadTable titleId={titleId} type="club" tag={view.tag} />;
            return <ClubTable view={view} titleId={titleId} items={view.clubs.items} hasMore={view.clubs.hasMore} onPick={add} />;
          }
          return null;
        }}
      </GroupCard>
    );
  };

  const { main, side } = visibleGroups(view);
  return (
    <div className="flex flex-col gap-16 lg:flex-row lg:flex-wrap lg:items-start lg:gap-24">
      {main.length > 0 ? (
        <div className="flex min-w-0 flex-col gap-16 lg:flex-[999_1_640px] lg:gap-24">{main.map(group)}</div>
      ) : null}
      {side.length > 0 ? <div className="flex min-w-0 flex-col gap-16 lg:flex-[1_1_300px] lg:gap-24">{side.map(group)}</div> : null}
    </div>
  );
}
