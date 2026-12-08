import { beforeEach, describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "../../tests/setup/msw";
import { renderWithRouter } from "../../tests/setup/nextRouter";
import Page, { generateMetadata } from "./page";

// 합성 값만 쓴다.
const COLT = { id: 16000001, name: { ko: "콜트" }, rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: null, pinImageUrl: null };
const seen: string[] = [];

beforeEach(() => {
  seen.length = 0;
  const log = (request: Request) => seen.push(new URL(request.url).pathname);
  server.use(
    http.get("*/v1/player/search", ({ request }) => {
      log(request);
      return HttpResponse.json({ content: [], hasNext: false });
    }),
    http.get("*/v1/club/search", ({ request }) => {
      log(request);
      return HttpResponse.json({ content: [], hasNext: false });
    }),
    http.get("*/v1/brawler/search", ({ request }) => {
      log(request);
      const name = new URL(request.url).searchParams.get("name") ?? "";
      return HttpResponse.json({ content: "콜트".includes(name) ? [COLT] : [] });
    }),
    http.get("*/v1/event/search", ({ request }) => {
      log(request);
      return HttpResponse.json({ content: [] });
    }),
    http.get("*/v1/statistics/patches", () => HttpResponse.json({ content: [] })),
  );
});

const params = (q?: string | string[]) => ({ searchParams: Promise.resolve(q === undefined ? {} : { q }) });

describe("/search 메타데이터", () => {
  it("색인하지 않는다, 제목은 검색어", async () => {
    const meta = await generateMetadata(params("콜트"));
    expect(meta.robots).toMatchObject({ index: false });
    expect(meta.title).toBe("'콜트' 검색 결과 | ImStarGG");
    expect(meta.alternates?.canonical).toMatch(/\/search$/);
    expect((await generateMetadata(params())).title).toBe("통합 검색 | ImStarGG");
  });

  it("긴 검색어는 제목에서 30자로 자르고 말줄임(…)을 붙인다, h1 은 그대로", async () => {
    const long = "x".repeat(80);
    expect((await generateMetadata(params(long))).title).toBe(`'${"x".repeat(30)}…' 검색 결과 | ImStarGG`);
    expect((await generateMetadata(params("가".repeat(30)))).title).toBe(`'${"가".repeat(30)}' 검색 결과 | ImStarGG`);
    // 글자(코드 포인트) 단위로 센다: 이모지를 반으로 가르지 않는다.
    expect((await generateMetadata(params("😀".repeat(31)))).title).toBe(`'${"😀".repeat(30)}…' 검색 결과 | ImStarGG`);
  });
});

describe("/search", () => {
  it("q 가 있으면 검색 상단 바(칸에 q) · h1 '‘q’ 검색 결과'(1024 미만 isg-sr) · 태그 찾는 법 · 결과 묶음, 목록 자리(SearchPageSlot)가 본문 맨 앞", async () => {
    window.history.replaceState(null, "", "/search?q=%EC%BD%9C%ED%8A%B8");
    renderWithRouter(await Page(params("콜트")), { pathname: "/search", search: "?q=콜트" });
    const main = screen.getByRole("main");
    expect(within(main).getByRole("heading", { level: 1, name: "'콜트' 검색 결과" })).toHaveClass("isg-sr", "lg:not-sr-only");
    expect(within(main).getByRole("button", { name: "태그 찾는 법" })).toHaveAttribute("aria-haspopup", "dialog");
    expect(within(main).getByRole("heading", { level: 2, name: "브롤러" })).toBeInTheDocument();
    expect(within(main).getByRole("link", { name: "콜트" })).toHaveAttribute("href", "/brawlers/16000001");
    // 1024 미만 칸의 목록 자리는 본문 첫 자리(헤더 밖, 비면 숨는다).
    expect(main.firstElementChild).toHaveClass("lg:hidden", "empty:hidden");
    const fields = screen.getAllByRole("searchbox", { name: "통합 검색" });
    expect(fields.map((f) => (f as HTMLInputElement).value)).toEqual(["콜트", "콜트"]);
    expect(fields.map((f) => f.getAttribute("placeholder"))).toContain("#태그 또는 이름");
    expect(screen.getByRole("button", { name: "뒤로" })).toBeInTheDocument();
    // 켜진 메뉴가 없다.
    expect(screen.getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "page")).toEqual([]);
  });

  it("q 가 없으면 부르지 않고 h1 '통합 검색', 결과 없음 · 1024 미만은 태그 찾는 법 줄도 숨긴다(입력 전 최근 검색 화면)", async () => {
    window.history.replaceState(null, "", "/search");
    renderWithRouter(await Page(params()), { pathname: "/search" });
    const main = screen.getByRole("main");
    expect(within(main).getByRole("heading", { level: 1, name: "통합 검색" })).toBeInTheDocument();
    expect(within(main).getByRole("button", { name: "태그 찾는 법" }).closest("div")).toHaveClass("max-lg:hidden");
    expect(within(main).queryByRole("heading", { level: 2, name: "플레이어" })).toBeNull();
    expect(seen).toEqual([]);
  });

  it("0건이면 '‘…’ 검색 결과가 없어요'", async () => {
    window.history.replaceState(null, "", "/search?q=xyz");
    renderWithRouter(await Page(params([" xyz ", "other"])), { pathname: "/search", search: "?q=xyz" });
    expect(screen.getByText("‘xyz’ 검색 결과가 없어요")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "'xyz' 검색 결과" })).toBeInTheDocument();
  });
});
