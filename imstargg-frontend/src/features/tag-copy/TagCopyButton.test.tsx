import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TagCopyButton } from "./TagCopyButton";

/*
 * 태그 복사(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 7절): 토스트 없이 아이콘이 Copy → Check 로 바뀌고 화면 밖 글자가 aria-live 로 알린다. 2초 뒤 되돌린다.
 * 클립보드는 브라우저 경계라 user-event 의 대체 클립보드를 쓰고, 실패는 그 writeText 를 거절시킨다.
 */
afterEach(() => {
  vi.useRealTimers();
});

const TAG = "#CQRRY22LV";
const button = () => screen.getByRole("button", { name: `태그 ${TAG} 복사` });
/** 가짜 시계에서는 user-event 가 멈추므로 누름 · 클립보드 약속만 act 로 흘린다. */
const press = () =>
  act(async () => {
    fireEvent.click(button());
  });
const icon = () => button().querySelector("svg")!.getAttribute("class") ?? "";

describe("TagCopyButton", () => {
  it("누르면 태그를 복사하고, 아이콘이 바뀌고, aria-live 로 알린 뒤 2초 뒤 되돌린다", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<TagCopyButton tag={TAG} />);
    expect(icon()).toContain("lucide-copy");

    await user.click(button());
    expect(await navigator.clipboard.readText()).toBe(TAG);
    const live = screen.getByText("태그를 복사했어요");
    expect(live).toHaveAttribute("aria-live", "polite");
    expect(icon()).toContain("lucide-check");

    act(() => vi.advanceTimersByTime(2000));
    expect(icon()).toContain("lucide-copy");
    expect(live).toBeEmptyDOMElement();
  });

  it("복사에 실패하면 아이콘이 2초간 CircleAlert(하락 색)로 바뀌고 '태그를 복사하지 못했어요' 를 알린다", async () => {
    vi.useFakeTimers(); // 실제 시간이 흐르면 부하에 따라 어긋난다: 가짜 시계만 쓴다
    userEvent.setup(); // 대체 클립보드를 단다
    render(<TagCopyButton tag={TAG} />);
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("denied"));
    await press();
    expect(screen.getByText("태그를 복사하지 못했어요")).toHaveAttribute("aria-live", "polite");
    expect(icon()).toContain("lucide-circle-alert");
    expect(icon()).toContain("text-down");

    act(() => vi.advanceTimersByTime(1000));
    expect(icon()).toContain("lucide-circle-alert");
    act(() => vi.advanceTimersByTime(1000));
    expect(icon()).toContain("lucide-copy");
    expect(icon()).not.toContain("text-down");
  });

  it("2초 안에 다시 복사에 성공하면 그때부터 2초를 다시 센다", async () => {
    vi.useFakeTimers(); // 실제 시간이 흐르면 부하에 따라 어긋난다: 가짜 시계만 쓴다
    userEvent.setup();
    render(<TagCopyButton tag={TAG} />);
    await press();
    expect(icon()).toContain("lucide-check");
    act(() => vi.advanceTimersByTime(1500));
    await press();
    act(() => vi.advanceTimersByTime(1000)); // 첫 복사로부터 2.5초, 두 번째로부터 1초
    expect(icon()).toContain("lucide-check");
    act(() => vi.advanceTimersByTime(1000));
    expect(icon()).toContain("lucide-copy");
  });

  it("늦게 끝난 앞 시도가 최신 표시를 덮지 않는다", async () => {
    const user = userEvent.setup();
    render(<TagCopyButton tag={TAG} />);
    let rejectFirst: (e: Error) => void = () => {};
    const write = vi.spyOn(navigator.clipboard, "writeText");
    write.mockImplementationOnce(() => new Promise<void>((_, reject) => (rejectFirst = reject)));
    write.mockResolvedValueOnce(undefined);
    await user.click(button()); // 첫 시도: 아직 끝나지 않음
    await user.click(button()); // 둘째 시도: 성공
    expect(icon()).toContain("lucide-check");
    await act(async () => {
      rejectFirst(new Error("late"));
    });
    expect(icon()).toContain("lucide-check");
    expect(screen.queryByText("태그를 복사하지 못했어요")).toBeNull();
    expect(screen.getByText("태그를 복사했어요")).toBeInTheDocument();
  });
});
