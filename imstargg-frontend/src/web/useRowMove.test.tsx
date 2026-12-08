import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useRef, useState } from "react";
import { useRowMove } from "./useRowMove";

/*
 * jsdom 은 배치를 하지 않아 offsetTop 이 늘 0 이다. 행 자리를 형제 차례 × 48px 로 둔다(행 높이 48).
 */
const ROW_H = 48;
let restore: (() => void) | null = null;

beforeEach(() => {
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetTop");
  Object.defineProperty(HTMLElement.prototype, "offsetTop", {
    configurable: true,
    get(this: HTMLElement) {
      return this.parentElement ? Array.from(this.parentElement.children).indexOf(this) * ROW_H : 0;
    },
  });
  restore = () => {
    if (original) Object.defineProperty(HTMLElement.prototype, "offsetTop", original);
  };
});

afterEach(() => {
  restore?.();
});

function Table({ initial }: { initial: string[] }) {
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
            <tr key={key} className="isg-table__row" data-row-key={key}>
              <td>{key}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

const row = (key: string) => document.querySelector<HTMLElement>(`tr[data-row-key="${key}"]`)!;

describe("useRowMove", () => {
  it("capture 뒤 순서가 바뀌면 옮겨진 행에 옛 자리와의 차이(--move-y)와 isg-move, 다음 프레임에 isg-move--go 를 단다", async () => {
    render(<Table initial={["a", "b", "c"]} />);
    fireEvent.click(screen.getByRole("button", { name: "뒤집기" }));

    expect(row("a")).toHaveClass("isg-move");
    expect(row("a").style.getPropertyValue("--move-y")).toBe(`${-2 * ROW_H}px`);
    expect(row("c").style.getPropertyValue("--move-y")).toBe(`${2 * ROW_H}px`);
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
});
