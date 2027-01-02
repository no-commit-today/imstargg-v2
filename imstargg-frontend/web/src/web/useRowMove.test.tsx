import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Fragment, useRef, useState } from "react";
import { useRowMove } from "./useRowMove";

/*
 * jsdom 은 배치를 하지 않아 offsetTop 이 늘 0 이다. 행 자리를 형제 차례 × 48px 로 둔다(행 높이 48, 숨은 상세 행도 한 칸으로 센다).
 * 잰 횟수(measured)도 센다.
 */
const ROW_H = 48;
let restore: (() => void) | null = null;
let measured = 0;
const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  measured = 0;
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetTop");
  Object.defineProperty(HTMLElement.prototype, "offsetTop", {
    configurable: true,
    get(this: HTMLElement) {
      measured += 1;
      return this.parentElement ? Array.from(this.parentElement.children).indexOf(this) * ROW_H : 0;
    },
  });
  const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get: () => ROW_H });
  restore = () => {
    if (original) Object.defineProperty(HTMLElement.prototype, "offsetTop", original);
    if (height) Object.defineProperty(HTMLElement.prototype, "offsetHeight", height);
  };
});

afterEach(() => {
  restore?.();
  window.matchMedia = originalMatchMedia;
});

/**
 * 움직임 줄이기(prefers-reduced-motion: reduce)를 켠 기기. setup 의 matchMedia(vi.fn)를 spyOn 으로 덮으면 그 가짜의 구현이
 * 바뀐 채 다음 시험에 남는다: 함수를 통째로 바꾸고 afterEach 에서 되돌린다.
 */
function reduceMotion() {
  window.matchMedia = (query: string) =>
    ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }) as MediaQueryList;
}

/** `details` 의 키를 가진 행 뒤에 펼침 행(tr.isg-table__detail)을 둔다. 값이 false 면 접힌(hidden) 행이다. */
function Table({ initial, details = {} }: { initial: string[]; details?: Record<string, boolean> }) {
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  const [order, setOrder] = useState(initial);
  const capture = useRowMove(bodyRef, order);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          capture();
          setOrder((o) => [...o].reverse());
        }}
      >
        뒤집기
      </button>
      <button type="button" onClick={() => setOrder((o) => [...o].reverse())}>
        재지 않고 뒤집기
      </button>
      <table>
        <tbody ref={bodyRef}>
          {order.map((key) => (
            <Fragment key={key}>
              <tr className="isg-table__row" data-row-key={key}>
                <td>{key}</td>
              </tr>
              {key in details ? (
                <tr className="isg-table__detail" data-detail-of={key} hidden={!details[key]}>
                  <td>{key} 상세</td>
                </tr>
              ) : null}
            </Fragment>
          ))}
        </tbody>
      </table>
    </>
  );
}

const row = (key: string) => document.querySelector<HTMLElement>(`tr[data-row-key="${key}"]`)!;
const detail = (key: string) => document.querySelector<HTMLElement>(`tr[data-detail-of="${key}"]`)!;

