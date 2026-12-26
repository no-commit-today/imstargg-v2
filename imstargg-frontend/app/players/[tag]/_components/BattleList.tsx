"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Card, StateView } from "@/ds/components";
import type { Battle } from "@/domains/battle/model";
import type { SliceResponse } from "@/lib/http/types";
import { AdUnit } from "@/web/ads/AdUnit";
import { AD_SLOTS } from "@/web/ads/slots";
import { toBattleRow } from "../_lib/battleRows";
import { usePlayerBattles } from "../_lib/usePlayerBattles";
import { BattleRow, desktopCols } from "./BattleRow";

const FOOT = "flex justify-center px-16 pt-8 pb-16";

const battleCount = (pages: readonly SliceResponse<Battle>[] | undefined) =>
  pages?.reduce((n, p) => n + p.content.length, 0) ?? 0;

/**
 * '최근 전투' 카드(보드 PlayerDesktop · PlayerMobile). 첫 쪽은 서버 값이고, 더 보기는 `usePlayerBattles` 무한 쿼리(25개씩).
 * 실패는 토스트 없이 목록 끝의 글자 + [다시 시도](설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 7절).
 * 누른 더 보기가 붙으면 화면 밖 상태 글자가 붙은 수를 한 번 알린다.
 * 갱신이 끝나면 useRenewal 이 이 태그의 쿼리를 무효화해 받은 쪽들을 다시 받는다. 카드 머리의 모드 셀렉트는
 * 백엔드에 모드 인자가 없어 두지 않는다(데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md` 1절).
 * 서버가 첫 쪽을 받지 못했으면(firstPage null) 카드 안 '전투 기록을 불러오지 못했어요' + [다시 시도](refetch)다.
 */
export function BattleList({ tag, firstPage }: { tag: string; firstPage: SliceResponse<Battle> | null }) {
  const query = usePlayerBattles(tag, firstPage);
  // 몇 분 전은 데이터를 받은 시각으로 센다(갱신 · 더 보기로 새로 받으면 다시 잡는다). 캐시에 남은 옛 데이터로 다시 붙으면
  // 받은 시각이 지나 있어 붙은 시각을 쓴다. 서버와 브라우저 시각이 달라 글자가 어긋날 수 있다 — 행이 suppressHydrationWarning.
  const [mountedAt] = useState(() => Date.now());
  const now = Math.max(mountedAt, query.dataUpdatedAt);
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

  // 한 전투라도 내 전투 수치가 있을 때만 그 열을 둔다. 더 보기로 첫 값이 붙으면 그때 생긴다.
  const showStats = rows.some((r) => r.view.stats !== null);

  // 더 보기를 누른 뒤 단추가 사라지면(끝 · 실패) 포커스를 그 자리의 글자 · [다시 시도]로 옮긴다.
  // 다시 시도가 성공해 [다시 시도] 가 [더 보기]로 바뀌면(포커스가 문서 처음으로 빠짐) [더 보기]로 옮긴다.
  // 평범한 더 보기 성공은 같은 단추가 남아 있어 옮기지 않는다: 받는 동안 다른 곳으로 옮긴 포커스를 빼앗지 않고,
  // 눌러도 단추에 포커스가 없는 Safari 에서 위에 붙은 전투를 건너 단추까지 스크롤하지 않는다. 그래서 누른 곳이 [다시 시도]일 때만이다.
  const asked = useRef(false);
  const fromRetry = useRef(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  const retryRef = useRef<HTMLButtonElement>(null);
  const endRef = useRef<HTMLParagraphElement>(null);
  const { isFetchingNextPage, isFetchNextPageError, hasNextPage } = query;
  useEffect(() => {
    if (!asked.current || isFetchingNextPage) return;
    asked.current = false;
    const retried = fromRetry.current;
    fromRetry.current = false;
    if (isFetchNextPageError) retryRef.current?.focus();
    else if (!hasNextPage) endRef.current?.focus();
    else if (retried && (document.activeElement === null || document.activeElement === document.body)) moreRef.current?.focus();
  }, [isFetchingNextPage, isFetchNextPageError, hasNextPage]);
  // 누른 더 보기(실패 뒤 다시 시도 포함)가 붙인 수. 누를 때 비워야 같은 수가 연달아 붙어도 다시 읽힌다.
  // 붙은 것이 없으면(끝) 알리지 않는다: 포커스가 끝 글자로 가 그 글자가 읽힌다. 갱신으로 다시 받은 것은 누른 것이 아니라 알리지 않는다.
  const [moreStatus, setMoreStatus] = useState("");
  const more = () => {
    asked.current = true;
    fromRetry.current = isFetchNextPageError;
    setMoreStatus("");
    const before = battleCount(query.data?.pages);
    void query.fetchNextPage().then((result) => {
      if (result.isError) return;
      const added = battleCount(result.data?.pages) - before;
      if (added > 0) setMoreStatus(`전투 ${added}개를 더 불러왔어요`);
    });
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
        <Button ref={moreRef} variant="secondary" busy={isFetchingNextPage} onClick={more}>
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
      <Card flush headingLevel={2} title="최근 전투">
        {!query.data ? (
          <StateView
            type="battles-error"
            actions={
              <Button variant="secondary" busy={query.isFetching} onClick={() => void query.refetch()}>
                다시 시도
              </Button>
            }
          />
        ) : rows.length === 0 ? (
          <StateView type="battles-empty" />
        ) : (
          <>
            <div className={`label grid gap-x-8 px-20 pb-4 text-ink-3 max-md:hidden lg:gap-x-12 lg:px-24 ${desktopCols(showStats)}`} aria-hidden="true">
              <span>결과</span>
              <span>모드 · 맵</span>
              <span>내 브롤러</span>
              {showStats ? <span className="text-right whitespace-nowrap">K/D · 피해</span> : null}
              <span>우리 팀 vs 상대</span>
              <span className="text-right">트로피</span>
              <span />
            </div>
            <ol className="m-0 grid list-none gap-4 px-8 pb-4">
              {rows.map((r) => (
                <BattleRow key={r.key} row={r.view} now={now} showStats={showStats} />
              ))}
            </ol>
            {foot}
          </>
        )}
        <p className="isg-sr" role="status">
          {moreStatus}
        </p>
      </Card>
      {rows.length > 0 ? <AdUnit slot={AD_SLOTS.playerDetail} /> : null}
    </>
  );
}
