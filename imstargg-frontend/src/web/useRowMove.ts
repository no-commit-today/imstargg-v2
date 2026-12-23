"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";

const ROW = "tr.isg-table__row[data-row-key]";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function rowsOf(body: HTMLTableSectionElement): HTMLElement[] {
  return Array.from(body.querySelectorAll<HTMLElement>(ROW));
}

/** 움직임 줄이기를 켠 기기인가. 부를 때마다 읽는다(설정은 언제든 바뀐다). */
function reducedMotion(): boolean {
  return window.matchMedia(REDUCED_MOTION).matches;
}

/**
 * 본 행 바로 뒤의 보이는 상세 행 `tr.isg-table__detail`. 본 행과 같은 거리를 함께 움직인다.
 * 접힌(hidden) 행과 744 이상에서 CSS 가 숨긴 행은 뺀다: 숨은 행에는 transitionend 가 오지 않아 클래스가 남는다.
 */
function openDetailOf(row: HTMLElement): HTMLElement | null {
  const next = row.nextElementSibling;
  if (!(next instanceof HTMLElement) || !next.matches("tr.isg-table__detail")) return null;
  return getComputedStyle(next).display === "none" ? null : next;
}

function settle(row: HTMLElement) {
  row.classList.remove("isg-move", "isg-move--go");
  row.style.removeProperty("--move-y");
}

/**
 * DataTable '맞춤과 움직임': 정렬이 바뀌면 행이 새 자리로 0.24초에 미끄러진다(FLIP).
 * 정렬을 바꾸기 직전에 돌려받은 `capture()` 로 행 자리를 재 두면, `trigger`(정렬)가 바뀐 그림 뒤에 옛 자리와의 차이를 한 행 높이
 * 안으로 묶어 `--move-y` 로 주고 `isg-move`, 다음 프레임에 `isg-move--go` 를 단다. 끝나면 둘을 뗀다.
 * 행은 `tr.isg-table__row[data-row-key]` 다. 자리는 표 안 offsetTop 으로 재 스크롤과 상관없다.
 * 본 행 바로 뒤의 펼친 상세 행(`tr.isg-table__detail`)은 같은 `--move-y` 로 함께 움직인다.
 * 움직임 줄이기를 켠 기기에서는 재지도 클래스를 달지도 않는다(바로 새 자리). `capture` 는 밖에서 부른다.
 */
export function useRowMove(bodyRef: RefObject<HTMLTableSectionElement | null>, trigger: unknown): () => void {
  const before = useRef<Map<string, number> | null>(null);

  const capture = useCallback(() => {
    const body = bodyRef.current;
    if (!body || reducedMotion()) {
      before.current = null;
      return;
    }
    before.current = new Map(rowsOf(body).map((r) => [r.dataset.rowKey!, r.offsetTop]));
  }, [bodyRef]);

  useLayoutEffect(() => {
    const body = bodyRef.current;
    const prev = before.current;
    before.current = null;
    if (!body || !prev || reducedMotion()) return;
    // 먼저 모든 행의 자리를 다 읽고, 그다음 한꺼번에 쓴다(읽기 · 쓰기를 섞으면 행마다 다시 배치를 강제한다).
    const shifts: [HTMLElement, number][] = [];
    for (const row of rowsOf(body)) {
      const top = prev.get(row.dataset.rowKey!);
      if (top === undefined) continue;
      // 먼 자리에서 온 행도 한 행만큼만 움직인다: 옛 자리부터 날아오면 표가 잠깐 빈다(사람 결정 2026-12-23).
      const height = row.offsetHeight;
      const dy = Math.max(-height, Math.min(height, top - row.offsetTop));
      if (dy === 0) continue;
      const detail = openDetailOf(row);
      for (const el of detail ? [row, detail] : [row]) shifts.push([el, dy]);
    }
    if (shifts.length === 0) return;
    for (const [el, dy] of shifts) {
      el.classList.remove("isg-move--go");
      el.style.setProperty("--move-y", `${dy}px`);
      el.classList.add("isg-move");
    }
    const moved = shifts.map(([el]) => el);
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => moved.forEach((r) => r.classList.add("isg-move--go")));
    });
    return () => {
      // 미끄러지는 중에 다시 정렬하면 옛 움직임을 버리고 새 자리에서 다시 잰다.
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
      moved.forEach(settle);
    };
  }, [bodyRef, trigger]);

  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const end = (e: TransitionEvent) => {
      const row = e.target as HTMLElement;
      if (row.classList.contains("isg-move--go")) settle(row);
    };
    body.addEventListener("transitionend", end);
    return () => body.removeEventListener("transitionend", end);
  }, [bodyRef]);

  return capture;
}
