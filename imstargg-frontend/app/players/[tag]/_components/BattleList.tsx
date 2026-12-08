"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Button, StateView } from "@/ds/components";
import type { Battle } from "@/domains/battle/model";
import { battleQueries } from "@/domains/battle/queries";
import type { SliceResponse } from "@/lib/http/types";
import { AdUnit } from "@/web/ads/AdUnit";
import { AD_SLOTS } from "@/web/ads/slots";
import { toBattleRow } from "../_lib/battleRows";
import { BattleRow, DESKTOP_COLS } from "./BattleRow";

const FOOT = "flex justify-center px-16 pt-8 pb-16";

/**
 * '최근 전투' 카드(보드 PlayerDesktop · PlayerMobile). 첫 쪽은 서버 값(같은 키 · 같은 모양이라 initialData)이고,
 * 더 보기는 `battleQueries.playerBattles` 무한 쿼리(25개씩). 실패는 토스트 없이 목록 끝의 글자 + [다시 시도](설계 7절).
 * 갱신이 끝나면 useRenewal 이 이 태그의 쿼리를 무효화해 받은 쪽들을 다시 받는다. 카드 머리의 모드 셀렉트는
 * 백엔드에 모드 인자가 없어 두지 않는다(데이터 공백 문서 1절).
 * 서버가 첫 쪽을 받지 못했으면(firstPage null) initialData 없이 카드 안 '전투 기록을 불러오지 못했어요' + [다시 시도](refetch)다.
 * 서버가 이미 다시 시도했으므로 마운트에 저절로 다시 부르지 않는다(서버 HTML 과 수화 첫 그림이 같다).
 */
export function BattleList({ tag, firstPage }: { tag: string; firstPage: SliceResponse<Battle> | null }) {
  const titleId = useId();
  const query = useInfiniteQuery({
    ...battleQueries.playerBattles(tag),
    initialData: firstPage ? { pages: [firstPage], pageParams: [0] } : undefined,
    enabled: firstPage !== null,
  });
  // 몇 분 전은 이 목록을 처음 그린 시각으로 센다(서버와 브라우저 시각이 달라 글자가 어긋날 수 있다 — 행이 suppressHydrationWarning).
  const [now] = useState(() => Date.now());
  const rows = useMemo(() => {
    if (!query.data) return [];
    const seen = new Map<string, number>();
    return query.data.pages
      .flatMap((p) => p.content)
      .map((battle) => {
        const n = seen.get(battle.battleTime) ?? 0;
        seen.set(battle.battleTime, n + 1);
        return { key: n === 0 ? battle.battleTime : `${battle.battleTime}#${n}`, view: toBattleRow(battle, tag) };
      });
  }, [query.data, tag]);

  // 더 보기를 누른 뒤 단추가 사라지면(끝 · 실패) 포커스를 그 자리의 글자 · [다시 시도]로 옮긴다.
  const asked = useRef(false);
  const retryRef = useRef<HTMLButtonElement>(null);
  const endRef = useRef<HTMLParagraphElement>(null);
  const { isFetchingNextPage, isFetchNextPageError, hasNextPage } = query;
  useEffect(() => {
    if (!asked.current || isFetchingNextPage) return;
    asked.current = false;
    if (isFetchNextPageError) retryRef.current?.focus();
    else if (!hasNextPage) endRef.current?.focus();
  }, [isFetchingNextPage, isFetchNextPageError, hasNextPage]);
  const more = () => {
    asked.current = true;
    void query.fetchNextPage();
  };

  let foot;
  if (isFetchNextPageError) {
    foot = (
      <div className={`${FOOT} flex-col items-center gap-8`}>
        <p className="caption m-0 text-ink-2" role="status">
          전투 기록을 불러오지 못했어요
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
  } else {
    foot = (
      <p ref={endRef} tabIndex={-1} className={`caption m-0 text-ink-3 ${FOOT}`}>
        더 이상 기록이 없어요
      </p>
    );
  }

  return (
    <>
      <section className="isg-card" aria-labelledby={titleId}>
        <header className="isg-card__head">
          <h2 id={titleId} className="isg-card__title">
            최근 전투
          </h2>
        </header>
        {!query.data ? (
          <StateView
            kind="battles-error"
            actions={
              <Button variant="secondary" busy={query.isFetching} onClick={() => void query.refetch()}>
                다시 시도
              </Button>
            }
          />
        ) : rows.length === 0 ? (
          <StateView kind="battles-empty" />
        ) : (
          <>
            <div className={`label grid gap-x-12 px-24 pb-4 text-ink-3 max-lg:hidden ${DESKTOP_COLS}`} aria-hidden="true">
              <span>결과</span>
              <span>모드 · 맵</span>
              <span>내 브롤러</span>
              <span>우리 팀 vs 상대</span>
              <span className="text-right">트로피</span>
              <span />
            </div>
            <ol className="m-0 grid list-none gap-4 px-8 pb-4">
              {rows.map((r) => (
                <BattleRow key={r.key} row={r.view} now={now} />
              ))}
            </ol>
            {foot}
          </>
        )}
      </section>
      {rows.length > 0 ? <AdUnit slot={AD_SLOTS.playerDetail} /> : null}
    </>
  );
}
