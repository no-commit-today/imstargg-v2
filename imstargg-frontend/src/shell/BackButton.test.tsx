import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithPendingNavigation } from "../../tests/setup/pendingNavigation";
import { renderWithRouter } from "../../tests/setup/nextRouter";
import { BackButton } from "./BackButton";

afterEach(() => vi.restoreAllMocks());

const back = () => screen.getByRole("button", { name: "뒤로" });

describe("BackButton", () => {
  it("앞 화면이 있으면 router.back, 없으면 홈으로 push 한다", async () => {
    const user = userEvent.setup();
    vi.spyOn(window.history, "length", "get").mockReturnValue(2);
    const first = renderWithRouter(<BackButton />);
    await user.click(back());
    expect(first.router.back).toHaveBeenCalledTimes(1);
    first.unmount();

    vi.spyOn(window.history, "length", "get").mockReturnValue(1);
    const second = renderWithRouter(<BackButton />);
    await user.click(back());
    expect(second.router.push).toHaveBeenCalledWith("/");
  });

  it("평소에는 아이콘 칸 안에 원래 화살표뿐이다(진행 아이콘 없음)", () => {
    renderWithRouter(<BackButton />);
    const swap = back().querySelector(".isg-iconswap")!;
    expect(swap.querySelectorAll("svg")).toHaveLength(1);
    expect(swap.querySelector("svg")).toHaveClass("lucide-chevron-left", "isg-icon");
    expect(back()).not.toHaveAttribute("aria-busy");
  });

  it("이동은 전환 안에서 하고, 대기 동안 원래 화살표 위에 진행 아이콘이 겹친다(화살표가 도는 것이 아니다)", async () => {
    vi.spyOn(window.history, "length", "get").mockReturnValue(1);
    const { press, finish } = renderWithPendingNavigation(<BackButton />);
    await press(back());

    const swap = back().querySelector(".isg-iconswap")!;
    const icons = [...swap.querySelectorAll("svg")];
    expect(icons.map((i) => i.getAttribute("class"))).toEqual([
      expect.stringContaining("lucide-chevron-left"),
      expect.stringContaining("isg-icon--pending"),
    ]);
    expect(icons[0]).not.toHaveClass("isg-icon--pending");
    expect(icons[1]).toHaveClass("lucide-loader-circle", "isg-icon");
    expect(icons.every((i) => i.getAttribute("aria-hidden") === "true")).toBe(true);
    expect(back()).toHaveAccessibleName("뒤로");

    await finish();
    expect(back().querySelector(".isg-icon--pending")).toBeNull();
    expect(back().querySelectorAll("svg")).toHaveLength(1);
  });
});
