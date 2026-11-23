import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import PrestigeBadge from "@/components/primitives/PrestigeBadge";

describe("PrestigeBadge", () => {
  it.each([
    [0, 0, "/assets/icon_trophy_brawler_wood.webp"],
    [0, 249, "/assets/icon_trophy_brawler_wood.webp"],
    [0, 250, "/assets/icon_trophy_brawler_bronze.webp"],
    [0, 500, "/assets/icon_trophy_brawler_silver.webp"],
    [0, 750, "/assets/icon_trophy_brawler_gold.webp"],
    [0, 1200, "/assets/icon_trophy_brawler_gold.webp"],
  ] as const)("prestigeLevel=%d, trophies=%d 에서 트로피 단계 아이콘을 숫자 없이 렌더한다", (prestigeLevel, trophies, src) => {
    render(<PrestigeBadge prestigeLevel={prestigeLevel} trophies={trophies} />);
    expect(screen.getByRole("img", { hidden: true })).toHaveAttribute("src", src);
    expect(screen.queryByText(/^\d+$/)).toBeNull();
  });

  it.each([
    [1, "/assets/icon_trophy_brawler_prestige_1.webp", "1"],
    [2, "/assets/icon_trophy_brawler_prestige_2.webp", "2"],
    [3, "/assets/icon_trophy_brawler_prestige_3.webp", "3"],
    [4, "/assets/icon_trophy_brawler_prestige_3.webp", "4"],
    [12, "/assets/icon_trophy_brawler_prestige_3.webp", "12"],
  ] as const)("prestigeLevel=%d 에서 단계 아이콘과 레벨 숫자를 렌더한다", (prestigeLevel, src, overlay) => {
    render(<PrestigeBadge prestigeLevel={prestigeLevel} trophies={0} />);
    expect(screen.getByRole("img", { hidden: true })).toHaveAttribute("src", src);
    expect(screen.getByText(overlay)).toBeInTheDocument();
  });
});
