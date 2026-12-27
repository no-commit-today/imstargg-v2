"use client";

import { useState } from "react";
import { BrawlerAvatar, ButtonLink, Card, TopList, TopListRow } from "@/ds/components";
import type { Country } from "@/domains/ranking/country";
import { markListOpen } from "@/features/renewal/listOpen";
import type { SideRankings, TopRanking } from "../_lib/sideRankings";

/** 옆 칸 카드 하나. 줄이 없으면(받지 못했거나 0건) 카드를 두지 않는다. */
function TopRankingCard({ title, href, rows }: TopRanking) {
  if (rows.length === 0) return null;
  return (
    <Card
      flush
      headingLevel={2}
      title={title}
      action={
        <ButtonLink variant="text" href={href} aria-label={`${title} 전체 보기`}>
          전체 보기
        </ButtonLink>
      }
    >
      <TopList>
        {rows.map((r) => (
          <TopListRow
            key={r.key}
            href={r.href}
            label={`${r.rank}위 ${r.name}`}
            rank={r.rank}
            avatar={<BrawlerAvatar type={r.type} name={r.name} imageUrl={r.imageUrl} decorative />}
            name={r.name}
            value={r.trophies}
            // 표의 행처럼 요청 때 그리는 상세라 미리 받지 않는다.
            prefetch={false}
            onNavigate={() => markListOpen(r.type, r.key)}
          />
        ))}
      </TopList>
    </Card>
  );
}

export type RankingSideProps = {
  side: SideRankings;
  /** 지금(요청 중인) 국가. */
  country: Country;
  /** 앞 표를 두고 다른 조건을 받는 중. */
  busy: boolean;
};

/**
 * 옆 칸의 두 카드(README TopList). 표에 보이는 국가가 한국이면 첫 칸이 겹쳐 글로벌로 바뀐다.
 * 받는 동안은 앞 조건의 카드를 그대로 두고, 표가 새 줄로 바뀌는 그림에서 함께 바꾼다.
 */
export function RankingSide({ side, country, busy }: RankingSideProps) {
  const [shown, setShown] = useState(country);
  if (!busy && shown !== country) setShown(country);
  return (
    <>
      <TopRankingCard {...(shown === "kr" ? side.global : side.korea)} />
      <TopRankingCard {...side.other} />
    </>
  );
}
