"use client";

import { useId, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Dialog as RadixDialog } from "radix-ui";
import clsx from "clsx";
import { X } from "lucide-react";

export type DialogProps = {
  /** 제목(한 줄, 넘치면 말줄임). 제목 아래 설명 문장은 두지 않는다. */
  title: string;
  /** 연 버튼. Radix `Dialog.Trigger asChild` 로 감싸 `aria-haspopup="dialog"` 를 단다. 없으면 open 으로 제어한다. */
  trigger?: ReactElement;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** 넓은 창(긴 목록, 640px): `isg-dialog--wide`. */
  wide?: boolean;
  /** 표를 창 좌우 끝까지: `isg-dialog__body--flush`. */
  flush?: boolean;
  children: ReactNode;
};

/**
 * 가운데 대화상자(README Dialog): 막 `div.isg-scrim` 안에 `section.isg-dialog.isg-float[role=dialog][aria-modal=true]`,
 * 머리 `header.isg-dialog__head`(h2 제목 · 닫기), 본문 `div.isg-dialog__body`. Radix Dialog 위에 얹어
 * 열면 포커스가 창 안에 들어가 갇히고, 닫는 길은 닫기 버튼 · Esc · 막 누르기, 닫으면 연 버튼으로 돌아간다.
 */
export function Dialog({ title, trigger, open, defaultOpen, onOpenChange, wide, flush, children }: DialogProps) {
  const titleTextId = useId();
  // 트리거 없이 열면(제어) 열 때 포커스가 있던 곳으로 돌려준다. 트리거가 있으면 Radix 가 트리거로 돌린다.
  const opener = useRef<HTMLElement | null>(null);

  return (
    <RadixDialog.Root open={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
      {trigger ? <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger> : null}
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="isg-scrim">
          <RadixDialog.Content
            asChild
            aria-modal="true"
            aria-describedby={undefined}
            onOpenAutoFocus={() => {
              opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            }}
            onCloseAutoFocus={(e) => {
              if (trigger) return;
              e.preventDefault();
              opener.current?.focus();
              opener.current = null;
            }}
          >
            <section className={clsx("isg-dialog", wide && "isg-dialog--wide", "isg-float")}>
              <header className="isg-dialog__head">
                <RadixDialog.Title className="isg-dialog__title">
                  {/* 본문 region 이 제목을 이름으로 가리킨다. h2 의 id 는 Radix 몫이라 안쪽 글자에 id 를 둔다. */}
                  <span id={titleTextId}>{title}</span>
                </RadixDialog.Title>
                <RadixDialog.Close className="isg-btn isg-btn--icon" aria-label="닫기">
                  <X className="isg-icon" aria-hidden="true" />
                </RadixDialog.Close>
              </header>
              <DialogBody flush={flush} labelledBy={titleTextId}>
                {children}
              </DialogBody>
            </section>
          </RadixDialog.Content>
        </RadixDialog.Overlay>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

/** 본문. 내용이 넘쳐 밀릴 때만 `tabindex="0"` · `role="region"` · 이름을 주어 키보드로 밀 수 있게 한다. */
function DialogBody({ flush, labelledBy, children }: { flush?: boolean; labelledBy: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scrollable, setScrollable] = useState(false);

  useLayoutEffect(() => {
    const body = ref.current;
    if (!body) return;
    const measure = () => setScrollable(body.scrollHeight > body.clientHeight);
    measure();
    // 불러온 내용이 늦게 들어와 높이가 바뀌는 경우까지 본다. jsdom 처럼 없는 곳에서는 처음 한 번만.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    if (observer) {
      observer.observe(body);
      for (const child of Array.from(body.children)) observer.observe(child);
    }
    return () => observer?.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={clsx("isg-dialog__body", flush && "isg-dialog__body--flush")}
      tabIndex={scrollable ? 0 : undefined}
      role={scrollable ? "region" : undefined}
      aria-labelledby={scrollable ? labelledBy : undefined}
    >
      {children}
    </div>
  );
}
