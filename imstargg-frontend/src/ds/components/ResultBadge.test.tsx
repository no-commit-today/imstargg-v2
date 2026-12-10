import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ResultBadge, resultRowProps } from "./ResultBadge";

describe("ResultBadge", () => {
  it.each([
    ["victory", "승리"],
    ["defeat", "패배"],
    ["draw", "무승부"],
  ] as const)("%s 는 isg-result--%s 에 '%s'", (result, text) => {
    render(<ResultBadge result={result} />);
    const badge = screen.getByText(text);
    expect(badge.tagName.toLowerCase()).toBe("span");
    expect(badge).toHaveClass("isg-result", `isg-result--${result}`);
  });

  it("순위형은 isg-result--rank 에 '#순위'이고 승패 수식어를 달지 않는다", () => {
    render(<ResultBadge result="rank" rank={2} />);
    const badge = screen.getByText("#2");
    expect(badge).toHaveClass("isg-result", "isg-result--rank");
    expect(badge).not.toHaveClass("isg-result--victory");
    expect(badge).not.toHaveClass("isg-result--defeat");
  });
});

describe("resultRowProps", () => {
  it("전투 한 줄에 isg-result-row 와 data-result 를 준다", () => {
    expect(resultRowProps("defeat")).toEqual({ className: "isg-result-row", "data-result": "defeat" });
    expect(resultRowProps("rank", "grid gap-8")).toEqual({
      className: "isg-result-row grid gap-8",
      "data-result": "rank",
    });
  });

  it("행 요소에 펼쳐 쓴다", () => {
    const { container } = render(
      <ol>
        <li {...resultRowProps("victory")}>
          <ResultBadge result="victory" />
        </li>
      </ol>,
    );
    const row = container.querySelector("li");
    expect(row).toHaveClass("isg-result-row");
    expect(row).toHaveAttribute("data-result", "victory");
  });
});
