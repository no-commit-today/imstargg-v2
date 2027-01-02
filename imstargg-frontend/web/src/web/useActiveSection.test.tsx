import { afterEach, describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { useActiveSection } from "./useActiveSection";

const IDS = ["a", "b", "c"] as const;

function Probe() {
  const active = useActiveSection(IDS);
  return (
    <>
      {IDS.map((id) => (
        <h2 key={id} id={id}>
          {id}
        </h2>
      ))}
      <output>{active}</output>
    </>
  );
}

/** jsdom 에는 배치가 없어 쪽 길이 · 스크롤 · 제목 위치를 정해 준다. */
function layout({ scrollHeight, scrollY, tops }: { scrollHeight: number; scrollY: number; tops: number[] }) {
  Object.defineProperty(document.documentElement, "scrollHeight", { configurable: true, value: scrollHeight });
  Object.defineProperty(window, "scrollY", { configurable: true, value: scrollY });
  IDS.forEach((id, i) => {
    document.getElementById(id)!.getBoundingClientRect = () => ({ top: tops[i] }) as DOMRect;
  });
  act(() => {
    window.dispatchEvent(new Event("scroll"));
  });
}

describe("useActiveSection", () => {
  afterEach(() => {
    Reflect.deleteProperty(document.documentElement, "scrollHeight");
    Reflect.deleteProperty(window, "scrollY");
  });

  it("처음과 밀리지 않는 쪽은 첫 절이다", () => {
    render(<Probe />);
    expect(screen.getByRole("status")).toHaveTextContent("a");
  });

  it("읽는 선(위 96px)을 지난 마지막 제목이 지금 절이다", () => {
    render(<Probe />);
    layout({ scrollHeight: 4000, scrollY: 800, tops: [-500, 90, 400] });
    expect(screen.getByRole("status")).toHaveTextContent("b");
    layout({ scrollHeight: 4000, scrollY: 300, tops: [20, 500, 900] });
    expect(screen.getByRole("status")).toHaveTextContent("a");
  });

  it("쪽 끝까지 내리면 짧은 끝 절이 선에 닿지 못해도 마지막 절이다", () => {
    render(<Probe />);
    layout({ scrollHeight: 1768, scrollY: 1000, tops: [-600, 200, 500] });
    expect(screen.getByRole("status")).toHaveTextContent("c");
  });
});
