"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import clsx from "clsx";
import { ArrowDownWideNarrow, ArrowUpNarrowWide } from "lucide-react";
import { nextSortDirection, type SortDirection } from "./DataTable";

type Fade = "start" | "end" | "both";

/** 더 밀 수 있는 쪽만 흐린다(README · 미리보기의 계산). 넘치지 않으면 null. */
function fadeOf(bar: HTMLElement): Fade | null {
  const max = bar.scrollWidth - bar.clientWidth;
  const x = bar.scrollLeft;
  const start = x > 1;
  const end = x < max - 1;
  if (max <= 1 || (!start && !end)) return null;
  return start && end ? "both" : start ? "start" : "end";
}

export type FilterBarProps = Omit<ComponentPropsWithoutRef<"div">, "role" | "aria-label"> & {
  /** 그룹 이름. 기본 '거르기'. */
  label?: string;
};

/**
 * 거르는 셀렉트 한 줄(README FilterBar): `div.isg-filterbar[role=group]` 안에 Select 트리거를 자주 바꾸는 것부터.
 * 1024 미만에서 넘치면 이 줄만 옆으로 밀리고, 스크롤 위치를 보고 더 밀 수 있는 쪽에 `data-fade` 를 준다.
 * 글자 칸(SearchField)과 정렬 묶음은 이 줄 안에 넣지 않는다(`Filters` 로 감싸 옆에 둔다).
 */
export function FilterBar({ label = "거르기", className, children, ...rest }: FilterBarProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [fade, setFade] = useState<Fade | null>(null);

  const update = useCallback(() => {
    if (ref.current) setFade(fadeOf(ref.current));
  }, []);

  // 다시 그릴 때마다(셀렉트 값이 바뀌면 줄 폭이 바뀐다) 잰다. 같은 값이면 React 가 다시 그리지 않는다.
  useLayoutEffect(update);

  useEffect(() => {
    const bar = ref.current;
    if (!bar) return;
    bar.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    // 글꼴이 늦게 들어와 셀렉트 폭이 바뀌는 경우까지 본다. jsdom 처럼 없는 곳에서는 위 둘만.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    if (observer) {
      observer.observe(bar);
      for (const child of Array.from(bar.children)) observer.observe(child);
    }
    return () => {
      bar.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, [update]);

  return (
    <div
      {...rest}
      ref={ref}
      className={clsx("isg-filterbar", className)}
      role="group"
      aria-label={label}
      data-fade={fade ?? undefined}
    >
      {children}
    </div>
  );
}

/**
 * 필터 묶음 `div.isg-filters`: 줄(FilterBar) → 이름 칸(SearchField) → 정렬 묶음(FilterSort) 차례.
 * 이름 칸도 정렬 묶음도 없으면 감싸지 않고 FilterBar 만 둔다.
 */
export function Filters({ className, children, ...rest }: ComponentPropsWithoutRef<"div">) {
  return (
    <div {...rest} className={clsx("isg-filters", className)}>
      {children}
    </div>
  );
}

export type FilterSortProps = {
  /** 정렬 기준 Select(기본 크기, 값 앞에 `<span class="isg-sr">정렬 </span>`). */
  children: ReactNode;
  direction: SortDirection;
  onDirectionChange: (next: SortDirection) => void;
  className?: string;
};

/**
 * 정렬 묶음(README FilterBar · 표 머리로 정렬할 수 없는 기준이 있는 목록만): `div.isg-filters__sort[role=group]`
 * 안에 Select 와 방향 버튼. 방향 버튼은 누름 상태 버튼이라 이름은 늘 '내림차순', 눌림(`aria-pressed`)이 내림차순,
 * title 은 지금 방향 낱말이다. 두 그림을 함께 두고 CSS 가 상태에 맞는 하나만 보인다.
 */
export function FilterSort({ children, direction, onDirectionChange, className }: FilterSortProps) {
  const descending = direction === "descending";
  return (
    <div className={clsx("isg-filters__sort", className)} role="group" aria-label="정렬">
      {children}
      <button
        className="isg-btn isg-btn--icon isg-filters__dir"
        type="button"
        aria-label="내림차순"
        aria-pressed={descending}
        title={descending ? "내림차순" : "오름차순"}
        onClick={() => onDirectionChange(nextSortDirection(direction))}
      >
        <ArrowDownWideNarrow className="isg-icon isg-filters__dir-desc" aria-hidden="true" />
        <ArrowUpNarrowWide className="isg-icon isg-filters__dir-asc" aria-hidden="true" />
      </button>
    </div>
  );
}
