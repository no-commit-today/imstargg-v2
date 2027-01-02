import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { GameImage } from "./GameImage";

/** 문서에 붙은 뒤(ref 단계)에 img 의 src 를 setAttribute 로 다시 넣은 값들. */
function trackConnectedSrcSets() {
  const sets: string[] = [];
  const original = Element.prototype.setAttribute;
  vi.spyOn(Element.prototype, "setAttribute").mockImplementation(function (this: Element, name: string, value: string) {
    if (name === "src" && this.isConnected) sets.push(value);
    return original.call(this, name, value);
  });
  return sets;
}

function stubImageState(complete: boolean, naturalWidth: number) {
  vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(complete);
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(naturalWidth);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GameImage", () => {
  it("감싸는 요소 없이 img 하나를 그린다", () => {
    const { container } = render(<GameImage src="https://cdn.test/a.png" alt="" className="isg-profile__rank" />);
    const img = container.firstElementChild;
    expect(img?.tagName.toLowerCase()).toBe("img");
    expect(img).toHaveClass("isg-profile__rank");
    expect(img).toHaveAttribute("alt", "");
    expect(container.children).toHaveLength(1);
  });

  it("기본은 lazy · async 로 받고, 첫 화면 그림은 eager · high 로 연다", () => {
    const { container } = render(
      <>
        <GameImage src="https://cdn.test/a.png" alt="" />
        <GameImage src="https://cdn.test/hero.png" alt="" loading="eager" fetchPriority="high" />
      </>,
    );
    const [lazy, hero] = container.querySelectorAll("img");
    expect(lazy).toHaveAttribute("loading", "lazy");
    expect(lazy).toHaveAttribute("decoding", "async");
    expect(hero).toHaveAttribute("loading", "eager");
    expect(hero).toHaveAttribute("fetchpriority", "high");
  });

  it("주소가 없거나 빈 문자열이면 아무것도 그리지 않는다", () => {
    const { container } = render(
      <>
        <GameImage src={null} alt="" />
        <GameImage src="" alt="" />
        <GameImage src={undefined} alt="" />
      </>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("붙는 순간 이미 끝났는데 크기가 0 이면(수화 전 실패) 주소를 다시 넣어 error 를 다시 일으킨다", () => {
    stubImageState(true, 0);
    const sets = trackConnectedSrcSets();
    render(<GameImage src="https://cdn.test/broken.png" alt="" />);
    expect(sets).toEqual(["https://cdn.test/broken.png"]);
  });

  it("잘 불러온 그림 · 아직 불러오는 그림(받기를 미룬 lazy 그림 포함: complete 가 false)은 다시 넣지 않는다", () => {
    stubImageState(true, 64);
    const loaded = trackConnectedSrcSets();
    render(<GameImage src="https://cdn.test/ok.png" alt="" />);
    expect(loaded).toEqual([]);
    vi.restoreAllMocks();

    stubImageState(false, 0);
    const loading = trackConnectedSrcSets();
    render(<GameImage src="https://cdn.test/slow.png" alt="" />);
    expect(loading).toEqual([]);
  });

  it("깨지면 빠지고, 주소가 바뀌면 다시 그린다", () => {
    const { container, rerender } = render(<GameImage src="https://cdn.test/a.png" alt="" />);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    rerender(<GameImage src="https://cdn.test/b.png" alt="" />);
    expect(container.querySelector("img")).toHaveAttribute("src", "https://cdn.test/b.png");
  });
});
