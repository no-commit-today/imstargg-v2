import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import PrestigeBadge from "@/components/primitives/PrestigeBadge";

describe("PrestigeBadge", () => {
  const imageUrl = "https://cdn.imstargg.com/badges/shelly.png";

  it("등록된 배지를 그대로 표시하고 이미지 로드 실패 시 실제 레벨로 돌아간다", () => {
    render(<PrestigeBadge prestigeLevel={7} trophies={120} imageUrl={imageUrl} size={44} />);
    const badge = screen.getByRole("img", { name: "프레스티지 7" });
    expect(badge).toHaveAttribute("src", imageUrl);
    expect(badge).toHaveAttribute("width", "44");
    expect(badge).toHaveAttribute("height", "44");
    expect(screen.queryByText("7")).toBeNull();

    fireEvent.error(badge);
    expect(screen.getByRole("img", { name: "프레스티지 7" })).toHaveAttribute("src", "/assets/icon_trophy_brawler_prestige_3.webp");
    expect(screen.getByText("7")).toBeInTheDocument();
  });

  it("P10을 넘으면 등록 URL이 있어도 실제 레벨을 표시한다", () => {
    render(<PrestigeBadge prestigeLevel={12} trophies={100} imageUrl={imageUrl} />);
    expect(screen.getByRole("img")).toHaveAttribute("src", "/assets/icon_trophy_brawler_prestige_3.webp");
    expect(screen.getByText("12")).toBeInTheDocument();
  });

  it("프레스티지 전에는 트로피 단계에 해당하는 등록 이미지를 표시한다", () => {
    render(<PrestigeBadge prestigeLevel={0} trophies={510} imageUrl={imageUrl} />);
    expect(screen.getByRole("img", { name: "실버 트로피 배지" })).toHaveAttribute("src", imageUrl);
  });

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
