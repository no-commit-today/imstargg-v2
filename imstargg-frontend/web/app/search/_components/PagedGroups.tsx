"use client";

import { useEffect, useMemo, useRef } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { BrawlerAvatar, Button, DataTable, GameImage, Highlight, NameCell, TableNoValue, TableRow } from "@/ds/components";
import type { Club } from "@/domains/club/model";
import { clubQueries } from "@/domains/club/queries";
import type { Player } from "@/domains/player/model";
import { playerQueries } from "@/domains/player/queries";
import { recentOf, type RecentInput } from "@/features/search/recentOf";
import type { SearchView } from "@/features/search/runSearch";
import { orderedPlayers, pagedQueryOf } from "@/features/search/searchView";
import {
  SEARCH_PAGE_SIZE,
  clubSearchRow,
  playerSearchRow,
  type PlayerSearchRowView,
} from "../_lib/searchRows";
import { searchGroupFailedText, type SearchGroupKey } from "@/features/search/groupText";
import { useRevealFocus } from "@/web/useRevealFocus";

const FOOT = "flex justify-center px-16 pt-4 pb-12";

/**
 * 더 보기 상태(BattleList 와 같은 모양): 다음 쪽이 있으면 [더 보기], 받다가 실패하면 목록 끝 글자 + [다시 시도](토스트 없음),
 * 끝이면 아무것도 없다(보드: 다음 쪽이 있을 때만 버튼). 누른 뒤 단추가 사라지면 포커스를 새로 보인 첫 행 · [다시 시도]로 옮긴다.
 */
function useMoreFoot(
  group: SearchGroupKey,
  query: { hasNextPage: boolean; isFetchingNextPage: boolean; isFetchNextPageError: boolean; fetchNextPage: () => Promise<unknown> },
  count: number,
) {
  const retryRef = useRef<HTMLButtonElement>(null);
  const askedAt = useRef<number | null>(null);
  // 새로 보인 첫 행은 받아 그린 뒤에 포커스를 받는다. 실패하면 [다시 시도] 로.
  const { linkRef, revealFrom } = useRevealFocus();
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = query;

  useEffect(() => {
    if (askedAt.current === null || isFetchingNextPage) return;
    askedAt.current = null;
    if (isFetchNextPageError) retryRef.current?.focus();
  }, [isFetchingNextPage, isFetchNextPageError]);

  const more = () => {
    askedAt.current = count;
    revealFrom(count);
    void fetchNextPage();
  };

  let foot = null;
  if (isFetchNextPageError) {
    foot = (
      <div className={`${FOOT} flex-col items-center gap-8`}>
        <p className="caption m-0 text-ink-2" role="status">
          {searchGroupFailedText(group)}
        </p>
        <Button ref={retryRef} variant="secondary" busy={isFetchingNextPage} onClick={more}>
          다시 시도
        </Button>
      </div>
    );
  } else if (hasNextPage) {
    foot = (
      <div className={FOOT}>
        <Button variant="secondary" busy={isFetchingNextPage} onClick={more}>
          더 보기
        </Button>
      </div>
    );
  }
  return { linkRef, foot };
}

/** 랭크 그림 + 이름(데스크탑 랭크 칸 20px · 744 미만 작은 줄 16px). 그림은 이름이 옆에 있어 alt="". */
function RankMark({ rank, small }: { rank: NonNullable<PlayerSearchRowView["rank"]>; small?: boolean }) {
  return (
    <span className={small ? "inline-flex items-center gap-2 align-top" : "inline-flex items-center gap-6 whitespace-nowrap text-ink-2"}>
      <GameImage className={small ? "size-16 flex-none object-contain" : "size-20 flex-none object-contain"} src={rank.imageUrl} alt="" />
      {rank.label}
    </span>
  );
}

type GroupProps<T> = {
  view: SearchView;
  titleId: string;
  /** 서버가 받은 첫 쪽(같은 키 · 같은 모양이라 무한 쿼리의 initialData). */
  items: T[];
  hasMore: boolean;
  onPick: (recent: RecentInput) => void;
};

/**
 * 플레이어 묶음(보드: 데스크탑 이름 · 클럽 · 랭크 · 트로피, 744 미만 이름 · 트로피 + 작은 줄 '태그 · 랭크 · 클럽').
 * 744 모양 전환은 CSS 다: 클럽 · 랭크 열은 `isg-col-desktop`, 작은 줄의 랭크 · 클럽은 `md:hidden`.
 * 더 보기는 무한 쿼리 `playerQueries.search(검색어, 20)`(서버 첫 쪽이 initialData).
 */
