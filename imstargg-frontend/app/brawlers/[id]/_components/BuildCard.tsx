"use client";

import { brawlerRarityKey } from "@/domains/brawler/rarityKey";

import { useId, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { BrawlerAvatar, Button, Card, FilterBar, GameImage, MetricDescription, Select, Skeleton, StateView, TableNoValue } from "@/ds/components";
import type { Brawler, BrawlerItems } from "@/domains/brawler/model";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import type { ItemOwnership } from "@/domains/statistics/model";
import { statsQueries } from "@/domains/statistics/queries";
import { DEFAULT_TROPHY_RANGE, parseTrophyRange, type BrawlerTrophyRange } from "@/domains/statistics/ranges";
import { BrawlerInfoTrigger } from "@/features/brawler-info/BrawlerInfoTrigger";
import { GEAR_ROWS_MOBILE, TROPHY_OPTIONS, buildGroups, type BuildRow } from "../_lib/buildRows";
import { serverSnapshot } from "@/web/serverSnapshot";
import { useRetry } from "@/web/queryFailed";

/** 빌드 한 줄(보드의 조립 `l-brow`: 그림 36 · 28px + 이름 + 보유율, 누르는 높이 44px). */
const ROW =
  "grid w-full min-h-(--touch-min) grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-8 md:grid-cols-[36px_minmax(0,1fr)_auto] " +
  "-mx-8 box-content rounded-8 border-0 bg-transparent px-8 py-4 text-left text-ink [font:inherit]";

function RowContent({ row }: { row: BuildRow }) {
  return (
    <>
      <GameImage className="size-28 object-contain md:size-36" src={row.imageUrl} alt="" />
      <span className="data min-w-0 truncate">{row.name}</span>
      <span className="data-strong text-right tabular-nums">{row.rate ?? <TableNoValue />}</span>
    </>
  );
}

export type BuildCardProps = {
  brawler: Brawler;
  items: BrawlerItems;
  /** 정보 문서가 있으면 가젯 · 스타파워 · 하이퍼차지 · 버피 줄이 정보 창을 연다. */
  hasInfo: boolean;
  trophy: BrawlerTrophyRange;
  onTrophyChange: (trophy: BrawlerTrophyRange) => void;
  /** 브롤러 트로피 1,000+ 의 보유율(서버 값). 그 구간일 때만 initialData. */
  initial: ItemOwnership;
  /** 서버 값을 받은 시각(ms, ISR 이 그린 시각). */
  renderedAt: number;
};

/**
 * 빌드(보드 `#build`): 묶음마다 아이템 그림 · 이름 · 보유율. 트로피 구간은 이 카드만 좁힌다(주소 `trophy`).
 * 구간을 바꾸면 앞 구간 보유율을 두지 않고 받는 중이다(표가 아니라 keepPreviousData 를 쓰지 않는다).
 * 744 미만 기어는 셋과 '기어 n개 더 보기'(보드 BrawlerMobile), 744 이상은 모두 보인다.
 */
export function BuildCard({ brawler, items, hasInfo, trophy, onTrophyChange, initial, renderedAt }: BuildCardProps) {
  const groupId = useId();
  const [gearsOpen, setGearsOpen] = useState(false);
  const query = useQuery({
    ...statsQueries.itemOwnership(brawler.id, trophy),
    ...serverSnapshot(trophy === DEFAULT_TROPHY_RANGE ? initial : null, renderedAt),
  });
  const { data, failed, retrying, retry, focusRef } = useRetry(query);
  const groups = useMemo(() => (data ? buildGroups(items, data) : undefined), [items, data]);

  const rowOf = (row: BuildRow): ReactNode =>
    hasInfo && row.info ? (
      <BrawlerInfoTrigger
        brawlerId={brawler.id}
        name={brawler.name}
        items={items}
        revealItems
        avatar={<BrawlerAvatar name={brawler.name} rarity={brawlerRarityKey(brawler.rarity)} imageUrl={brawler.portraitImageUrl} decorative />}
        trigger={
          <button type="button" className={`${ROW} cursor-pointer hover:bg-surface-hover`}>
            <RowContent row={row} />
          </button>
        }
      />
    ) : (
      <div className={ROW}>
        <RowContent row={row} />
      </div>
    );

  let body: ReactNode;
  if (!groups && failed) {
    body = (
      <StateView
        type="season-stats-error"
        actions={
          <Button variant="secondary" busy={retrying} onClick={retry}>
            다시 시도
          </Button>
        }
      />
    );
  } else if (!groups) {
    body = (
      <div className="isg-card__body flex flex-col gap-12" aria-busy="true">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} width="60%" />
        ))}
      </div>
    );
  } else {
    body = (
      <div className="isg-card__body grid grid-cols-[minmax(0,1fr)] gap-16 md:grid-cols-[repeat(auto-fit,minmax(200px,1fr))] lg:grid-cols-[repeat(auto-fit,minmax(172px,1fr))]">
        {groups.map((g, i) => {
          const headId = `${groupId}-${g.key}`;
          const gears = g.key === "gears";
          const more = gears ? g.rows.length - GEAR_ROWS_MOBILE : 0;
          return (
            <section key={g.key} className="grid content-start gap-4" aria-labelledby={headId}>
              <div className="flex items-baseline justify-between gap-8 text-ink-2">
                <h3 id={headId} className="label m-0">
                  {g.title}
                </h3>
                <span className="caption text-ink-3">
                  보유율
                  {/* 되풀이되는 이름이라 처음 하나에만 둔다(README MetricDescription). */}
                  {i === 0 ? <MetricDescription metric="보유율" text={METRIC_DESCRIPTION.ownershipRate} /> : null}
                </span>
              </div>
              <ul className="m-0 grid list-none p-0">
                {g.rows.map((row, i) => (
                  <li key={row.key} className={gears && !gearsOpen && i >= GEAR_ROWS_MOBILE ? "max-md:hidden" : undefined}>
                    {rowOf(row)}
                  </li>
                ))}
              </ul>
              {more > 0 ? (
                <Button
                  variant="text"
                  className="-ml-12 justify-self-start md:hidden"
                  aria-expanded={gearsOpen}
                  onClick={() => setGearsOpen((open) => !open)}
                >
                  {gearsOpen ? "기어 접기" : `기어 ${more}개 더 보기`}
                </Button>
              ) : null}
            </section>
          );
        })}
      </div>
    );
  }

  return (
    <Card
      id="build"
      flush
      headingLevel={2}
      title="빌드"
      titleRef={focusRef}
      action={
        <FilterBar label="빌드 거르기">
          <Select
            label="트로피 구간"
            value={trophy}
            options={TROPHY_OPTIONS}
            onValueChange={(v) => onTrophyChange(parseTrophyRange(v))}
          />
        </FilterBar>
      }
    >
      {body}
    </Card>
  );
}
