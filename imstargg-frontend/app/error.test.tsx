import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithRouter } from "../tests/setup/nextRouter";
import { renderWithPendingNavigation } from "../tests/setup/pendingNavigation";
import ErrorPage from "./error";

describe("오류", () => {
  it("'문제가 발생했어요' · 주 버튼 [다시 시도] · 보조 [홈으로], 둘째 문장은 없다", async () => {
    const reset = vi.fn();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    renderWithRouter(<ErrorPage error={new Error("boom")} reset={reset} />);

    const main = screen.getByRole("main");
    expect(main.querySelector(".isg-state.isg-state--page")).toHaveAttribute("data-type", "error");
    expect(within(main).getByRole("heading", { level: 1, name: "문제가 발생했어요" })).toBeInTheDocument();
    expect(screen.queryByText(/잠시 후 다시 시도해 주세요/)).toBeNull();
    expect(within(main).getByRole("link", { name: "홈으로" })).toHaveAttribute("href", "/");
    expect(within(main).getByRole("link", { name: "홈으로" })).toHaveClass("isg-btn--secondary");

    const retry = within(main).getByRole("button", { name: "다시 시도" });
    expect(retry).toHaveClass("isg-btn--primary");
    await user.click(retry);
    expect(reset).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it("[다시 시도] 는 서버 값을 다시 받고(router.refresh) 경계를 지운다(reset): reset 만으로는 같은 RSC 결과를 다시 그린다", async () => {
    const reset = vi.fn();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const user = userEvent.setup();
    const { router } = renderWithRouter(<ErrorPage error={new Error("boom")} reset={reset} />);

    await user.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(reset).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it("[다시 시도] 는 다시 받는 동안(전환) 진행 중이고, 다시 눌러도 refresh 를 겹쳐 부르지 않는다", async () => {
    const reset = vi.fn();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { router, press, finish } = renderWithPendingNavigation(<ErrorPage error={new Error("boom")} reset={reset} />);
    router.refresh.mockImplementation(router.push.getMockImplementation()!);
    const retry = screen.getByRole("button", { name: "다시 시도" });
    expect(retry).not.toHaveAttribute("aria-busy");
    await press(retry);
    expect(retry).toHaveAttribute("aria-busy", "true");
    await press(retry);
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(reset).toHaveBeenCalledTimes(1);
    await finish();
    expect(retry).not.toHaveAttribute("aria-busy");
    spy.mockRestore();
  });
});
