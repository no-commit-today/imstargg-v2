"use client";

import { useCallback, useId, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, ButtonLink, Card, DataTable, GameImage, MetricDescription, NameCell, Skeleton, StateView, TableRow, modeAttr } from "@/ds/components";
import type { Brawler } from "@/domains/brawler/model";
import type { BattleEvent, RotationEvent } from "@/domains/event/model";
import { eventQueries } from "@/domains/event/queries";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import type { BrawlerResultStats, EventResultStatsItem } from "@/domains/statistics/model";
import type { StatsPatch } from "@/domains/statistics/patch";
import { sameStatsFilter, statsQueries, type StatsFilter } from "@/domains/statistics/queries";
import { isRankedRange } from "@/domains/statistics/ranges";
import { bestEvents, fromRanked, fromRotation, type EventRow } from "@/features/best-events/bestEvents";
import { routes } from "@/lib/routes";
import { remainingLabel } from "@/lib/time";
import { useRetry } from "@/web/queryFailed";
import { serverSnapshot } from "@/web/serverSnapshot";
import { useNow } from "@/web/useNow";
import { EVENT_ROWS_MOBILE, eventHref, toEventRowView } from "../_lib/eventRows";

const TITLE = "잘 맞는 이벤트";

/** 제목 옆의 말: 어느 이벤트끼리 견주는지. 이벤트 상세 머리의 상태 칩과 같은 말 · 같은 그림이다. */
function KindTag({ ranked }: { ranked: boolean }) {
  return (
    <span className="isg-tag">
      <GameImage className="isg-tag__img" src={ranked ? "/assets/icon_ranked_front.png" : "/assets/icon_trophy.webp"} alt="" />
      {ranked ? "경쟁전 맵" : "현재 진행 중"}
    </span>
  );
}

/** 맵 이름 아래 작은 줄 '브롤 하키 · 10시간 남음'. 경쟁전 맵 · 끝난 이벤트는 모드 이름만이다. */
function EventSub({ modeName, endTime, renderedAt }: { modeName: string | null; endTime: string | null; renderedAt: number }) {
  const now = useNow(renderedAt);
  return [modeName, endTime && remainingLabel(endTime, now)].filter(Boolean).join(" · ");
}

type TableProps = {
  titleId: string;
  rows: readonly EventRow[];
  /** 표가 보이는 조건(받는 동안은 앞 조건). 행 주소에 싣는다. */
  filter: StatsFilter;
  patches: StatsPatch[];
  busy: boolean;
  /** 744 미만에서 넷째 줄부터도 보인다. */
  open: boolean;
  renderedAt: number;
};

/** 744 이상은 승률 · 전체 대비 · 전투 세 열, 미만은 승률 한 열이고 그 아래에 전체 대비를 적는다. 행은 이벤트 상세 링크다(미리 받지 않는다). */
function EventTable({ titleId, rows, filter, patches, busy, open, renderedAt }: TableProps) {
  return (
    <DataTable busy={busy} aria-labelledby={titleId}>
      <thead>
        <tr>
          <th scope="col">이벤트</th>
          <th className="isg-col-num isg-num max-md:w-122 max-md:pr-12" scope="col">
            승률
          </th>
          <th className="isg-col-wide isg-num" scope="col" aria-label="전체 대비">
            전체 대비
            <MetricDescription metric="전체 대비" text={METRIC_DESCRIPTION.overallDiff} />
          </th>
          <th className="isg-col-wide isg-num" scope="col">
            전투
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => {
          const v = toEventRowView(row);
          return (
            <TableRow key={v.id} className={!open && i >= EVENT_ROWS_MOBILE ? "max-md:hidden" : undefined}>
              <NameCell
                href={eventHref(v.id, filter, patches)}
                name={v.mapName}
                prefetch={false}
                avatar={
                  <span className="isg-mode isg-mode--tile" {...modeAttr(v.mode)} aria-hidden="true">
                    <span className="isg-mode__tile">
                      <GameImage src={v.modeIconUrl} alt="" />
                    </span>
                  </span>
                }
                sub={<EventSub modeName={v.modeName} endTime={v.endTime} renderedAt={renderedAt} />}
              />
              <td className="isg-num max-md:pr-12">
                <span className="isg-table__strong">{v.winRate}</span>
                <span className="isg-table__sub block text-ink-2 md:hidden">전체 대비 {v.diff}</span>
              </td>
              <td className="isg-col-wide isg-num text-ink-2">{v.diff}</td>
              <td className="isg-col-wide isg-num">{v.battles}</td>
            </TableRow>
          );
        })}
      </tbody>
    </DataTable>
  );
}

