"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { Pause, Play } from "lucide-react";
import { GameImage, LinkPending, modeAttr } from "@/ds/components";
import type { RotationEvent } from "@/domains/event/model";
import { routes } from "@/lib/routes";
import { HomeStrip } from "./HomeStrip";
import { RotationSub } from "./RotationSub";
import { useRotationRail } from "./useRotationRail";

/** 모드가 없는 이벤트의 이름(이벤트 목록 카드와 같다). */
const NO_MODE = "이벤트";
/** 이만큼까지는 한 화면에 다 들어 흐르지 않는다. */
const STILL_COUNT = 4;

export type RotationStripProps = { rotation: readonly RotationEvent[]; renderedAt: number };

/**
 * 카드 한 벌. 상세를 미리 받지 않는다(이벤트 · 브롤러 목록의 줄과 같다: 상세는 첫 요청 때 만든다).
 * `copy` 는 끊김 없이 돌려고 이어 붙인 둘째 벌이다: 눌러서 갈 수는 있고, 화면 낭독기와 키보드에는 없다.
 */
function RotationCards({ rotation, renderedAt, copy }: RotationStripProps & { copy?: boolean }) {
  return (
    <ul className="isg-now" role="list" aria-hidden={copy} style={{ "--n": rotation.length } as CSSProperties}>
      {rotation.map(({ event, endTime }) => (
        <li key={event.id}>
          <Link
            className="isg-now__card isg-mode"
            {...modeAttr(event.mode?.colorKey)}
            href={routes.event(event.id)}
            prefetch={false}
            tabIndex={copy ? -1 : undefined}
          >
            <span className="isg-now__mode">
              <GameImage src={event.mode?.iconImageUrl} alt="" />
            </span>
            <span>
              <span className="isg-now__name">{event.mapName}</span>
              <RotationSub modeName={event.mode?.name ?? NO_MODE} endTime={endTime} renderedAt={renderedAt} />
            </span>
            <LinkPending />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** 지금 진행 중(DS README HomeStrip): 모든 이벤트를 곧 끝나는 순서로 한 줄에 두고 왼쪽으로 천천히 흐르게 한다. 넷까지는 그대로 둔다. */
export function RotationStrip({ rotation, renderedAt }: RotationStripProps) {
  const { stopped, toggle, railProps } = useRotationRail();
  const flows = rotation.length > STILL_COUNT;
  return (
    <HomeStrip
      id="home-rotation"
      title="지금 진행 중"
      href={routes.events()}
      more="이벤트 전체"
      control={
        flows ? (
          <button className="isg-btn isg-btn--icon isg-strip__pause" type="button" aria-label="움직임 멈추기" aria-pressed={stopped} onClick={toggle}>
            <Pause className="isg-icon isg-strip__stop" aria-hidden="true" />
            <Play className="isg-icon isg-strip__play" aria-hidden="true" />
          </button>
        ) : null
      }
    >
      {flows ? (
        <div className="isg-nowrail" {...railProps}>
          <RotationCards rotation={rotation} renderedAt={renderedAt} />
          <RotationCards rotation={rotation} renderedAt={renderedAt} copy />
        </div>
      ) : (
        <RotationCards rotation={rotation} renderedAt={renderedAt} />
      )}
    </HomeStrip>
  );
}
