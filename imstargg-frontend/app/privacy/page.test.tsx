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
  "모바일 앱",
  "정보의 보관 및 제3자 제공",
  "이용자의 권리",
  "아동의 개인정보",
  "개인정보처리방침의 변경",
  "문의",
];

describe("개인정보처리방침 (이용약관 보드 틀)", () => {
  it("h1 · 최종 업데이트 줄 · 지금 문구의 열한 절과 목차", () => {
    renderWithRouter(<PrivacyPage />);
    const main = screen.getByRole("main");
    expect(within(main).getByRole("heading", { level: 1, name: "개인정보처리방침" })).toBeInTheDocument();
    expect(within(main).getByText("최종 업데이트: 2026년 12월 30일")).toBeInTheDocument();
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

  /** 절의 글. 제목은 뺀다. */
  const textOf = (title: string) => screen.getByRole("heading", { level: 2, name: title }).parentElement!.textContent!;

  it("최근 검색의 태그가 다시 전송되는 것과, 의견 보내기로 받는 것과 보관 · 삭제를 적는다", () => {
    renderWithRouter(<PrivacyPage />);
    const collected = textOf("수집하는 정보와 목적");
    expect(collected).toContain("사이트와 앱은 회원 가입을 요구하지 않으며");
    expect(collected).toContain("최근 검색을 열 때 목록의 정보를 새로 고치기 위해 해당 태그가 다시 전송됩니다.");
    expect(collected).not.toContain("전송되지 않습니다");
    expect(collected).toContain("의견 보내기 — 이용자가 고른 만족도와 직접 적은 의견");
    expect(collected).toContain("앱에서 보낸 의견에는 앱 버전과 운영체제 버전이 함께 저장됩니다.");
    expect(collected).toContain("이메일로 요청하면 삭제합니다.");
  });

  it("모바일 앱에도 적용되고, 기기에 저장하는 것과 서버로 보내는 것을 적는다", () => {
    renderWithRouter(<PrivacyPage />);
    expect(textOf("개요")).toContain("ImStarGG 모바일 앱(이하 “앱”)에도 적용되며");
    const app = textOf("모바일 앱");
    expect(app).toContain("쿠키, Google AdSense, Google Analytics를 사용하지 않습니다");
    expect(app).toContain("기기에 저장되는 정보 — 최근 검색(최대 10개의");
    expect(app).toContain("서버로 전송되는 정보 — 통계를 보여 주기 위해 입력한 검색어와");
    expect(textOf("이용자의 권리")).toContain("사이트에서는 브라우저 설정을 통해 쿠키 수집을 거부할 권리");
  });
});
