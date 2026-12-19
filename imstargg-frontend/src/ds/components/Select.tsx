"use client";

import { useCallback, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { Popover } from "radix-ui";
import clsx from "clsx";
import { Check, ChevronDown } from "lucide-react";
import { GameImage } from "./GameImage";

export type SelectOption<V extends string = string> = {
  value: V;
  label: string;
  /** 값 · 줄 앞의 게임 그림 주소(README Select: 티어 구간의 트로피 · 랭크, 브롤러의 핀, 이벤트의 모드 그림). 꾸밈이라 이름은 글자가 맡는다. */
  iconUrl?: string;
};

export type SelectProps<V extends string = string> = {
  /** 고르는 것의 이름(트리거의 `isg-sr` 와 목록 aria-label, 예: "티어 구간"). 화면에는 쓰지 않는다. */
  label: string;
  value: V;
  options: readonly SelectOption<V>[];
  /** 고르면 바로 부른다("적용하기" 없음). 같은 줄을 다시 고르면 부르지 않는다. */
  onValueChange: (value: V) => void;
  /** 자리 클래스. 틀(`isg-select-wrap`)에 더한다. */
  className?: string;
  disabled?: boolean;
  /** 트리거 button(상태 화면의 버튼이 사라질 때 포커스를 옮길 자리). */
  ref?: Ref<HTMLButtonElement>;
};

/** 목록 최소 폭(README: 트리거 폭과 200px 중 큰 쪽). */
const MENU_MIN_WIDTH = 200;
/** 내용 오른쪽 끝: 화면 폭에서 좌우 여백(gutter-mobile 16px)을 뺀 자리. */
const CONTENT_EDGE = 16;

/** 왼쪽에 맞춘 목록이 내용 오른쪽 끝을 넘는지(README '목록 위치', 열 때 잰다). */
function overflowsEnd(trigger: HTMLElement, list: HTMLElement): boolean {
  const t = trigger.getBoundingClientRect();
  const width = Math.max(list.offsetWidth, t.width, MENU_MIN_WIDTH);
  // 그리기 전 jsdom 처럼 폭이 0 이면 창 폭으로 본다.
  const viewport = document.documentElement.clientWidth || window.innerWidth;
  return t.left + width > viewport - CONTENT_EDGE;
}

/** 가리킨 줄이 목록 밖이면 목록 안에서만 민다(페이지는 밀지 않는다). */
function keepInView(list: HTMLElement, option: HTMLElement) {
  const l = list.getBoundingClientRect();
  const o = option.getBoundingClientRect();
  if (o.top < l.top) list.scrollTop -= l.top - o.top;
  else if (o.bottom > l.bottom) list.scrollTop += o.bottom - l.bottom;
}

/**
 * 셀렉트(README Select): 틀 `div.isg-select-wrap` 안에 트리거 `button.isg-select[role=combobox]` 와 목록 `ul.isg-menu.isg-float[role=listbox]`.
 * 트리거는 APG select-only combobox 다(button 은 `aria-activedescendant` 를 지원하지 않는다). 이름은 라벨 + 지금 값.
 * Radix Select 는 옵션으로 포커스를 옮겨 쓰지 않는다. Radix Popover(포털 · 배치 · 바깥 닫기) 위에 listbox 를 직접 얹고,
 * 포커스는 트리거에 둔 채 `aria-activedescendant` 와 `data-active` 로 줄을 가리킨다(↑ ↓ Home End Enter Space Esc).
 * 목록은 포털로 문서 끝에 떠 FilterBar 의 가로 스크롤 상자에 잘리지 않는다.
 */
export function Select<V extends string = string>({
  label,
  value,
  options,
  onValueChange,
  className,
  disabled,
  ref,
}: SelectProps<V>) {
  const baseId = useId();
  const listId = `${baseId}-list`;
  const optionId = (i: number) => `${baseId}-opt-${i}`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const setTrigger = useCallback(
    (el: HTMLButtonElement | null) => {
      triggerRef.current = el;
      if (typeof ref === "function") ref(el);
      else if (ref) ref.current = el;
    },
    [ref],
  );
  const [list, setList] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [alignEnd, setAlignEnd] = useState(false);
  // Space 로 고른 뒤 뗄 때: Firefox 는 keydown 을 막아도 keyup 에 버튼 클릭을 일으켜 목록을 다시 연다.
  const swallowSpaceUp = useRef(false);

  const selectedIndex = options.findIndex((o) => o.value === value);
  const last = options.length - 1;

  const openAt = (index: number) => {
    setActive(index);
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    setActive(-1);
    setAlignEnd(false);
  };
  const choose = (index: number) => {
    const option = options[index];
    close();
    if (option && option.value !== value) onValueChange(option.value);
  };

  const handleOpenChange = (next: boolean) => {
    if (next) openAt(selectedIndex >= 0 ? selectedIndex : 0);
    else close();
  };

  // 목록이 붙은 뒤(포털은 한 박자 늦게 붙는다) 폭을 재서 끝 정렬을 정한다.
  useLayoutEffect(() => {
    if (open && list && triggerRef.current) setAlignEnd(overflowsEnd(triggerRef.current, list));
  }, [open, list]);

  useLayoutEffect(() => {
    if (!list || active < 0) return;
    const option = list.querySelector<HTMLElement>("[data-active]");
    if (option) keepInView(list, option);
  }, [list, active]);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!open) {
      const start = selectedIndex >= 0 ? selectedIndex : 0;
      const index =
        e.key === "ArrowDown" || e.key === "ArrowUp" ? start : e.key === "Home" ? 0 : e.key === "End" ? last : null;
      if (index === null || last < 0) return;
      e.preventDefault();
      openAt(index);
      return;
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((i) => Math.min(i + 1, last));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActive((i) => Math.max(i - 1, 0));
        break;
      case "Home":
        e.preventDefault();
        setActive(0);
        break;
      case "End":
        e.preventDefault();
        setActive(last);
        break;
      case "Enter":
      case " ":
        // 버튼의 기본 동작(클릭 → 열고 닫기 뒤집기)을 막고 가리킨 줄을 고른다.
        e.preventDefault();
        if (e.key === " ") swallowSpaceUp.current = true;
        if (active >= 0) choose(active);
        else close();
        break;
      case "Escape":
        e.preventDefault();
        close();
        break;
      case "Tab":
        close();
        break;
    }
  };

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <div className={clsx("isg-select-wrap", className)} data-align={open && alignEnd ? "end" : undefined}>
        <Popover.Trigger asChild>
          <button
            ref={setTrigger}
            className="isg-select"
            type="button"
            role="combobox"
            disabled={disabled}
            aria-labelledby={`${baseId}-label ${baseId}-value`}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
            onKeyDown={handleKeyDown}
            onKeyUp={(e) => {
              if (e.key !== " " || !swallowSpaceUp.current) return;
              swallowSpaceUp.current = false;
              e.preventDefault();
            }}
          >
            <span className="isg-sr" id={`${baseId}-label`}>
              {label}{" "}
            </span>
            {options[selectedIndex]?.iconUrl ? (
              <GameImage className="isg-select__img" src={options[selectedIndex].iconUrl} alt="" loading="eager" />
            ) : null}
            <span className="isg-select__value" id={`${baseId}-value`}>
              {options[selectedIndex]?.label}
            </span>
            <ChevronDown className="isg-icon" aria-hidden="true" />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            asChild
            ref={setList}
            role="listbox"
            id={listId}
            side="bottom"
            align={alignEnd ? "end" : "start"}
            sideOffset={4}
            collisionPadding={CONTENT_EDGE}
            // 포커스는 트리거에 남는다. Safari 처럼 눌러도 버튼에 포커스를 주지 않는 곳에서도 트리거로 둔다.
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              triggerRef.current?.focus();
            }}
            onMouseDown={(e) => e.preventDefault()}
            style={{
              // 포털이라 CSS 의 max(200px, 100%) 가 트리거를 가리키지 않는다: 트리거 폭은 Radix 변수로 준다.
              minWidth: `max(${MENU_MIN_WIDTH}px, var(--radix-popover-trigger-width))`,
              // 줄 밖 맨 위 층(막 50 위의 대화상자 안에서도 뒤에 붙어 위에 그린다).
              position: "relative",
              zIndex: 50,
            }}
          >
            <ul className="isg-menu isg-float" aria-label={label}>
              {options.map((option, i) => (
                <li
                  key={option.value}
                  id={optionId(i)}
                  className="isg-menu__opt"
                  role="option"
                  aria-selected={i === selectedIndex}
                  data-active={i === active ? "" : undefined}
                  onClick={() => choose(i)}
                >
                  <Check className="isg-icon isg-icon--sm" aria-hidden="true" />
                  {option.iconUrl ? <GameImage className="isg-menu__img" src={option.iconUrl} alt="" /> : null}
                  {option.label}
                </li>
              ))}
            </ul>
          </Popover.Content>
        </Popover.Portal>
      </div>
    </Popover.Root>
  );
}
