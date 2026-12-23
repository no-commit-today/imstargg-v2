"use client";

import Link from "next/link";
import { BrawlerAvatar, GameImage, LinkPending, modeAttr } from "@/ds/components";
import { formatRelativeTime } from "@/lib/time";
import { routes } from "@/lib/routes";
import { CRUMB_LINK } from "@/shell/pageContent";
import { useNow } from "@/web/useNow";
import { remainingLabel, toEventCard } from "../../_lib/eventCards";
import type { EventPageData } from "../_lib/loadEventPage";
import type { ResultRowView } from "../_lib/resultRows";

/** 맵 이름 아래 줄의 값: 전투 수 글자(순위형은 응답에 없어 null) · 마지막 전투 시각(없으면 null). */
export interface MapHeroMeta {
  battles: string | null;
  lastBattleAt: string | null;
}

/** 머리의 값 가운데 통계 조건이 바뀌어도 그대로인 것. */
export type MapHeroEvent = Pick<EventPageData, "event" | "endTime" | "renderedAt" | "ranked">;

export type MapHeroProps = MapHeroEvent & {
  /** 통계를 모으는 모드인지. 상태 칩은 통계가 지금 쌓이는지를 보여 모으지 않는 모드에는 없다. */
  tracked: boolean;
  /** 보이는 표의 값. 표가 없으면 null 이다. */
  meta?: MapHeroMeta | null;
  /** 평소보다 승률이 높은 브롤러 셋까지. 비면 묶음을 두지 않는다. */
  brawlers?: readonly ResultRowView[];
};

function MetaLine({ battles, lastBattleAt, now }: MapHeroMeta & { now: number }) {
  if (battles === null && lastBattleAt === null) return null;
  return (
    <p className="isg-maphero__meta">
      {battles !== null ? <span>{battles}전투</span> : null}
      {battles !== null && lastBattleAt !== null ? " · " : null}
      {lastBattleAt !== null ? (
        <span>
          <span className="isg-sr isg-maphero__since">최근 업데이트: </span>
          {formatRelativeTime(lastBattleAt, now)}
        </span>
      ) : null}
    </p>
  );
}

/**
 * 이벤트 상세의 경로(744 이상)와 머리(보드 MapDesktop · MapMobile, README MapHero): 모드 색 면 위의 맵 · 이름 · 평소보다 승률이 높은 브롤러 셋.
 * 남은 시간 칩과 '현재 진행 중' 은 같은 신호로 켜고 끈다. 시계를 여기서만 써 30초마다 표까지 다시 그리지 않는다.
 * 셋의 링크는 표의 행과 같이 브롤러 상세를 미리 받지 않는다.
 */
export function MapHero({ event, endTime, renderedAt, ranked, tracked, meta, brawlers = [] }: MapHeroProps) {
  const now = useNow(renderedAt);
  const card = toEventCard(event, endTime ? remainingLabel(endTime, now) : null);
  const live = tracked && card.remaining !== null;
  const rankedMap = tracked && ranked;
  return (
    <div className="contents md:flex md:flex-col md:gap-16">
      <nav aria-label="경로" className="max-md:hidden">
        <ol className="small m-0 flex list-none items-center gap-4 p-0 text-ink-2">
          <li>
            <Link href={routes.events()} className={CRUMB_LINK}>
              이벤트
            </Link>
          </li>
          <li aria-hidden="true">›</li>
          <li>
            <span aria-current="page" className="text-ink">
              {card.mapName}
            </span>
          </li>
        </ol>
      </nav>
      <section className="isg-maphero isg-mode" {...modeAttr(card.mode)} aria-labelledby="map-title">
        <div className="isg-maphero__map">
          {card.mapImageUrl ? (
            <GameImage src={card.mapImageUrl} alt={`${card.mapName} 맵`} loading="eager" fetchPriority="high" />
          ) : (
            <GameImage className="isg-maphero__icon" src={card.modeIconUrl} alt="" loading="eager" />
          )}
          {card.remaining ? <span className="isg-event__left">{card.remaining}</span> : null}
        </div>
        <div className="isg-maphero__id">
          <p className="isg-maphero__mode data-strong">
            <GameImage src={card.modeIconUrl} alt="" loading="eager" />
            {card.modeName}
          </p>
          <h1 id="map-title" className="isg-page-title">
            {card.mapName}
          </h1>
          {meta ? <MetaLine {...meta} now={now} /> : null}
          {live || rankedMap ? (
            <ul className="isg-maphero__tags" role="list">
              {live ? (
                <li>
                  <span className="isg-tag">
                    <GameImage className="isg-tag__img" src="/assets/icon_trophy.webp" alt="" loading="eager" />
                    현재 진행 중
                  </span>
                </li>
              ) : null}
              {rankedMap ? (
                <li>
                  <span className="isg-tag">
                    <GameImage className="isg-tag__img" src="/assets/icon_ranked_front.png" alt="" loading="eager" />
                    경쟁전 맵
                  </span>
                </li>
              ) : null}
            </ul>
          ) : null}
        </div>
        {brawlers.length > 0 ? (
          <div className="isg-maphero__best">
            <h2>평소보다 승률이 높은 브롤러</h2>
            <ol>
              {brawlers.map((b) => (
                <li key={b.id}>
                  <Link className="isg-maphero__pick" href={b.href} prefetch={false}>
                    <BrawlerAvatar name={b.name} rarity={b.rarity} imageUrl={b.portraitUrl} decorative />
                    <span className="isg-maphero__pick-name">{b.name}</span>
                    <strong>{b.diff}</strong>
                    <LinkPending />
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </section>
    </div>
  );
}