function LoadingRows() {
  return (
    <div className="flex flex-col gap-12 px-16 pb-16" aria-busy="true">
      {Array.from({ length: EVENT_ROWS_MOBILE }, (_, i) => (
        <span key={i} className="flex items-center gap-12">
          <Skeleton shape="avatar" />
          <Skeleton width="40%" />
        </span>
      ))}
    </div>
  );
}

/** 지금 보이는 표의 조건과 그 조건의 두 통계. 늘 같은 조건끼리다. */
interface ShownPair {
  filter: StatsFilter;
  overall: BrawlerResultStats;
  stats: EventResultStatsItem[];
}

export type EventsCardProps = {
  brawler: Brawler;
  /** 쪽 필터의 티어 구간 · 패치. 패치가 없으면(통계 준비 중) null 이다. */
  filter: StatsFilter | null;
  patches: StatsPatch[];
  /** 기본 조건(트로피 1,000+ · 최신 패치)인가: 그때만 서버의 통계를 첫 값으로 쓴다. */
  isDefault: boolean;
  initial: {
    /** 모든 이벤트 1인 통계(머리와 같은 값). */
    overall: BrawlerResultStats | null;
    eventStats: EventResultStatsItem[] | null;
    rotation: RotationEvent[];
    rankedEvents: BattleEvent[];
  };
  /** 서버 값을 받은 시각(ms, ISR 이 그린 시각). */
  renderedAt: number;
};

/**
 * '잘 맞는 이벤트'(보드 BrawlerDesktop · BrawlerMobile `#maps`): 고른 티어 구간에서 할 수 있는 이벤트 가운데 이 브롤러의 승률이 평소보다 높은 것.
 * 트로피 구간은 지금 열린 이벤트, 경쟁전 구간은 이번 시즌 경쟁전 맵이다(경쟁전 구간에는 로테이션 이벤트의 전투가 없다).
 * '전체 대비' 는 머리가 쓰는 1인 통계(같은 쿼리)와 이벤트별 통계를 같은 조건으로 잇는다. 둘이 따로 오므로 모두 새 조건 값이 올 때까지
 * 앞 조건의 짝을 그대로 보이고(aria-busy) 제목 옆의 말까지 한 번에 바꾼다(이벤트 상세 ResultStats 와 같은 규칙).
 */
export function EventsCard({ filter, ...props }: EventsCardProps) {
  if (filter === null) {
    return (
      <Card id="maps" flush headingLevel={2} title={TITLE}>
        <StateView type="preparing" />
      </Card>
    );
  }
  return <EventStatsCard filter={filter} {...props} />;
}

