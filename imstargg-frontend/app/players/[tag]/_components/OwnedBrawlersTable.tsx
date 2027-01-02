"use client";

import { brawlerRarityKey } from "@/domains/brawler/rarityKey";

import type { RefObject } from "react";
import {
  BrawlerAvatar,
  DataTable,
  DetailItem,
  DetailList,
  ExpandableRow,
  GameImage,
  ItemSlots,
  ItemSlotsButton,
  MetricDescription,
  NameCell,
  SortHeader,
  TableNoValue,
  TableRole,
  ToggleHeader,
} from "@/ds/components";
import { roleIconUrl, roleLabel } from "@/domains/brawler/labels";
import { buildItems, buildSlots, trophyBadge } from "@/domains/player/ownedBuild";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import { BrawlerInfoTrigger } from "@/features/brawler-info/BrawlerInfoTrigger";
import type { OwnedRow, OwnedSortKey } from "@/features/owned-brawlers/ownedRows";
import { formatNumber, formatPercent } from "@/lib/format";
import { routes } from "@/lib/routes";
import type { TableSort } from "@/lib/sort";

/** 744 미만에서 보이는 열: 브롤러 · 전투 · 승률 · 펼침. */
const MOBILE_COLUMNS = 4;

/** 트로피 칸의 배지(보드 `l-badge`, 18px): 프레스티지는 단계 그림 위 숫자(이름 '프레스티지 n'), 없으면 꾸밈 그림. */
function TrophyBadge({ prestige, trophies }: { prestige: number; trophies: number }) {
  const badge = trophyBadge(prestige, trophies);
  const named = badge.prestige > 0;
  return (
    <span
      className="inline-grid size-18 flex-none place-items-center [&>*]:[grid-area:1/1]"
      role={named ? "img" : undefined}
      aria-label={named ? `프레스티지 ${badge.prestige}` : undefined}
      aria-hidden={named ? undefined : true}
    >
      <GameImage className="size-full object-contain" src={badge.src} alt="" />
      {named ? (
        <span className="label text-header-ink [text-shadow:0_1px_2px_var(--header-bg)]" aria-hidden="true">
          {badge.prestige}
        </span>
      ) : null}
    </span>
  );
}

/** 빌드 칸 줄을 정보 창 버튼으로 감싼다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 13절: 플레이어 브롤러 탭 빌드 칸에서 정보 창을 연다). */
function Build({ row, size }: { row: OwnedRow; size?: "sm" }) {
  const name = row.brawler.name;
  return (
    <BrawlerInfoTrigger
      brawlerId={row.brawler.id}
      name={name}
      items={buildItems(row.owned)}
      revealItems
      avatar={<BrawlerAvatar name={name} rarity={brawlerRarityKey(row.brawler.rarity)} imageUrl={row.brawler.portraitImageUrl} decorative />}
      trigger={
        <ItemSlotsButton label={`${name} 빌드 정보`}>
          <ItemSlots size={size} {...buildSlots(row.owned)} />
        </ItemSlotsButton>
      }
    />
  );
}

export interface OwnedBrawlersTableProps {
  /**
   * 표 몸통. 정렬 움직임(useRowMove)은 부르는 쪽이 이 ref 로 건다: 정렬은 표 머리 밖(정렬 셀렉트 · 방향 버튼)에서도 바뀌어
   * 어디서 바꾸든 바꾸기 전에 자리를 재야 한다. `onSort` 는 그 재기를 먼저 하는 함수다.
   */
  bodyRef: RefObject<HTMLTableSectionElement | null>;
  rows: readonly OwnedRow[];
  /** 통계가 있는가(없으면 받는 중 · 실패: 전투 · 승률이 '–'). */
  hasStats: boolean;
  sort: TableSort<OwnedSortKey>;
  onSort: (next: TableSort<OwnedSortKey>) => void;
  busy: boolean;
  labelledBy: string;
  /** 브롤러 번호 → 트로피 백분위 글자(`"10.00"`). 값이 없는 브롤러는 키가 없고, 백분위가 없으면 `{}`. 정렬에 넣지 않는다. */
  trophyPercentiles: Readonly<Record<number, string>>;
}

/**
 * 보유 브롤러 표(보드 PlayerBrawlersDesktop · PlayerBrawlersMobile, README DataTable spread). 행 전체가 브롤러 상세 링크다.
 * 744 이상 열: 브롤러 · 전투 · 승률 · 트로피(배지 · 최고) · 트로피 상위 · 파워 · 빌드. 744 미만은 브롤러 · 전투 · 승률 + 펼침
 * (빌드 · 트로피 상위 · 최고 트로피 · 승-패-무 · 프레스티지, 결정 기록 `design-mockups/project/docs/DECISIONS.md` 33장 사람 결정 A).
 * 트로피 상위는 값이 없으면 데스크탑 칸만 '기록 없음'이고 펼친 내용에는 항목을 두지 않는다(69장). 이번 시즌 전투가 없는 줄은 `data-dim` 이고 끝에 선다.
 * 107줄 남짓이라 행 링크를 미리 받지 않는다.
 */