describe("useRowMove", () => {
  it("capture 뒤 순서가 바뀌면 옮겨진 행에 옛 자리 쪽으로 한 행 높이까지의 차이(--move-y)와 isg-move, 다음 프레임에 isg-move--go 를 단다", async () => {
    render(<Table initial={["a", "b", "c"]} />);
    fireEvent.click(screen.getByRole("button", { name: "뒤집기" }));

    expect(row("a")).toHaveClass("isg-move");
    expect(row("a").style.getPropertyValue("--move-y")).toBe(`${-ROW_H}px`);
    expect(row("c").style.getPropertyValue("--move-y")).toBe(`${ROW_H}px`);
    // 자리가 같은 행(가운데)은 움직이지 않는다.
    expect(row("b")).not.toHaveClass("isg-move");

    await waitFor(() => expect(row("a")).toHaveClass("isg-move--go"));
    expect(row("c")).toHaveClass("isg-move--go");
  });

  it("움직임이 끝나면(transitionend) 클래스와 --move-y 를 뗀다", async () => {
    render(<Table initial={["a", "b", "c"]} />);
    fireEvent.click(screen.getByRole("button", { name: "뒤집기" }));
    await waitFor(() => expect(row("a")).toHaveClass("isg-move--go"));

    fireEvent.transitionEnd(row("a"));
    expect(row("a")).not.toHaveClass("isg-move");
    expect(row("a")).not.toHaveClass("isg-move--go");
    expect(row("a").style.getPropertyValue("--move-y")).toBe("");
    // 다른 행은 제 움직임이 끝날 때 뗀다.
    expect(row("c")).toHaveClass("isg-move--go");
  });

  it("capture 없이 순서가 바뀌면(정렬이 아닌 다시 그리기) 움직이지 않는다", () => {
    render(<Table initial={["a", "b", "c"]} />);
    fireEvent.click(screen.getByRole("button", { name: "재지 않고 뒤집기" }));
    expect(document.querySelectorAll(".isg-move")).toHaveLength(0);
  });

  it("움직임 줄이기면 재지 않고 클래스도 달지 않는다(바로 새 자리)", async () => {
    reduceMotion();
    render(<Table initial={["a", "b", "c"]} details={{ a: true }} />);
    measured = 0;
    fireEvent.click(screen.getByRole("button", { name: "뒤집기" }));

    expect(measured).toBe(0);
    expect(document.querySelectorAll(".isg-move")).toHaveLength(0);
    expect(row("a").style.getPropertyValue("--move-y")).toBe("");
    // 다음 프레임에도 달지 않는다
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    expect(document.querySelectorAll(".isg-move, .isg-move--go")).toHaveLength(0);
  });

  it("본 행 바로 뒤의 펼친 상세 행은 같은 --move-y 로 함께 움직이고, 접힌 상세 행은 그대로다", async () => {
    // 처음: a(0) a상세(48) b(96) c(144) c상세(192, 접힘) → 뒤집은 뒤: c(0) c상세(48) b(96) a(144) a상세(192)
    render(<Table initial={["a", "b", "c"]} details={{ a: true, c: false }} />);
    fireEvent.click(screen.getByRole("button", { name: "뒤집기" }));

    expect(row("a").style.getPropertyValue("--move-y")).toBe(`${-ROW_H}px`);
    expect(detail("a")).toHaveClass("isg-move");
    expect(detail("a").style.getPropertyValue("--move-y")).toBe(`${-ROW_H}px`);
    expect(row("c")).toHaveClass("isg-move");
    expect(detail("c")).not.toHaveClass("isg-move");
    expect(detail("c").style.getPropertyValue("--move-y")).toBe("");

    await waitFor(() => expect(detail("a")).toHaveClass("isg-move--go"));
    fireEvent.transitionEnd(detail("a"));
    expect(detail("a")).not.toHaveClass("isg-move");
    expect(detail("a").style.getPropertyValue("--move-y")).toBe("");
  });

  it("펼친 상태여도 CSS 로 숨은 상세 행(744 이상)은 움직이지 않는다(끝 알림이 오지 않아 클래스가 남지 않게)", () => {
    render(<Table initial={["a", "b", "c"]} details={{ a: true }} />);
    // 744 이상에서 DS CSS 가 펼침 행을 display: none 으로 숨긴 것과 같다
    detail("a").style.display = "none";
    fireEvent.click(screen.getByRole("button", { name: "뒤집기" }));
    expect(row("a")).toHaveClass("isg-move");
    expect(detail("a")).not.toHaveClass("isg-move");
    expect(detail("a").style.getPropertyValue("--move-y")).toBe("");
  });

  it("미끄러지는 중에 다시 정렬하면 상세 행의 옛 움직임도 버리고 새 자리에서 다시 잰다", async () => {
    render(<Table initial={["a", "b", "c"]} details={{ a: true }} />);
    fireEvent.click(screen.getByRole("button", { name: "뒤집기" }));
    expect(detail("a")).toHaveClass("isg-move");
    // 재지 않고 다시 뒤집으면 옛 움직임만 지운다
    fireEvent.click(screen.getByRole("button", { name: "재지 않고 뒤집기" }));
    expect(detail("a")).not.toHaveClass("isg-move");
    expect(detail("a").style.getPropertyValue("--move-y")).toBe("");
  });
});
