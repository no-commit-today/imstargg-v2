import { describe, expect, it } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { MODE_KEYS, ModeLabel, isModeKey } from "./ModeLabel";

const ICON = "https://cdn.test/mode/gem-grab.png";

describe("ModeLabel — 띠", () => {
  it("isg-mode--band 에 data-mode, 첫 자식 모드 그림(alt=''), 첫 span 이 모드 이름", () => {
    const { container } = render(<ModeLabel variant="band" mode="gem-grab" name="젬그랩" iconUrl={ICON} />);
    const band = container.querySelector(".isg-mode.isg-mode--band");
    expect(band?.tagName.toLowerCase()).toBe("span");
    expect(band).toHaveAttribute("data-mode", "gem-grab");
    const img = band?.firstElementChild;
    expect(img?.tagName.toLowerCase()).toBe("img");
    expect(img).toHaveAttribute("alt", "");
    expect(img).toHaveAttribute("src", ICON);
    expect(band?.querySelector(":scope > span")?.textContent).toBe("젬그랩");
    expect(band?.querySelector(".isg-mode__sub")).toBeNull();
  });

  it("둘째 줄 isg-mode__sub 에 맵 이름을 둔다", () => {
    const { container } = render(
      <ModeLabel variant="band" mode="hot-zone" name="핫존" iconUrl={ICON} sub="되돌아온 협곡의 마지막 결투장" />,
    );
    const spans = container.querySelectorAll(".isg-mode--band > span");
    expect(Array.from(spans).map((s) => s.textContent)).toEqual(["핫존", "되돌아온 협곡의 마지막 결투장"]);
    expect(spans[1]).toHaveClass("isg-mode__sub");
  });

  it("색을 정하지 않은 모드는 data-mode 를 달지 않는다", () => {
    const { container } = render(
      <>
        <ModeLabel variant="band" mode={null} name="바스켓 브롤" iconUrl={ICON} />
        <ModeLabel variant="band" name="아레나" />
      </>,
    );
    const bands = container.querySelectorAll(".isg-mode--band");
    bands.forEach((band) => expect(band).not.toHaveAttribute("data-mode"));
  });

  it("README 키가 아닌 값은 data-mode 로 내보내지 않는다", () => {
    const { container } = render(<ModeLabel variant="band" mode={"basketball" as never} name="농구" />);
    expect(container.querySelector(".isg-mode--band")).not.toHaveAttribute("data-mode");
  });

  it("그림이 깨지면 img 를 빼고 이름만 남긴다", () => {
    const { container } = render(<ModeLabel variant="band" mode="heist" name="하이스트" iconUrl={ICON} sub="안전 지대" />);
    fireEvent.error(container.querySelector(".isg-mode--band > img")!);
    const band = container.querySelector(".isg-mode--band");
    expect(band?.querySelector("img")).toBeNull();
    expect(band?.querySelector(":scope > span")?.textContent).toBe("하이스트");
    expect(band?.querySelector(".isg-mode__sub")?.textContent).toBe("안전 지대");
  });

  it("그림 주소가 없으면 img 를 그리지 않는다", () => {
    const { container } = render(<ModeLabel variant="band" mode="bounty" name="바운티" iconUrl={null} />);
    expect(container.querySelector("img")).toBeNull();
  });
});

describe("ModeLabel — 작은 칸", () => {
  it("isg-mode--tile 안에 aria-hidden 색 칸(그림)과 이름", () => {
    const { container } = render(<ModeLabel variant="tile" mode="brawl-ball" name="브롤볼" iconUrl={ICON} />);
    const tile = container.querySelector(".isg-mode.isg-mode--tile");
    expect(tile).toHaveAttribute("data-mode", "brawl-ball");
    const square = tile?.firstElementChild;
    expect(square).toHaveClass("isg-mode__tile");
    expect(square).toHaveAttribute("aria-hidden", "true");
    expect(square?.querySelector(":scope > img")).toHaveAttribute("alt", "");
    expect(tile?.lastElementChild?.tagName.toLowerCase()).toBe("span");
    expect(tile?.lastElementChild?.textContent).toBe("브롤볼");
  });

  it("그림이 깨지면 img 만 빼고 색 칸과 이름은 남는다", () => {
    const { container } = render(<ModeLabel variant="tile" mode="knockout" name="녹아웃" iconUrl={ICON} />);
    fireEvent.error(container.querySelector(".isg-mode__tile > img")!);
    expect(container.querySelector(".isg-mode__tile")).not.toBeNull();
    expect(container.querySelector(".isg-mode__tile img")).toBeNull();
    expect(container.querySelector(".isg-mode--tile")?.textContent).toBe("녹아웃");
  });
});

describe("모드 키", () => {
  it("README 의 아홉 키", () => {
    expect(MODE_KEYS).toEqual([
      "gem-grab",
      "heist",
      "bounty",
      "brawl-ball",
      "showdown",
      "hot-zone",
      "knockout",
      "brawl-hockey",
      "clean-out",
    ]);
    expect(isModeKey("showdown")).toBe(true);
    expect(isModeKey("basketball")).toBe(false);
    expect(isModeKey(null)).toBe(false);
  });
});
