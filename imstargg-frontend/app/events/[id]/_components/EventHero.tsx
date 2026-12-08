import Link from "next/link";
import { EventCard } from "@/ds/components";
import { routes } from "@/lib/routes";
import type { EventCardView } from "../../_lib/eventCards";

/**
 * 경로(1024 이상)와 머리(보드 MapDesktop · MapMobile, 결정 기록 `design-mockups/project/docs/DECISIONS.md` 31장): 목록의 EventCard 를 그대로 쓰고 오른쪽은 여백이다.
 * 머리 카드는 지금 쪽이라 링크가 아니다(href 없는 EventCard: div, 누르는 바탕 없음).
 * 폭은 목록 격자 한 칸과 같고 152px 까지(README EventCard). 쪽 제목 h1 은 화면 밖 이름이다(경로 · 상단 바에 맵 이름이 보인다).
 */
export function EventHero({ card }: { card: EventCardView }) {
  return (
    <div className="contents lg:flex lg:flex-col lg:gap-16">
      <nav aria-label="경로" className="max-lg:hidden">
        <ol className="small m-0 flex list-none items-center gap-4 p-0 text-ink-2">
          <li>
            <Link href={routes.events()} className="text-ink-2">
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
        className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-8 lg:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] lg:gap-12"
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
      </section>
    </div>
  );
}
