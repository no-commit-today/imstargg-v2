"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { Button, EventCard, SearchField, SectionHead, Skeleton, StateView } from "@/ds/components";
import type { RotationEvent } from "@/domains/event/model";
import { eventQueries } from "@/domains/event/queries";
import { AdUnit } from "@/web/ads/AdUnit";
import { AD_SLOTS } from "@/web/ads/slots";
import { useDebouncedValue } from "@/web/useDebouncedValue";
import { useNow } from "@/web/useNow";
import { nextRefreshTarget, rotationCards, toEventCard, type EventCardView } from "../_lib/eventCards";
import type { EventsPageData } from "../_lib/loadEventsPage";
import { useRetry } from "@/web/queryFailed";

/** 맵 이름 칸: 입력이 이만큼 멈춘 뒤 찾는다. */
const SEARCH_DEBOUNCE_MS = 300;
/** 종료 시각 바로 뒤에는 서버 목록이 아직 바뀌지 않았을 수 있어 조금 늦게 다시 받는다. */
const REFRESH_DELAY_MS = 2_000;
/** setTimeout 이 받는 가장 긴 지연(넘으면 바로 불린다). */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

/** 맵 이름 칸(240px)과 나란한 제목 줄: 칸 높이의 세로 가운데에 서고 칸까지 16px 를 남긴다. */
const FIELD_ROW = "flex items-center md:min-h-(--control-h) md:pr-256";

/**
 * 가장 이른 종료 시각 뒤 서버 목록을 한 번 다시 받는다. 종료 시각마다 한 번이다: 다시 받은 값이 아직 바뀌지 않은
 * 캐시라도 같은 시각에 다시 부르지 않고, 그다음 종료 시각이 지나면 한 번 더 받는다(`nextRefreshTarget`).
 * 부른 시각을 상태로 두어, 받은 값이 그대로여도 다음 종료 시각의 타이머를 다시 건다.
 */
function useRefreshAfterEarliestEnd(rotation: readonly RotationEvent[]) {
  const router = useRouter();
  const [firedFor, setFiredFor] = useState<number | null>(null);
  useEffect(() => {
    const now = Date.now();
    const target = nextRefreshTarget(rotation, firedFor, now);
    if (target === null) return;
    const delay = Math.max(0, target - now) + REFRESH_DELAY_MS;
    if (delay > MAX_TIMEOUT_MS) return;
    const timer = setTimeout(() => {
      setFiredFor(target);
      router.refresh();
    }, delay);
    return () => clearTimeout(timer);
  }, [rotation, firedFor, router]);
}

/**
 * 744 미만 최소 104px · 이상 150px 자동 열(README EventCard). 카드는 상세를 미리 받지 않는다: 상세는 첫 요청 때 만들어
 * 화면에 보이는 카드마다 미리 받으면 쪽을 그만큼 만든다(조정자 결정 2026-12-08, 브롤러 행과 같다).
 */
function CardGrid({ cards }: { cards: readonly EventCardView[] }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-8 md:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] md:gap-12">
      {cards.map((c) => (
        <EventCard
          key={c.id}
          href={c.href}
          mode={c.mode}
          modeName={c.modeName}
          modeIconUrl={c.modeIconUrl}
          mapName={c.mapName}
          mapImageUrl={c.mapImageUrl}
          remaining={c.remaining}
          prefetch={false}
        />
      ))}
    </div>
  );
}

