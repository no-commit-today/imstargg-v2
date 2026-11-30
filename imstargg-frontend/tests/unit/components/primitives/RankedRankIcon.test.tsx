import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import RankedRankIcon from "@/components/primitives/RankedRankIcon";

describe("RankedRankIcon", () => {
  it.each([
    ["BRONZE_1", "브론즈 I", "bronze_1.png"],
    ["BRONZE_2", "브론즈 II", "bronze_2.png"],
    ["GOLD_3", "골드 III", "gold_3.png"],
    ["PRO", "프로", "pro.png"],
  ] as const)("%s에 해당하는 단계 배지를 표시한다", (rank, label, file) => {
    render(<RankedRankIcon rank={rank} />);
    expect(screen.getByRole("img", { name: label })).toHaveAttribute("src", `/assets/ranked/${file}`);
    expect(screen.queryByText(/^\d+$/)).not.toBeInTheDocument();
  });
});
