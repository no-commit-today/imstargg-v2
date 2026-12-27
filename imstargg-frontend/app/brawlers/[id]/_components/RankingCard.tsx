"use client";

import { useMemo, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  BrawlerAvatar,
  Button,
  ButtonLink,
  DataTable,
  FilterBar,
  FoldCard,
  NameCell,
  RankCell,
  Skeleton,
  StateView,
  Select,
  TableRow,
} from "@/ds/components";
import type { Brawler } from "@/domains/brawler/model";
import { parseCountry, type Country } from "@/domains/ranking/country";
import type { BrawlerRanking } from "@/domains/ranking/model";
import { rankingQueries } from "@/domains/ranking/queries";
import { markListOpen } from "@/features/renewal/listOpen";
import { COUNTRY_OPTIONS, DEFAULT_COUNTRY, fullRankingHref, topRankings } from "../_lib/rankingRows";
import { serverSnapshot } from "@/web/serverSnapshot";
import { useRetry } from "@/web/queryFailed";

export type RankingCardProps = {
  brawler: Brawler;
  /** 글로벌 랭킹 응답 전체(서버 값). 글로벌일 때만 initialData. */
  initial: BrawlerRanking[];
  /** 서버 값을 받은 시각(ms, ISR 이 그린 시각). */
  renderedAt: number;
};

/**
 * '콜트 랭킹 TOP 5'(보드 `#ranking`, 접는 카드). 표는 랭킹 화면과 같은 규칙이고, 카드가 좁아 클럽은 모든 폭에서 이름 아래 작은 줄이다(README DataTable). 국가는 주소에 남기지 않는 로컬 상태다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절).
 * 국가를 바꾸는 동안 앞 표를 두고 aria-busy.
 */
export function RankingCard({ brawler, initial, renderedAt }: RankingCardProps) {
  const [country, setCountry] = useState<Country>(DEFAULT_COUNTRY);
  const query = useQuery({
    ...rankingQueries.brawlers(brawler.id, country),
    ...serverSnapshot(country === DEFAULT_COUNTRY ? initial : null, renderedAt),
    placeholderData: keepPreviousData,
  });
  const retry = useRetry(query);
  const data = retry.data;
  const rows = useMemo(() => (data ? topRankings(data) : undefined), [data]);

  let body: ReactNode;
  if (!rows && retry.failed) {
    body = (
      <StateView
        type="failed"
        message="랭킹을 불러오지 못했어요"
        actions={
          <Button variant="secondary" busy={retry.retrying} onClick={retry.retry}>
            다시 시도
          </Button>
        }
      />
    );
  } else if (!rows || (query.isPlaceholderData && rows.length === 0)) {
    // 앞 국가가 0행이어도 받는 동안은 받는 중이다: '랭킹 기록이 없어요' 는 새 결과가 0행으로 확정됐을 때만.
    body = (
      <div className="flex flex-col gap-12" aria-busy="true">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} width="60%" />
        ))}
      </div>
    );
  } else if (rows.length === 0) {
    body = <StateView type="empty" message="랭킹 기록이 없어요" />;
  } else {
    body = (
      <DataTable layout="ranking" busy={query.isPlaceholderData} aria-label={`${brawler.name} 랭킹`}>
        <thead>
          <tr>
            <th className="isg-col-rank" scope="col">
              순위
            </th>
            <th scope="col">플레이어</th>
            <th className="isg-col-count isg-num" scope="col">
              트로피
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <TableRow key={r.key}>
              <RankCell rank={r.rank} change={r.change} />
              <NameCell
                href={r.href}
                name={r.name}
                // 목록 행처럼 미리 받지 않는다(조정자 결정 2026-12-08).
                prefetch={false}
                onLinkNavigate={() => markListOpen("player", r.key)}
                avatar={<BrawlerAvatar type="player" name={r.name} imageUrl={r.iconUrl} decorative />}
                sub={r.club}
              />
              <td className="isg-num">
                <span className="isg-table__strong">{r.trophies}</span>
              </td>
            </TableRow>
          ))}
        </tbody>
      </DataTable>
    );
  }

  return (
    <FoldCard id="ranking" title={`${brawler.name} 랭킹 TOP 5`} headingLevel={2} summaryRef={retry.focusRef}>
      <div className="flex flex-col gap-12">
        <div className="flex items-center justify-between gap-8">
          <FilterBar label="랭킹 거르기">
            <Select label="국가" value={country} options={COUNTRY_OPTIONS} onValueChange={(v) => setCountry(parseCountry(v))} />
          </FilterBar>
          <ButtonLink variant="text" href={fullRankingHref(brawler.id, country)}>
            전체 랭킹
          </ButtonLink>
        </div>
        {body}
      </div>
    </FoldCard>
  );
}