function SearchResults({ term, debounced, onClear }: { term: string; debounced: string; onClear: () => void }) {
  // 앞 검색어의 결과를 새 검색어 아래 두지 않는다(keepPreviousData 없음): 입력이 멈추기 전 · 받는 동안은 덩어리.
  const query = useQuery(eventQueries.search(debounced));
  const settled = term.trim() === debounced.trim();
  const name = term.trim();

  let body: ReactNode;
  const { failed, retrying, retry, focusRef } = useRetry(query);
  if (!settled || (query.isPending && !failed)) {
    body = (
      <div className="isg-card flex flex-col gap-12 p-12" aria-busy="true">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} width={`${60 - i * 15}%`} />
        ))}
      </div>
    );
  } else if (failed || query.data === undefined) {
    body = (
      <div className="isg-card">
        <StateView
          type="failed"
          message="이벤트를 불러오지 못했어요"
          actions={
            <Button variant="secondary" busy={retrying} onClick={retry}>
              다시 시도
            </Button>
          }
        />
      </div>
    );
  } else if (query.data.length === 0) {
    body = (
      // 끊기지 않는 긴 검색어도 칸 안에서 줄을 바꾼다.
      <div className="isg-card [overflow-wrap:anywhere]">
        <StateView
          type="search-empty"
          query={name}
          actions={
            <Button variant="secondary" onClick={onClear}>
              검색어 지우기
            </Button>
          }
        />
      </div>
    );
  } else {
    body = <CardGrid cards={query.data.map((e) => toEventCard(e))} />;
  }

  return (
    <section className="flex flex-col gap-12 max-md:hidden" aria-labelledby="search-results">
      <div className={FIELD_ROW}>
        <div className="isg-sectionhead">
          <h2 id="search-results" ref={focusRef}>
            검색 결과
          </h2>
        </div>
      </div>
      {body}
    </section>
  );
}

/**
 * 이벤트 목록 화면(보드 MapsDesktop · MapsMobile)의 본문. 서버가 받은 로테이션 · 경쟁전 맵을 그대로 그리고
 * (클라이언트에서 다시 받지 않는다), 가장 이른 종료 시각 뒤 서버 목록을 다시 받는다.
 * 744 이상은 첫 묶음 제목 줄 오른쪽 끝의 맵 이름 칸으로 찾고, 찾는 동안 목록 대신 결과를 보인다. 목록과 결과가 바뀌어도
 * 칸은 그대로여야 해서 두 묶음 밖에 두고 제목 줄 위에 얹는다. 744 미만은 칸이 없어 결과 · 목록 전환도 CSS 로 744 이상에만
 * 건다: 찾던 채로 폭이 줄어도 지울 수 없는 검색어로 걸러진 목록이 남지 않는다. 찾는 말은 주소에 두지 않는다.
 */
export function EventsScreen({ rotation, ranked, renderedAt }: EventsPageData) {
  const now = useNow(renderedAt);
  useRefreshAfterEarliestEnd(rotation);

  const [term, setTerm] = useState("");
  const debounced = useDebouncedValue(term, SEARCH_DEBOUNCE_MS);
  const searching = term.trim() !== "";
  const fieldRef = useRef<HTMLInputElement>(null);
  const clear = () => {
    setTerm("");
    // 누른 버튼이 사라지면 포커스가 문서 처음으로 빠진다: 이름 칸으로 돌려 둔다.
    fieldRef.current?.focus();
  };

  const rotationList = useMemo(() => rotationCards(rotation, { now, renderedAt }), [rotation, now, renderedAt]);
  const rankedList = useMemo(() => ranked.map((e) => toEventCard(e)), [ranked]);

  return (
    <div className="relative">
      <SearchField
        ref={fieldRef}
        className="max-md:hidden md:absolute md:top-0 md:right-0 md:w-240"
        label="맵 이름 검색"
        placeholder="맵 이름"
        value={term}
        onValueChange={setTerm}
      />
      <div className={clsx("flex flex-col gap-20 md:gap-32", searching && "md:hidden")}>
        <section className="flex flex-col gap-12" aria-labelledby="rotation">
          <div className={FIELD_ROW}>
            <SectionHead id="rotation" title="현재 진행 중" desc="곧 끝나는 맵부터 보여요" />
          </div>
          {rotationList.length > 0 ? (
            <CardGrid cards={rotationList} />
          ) : (
            <div className="isg-card">
              <StateView type="empty" message="진행 중인 이벤트가 없어요" />
            </div>
          )}
        </section>
        {rankedList.length > 0 ? (
          <section className="flex flex-col gap-12" aria-labelledby="ranked">
            <SectionHead id="ranked" title="경쟁전 맵" desc="이번 시즌 경쟁전에 나오는 맵이에요" />
            <CardGrid cards={rankedList} />
          </section>
        ) : null}
        {rotationList.length > 0 || rankedList.length > 0 ? <AdUnit slot={AD_SLOTS.events} /> : null}
      </div>
      {searching ? <SearchResults term={term} debounced={debounced} onClear={clear} /> : null}
    </div>
  );
}
