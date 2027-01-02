import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Tab, Tabs } from "./Tabs";

/* Vitest 의 pages 라우터 Link 는 대기가 없다: 프레임워크 경계인 useLinkStatus 만 바꿔 쪽 이동 대기를 본다(LinkPending.test). */
const linkStatus = vi.hoisted(() => ({ pending: false }));
vi.mock("next/link", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/link")>()),
  useLinkStatus: () => linkStatus,
}));

beforeEach(() => {
  linkStatus.pending = false;
});

describe("Tabs — 페이지 탭", () => {
  it("nav.isg-tabs[aria-label] 안에 주소가 있는 a.isg-tabs__tab, 지금 탭만 aria-current=page", () => {
    render(
      <Tabs label="플레이어 보기">
        <Tab href="/players/%232YQ8L0CC" label="배틀" current="page" />
        <Tab href="/players/%232YQ8L0CC/brawlers" label="브롤러" count="107/108" />
      </Tabs>,
    );
    const nav = screen.getByRole("navigation", { name: "플레이어 보기" });
    expect(nav).toHaveClass("isg-tabs");
    expect(nav).not.toHaveAttribute("data-shape");

    const battles = screen.getByRole("link", { name: "배틀" });
    expect(battles).toHaveClass("isg-tabs__tab");
    expect(battles).toHaveAttribute("href", "/players/%232YQ8L0CC");
    expect(battles).toHaveAttribute("aria-current", "page");

    const brawlers = screen.getByRole("link", { name: "브롤러 107/108" });
    expect(brawlers).toHaveClass("isg-tabs__tab");
    expect(brawlers).toHaveAttribute("href", "/players/%232YQ8L0CC/brawlers");
    expect(brawlers).not.toHaveAttribute("aria-current");
    expect(nav.children).toHaveLength(2);
  });

  it("탭 이름은 굵은 글자 폭을 미리 잡는 span.isg-tabs__name[data-label], 개수는 span.isg-tabs__count", () => {
    render(
      <Tabs label="플레이어 보기">
        <Tab href="/a" label="배틀" />
        <Tab href="/b" label="브롤러" count="107/108" current="page" />
      </Tabs>,
    );
    const battles = screen.getByRole("link", { name: "배틀" });
    expect(battles.children).toHaveLength(1);
    const battlesName = battles.firstElementChild!;
    expect(battlesName).toHaveClass("isg-tabs__name");
    expect(battlesName).toHaveAttribute("data-label", "배틀");
    expect(battlesName.textContent).toBe("배틀");
    expect(battles.querySelector(".isg-tabs__count")).toBeNull();

    const brawlers = screen.getByRole("link", { name: "브롤러 107/108" });
    const [name, count] = Array.from(brawlers.children);
    expect(name).toHaveClass("isg-tabs__name");
    expect(name).toHaveAttribute("data-label", "브롤러");
    expect(count).toHaveClass("isg-tabs__count");
    expect(count.textContent).toBe("107/108");
  });

  it("쪽 안 목차: 앵커 링크, 지금 보는 자리에 aria-current=location", () => {
    render(
      <Tabs label="목차">
        <Tab href="#overview" label="개요" />
        <Tab href="#matchups" label="이기는 법" current="location" />
        <Tab href="#maps" label="이벤트" />
      </Tabs>,
    );
    const matchups = screen.getByRole("link", { name: "이기는 법" });
    expect(matchups).toHaveAttribute("href", "#matchups");
    expect(matchups).toHaveAttribute("aria-current", "location");
    expect(matchups).toHaveClass("isg-tabs__tab");
    expect(screen.getByRole("link", { name: "개요" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "개요" })).toHaveAttribute("href", "#overview");
  });

  it("쪽 이동 대기 중이면 주소 탭 링크 안에 빈 표지 span.isg-pending[aria-hidden], 이름 · 개수는 그대로", () => {
    linkStatus.pending = true;
    render(
      <Tabs label="플레이어 보기">
        <Tab href="/b" label="브롤러" count="107/108" />
      </Tabs>,
    );
    const brawlers = screen.getByRole("link", { name: "브롤러 107/108" });
    const marker = brawlers.querySelector(":scope > .isg-pending");
    expect(marker?.tagName.toLowerCase()).toBe("span");
    expect(marker).toHaveAttribute("aria-hidden", "true");
    expect(brawlers.querySelector(".isg-tabs__name")?.textContent).toBe("브롤러");
    expect(brawlers.querySelector(".isg-tabs__count")?.textContent).toBe("107/108");
  });

  it("쪽 안 목차(앵커)는 쪽을 옮기지 않아 대기 표지가 없다", () => {
    linkStatus.pending = true;
    render(
      <Tabs label="목차">
        <Tab href="#overview" label="개요" />
      </Tabs>,
    );
    expect(screen.getByRole("link", { name: "개요" }).querySelector(".isg-pending")).toBeNull();
  });
});
