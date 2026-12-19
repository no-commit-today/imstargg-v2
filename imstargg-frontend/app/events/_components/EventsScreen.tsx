"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { Button, EventCard, SearchField, Skeleton, StateView } from "@/ds/components";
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

const TITLE = "m-0 font-bold text-(length:--fs-card-title) leading-(--lh-card-title)"; // 1024 미만 title-section, 이상 title-3
const COUNT = "text-(length:--fs-small) leading-(--lh-small) text-ink-3"; // 1024 미만 caption, 이상 small

/**
 * 가장 이른 종료 시각 뒤 서버 목록(ISR)을 한 번 다시 받는다. 종료 시각마다 한 번이다: 다시 받은 값이 아직 바뀌지 않은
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
 * 1024 미만 최소 104px · 이상 150px 자동 열(README EventCard). 카드는 상세를 미리 받지 않는다: 상세는 첫 요청 때 만들어
 * 화면에 보이는 카드마다 미리 받으면 쪽을 그만큼 만든다(조정자 결정 2026-12-08, 브롤러 행과 같다).
 */
function CardGrid({ cards }: { cards: readonly EventCardView[] }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-8 lg:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] lg:gap-12">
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

/** 묶음(보드: h2 + 개수, 그 아래 카드 격자). `titleRef` 는 다시 시도가 성공한 뒤 포커스를 받는 제목 자리다. */
function EventSection({
  id,
  title,
  count,
  className,
  titleRef,
  children,
}: {
  id: string;
  title: string;
  count?: number;
  className?: string;
  titleRef?: (el: HTMLElement | null) => void;
  children: ReactNode;
}) {
  return (
    <section className={clsx("flex flex-col gap-12", className)} aria-labelledby={id}>
      <div className="flex items-baseline gap-8">
        <h2 id={id} ref={titleRef} className={TITLE}>
          {title}
        </h2>
        {count !== undefined ? <span className={COUNT}>{count}개</span> : null}
      </div>
      {children}
    </section>
  );
}

function SearchResults({ term, debounced, onClear }: { term: string; debounced: string; onClear: () => void }) {
  // 앞 검색어의 결과를 새 검색어 아래 두지 않는다(keepPreviousData 없음): 입력이 멈추기 전 · 받는 동안은 덩어리.
  const query = useQuery(eventQueries.search(debounced));
  const settled = term.trim() === debounced.trim();
  const name = term.trim();

  let body: ReactNode;
  let count: number | undefined;
  const retry = useRetry(query);
  const failed = retry.failed;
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
            <Button variant="secondary" busy={retry.retrying} onClick={retry.retry}>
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
    count = query.data.length;
    body = <CardGrid cards={query.data.map((e) => toEventCard(e))} />;
  }

  return (
    <EventSection id="search-results" title="검색 결과" count={count} className="max-lg:hidden" titleRef={retry.focusRef}>
      {body}
    </EventSection>
  );
}

/**
 * 이벤트 목록 화면(보드 MapsDesktop · MapsMobile)의 본문. 서버가 받은 로테이션 · 경쟁전 맵을 그대로 그리고
 * (클라이언트에서 다시 받지 않는다), 가장 이른 종료 시각 뒤 서버 목록을 다시 받는다.
 * 데스크탑은 제목 줄 오른쪽 맵 이름 칸으로 찾고, 찾는 동안 목록 대신 결과를 보인다. 1024 미만은 칸이 없어(보드)
 * 결과 · 목록 전환도 CSS 로 1024 이상에만 건다.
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
    <>
      <div className="contents lg:flex lg:items-center lg:justify-between lg:gap-16">
        <h1 className="isg-sr title-1 lg:not-sr-only">이벤트</h1>
        <SearchField
          ref={fieldRef}
          className="max-lg:hidden lg:flex-[0_1_240px]"
          label="맵 이름 검색"
          placeholder="맵 이름"
          value={term}
          onValueChange={setTerm}
        />
      </div>
      <div className={clsx("contents", searching && "lg:hidden")}>
        <EventSection id="rotation" title="현재 진행 중" count={rotationList.length > 0 ? rotationList.length : undefined}>
          {rotationList.length > 0 ? (
            <CardGrid cards={rotationList} />
          ) : (
            <div className="isg-card">
              <StateView type="empty" message="진행 중인 이벤트가 없어요" />
            </div>
          )}
        </EventSection>
        {rankedList.length > 0 ? (
          <EventSection id="ranked" title="경쟁전 맵" count={rankedList.length}>
            <CardGrid cards={rankedList} />
          </EventSection>
        ) : null}
        {rotationList.length > 0 || rankedList.length > 0 ? <AdUnit slot={AD_SLOTS.events} /> : null}
      </div>
      {searching ? <SearchResults term={term} debounced={debounced} onClear={clear} /> : null}
    </>
  );
}
