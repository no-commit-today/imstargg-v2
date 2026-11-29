"use client";

import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

// 버튼에서 창으로 마우스를 옮겨 가는 틈
const CLOSE_DELAY_MS = 120;

interface Props {
  label: string;
  trigger: ReactNode;
  children: ReactNode;
  /** 버튼의 배치·포커스용. 배경·테두리·여백은 전역 button 규칙이 지우므로 모양은 trigger 안에 그린다. */
  triggerClassName?: string;
  /** 버튼의 접근성 설명이 될 요소의 id */
  describedBy?: string;
}

interface Press {
  pointerType: string;
  wasOpen: boolean;
}

export default function InfoPopover({
  label,
  trigger,
  children,
  triggerClassName,
  describedBy,
}: Props) {
  const [open, setOpen] = useState(false);
  const closeTimerRef = useRef<number | null>(null);
  // 누름이 시작될 때의 포인터 종류와 열림. 터치는 click 앞에 focus 가 와서 click 때의 열림으로는 토글할 수 없다.
  const pressRef = useRef<Press | null>(null);

  function cancelClose() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function show() {
    cancelClose();
    setOpen(true);
  }

  function hide() {
    cancelClose();
    setOpen(false);
  }

  function hideLater() {
    cancelClose();
    closeTimerRef.current = window.setTimeout(hide, CLOSE_DELAY_MS);
  }

  useEffect(() => {
    const closeTimer = closeTimerRef;
    return () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
    };
  }, []);

  function handlePointerEnter(event: PointerEvent) {
    if (event.pointerType === "mouse") show();
  }

  function handlePointerLeave(event: PointerEvent) {
    if (event.pointerType === "mouse") hideLater();
  }

  function handlePointerDown(event: PointerEvent) {
    pressRef.current = { pointerType: event.pointerType, wasOpen: open };
  }

  function handleClick(event: MouseEvent) {
    // Radix 의 열고 닫기 토글을 쓰지 않는다
    event.preventDefault();
    const press = pressRef.current;
    pressRef.current = null;
    if (press && press.pointerType !== "mouse" && press.wasOpen) {
      hide();
    } else {
      show();
    }
  }

  return (
    <Popover open={open} onOpenChange={(next) => (next ? show() : hide())}>
      <PopoverTrigger
        aria-label={label}
        aria-describedby={describedBy}
        className={triggerClassName}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onPointerDown={handlePointerDown}
        onPointerCancel={() => {
          pressRef.current = null;
        }}
        onClick={handleClick}
        onFocus={show}
      >
        {trigger}
      </PopoverTrigger>
      <PopoverContent
        aria-label={label}
        // 창이 화면 가장자리에 붙지 않게 띄운다
        collisionPadding={8}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onOpenAutoFocus={(event) => event.preventDefault()}
        // 닫힐 때 Radix 가 버튼에 포커스를 돌려주면 포커스로 다시 열린다
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
