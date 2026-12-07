import { beforeAll, describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FeedbackProvider } from "@/features/feedback/FeedbackProvider";
import { renderWithRouter } from "../../tests/setup/nextRouter";
import { SiteFooter } from "./SiteFooter";

// 피드백 대화상자의 Radix RadioGroup 이 jsdom 에 없는 ResizeObserver 를 요구한다
beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

describe("SiteFooter", () => {
  it("하단 메뉴는 소개 · 이용약관 · 개인정보처리방침 링크와 의견 보내기다", () => {
    renderWithRouter(
      <FeedbackProvider>
        <SiteFooter />
      </FeedbackProvider>,
    );
    const nav = screen.getByRole("navigation", { name: "하단 메뉴" });
    expect(within(nav).getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["소개", "/about"],
      ["이용약관", "/terms"],
      ["개인정보처리방침", "/privacy"],
    ]);
    expect(within(nav).getByRole("button", { name: "의견 보내기" })).toHaveAttribute("aria-haspopup", "dialog");
  });

  it("의견 보내기를 누르면 피드백 대화상자가 열린다", async () => {
    const user = userEvent.setup();
    renderWithRouter(
      <FeedbackProvider>
        <SiteFooter />
      </FeedbackProvider>,
    );
    await user.click(screen.getByRole("button", { name: "의견 보내기" }));
    expect(await screen.findByRole("dialog", { name: "의견 보내기" })).toBeInTheDocument();
  });

  it("비공식 팬 사이트 고지와 Supercell 팬 콘텐츠 정책 링크가 있다", () => {
    renderWithRouter(
      <FeedbackProvider>
        <SiteFooter />
      </FeedbackProvider>,
    );
    const footer = screen.getByRole("contentinfo");
    expect(within(footer).getByText("ImStarGG는 Supercell과 무관한 비공식 팬 사이트입니다.")).toBeInTheDocument();
    // 데스크탑은 문장 안 링크, 1024 미만은 문장 밖 한 줄 링크(44px). CSS 로 하나만 보인다.
    const policy = within(footer).getAllByRole("link", { name: "Supercell's Fan Content Policy" });
    expect(policy).toHaveLength(2);
    for (const a of policy) expect(a).toHaveAttribute("href", "https://www.supercell.com/fan-content-policy");
  });
});
