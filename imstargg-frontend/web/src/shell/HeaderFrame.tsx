"use client";

import { useRef, type ReactNode } from "react";
import { useHideOnScroll } from "./useHideOnScroll";

/** 헤더의 틀 `header.isg-header`. 스크롤을 읽는 일만 클라이언트가 맡고, 안의 막대는 서버가 그린 것을 받는다. */
export function HeaderFrame({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useHideOnScroll(ref);
  return (
    <header ref={ref} className="isg-header">
      {children}
    </header>
  );
}
