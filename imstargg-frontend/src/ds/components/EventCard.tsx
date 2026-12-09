import type { ComponentPropsWithoutRef } from "react";
import Link from "next/link";
import clsx from "clsx";
import { GameImage } from "./GameImage";
import { LinkPending } from "./LinkPending";
import { ModeLabel, modeAttr, type ModeKey } from "./ModeLabel";

export type EventCardProps = {
  /** 없으면 링크가 아닌 지금 쪽의 카드(이벤트 상세 머리): div 로 그리고 누르는 바탕이 없다. */
  href?: string;
  /** 색을 정한 모드의 키. 없으면 회색 띠 · surface 바탕. */
  mode?: ModeKey | null;
  modeName: string;
  modeIconUrl?: string | null;
  mapName: string;
  mapImageUrl?: string | null;
  /** 남은 시간 칩 글자("45분 남음" — 큰 단위 하나, 서식은 부르는 쪽). 없으면 칩을 넣지 않는다. */
  remaining?: string | null;
  /** next/link 의 미리 받기. 넘기지 않으면 next/link 기본(화면에 보이면 미리 받기)이다. 카드가 많은 목록은 false. */
  prefetch?: ComponentPropsWithoutRef<typeof Link>["prefetch"];
  /** 첫 화면의 큰 그림이면 맵 그림을 먼저 받는다(eager · fetchPriority high). */
  priority?: boolean;
  className?: string;
};

/**
 * 지금 열린 이벤트 카드(README EventCard). 카드 전체가 링크이고 띠와 4:5 맵 틀만 있다(href 가 없으면 div).
 * 맵 그림이 없으면 틀 가운데에 모드 아이콘, 깨지면 그림을 빼고 자리만 남긴다.
 * 링크면 다음 쪽을 기다리는 동안 맵 틀 뒤(카드 바로 아래 자식)에 대기 표지(`LinkPending`)를 두고, 배지는 CSS 가 그린다.
 */
export function EventCard({
  href,
  mode,
  modeName,
  modeIconUrl,
  mapName,
  mapImageUrl,
  remaining,
  prefetch,
  priority,
  className,
}: EventCardProps) {
  const content = (
    <>
      <ModeLabel variant="band" mode={mode} name={modeName} iconUrl={modeIconUrl} sub={mapName} />
      <div className="isg-event__map">
        {mapImageUrl ? (
          <GameImage
            src={mapImageUrl}
            alt=""
            loading={priority ? "eager" : undefined}
            fetchPriority={priority ? "high" : undefined}
          />
        ) : (
          <GameImage className="isg-event__icon" src={modeIconUrl} alt="" />
        )}
        {remaining ? <span className="isg-event__left">{remaining}</span> : null}
      </div>
    </>
  );
  const classes = clsx("isg-event", "isg-mode", className);
  if (href === undefined)
    return (
      <div className={classes} {...modeAttr(mode)}>
        {content}
      </div>
    );
  return (
    <Link href={href} prefetch={prefetch} className={classes} {...modeAttr(mode)}>
      {content}
      <LinkPending />
    </Link>
  );
}
