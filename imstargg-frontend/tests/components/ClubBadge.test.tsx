import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { ClubBadge } from "@/components/primitives/ClubBadge";

// 배지는 장식 그림(alt="")이라 img 역할로 찾히지 않는다. 요소로 직접 찾는다.
describe("ClubBadge", () => {
  it("imageUrl 이 있으면 그 배지를 그린다", () => {
    const { container } = render(
      <ClubBadge imageUrl="https://cdn.test/club/badge/8000001.png" size={28} />,
    );
    const img = container.querySelector("img");
    expect(img).toHaveAttribute("src", "https://cdn.test/club/badge/8000001.png");
    expect(img).toHaveAttribute("width", "28");
    expect(img).toHaveAttribute("height", "28");
    expect(img).toHaveAttribute("alt", "");
  });

  it("imageUrl 이 null 이면 고정 그림을 그린다", () => {
    const { container } = render(<ClubBadge imageUrl={null} size={28} />);
    expect(container.querySelector("img")).toHaveAttribute(
      "src",
      "/assets/icon_club_league_masters.webp",
    );
  });
});
