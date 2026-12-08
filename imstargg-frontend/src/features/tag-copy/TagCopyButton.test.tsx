import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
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

  it("복사에 실패하면 아이콘은 그대로이고 '태그를 복사하지 못했어요' 를 알린다", async () => {
    const user = userEvent.setup();
    render(<TagCopyButton tag={TAG} />);
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(new Error("denied"));
    await user.click(button());
    expect(await screen.findByText("태그를 복사하지 못했어요")).toHaveAttribute("aria-live", "polite");
    expect(icon()).toContain("lucide-copy");
  });
});
