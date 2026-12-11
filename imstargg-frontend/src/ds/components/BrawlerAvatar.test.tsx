import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AvatarGroup, BrawlerAvatar, CLUB_FALLBACK_SRC } from "./BrawlerAvatar";

const COLT = "https://cdn.test/brawlers/colt.png";

describe("BrawlerAvatar — 초상", () => {
  it("희귀도 칸에 첫 글자를 먼저 깔고 그 위에 이름을 alt 로 한 그림을 둔다", () => {
    render(<BrawlerAvatar name="콜트" rarity="rare" imageUrl={COLT} />);
    const img = screen.getByRole("img", { name: "콜트" });
    expect(img.tagName.toLowerCase()).toBe("img");
    expect(img).toHaveClass("isg-avatar__img");
    expect(img).toHaveAttribute("src", COLT);
    expect(img).toHaveAttribute("loading", "lazy");
    expect(img).toHaveAttribute("decoding", "async");
    const root = img.parentElement!;
    expect(root.tagName.toLowerCase()).toBe("span");
    expect(root).toHaveClass("isg-avatar");
    expect(root).not.toHaveClass("isg-avatar--24");
    expect(root).not.toHaveClass("isg-avatar--64");
    expect(root).toHaveAttribute("data-rarity", "rare");
    expect(root).not.toHaveAttribute("role");
    const initial = root.querySelector(":scope > .isg-avatar__initial");
    expect(initial).toHaveAttribute("aria-hidden", "true");
    expect(initial?.textContent).toBe("콜");
    expect(Array.from(root.children)).toEqual([initial, img]);
  });

  it("priority 면 미루지 않고 먼저 받는다(첫 화면의 큰 그림)", () => {
    render(<BrawlerAvatar type="player" size={64} name="플레이어" imageUrl={COLT} decorative priority />);
    const img = document.querySelector(".isg-avatar__img");
    expect(img).toHaveAttribute("loading", "eager");
    expect(img).toHaveAttribute("fetchpriority", "high");
  });

  it("크기 수식어 24 · 64", () => {
    const { container } = render(
      <>
        <BrawlerAvatar name="불" rarity="rare" imageUrl={COLT} size={24} />
        <BrawlerAvatar name="쉘리" rarity="starting" imageUrl={COLT} size={64} />
      </>,
    );
    const roots = container.querySelectorAll(".isg-avatar");
    expect(roots[0]).toHaveClass("isg-avatar--24");
    expect(roots[1]).toHaveClass("isg-avatar--64");
  });

  it("그림 주소가 없으면 첫 글자만 넣고 루트가 role=img 이름표를 단다", () => {
    render(<BrawlerAvatar name="콜트" rarity="epic" imageUrl={null} />);
    const root = screen.getByRole("img", { name: "콜트" });
    expect(root.tagName.toLowerCase()).toBe("span");
    expect(root).toHaveClass("isg-avatar");
    expect(root.querySelector("img")).toBeNull();
    expect(root.querySelector(".isg-avatar__initial")?.textContent).toBe("콜");
  });

  it("빈 문자열 주소는 그림 없음으로 다룬다", () => {
    const { container } = render(<BrawlerAvatar name="콜트" rarity="rare" imageUrl="" />);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("img", { name: "콜트" })).toHaveClass("isg-avatar");
  });

  it("그림이 깨지면 img 를 빼서 첫 글자를 드러내고 루트가 이름표를 단다", () => {
    render(<BrawlerAvatar name="콜트" rarity="rare" imageUrl={COLT} />);
    fireEvent.error(screen.getByRole("img", { name: "콜트" }));
    const root = screen.getByRole("img", { name: "콜트" });
    expect(root.tagName.toLowerCase()).toBe("span");
    expect(root).toHaveClass("isg-avatar");
    expect(root.querySelector("img")).toBeNull();
    expect(root.querySelector(".isg-avatar__initial")?.textContent).toBe("콜");
  });

  it("깨진 뒤 주소가 바뀌면 새 그림을 다시 그린다", () => {
    const { rerender } = render(<BrawlerAvatar name="콜트" rarity="rare" imageUrl={COLT} />);
    fireEvent.error(screen.getByRole("img", { name: "콜트" }));
    rerender(<BrawlerAvatar name="콜트" rarity="rare" imageUrl="https://cdn.test/brawlers/colt-2.png" />);
    const img = screen.getByRole("img", { name: "콜트" });
    expect(img.tagName.toLowerCase()).toBe("img");
  });

  it("울트라는 첫 자식으로 isg-ultra 칸을 둔다(기본 · 24 는 4×3, 64 는 6×5)", () => {
    const { container } = render(
      <>
        <BrawlerAvatar name="카제" rarity="ultra" imageUrl={COLT} />
        <BrawlerAvatar name="카제" rarity="ultra" imageUrl={null} size={24} />
        <BrawlerAvatar name="카제" rarity="ultra" imageUrl={COLT} size={64} />
      </>,
    );
    const [base, small, large] = Array.from(container.querySelectorAll(".isg-avatar"));
    for (const [root, cols, rows] of [
      [base, 4, 3],
      [small, 4, 3],
      [large, 6, 5],
    ] as const) {
      const ultra = root.firstElementChild!;
      expect(ultra).toHaveClass("isg-ultra");
      expect(ultra).toHaveAttribute("aria-hidden", "true");
      expect(ultra.getAttribute("style")).toMatch(new RegExp(`--cols:\\s*${cols}`));
      expect(ultra.getAttribute("style")).toMatch(new RegExp(`--rows:\\s*${rows}`));
      const cells = ultra.querySelectorAll(":scope > i");
      expect(cells).toHaveLength(cols * rows);
      expect(cells[cols].getAttribute("style")?.replace(/\s/g, "")).toBe("--c:0;--r:1;");
    }
    expect(base.children[1]).toHaveClass("isg-avatar__initial");
    expect(base.children[2]).toHaveClass("isg-avatar__img");
  });

  it("이름이 옆에 있는 자리(decorative)는 alt='' 이고 첫 글자 판에도 이름표가 없다", () => {
    const { container, rerender } = render(
      <BrawlerAvatar name="콜트" rarity="rare" imageUrl={COLT} decorative />,
    );
    expect(container.querySelector("img")).toHaveAttribute("alt", "");
    rerender(<BrawlerAvatar name="콜트" rarity="rare" imageUrl={null} decorative />);
    const root = container.querySelector(".isg-avatar");
    expect(root).not.toHaveAttribute("role");
    expect(root).not.toHaveAttribute("aria-label");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("첫 글자는 글자 하나(이모지 이름도 깨지지 않는다)", () => {
    const { container } = render(<BrawlerAvatar type="player" name="🐯호랑이" imageUrl={null} />);
    expect(container.querySelector(".isg-avatar__initial")?.textContent).toBe("🐯");
  });

  it("나머지 속성을 루트에 넘긴다", () => {
    const { container } = render(
      <BrawlerAvatar name="콜트" rarity="rare" imageUrl={COLT} decorative aria-hidden="true" className="extra" />,
    );
    const root = container.querySelector(".isg-avatar");
    expect(root).toHaveAttribute("aria-hidden", "true");
    expect(root).toHaveClass("extra");
  });
});

describe("BrawlerAvatar — 핀", () => {
  it("isg-avatar--pin 에 data-rarity 없이 그림만 둔다", () => {
    render(<BrawlerAvatar type="pin" name="불" imageUrl={COLT} size={24} />);
    const img = screen.getByRole("img", { name: "불" });
    const root = img.parentElement!;
    expect(root).toHaveClass("isg-avatar", "isg-avatar--24", "isg-avatar--pin");
    expect(root).not.toHaveAttribute("data-rarity");
    expect(root.children).toHaveLength(1);
  });

  it("그림이 없거나 깨지면 첫 글자와 루트 이름표", () => {
    const { container } = render(<BrawlerAvatar type="pin" name="엘 프리모" imageUrl={COLT} />);
    fireEvent.error(container.querySelector("img")!);
    const root = screen.getByRole("img", { name: "엘 프리모" });
    expect(root).toHaveClass("isg-avatar--pin");
    expect(root.querySelector(".isg-avatar__initial")).toHaveAttribute("aria-hidden", "true");
    expect(root.querySelector(".isg-avatar__initial")?.textContent).toBe("엘");
  });
});

describe("BrawlerAvatar — 플레이어 · 클럽", () => {
  it("플레이어 아이콘은 isg-avatar--neutral 이고 data-rarity 가 없다", () => {
    render(<BrawlerAvatar type="player" name="HelloWorld" imageUrl={null} />);
    const root = screen.getByRole("img", { name: "HelloWorld" });
    expect(root).toHaveClass("isg-avatar", "isg-avatar--neutral");
    expect(root).not.toHaveAttribute("data-rarity");
    expect(root.querySelector(".isg-avatar__initial")?.textContent).toBe("H");
  });

  it("클럽 배지가 없으면 고정 클럽 그림이다", () => {
    render(<BrawlerAvatar type="club" name="별빛클럽" imageUrl={null} />);
    const img = screen.getByRole("img", { name: "별빛클럽" });
    expect(img).toHaveAttribute("src", CLUB_FALLBACK_SRC);
    expect(img.parentElement).toHaveClass("isg-avatar--neutral");
    expect(img.parentElement?.querySelector(".isg-avatar__initial")).toBeNull();
  });

  it("클럽 배지가 깨지면 고정 클럽 그림으로 바꾸고, 그것도 깨지면 그림을 뺀다", () => {
    const { container } = render(
      <BrawlerAvatar type="club" name="별빛클럽" imageUrl="https://cdn.test/club/badge.png" />,
    );
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toHaveAttribute("src", CLUB_FALLBACK_SRC);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("img", { name: "별빛클럽" })).toHaveClass("isg-avatar--neutral");
  });
});

describe("AvatarGroup", () => {
  it("셋을 isg-avatar-group 으로 묶는다", () => {
    const { container } = render(
      <AvatarGroup>
        <BrawlerAvatar type="pin" name="불" imageUrl={COLT} size={24} />
        <BrawlerAvatar type="pin" name="대릴" imageUrl={COLT} size={24} />
      </AvatarGroup>,
    );
    const group = container.querySelector("span.isg-avatar-group");
    expect(group?.querySelectorAll(":scope > .isg-avatar")).toHaveLength(2);
  });
});