export function OwnedBrawlersTable({
  bodyRef,
  rows,
  hasStats,
  sort,
  onSort,
  busy,
  labelledBy,
  trophyPercentiles,
}: OwnedBrawlersTableProps) {
  return (
    <DataTable layout="spread" busy={busy} aria-labelledby={labelledBy}>
      <thead>
        <tr>
          <SortHeader className="isg-col-name" sortKey="name" sort={sort} onSort={onSort}>
            브롤러
          </SortHeader>
          <SortHeader className="isg-col-num isg-num" sortKey="battles" sort={sort} onSort={onSort}>
            전투
          </SortHeader>
          <SortHeader className="isg-col-num isg-num" sortKey="winRate" sort={sort} onSort={onSort}>
            승률
          </SortHeader>
          <SortHeader className="isg-col-count isg-num isg-col-desktop" sortKey="trophies" sort={sort} onSort={onSort}>
            트로피
          </SortHeader>
          <th className="isg-col-num isg-num isg-col-desktop" scope="col" aria-label="트로피 상위">
            트로피 상위
            <MetricDescription metric="트로피 상위" text={METRIC_DESCRIPTION.brawlerTrophyPercentile} />
          </th>
          <SortHeader className="isg-col-num isg-num isg-col-desktop" sortKey="power" sort={sort} onSort={onSort}>
            파워
          </SortHeader>
          <th className="isg-col-desktop" scope="col">
            빌드
          </th>
          <ToggleHeader />
        </tr>
      </thead>
      <tbody ref={bodyRef}>
        {rows.map((row) => {
          const b = row.brawler;
          const o = row.owned;
          const dim = row.battles === 0;
          const trophyPercentile: string | undefined = trophyPercentiles[b.id];
          return (
            <ExpandableRow
              key={b.id}
              data-row-key={b.id}
              dim={dim}
              toggleLabel={`${b.name} 더 보기`}
              colSpan={MOBILE_COLUMNS}
              detail={
                <DetailList>
                  <DetailItem term="빌드" full>
                    <Build row={row} />
                  </DetailItem>
                  {trophyPercentile !== undefined ? (
                    <DetailItem term="트로피 상위" description={METRIC_DESCRIPTION.brawlerTrophyPercentile}>{`${trophyPercentile}%`}</DetailItem>
                  ) : null}
                  <DetailItem term="최고 트로피">{formatNumber(o.highestTrophies)}</DetailItem>
                  <DetailItem term="승-패-무">{hasStats ? `${row.victories}-${row.defeats}-${row.draws}` : <TableNoValue />}</DetailItem>
                  <DetailItem term="프레스티지">
                    {o.prestigeLevel > 0 ? <TrophyBadge prestige={o.prestigeLevel} trophies={o.trophies} /> : "0"}
                  </DetailItem>
                </DetailList>
              }
            >
              <NameCell
                href={routes.brawler(b.id)}
                name={b.name}
                prefetch={false}
                avatar={<BrawlerAvatar name={b.name} rarity={brawlerRarityKey(b.rarity)} imageUrl={b.portraitImageUrl} decorative />}
                sub={
                  <>
                    <TableRole name={roleLabel(b.role)} src={roleIconUrl(b.role)} />
                    <span className="isg-table__sub-num isg-table__sub-mobile">
                      <span aria-hidden="true">P{o.power}</span>
                      <span className="isg-sr">파워 {o.power}</span> · {formatNumber(o.trophies)}
                    </span>
                  </>
                }
              />
              <td className="isg-num">{hasStats ? formatNumber(row.battles) : <TableNoValue />}</td>
              <td className="isg-num">
                {row.winRate !== null ? <span className="isg-table__strong">{formatPercent(row.winRate)}</span> : <TableNoValue />}
              </td>
              <td className="isg-num isg-col-desktop">
                <div className="grid justify-items-end">
                  <span className="inline-flex items-center gap-4">
                    <TrophyBadge prestige={o.prestigeLevel} trophies={o.trophies} />
                    {formatNumber(o.trophies)}
                  </span>
                  <span className="caption text-ink-3">최고 {formatNumber(o.highestTrophies)}</span>
                </div>
              </td>
              <td className="isg-num isg-col-desktop">{trophyPercentile !== undefined ? `${trophyPercentile}%` : <TableNoValue />}</td>
              <td className="isg-num isg-col-desktop">{o.power}</td>
              <td className="isg-col-desktop">
                <Build row={row} size="sm" />
              </td>
            </ExpandableRow>
          );
        })}
      </tbody>
    </DataTable>
  );
}