function EventStatsCard({ brawler, filter, patches, isDefault, initial, renderedAt }: EventsCardProps & { filter: StatsFilter }) {
  const titleId = useId();
  const [open, setOpen] = useState(false);

  const overallQuery = useQuery({
    ...statsQueries.brawlerResult(null, filter),
    ...serverSnapshot(isDefault ? initial.overall : null, renderedAt),
  });
  const statsQuery = useQuery({
    ...statsQueries.eventResult(brawler.id, filter),
    ...serverSnapshot(isDefault ? initial.eventStats : null, renderedAt),
  });
  const overallRetry = useRetry(overallQuery);
  const statsRetry = useRetry(statsQuery);

  const [shown, setShown] = useState<ShownPair | null>(() =>
    isDefault && initial.overall && initial.eventStats ? { filter, overall: initial.overall, stats: initial.eventStats } : null,
  );
  // 지금 조건의 두 값이 모두 왔을 때만 보이는 짝을 바꾼다(앞 렌더의 값을 기억하는 상태 조정, 렌더 중 한 번).
  if (overallQuery.data && statsQuery.data && (shown?.overall !== overallQuery.data || shown?.stats !== statsQuery.data)) {
    setShown({ filter, overall: overallQuery.data, stats: statsQuery.data });
  }
  const busy = shown !== null && !sameStatsFilter(shown.filter, filter);
  const failed = overallRetry.failed || statsRetry.failed;

  // 목록은 서버가 늘 받아 두어 오류 상태가 없다. 오래된 HTML 로 들어오면 지금 쓰는 쪽만 다시 받는다.
  const ranked = isRankedRange(filter.tierRange);
  const rotation = useQuery({ ...eventQueries.rotation(), ...serverSnapshot(initial.rotation, renderedAt), enabled: !ranked }).data;
  const rankedEvents = useQuery({ ...eventQueries.ranked(), ...serverSnapshot(initial.rankedEvents, renderedAt), enabled: ranked }).data;

  const best = useMemo(() => {
    if (!shown) return null;
    const playable = isRankedRange(shown.filter.tierRange) ? fromRanked(rankedEvents ?? []) : fromRotation(rotation ?? []);
    const overall = shown.overall.items.find((i) => i.brawler?.id === brawler.id);
    return bestEvents(playable, shown.stats, overall?.winRate ?? null);
  }, [shown, rankedEvents, rotation, brawler.id]);

  // 단추 하나가 두 쿼리를 맡는다: 실패한 쪽만 다시 받고(useRetry), 성공 뒤 포커스는 같은 제목으로 간다.
  const retry = () => {
    overallRetry.retry();
    statsRetry.retry();
  };
  const { focusRef: overallFocusRef } = overallRetry;
  const { focusRef: statsFocusRef } = statsRetry;
  const titleRef = useCallback(
    (el: HTMLElement | null) => {
      overallFocusRef(el);
      statsFocusRef(el);
    },
    [overallFocusRef, statsFocusRef],
  );

  let body: ReactNode;
  /** 제목 옆의 말: 보이는 것의 구간을 따른다(앞 표를 보이는 동안은 앞 구간). */
  let tagRanked = ranked;
  if (failed) {
    body = (
      <StateView
        type="season-stats-error"
        actions={
          <Button variant="secondary" busy={overallRetry.retrying || statsRetry.retrying} onClick={retry}>
            다시 시도
          </Button>
        }
      />
    );
  } else if (!shown || !best || (busy && best.type !== "rows")) {
    // 앞 조건이 비었어도 받는 동안은 받는 중이다: 빈 상태는 새 결과로 확정됐을 때만.
    body = <LoadingRows />;
  } else if (best.type === "insufficient") {
    body = <StateView type="insufficient" />;
  } else if (best.type === "none") {
    body = <StateView type="no-result" message="평소보다 승률이 높은 이벤트가 없어요" />;
  } else {
    tagRanked = isRankedRange(shown.filter.tierRange);
    const more = best.rows.length - EVENT_ROWS_MOBILE;
    body = (
      <>
        {/* 넓은 화면에서 이름과 승률이 멀어지지 않게 표만 720 까지(보드 BrawlerDesktop) */}
        <div className="md:max-w-720">
          <EventTable titleId={titleId} rows={best.rows} filter={shown.filter} patches={patches} busy={busy} open={open} renderedAt={renderedAt} />
        </div>
        {more > 0 ? (
          <div className="flex justify-center px-16 pt-4 pb-12 md:hidden">
            <Button variant="secondary" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              {open ? "이벤트 접기" : `이벤트 ${more}개 더 보기`}
            </Button>
          </div>
        ) : null}
      </>
    );
  }

  return (
    <Card
      id="maps"
      flush
      headingLevel={2}
      titleId={titleId}
      titleRef={titleRef}
      title={
        <span className="flex flex-wrap items-center gap-x-8 gap-y-2">
          {TITLE} <KindTag ranked={tagRanked} />
        </span>
      }
      action={
        <ButtonLink variant="text" className="max-md:hidden" href={routes.events()}>
          모든 이벤트
        </ButtonLink>
      }
    >
      {body}
    </Card>
  );
}
