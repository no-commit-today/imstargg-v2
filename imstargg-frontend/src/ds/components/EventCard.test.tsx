import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { EventCard } from "./EventCard";

/* Vitest 의 pages 라우터 Link 는 대기가 없다: 프레임워크 경계인 useLinkStatus 만 바꿔 쪽 이동 대기를 본다(LinkPending.test). */
const linkStatus = vi.hoisted(() => ({ pending: false }));
vi.mock("next/link", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/link")>()),
  useLinkStatus: () => linkStatus,
}));

beforeEach(() => {
  linkStatus.pending = false;
});

const MODE_ICON = "https://cdn.test/mode/brawl-ball.png";
const MAP = "https://cdn.test/maps/backyard-bowl.png";

describe("EventCard", () => {
  it("href 가 없으면 링크가 아닌 div.isg-event(지금 쪽의 머리), priority 면 맵 그림을 먼저 받는다", () => {
    const { container } = render(
      <EventCard mode="brawl-ball" modeName="브롤 볼" mapName="뒷마당 볼" mapImageUrl={MAP} modeIconUrl={MODE_ICON} priority />,
    );
    expect(screen.queryByRole("link")).toBeNull();
    const root = container.firstElementChild!;
    expect(root.tagName.toLowerCase()).toBe("div");
    expect(root).toHaveClass("isg-event", "isg-mode");
    expect(root).toHaveAttribute("data-mode", "brawl-ball");
    const map = root.querySelector(".isg-event__map img")!;
    expect(map).toHaveAttribute("loading", "eager");
    expect(map).toHaveAttribute("fetchpriority", "high");
  });

  it("카드 전체가 링크(a.isg-event.isg-mode)이고 띠와 같은 data-mode 를 단다", () => {
    render(
      <EventCard
        href="/events/15000001"
        mode="brawl-ball"
        modeName="브롤볼"
        modeIconUrl={MODE_ICON}
        mapName="뒷마당 월드컵"
        mapImageUrl={MAP}
        remaining="45분 남음"
      />,
    );
    const link = screen.getByRole("link", { name: /브롤볼.*뒷마당 월드컵/ });
    expect(link).toHaveAttribute("href", "/events/15000001");
    expect(link).toHaveClass("isg-event", "isg-mode");
    expect(link).toHaveAttribute("data-mode", "brawl-ball");

    const [band, map] = Array.from(link.children);
    expect(band).toHaveClass("isg-mode", "isg-mode--band");
    expect(band).toHaveAttribute("data-mode", "brawl-ball");
    expect(band.querySelector(":scope > img")).toHaveAttribute("src", MODE_ICON);
    expect(band.querySelector(":scope > span")?.textContent).toBe("브롤볼");
    expect(band.querySelector(".isg-mode__sub")?.textContent).toBe("뒷마당 월드컵");

    expect(map.tagName.toLowerCase()).toBe("div");
    expect(map).toHaveClass("isg-event__map");
    const mapImg = map.querySelector(":scope > img");
    expect(mapImg).toHaveAttribute("src", MAP);
    expect(mapImg).toHaveAttribute("alt", "");
    expect(mapImg).not.toHaveClass("isg-event__icon");
    const chip = map.querySelector(":scope > .isg-event__left");
    expect(chip?.tagName.toLowerCase()).toBe("span");
    expect(chip?.textContent).toBe("45분 남음");
    expect(link.children).toHaveLength(2);
  });

  it("쪽 이동 대기 중이면 맵 틀 뒤(카드 바로 아래 자식)에 빈 표지 span.isg-pending[aria-hidden]", () => {
    linkStatus.pending = true;
    render(
      <EventCard
        href="/events/15000001"
        mode="brawl-ball"
        modeName="브롤볼"
        modeIconUrl={MODE_ICON}
        mapName="뒷마당 월드컵"
        mapImageUrl={MAP}
        remaining="45분 남음"
      />,
    );
    const link = screen.getByRole("link", { name: /브롤볼.*뒷마당 월드컵/ });
    const [band, map, marker] = Array.from(link.children);
    expect(band).toHaveClass("isg-mode--band");
    expect(map).toHaveClass("isg-event__map");
    expect(marker.tagName.toLowerCase()).toBe("span");
    expect(marker).toHaveClass("isg-pending");
    expect(marker).toHaveAttribute("aria-hidden", "true");
    expect(link.querySelectorAll(".isg-pending")).toHaveLength(1);
  });

  it("남은 시간이 없으면 칩을 넣지 않는다", () => {
    const { container } = render(
      <EventCard href="/events/1" mode="gem-grab" modeName="젬그랩" mapName="이중 곡선" mapImageUrl={MAP} />,
    );
    expect(container.querySelector(".isg-event__left")).toBeNull();
  });

  it("맵 그림이 없으면 틀 가운데에 모드 아이콘(isg-event__icon)", () => {
    const { container } = render(
      <EventCard
        href="/events/2"
        mode="hot-zone"
        modeName="핫존"
        modeIconUrl={MODE_ICON}
        mapName="되돌아온 협곡의 마지막 결투장"
        mapImageUrl={null}
        remaining="46분 남음"
      />,
    );
    const icon = container.querySelector(".isg-event__map > img");
    expect(icon).toHaveClass("isg-event__icon");
    expect(icon).toHaveAttribute("src", MODE_ICON);
    expect(icon).toHaveAttribute("alt", "");
  });

  it("맵 그림이 깨지면 img 를 빼고 자리만 남긴다", () => {
    const { container } = render(
      <EventCard href="/events/3" mode="knockout" modeName="녹아웃" modeIconUrl={MODE_ICON} mapName="벨스 락" mapImageUrl={MAP} />,
    );
    fireEvent.error(container.querySelector(".isg-event__map > img")!);
    expect(container.querySelector(".isg-event__map")).not.toBeNull();
    expect(container.querySelector(".isg-event__map > img")).toBeNull();
  });

  it("색을 정하지 않은 모드는 뿌리 · 띠 모두 data-mode 없이 isg-mode 만", () => {
    render(
      <EventCard href="/events/4" mode={null} modeName="바스켓 브롤" mapName="트리플 더블" mapImageUrl={MAP} />,
    );
    const link = screen.getByRole("link", { name: /바스켓 브롤/ });
    expect(link).toHaveClass("isg-event", "isg-mode");
    expect(link).not.toHaveAttribute("data-mode");
    expect(link.querySelector(".isg-mode--band")).not.toHaveAttribute("data-mode");
  });
});
