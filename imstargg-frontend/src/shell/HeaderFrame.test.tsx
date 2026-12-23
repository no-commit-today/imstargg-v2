import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, render } from "@testing-library/react";
import { HeaderFrame } from "./HeaderFrame";

/** jsdom 은 배치도 스크롤도 하지 않는다: 쪽 높이와 스크롤 자리를 넣고 scroll 을 알린다. */
const PAGE_HEIGHT = 5000;
let y = 0;
const originals = {
  scrollY: Object.getOwnPropertyDescriptor(window, "scrollY"),
  scrollHeight: Object.getOwnPropertyDescriptor(Element.prototype, "scrollHeight"),
};

beforeEach(() => {
  y = 0;
  Object.defineProperty(window, "scrollY", { configurable: true, get: () => y });
  Object.defineProperty(document.documentElement, "scrollHeight", { configurable: true, value: PAGE_HEIGHT });
});

afterEach(() => {
  if (originals.scrollY) Object.defineProperty(window, "scrollY", originals.scrollY);
  Reflect.deleteProperty(document.documentElement, "scrollHeight");
});

function scrollTo(next: number) {
  y = next;
  act(() => {
    window.dispatchEvent(new Event("scroll"));
  });
}

function renderHeader() {
  const { container } = render(<HeaderFrame>메뉴</HeaderFrame>);
  const header = container.querySelector(".isg-header")!;
  return { hidden: () => header.getAttribute("data-hidden") === "true" };
}

describe("HeaderFrame — 아래로 읽으면 숨고 위로 올리면 나온다", () => {
  it("48px 넘게 내리면 숨고, 8px 올리면 나온다", () => {
    const header = renderHeader();
    scrollTo(300);
    expect(header.hidden()).toBe(true);
    scrollTo(293);
    expect(header.hidden()).toBe(true);
    scrollTo(292);
    expect(header.hidden()).toBe(false);
  });

  it("조금씩 내려도 방향을 바꾼 자리에서부터 잰다", () => {
    const header = renderHeader();
    scrollTo(300);
    scrollTo(200);
    expect(header.hidden()).toBe(false);
    for (const at of [216, 232, 248]) scrollTo(at);
    expect(header.hidden()).toBe(false);
    scrollTo(249);
    expect(header.hidden()).toBe(true);
  });

  it("쪽 맨 위(바의 제자리가 보이는 48px 안)에서는 늘 보인다", () => {
    const header = renderHeader();
    scrollTo(48);
    expect(header.hidden()).toBe(false);
    scrollTo(400);
    expect(header.hidden()).toBe(true);
    scrollTo(0);
    expect(header.hidden()).toBe(false);
  });

  it("쪽 끝에서 튕기는 스크롤로는 나오지 않는다", () => {
    const header = renderHeader();
    const end = PAGE_HEIGHT - window.innerHeight;
    scrollTo(end);
    expect(header.hidden()).toBe(true);
    scrollTo(end + 60);
    scrollTo(end + 20);
    scrollTo(end);
    expect(header.hidden()).toBe(true);
  });
});
