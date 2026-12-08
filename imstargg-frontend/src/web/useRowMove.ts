"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";

const ROW = "tr.isg-table__row[data-row-key]";

function rowsOf(body: HTMLTableSectionElement): HTMLElement[] {
  return Array.from(body.querySelectorAll<HTMLElement>(ROW));
}

function settle(row: HTMLElement) {
  row.classList.remove("isg-move", "isg-move--go");
  row.style.removeProperty("--move-y");
}

/**
 * DataTable '맞춤과 움직임': 정렬이 바뀌면 행이 새 자리로 0.24초에 미끄러진다(FLIP).
 * 정렬을 바꾸기 직전에 돌려받은 `capture()` 로 행 자리를 재 두면, `trigger`(정렬)가 바뀐 그림 뒤에 옛 자리와의 차이를
 * `--move-y` 로 주고 `isg-move`, 다음 프레임에 `isg-move--go` 를 단다. 끝나면 둘을 뗀다. 움직임 줄이기는 DS CSS 가 끈다.
 * 행은 `tr.isg-table__row[data-row-key]` 다. 자리는 표 안 offsetTop 으로 재 스크롤과 상관없다.
 */
export function useRowMove(bodyRef: RefObject<HTMLTableSectionElement | null>, trigger: unknown): () => void {
  const before = useRef<Map<string, number> | null>(null);

  const capture = useCallback(() => {
    const body = bodyRef.current;
    if (body) before.current = new Map(rowsOf(body).map((r) => [r.dataset.rowKey!, r.offsetTop]));
  }, [bodyRef]);

  useLayoutEffect(() => {
    const body = bodyRef.current;
    const prev = before.current;
    before.current = null;
    if (!body || !prev) return;
    // 먼저 모든 행의 자리를 다 읽고, 그다음 한꺼번에 쓴다(읽기 · 쓰기를 섞으면 행마다 다시 배치를 강제한다).
    const shifts: [HTMLElement, number][] = [];
    for (const row of rowsOf(body)) {
      const top = prev.get(row.dataset.rowKey!);
      if (top === undefined) continue;
      const dy = top - row.offsetTop;
      if (dy !== 0) shifts.push([row, dy]);
    }
    if (shifts.length === 0) return;
    for (const [row, dy] of shifts) {
      row.classList.remove("isg-move--go");
      row.style.setProperty("--move-y", `${dy}px`);
      row.classList.add("isg-move");
    }
    const moved = shifts.map(([row]) => row);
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
