"use client";

import { useId, useLayoutEffect, useRef, type ReactElement, type ReactNode } from "react";
import { Popover } from "radix-ui";
import { X } from "lucide-react";
import { GameImage } from "./GameImage";

export type BrawlerInfoPopoverProps = {
  /**
   * 여는 버튼. Radix `Popover.Trigger asChild` 로 감싸 `aria-haspopup="dialog"` · `aria-expanded` 를 단다.
   * 머리의 정보 아이콘 버튼(`aria-label="콜트 정보"`) 또는 `ItemSlotsButton`.
   */
  trigger: ReactElement;
  /** 브롤러 이름(머리의 h2, 창의 aria-labelledby). 내용을 불러오는 동안에도 보인다. */
  name: string;
  /** 머리의 "Lv.11". 없으면 그리지 않는다. */
  level?: string;
  /** 머리의 얼굴(BrawlerAvatar 기본 크기). */
  avatar?: ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  /** 처음 열 때 내용을 받으려면 여기서 연다/닫힌다를 본다. */
  onOpenChange?: (open: boolean) => void;
  /** 머리 아래 내용: 불러오는 중 · 오류 · 설명 · 수치 · 부분. 부르는 쪽이 상태에 맞게 그린다. */
  children?: ReactNode;
};

/**
 * 브롤러 정보 창(README BrawlerInfoPopover): `div.isg-popover.isg-float[role=dialog][aria-labelledby]`.
 * 비모달 Radix Popover 다(aria-modal 없음, 바깥을 누르거나 Esc 로 닫힘). 열면 닫기 버튼으로 포커스를 옮기고,
 * 닫히면 연 버튼으로 돌린다. 1024 이상은 누른 자리 아래, 미만은 하단 탭 위에 붙는다(`src/ds/styles/radix.css`).
 */
export function BrawlerInfoPopover({
  trigger,
  name,
  level,
  avatar,
  open,
  defaultOpen,
  onOpenChange,
  children,
}: BrawlerInfoPopoverProps) {
  const nameId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  return (
    <Popover.Root open={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          asChild
          aria-labelledby={nameId}
          side="bottom"
          align="start"
          sideOffset={4}
          collisionPadding={16}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            closeRef.current?.focus();
          }}
          style={{ position: "relative", zIndex: 50 }}
        >
          <div className="isg-popover isg-float">
            <div className="isg-popover__head">
              {avatar}
              <div className="isg-popover__who">
                <h2 className="isg-popover__name" id={nameId}>
                  {name}
                </h2>
                {level ? <span className="isg-popover__lv">{level}</span> : null}
              </div>
              <Popover.Close asChild>
                <button ref={closeRef} className="isg-btn isg-btn--icon" type="button" aria-label="닫기">
                  <X className="isg-icon" aria-hidden="true" />
                </button>
              </Popover.Close>
            </div>
            {children}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** 설명 `p.isg-popover__desc`: 게임 문장 그대로, 강조 토막과 수치는 `<strong>`. */
export function BrawlerInfoDescription({ children }: { children: ReactNode }) {
  return <p className="isg-popover__desc">{children}</p>;
}

export type BrawlerInfoFigure = {
  label: string;
  /** null 이면 모르는 값: 표의 빈 값과 같은 줄표 + `알 수 없음`. */
  value: ReactNode | null;
};

/** 수치 `dl.isg-popover__stats`: 이름과 값을 2열로 둔다. */
export function BrawlerInfoFigures({ items }: { items: readonly BrawlerInfoFigure[] }) {
  return (
    <dl className="isg-popover__stats">
      {items.map((figure, i) => (
        <div key={i}>
          <dt>{figure.label}</dt>
          {figure.value == null ? (
            <dd className="isg-popover__unknown">
              <span aria-hidden="true">–</span>
              <span className="isg-sr">알 수 없음</span>
            </dd>
          ) : (
            <dd>{figure.value}</dd>
          )}
        </div>
      ))}
    </dl>
  );
}

export type BrawlerInfoPartProps = {
  /** 부분 머리(`일반 · 특수 공격`, `가젯 · 버피`). */
  label: string;
  /** 열 때 창 안에서 이 부분이 보이게 민다(아이템 칸 줄로 열면 가젯 · 버피). */
  reveal?: boolean;
  children: ReactNode;
};

/** 부분 `section.isg-popover__part`: 머리 `h3.isg-popover__label` 아래에 항목 줄과 그 설명 · 수치. */
export function BrawlerInfoPart({ label, reveal, children }: BrawlerInfoPartProps) {
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const part = ref.current;
    const box = part?.closest<HTMLElement>(".isg-popover");
    if (!reveal || !part || !box) return;
    box.scrollTop += part.getBoundingClientRect().top - box.getBoundingClientRect().top;
  }, [reveal]);

  return (
    <section ref={ref} className="isg-popover__part">
      <h3 className="isg-popover__label">{label}</h3>
      {children}
    </section>
  );
}

export type BrawlerInfoItemProps = {
  /** 게임 그림 24px. 없거나 깨지면 img 를 빼고 자리만 남긴다. */
  imageUrl: string | null;
  name: string;
  /** `Lv.11` · `재사용 대기 7초`. */
  meta?: ReactNode;
  /** 공격 줄의 흰 한 가지 잉크 그림(`icon_info_attack.png` · `icon_info_super.png`): `isg-mark isg-mark--white`. */
  mark?: boolean;
};

/** 항목 줄 `.isg-popover__item`: 그림 · `.isg-popover__item-name` · `.isg-popover__meta`. 설명 · 수치는 줄 뒤에 둔다. */
export function BrawlerInfoItem({ imageUrl, name, meta, mark }: BrawlerInfoItemProps) {
  return (
    <div className="isg-popover__item">
      <GameImage src={imageUrl} alt="" className={mark ? "isg-mark isg-mark--white" : undefined} />
      <span className="isg-popover__item-name">{name}</span>
      {meta != null ? <span className="isg-popover__meta">{meta}</span> : null}
    </div>
  );
}
