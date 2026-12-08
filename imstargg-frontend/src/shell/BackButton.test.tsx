import { afterEach, describe, expect, it, vi } from "vitest";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithPendingNavigation } from "../../tests/setup/pendingNavigation";
import { RouterProvider, renderWithRouter } from "../../tests/setup/nextRouter";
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

  it("뒤로(router.back)는 주소가 바뀌기 전에 다시 눌러도 한 번만 부른다, 주소가 바뀌면 다시 받는다", async () => {
    const user = userEvent.setup();
    vi.spyOn(window.history, "length", "get").mockReturnValue(3);
    const { router, rerender } = renderWithRouter(<BackButton />, { pathname: "/a" });
    await user.click(back());
    await user.click(back());
    expect(router.back).toHaveBeenCalledTimes(1);

    rerender(
      <RouterProvider router={router} pathname="/b">
        <BackButton />
      </RouterProvider>,
    );
    await user.click(back());
    expect(router.back).toHaveBeenCalledTimes(2);
  });

  it("홈으로 가는 대기 중에는 aria-busy · aria-disabled 이고 다시 눌러도 push 를 겹쳐 부르지 않는다", async () => {
    vi.spyOn(window.history, "length", "get").mockReturnValue(1);
    const { router, press, finish } = renderWithPendingNavigation(<BackButton />);
    expect(back()).not.toHaveAttribute("aria-busy");
    await press(back());
    expect(back()).toHaveAttribute("aria-busy", "true");
    expect(back()).toHaveAttribute("aria-disabled", "true");
    await press(back());
    expect(router.push).toHaveBeenCalledTimes(1);
    await finish();
    expect(back()).not.toHaveAttribute("aria-busy");
    expect(back()).not.toHaveAttribute("aria-disabled");
  });

  it("같은 경로로 돌아온 뒤로(주소의 쿼리만 바뀜)도 popstate 가 오면 다시 누를 수 있다", async () => {
    const user = userEvent.setup();
    vi.spyOn(window.history, "length", "get").mockReturnValue(3);
    const { router } = renderWithRouter(<BackButton />, { pathname: "/search" });
    await user.click(back());
    await user.click(back());
    expect(router.back).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await user.click(back());
    expect(router.back).toHaveBeenCalledTimes(2);
  });

  it("뒤로 간 쪽에서 앞으로 와 bfcache 로 되살아나면(pageshow) 다시 누를 수 있다", async () => {
    const user = userEvent.setup();
    vi.spyOn(window.history, "length", "get").mockReturnValue(3);
    const { router } = renderWithRouter(<BackButton />, { pathname: "/brawlers/1" });
    await user.click(back());
    await user.click(back());
    expect(router.back).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(new Event("pageshow"));
    });
    await user.click(back());
    expect(router.back).toHaveBeenCalledTimes(2);
  });
});
