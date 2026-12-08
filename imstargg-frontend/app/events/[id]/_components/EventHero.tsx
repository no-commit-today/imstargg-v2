import Link from "next/link";
import { GameImage, ModeLabel, modeAttr } from "@/ds/components";
import { routes } from "@/lib/routes";
import type { EventCardView } from "../../_lib/eventCards";

/**
 * 머리 카드는 지금 쪽이라 링크가 아니다: 마우스를 올리거나 눌러도 바탕을 바꾸지 않는다
 * (보드 `.l-hero-list .isg-event:hover` — DS 바탕 규칙 그대로 모드 색 18% + surface).
 */
const STILL =
  "hover:bg-[color-mix(in_srgb,var(--mode-bg,var(--surface))_18%,var(--surface))] active:bg-[color-mix(in_srgb,var(--mode-bg,var(--surface))_18%,var(--surface))]";

/**
 * 경로(1024 이상)와 머리(보드 MapDesktop · MapMobile, 결정 기록 31장): 목록의 EventCard 를 그대로 쓰고 오른쪽은 여백이다.
 * DS EventCard 부품은 늘 링크라 같은 마크업(`div.isg-event.isg-mode` · 띠 · 4:5 맵 틀 · 칩)을 여기서 짠다.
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
          <div className={`isg-event isg-mode ${STILL}`} {...modeAttr(card.mode)}>
            <ModeLabel variant="band" mode={card.mode} name={card.modeName} iconUrl={card.modeIconUrl} sub={card.mapName} />
            <div className="isg-event__map">
              {card.mapImageUrl ? (
                <GameImage src={card.mapImageUrl} alt="" loading="eager" fetchPriority="high" />
              ) : (
                <GameImage className="isg-event__icon" src={card.modeIconUrl} alt="" />
              )}
              {card.remaining ? <span className="isg-event__left">{card.remaining}</span> : null}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
