import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { siteConfig } from "@/lib/site";
import { renderWithRouter } from "../../tests/setup/nextRouter";
import PrivacyPage from "./page";

const SECTIONS = [
  "개요",
  "수집하는 정보와 목적",
  "쿠키 및 유사 기술",
  "제3자 광고 및 Google AdSense",
  "웹 분석 도구 (Google Analytics)",
  "정보의 보관 및 제3자 제공",
  "이용자의 권리",
  "아동의 개인정보",
  "개인정보처리방침의 변경",
  "문의",
];

describe("개인정보처리방침 (이용약관 보드 틀)", () => {
  it("h1 · 최종 업데이트 줄 · 지금 문구의 열 절과 목차", () => {
    renderWithRouter(<PrivacyPage />);
    const main = screen.getByRole("main");
    expect(within(main).getByRole("heading", { level: 1, name: "개인정보처리방침" })).toBeInTheDocument();
    expect(within(main).getByText("최종 업데이트: 2026년 6월 17일")).toBeInTheDocument();
    expect(within(main).getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(SECTIONS);

    const toc = within(main).getByRole("navigation", { name: "목차" });
    const links = within(toc).getAllByRole("link");
    expect(links.map((a) => a.textContent)).toEqual(SECTIONS);
    links.forEach((a, i) => expect(a).toHaveAttribute("href", `#privacy-${i + 1}`));
    expect(links[0]).toHaveAttribute("aria-current", "location");

    expect(within(main).getByRole("link", { name: "Google 광고 설정" })).toHaveAttribute(
      "href",
      "https://www.google.com/settings/ads",
    );
    expect(within(main).getByRole("link", { name: siteConfig.email })).toHaveAttribute("href", `mailto:${siteConfig.email}`);
  });
});
