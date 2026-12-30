import { afterEach, describe, expect, it } from "vitest";
import { act, screen, within } from "@testing-library/react";
import { renderWithRouter } from "../../tests/setup/nextRouter";
import TermsPage from "./page";

const SECTIONS = [
  "서비스 소개",
  "서비스의 제공 및 변경",
  "데이터의 정확성과 면책",
  "저작권 및 팬 콘텐츠 정책",
  "금지 행위",
  "약관의 변경",
  "문의",
];

describe("이용약관", () => {
  afterEach(() => {
    Reflect.deleteProperty(document.documentElement, "scrollHeight");
  });

  it("h1 · 최종 업데이트 줄 · 일곱 절, 목차는 절마다 링크", () => {
    renderWithRouter(<TermsPage />);
    const main = screen.getByRole("main");
    expect(within(main).getByRole("heading", { level: 1, name: "이용약관" })).toBeInTheDocument();
    expect(within(main).getByText("최종 업데이트: 2026년 12월 30일")).toBeInTheDocument();
    expect(within(main).getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(SECTIONS);
    for (const name of SECTIONS) expect(within(main).getByRole("region", { name })).toBeInTheDocument();
    expect(within(main).getByRole("region", { name: "금지 행위" }).querySelectorAll("li")).toHaveLength(4);

    const toc = within(main).getByRole("navigation", { name: "목차" });
    const links = within(toc).getAllByRole("link");
    expect(links.map((a) => a.textContent)).toEqual(SECTIONS);
    links.forEach((a, i) => expect(a).toHaveAttribute("href", `#terms-${i + 1}`));
  });

  it("웹사이트와 모바일 앱을 함께 다룬다", () => {
    renderWithRouter(<TermsPage />);
    expect(screen.getByRole("region", { name: "서비스 소개" })).toHaveTextContent("ImStarGG(웹사이트와 모바일 앱을 함께 이르며, 이하 “사이트”)가 제공하는");
    expect(screen.getByRole("region", { name: "저작권 및 팬 콘텐츠 정책" })).toHaveTextContent("비공식 팬 사이트 및 앱이며");
  });

  it("목차의 지금 칸(aria-current=location)은 읽고 있는 절을 따른다", () => {
    renderWithRouter(<TermsPage />);
    const toc = screen.getByRole("navigation", { name: "목차" });
    expect(within(toc).getByRole("link", { name: "서비스 소개" })).toHaveAttribute("aria-current", "location");

    // jsdom 에는 배치가 없어 쪽 길이와 제목의 화면 위치만 정해 준다: 셋째 절까지 위로 지나갔다(쪽 끝은 아니다).
    Object.defineProperty(document.documentElement, "scrollHeight", { configurable: true, value: 5000 });
    const tops = [-900, -400, 40, 600, 1200, 1800, 2400];
    tops.forEach((top, i) => {
      const h = document.getElementById(`terms-${i + 1}`)!;
      h.getBoundingClientRect = () => ({ top }) as DOMRect;
    });
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(within(toc).getByRole("link", { name: "데이터의 정확성과 면책" })).toHaveAttribute("aria-current", "location");
    expect(within(toc).getByRole("link", { name: "서비스 소개" })).not.toHaveAttribute("aria-current");
  });
});
