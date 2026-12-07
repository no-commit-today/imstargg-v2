import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { TierBadge } from "./TierBadge";

describe("TierBadge", () => {
  it.each(["S", "A", "B", "C", "D"] as const)("%s 는 role=img · '티어 %s' · 글자 하나", (tier) => {
    render(<TierBadge tier={tier} />);
    const badge = screen.getByRole("img", { name: `티어 ${tier}` });
    expect(badge.tagName.toLowerCase()).toBe("span");
    expect(badge).toHaveClass("isg-tier", `isg-tier--${tier.toLowerCase()}`);
    expect(badge.textContent).toBe(tier);
    expect(badge).not.toHaveClass("isg-tier--sm");
    expect(badge).not.toHaveClass("isg-tier--lg");
  });

  it("좁은 곳은 isg-tier--sm, 상세 머리는 isg-tier--lg", () => {
    render(
      <>
        <TierBadge tier="S" size="sm" />
        <TierBadge tier="A" size="lg" />
      </>,
    );
    expect(screen.getByRole("img", { name: "티어 S" })).toHaveClass("isg-tier--sm");
    expect(screen.getByRole("img", { name: "티어 A" })).toHaveClass("isg-tier--lg");
  });

  it("tier 가 null 이면 아무것도 그리지 않는다", () => {
    const { container } = render(
      <>
        <TierBadge tier={null} />
        <TierBadge tier={undefined} />
      </>,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
