import { beforeAll, describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FeedbackProvider } from "@/features/feedback/FeedbackProvider";
import { siteConfig } from "@/lib/site";
import { renderWithRouter } from "../../tests/setup/nextRouter";
import AboutPage from "./page";

// 피드백 대화상자의 Radix RadioGroup 이 jsdom 에 없는 ResizeObserver 를 요구한다
beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});

function renderAbout() {
  return renderWithRouter(
    <FeedbackProvider>
      <AboutPage />
    </FeedbackProvider>,
  );
}

describe("소개", () => {
  it("보드 차례: h1 소개 → 머리글 → 면책 안내 → 문의(제공 기능 절 없음)", () => {
    renderAbout();
    const main = screen.getByRole("main");
    expect(within(main).getByRole("heading", { level: 1, name: "소개" })).toBeInTheDocument();
    expect(within(main).getByText("다음 판, 조금 더 이기고 싶다면")).toBeInTheDocument();
    expect(within(main).getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["면책 안내", "문의"]);
    expect(within(main).queryByText("제공 기능")).toBeNull();
    expect(within(main).getByRole("region", { name: "면책 안내" })).toBeInTheDocument();
    expect(within(main).getByRole("link", { name: "팬 콘텐츠 정책" })).toHaveAttribute(
      "href",
      "https://www.supercell.com/fan-content-policy",
    );
    expect(within(main).getByRole("link", { name: siteConfig.email })).toHaveAttribute("href", `mailto:${siteConfig.email}`);
  });

  it("[의견 보내기] 는 피드백 대화상자를 연다", async () => {
    const user = userEvent.setup();
    renderAbout();
    const contact = screen.getByRole("region", { name: "문의" });
    const open = within(contact).getByRole("button", { name: "의견 보내기" });
    expect(open).toHaveClass("isg-btn", "isg-btn--secondary");
    await user.click(open);
    expect(await screen.findByRole("dialog", { name: "의견 보내기" })).toBeInTheDocument();
  });
});
