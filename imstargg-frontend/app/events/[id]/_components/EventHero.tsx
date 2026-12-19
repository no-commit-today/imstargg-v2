import Link from "next/link";
import { EventCard, GameImage } from "@/ds/components";
import { routes } from "@/lib/routes";
import { CRUMB_LINK } from "@/shell/pageContent";
import type { EventCardView } from "../../_lib/eventCards";

export type EventHeroProps = {
  card: EventCardView;
  /** 지금 로테이션에 있어 트로피 구간 통계가 쌓이는지. 카드의 남은 시간 칩과 같은 신호다. */
  live: boolean;
  /** 이번 시즌 경쟁전 맵이라 경쟁전 구간 통계가 쌓이는지. */
  ranked: boolean;
};

/**
 * 경로(744 이상)와 머리(보드 MapDesktop · MapMobile, 결정 기록 `design-mockups/project/docs/DECISIONS.md` 31 · 68장): 목록의 EventCard 를 그대로 쓰고,
 * 오른쪽에 이 맵의 통계가 지금 쌓이는지를 상태 칩으로 보인다(README EventCard '이벤트 상세 머리'). 칩이 없으면 오른쪽은 빈다.
 * 머리 카드는 지금 쪽이라 링크가 아니다(href 없는 EventCard: div, 누르는 바탕 없음).
 * 폭은 목록 격자 한 칸과 같고 152px 까지(README EventCard). 쪽 제목 h1 은 화면 밖 이름이다(경로 · 상단 바에 맵 이름이 보인다).
 */
export function EventHero({ card, live, ranked }: EventHeroProps) {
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
      <section
        className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-8 md:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] md:gap-12"
        aria-labelledby="map-title"
      >
        <h1 id="map-title" className="isg-sr">
          {card.mapName}
        </h1>
        <div className="max-w-152">
          <EventCard
            mode={card.mode}
            modeName={card.modeName}
            modeIconUrl={card.modeIconUrl}
            mapName={card.mapName}
            mapImageUrl={card.mapImageUrl}
            remaining={card.remaining}
            priority
          />
        </div>
        {live || ranked ? (
          <ul role="list" className="col-[2/-1] m-0 flex list-none flex-col items-start gap-8 self-start p-0">
            {live ? (
              <li>
                <span className="isg-tag">
                  <GameImage className="isg-tag__img" src="/assets/icon_trophy.webp" alt="" loading="eager" />
                  현재 진행 중
                </span>
              </li>
            ) : null}
            {ranked ? (
              <li>
                <span className="isg-tag">
                  <GameImage className="isg-tag__img" src="/assets/icon_ranked_front.png" alt="" loading="eager" />
                  경쟁전 맵
                </span>
              </li>
            ) : null}
          </ul>
        ) : null}
      </section>
    </div>
  );
}
