import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { RARITIES, RarityLabel } from "./RarityLabel";

describe("RarityLabel", () => {
  it.each([
    ["starting", "기본"],
    ["rare", "희귀"],
    ["super-rare", "초희귀"],
    ["epic", "영웅"],
    ["mythic", "신화"],
    ["legendary", "전설"],
    ["ultra", "울트라 전설"],
  ] as const)("%s 는 색 칸(aria-hidden)과 이름 '%s'", (rarity, name) => {
    const { container } = render(<RarityLabel rarity={rarity} />);
    const label = container.querySelector(".isg-rarity");
    expect(label).toHaveAttribute("data-rarity", rarity);
    const swatch = label?.firstElementChild;
    expect(swatch).toHaveClass("isg-rarity__swatch");
    expect(swatch).toHaveAttribute("aria-hidden", "true");
    expect(label?.textContent).toBe(name);
    expect(screen.getByText(name)).toBe(label);
  });

  it("울트라는 색 칸 안에 2×2 isg-ultra 칸을 넣는다", () => {
    const { container } = render(<RarityLabel rarity="ultra" />);
    const ultra = container.querySelector(".isg-rarity__swatch > .isg-ultra");
    expect(ultra).not.toBeNull();
    expect(ultra?.getAttribute("style")).toMatch(/--cols:\s*2/);
    expect(ultra?.getAttribute("style")).toMatch(/--rows:\s*2/);
    const cells = Array.from(ultra?.querySelectorAll(":scope > i") ?? []);
    expect(cells.map((c) => c.getAttribute("style")?.replace(/\s/g, ""))).toEqual([
      "--c:0;--r:0;",
      "--c:1;--r:0;",
      "--c:0;--r:1;",
      "--c:1;--r:1;",
    ]);
  });

  it("울트라가 아니면 isg-ultra 를 넣지 않는다", () => {
    const { container } = render(<RarityLabel rarity="legendary" />);
    expect(container.querySelector(".isg-ultra")).toBeNull();
  });

  it("희귀도 키는 BrawlerAvatar 와 같은 일곱", () => {
    expect(RARITIES).toEqual(["starting", "rare", "super-rare", "epic", "mythic", "legendary", "ultra"]);
  });
});