export function PlayerTable({ view, titleId, items, hasMore, onPick }: GroupProps<Player>) {
  const query = useInfiniteQuery({
    ...playerQueries.search(pagedQueryOf(view), SEARCH_PAGE_SIZE),
    initialData: { pages: [{ content: items, hasNext: hasMore }], pageParams: [0] },
  });
  const players = useMemo(() => orderedPlayers(view, query.data.pages.flatMap((p) => p.content)), [view, query.data]);
  const { linkRef, foot } = useMoreFoot("players", query, players.length);
  const nameQuery = view.mode === "name" ? view.query : "";
  const tagQuery = view.mode === "name" ? "" : (view.tag ?? "");

  return (
    <>
      <DataTable aria-labelledby={titleId}>
        <thead>
          <tr>
            <th scope="col">이름</th>
            <th className="isg-col-desktop" scope="col">
              클럽
            </th>
            <th className="isg-col-desktop w-140" scope="col">
              랭크
            </th>
            <th className="isg-col-count isg-num" scope="col">
              트로피
            </th>
          </tr>
        </thead>
        <tbody>
          {players.map((p, i) => {
            const v = playerSearchRow(p);
            return (
              <TableRow key={v.key}>
                <NameCell
                  linkRef={linkRef(i)}
                  href={v.href}
                  name={v.name}
                  prefetch={false}
                  onLinkClick={() => onPick(recentOf.player(p))}
                  avatar={<BrawlerAvatar type="player" name={v.name} imageUrl={v.iconUrl} decorative />}
                  title={<Highlight text={v.name} query={nameQuery} />}
                  sub={
                    <>
                      <Highlight text={v.tag} query={tagQuery} />
                      <span className="md:hidden">
                        {v.rank ? (
                          <>
                            {" · "}
                            <RankMark rank={v.rank} small />
                          </>
                        ) : null}
                        {` · ${v.club ?? "클럽 없음"}`}
                      </span>
                    </>
                  }
                />
                <td className="isg-col-desktop text-ink-2">{v.club ?? <span className="text-ink-3">클럽 없음</span>}</td>
                <td className="isg-col-desktop">
                  {v.rank ? (
                    <RankMark rank={v.rank} />
                  ) : (
                    <span className="text-ink-3">
                      <TableNoValue />
                    </span>
                  )}
                </td>
                <td className="isg-num">{v.trophies}</td>
              </TableRow>
            );
          })}
        </tbody>
      </DataTable>
      {foot}
    </>
  );
}

/** 클럽 묶음: 이름(배지) · 작은 줄 태그 + '· 멤버 n/30' · 트로피. 더 보기는 `clubQueries.search(검색어, 20)`. */
export function ClubTable({ view, titleId, items, hasMore, onPick }: GroupProps<Club>) {
  const query = useInfiniteQuery({
    ...clubQueries.search(pagedQueryOf(view), SEARCH_PAGE_SIZE),
    initialData: { pages: [{ content: items, hasNext: hasMore }], pageParams: [0] },
  });
  const clubs = useMemo(() => query.data.pages.flatMap((p) => p.content), [query.data]);
  const { linkRef, foot } = useMoreFoot("clubs", query, clubs.length);
  const nameQuery = view.mode === "name" ? view.query : "";
  const tagQuery = view.mode === "name" ? "" : (view.tag ?? "");

  return (
    <>
      <DataTable aria-labelledby={titleId}>
        <thead>
          <tr>
            <th scope="col">이름</th>
            <th className="isg-col-count isg-num" scope="col">
              트로피
            </th>
          </tr>
        </thead>
        <tbody>
          {clubs.map((c, i) => {
            const v = clubSearchRow(c);
            return (
              <TableRow key={v.key}>
                <NameCell
                  linkRef={linkRef(i)}
                  href={v.href}
                  name={v.name}
                  prefetch={false}
                  onLinkClick={() => onPick(recentOf.club(c))}
                  avatar={<BrawlerAvatar type="club" name={v.name} imageUrl={v.badgeUrl} decorative />}
                  title={<Highlight text={v.name} query={nameQuery} />}
                  sub={
                    <>
                      <span className="isg-table__sub-text">
                        <Highlight text={v.tag} query={tagQuery} />
                      </span>{" "}
                      <span className="isg-table__sub-num">{v.members}</span>
                    </>
                  }
                />
                <td className="isg-num">{v.trophies}</td>
              </TableRow>
            );
          })}
        </tbody>
      </DataTable>
      {foot}
    </>
  );
}
