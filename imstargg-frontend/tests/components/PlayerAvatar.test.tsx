import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { PlayerAvatar } from "@/components/primitives/PlayerAvatar";

describe("PlayerAvatar", () => {
  it("이름의 첫 글자를 이니셜로 노출한다", () => {
    render(<PlayerAvatar name="惡鬼滅殺" />);
    expect(screen.getByText("惡")).toBeInTheDocument();
  });

  it("imageUrl 이 있으면 이름을 alt 로 가진 아이콘 이미지를 그리고 이니셜을 그리지 않는다", () => {
    render(
      <PlayerAvatar name="alpha1" imageUrl="https://cdn.test/player/icon/28000001.png" size={32} />,
    );
    const img = screen.getByAltText("alpha1");
    expect(img.tagName).toBe("IMG");
    expect(img).toHaveAttribute("src", "https://cdn.test/player/icon/28000001.png");
    expect(img).toHaveAttribute("width", "32");
    expect(img).toHaveAttribute("height", "32");
    expect(screen.queryByText("a")).not.toBeInTheDocument();
  });

  it("className 은 이미지가 아니라 감싸는 상자에 붙는다", () => {
    // 전역 CSS 의 `img { display: block }` 이 이미지에 붙인 hidden·sm:hidden 을 이긴다.
    // 화면 크기에 따라 숨기는 클래스는 상자에 붙어야 한다(프로필 머리가 크기별로 아바타 둘을 번갈아 보인다).
    render(
      <PlayerAvatar
        name="alpha1"
        imageUrl="https://cdn.test/player/icon/28000001.png"
        size={64}
        className="hidden sm:flex"
      />,
    );
    const img = screen.getByAltText("alpha1");
    const box = img.parentElement as HTMLElement;
    expect(img).not.toHaveClass("hidden");
    expect(box).toHaveClass("hidden", "sm:flex");
    expect(box).toHaveStyle({ width: "64px", height: "64px" });
  });

  it("imageUrl 이 null 이면 이미지 없이 이니셜을 그린다", () => {
    render(<PlayerAvatar name="alpha1" imageUrl={null} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText("a")).toBeInTheDocument();
  });
});
