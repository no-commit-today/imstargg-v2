import { beforeEach, describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "../../../shared/tests/setup/msw";
import { renderWithRouter } from "../../tests/setup/nextRouter";
import BrawlersPage, { metadata as brawlersMetadata } from "./brawlers/page";
import ClubsPage, { metadata as clubsMetadata } from "./clubs/page";
import PlayersPage, { metadata as playersMetadata } from "./page";

// 합성 값만 쓴다.
const player = { tag: "#2PQ9L8YV", name: "별빛여우", nameColor: null, iconId: 28000000, iconImageUrl: null, clubName: "하늘 모임" };
const brawler = (id: number, ko: string) => ({ id, name: { ko, en: ko }, rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: null, pinImageUrl: null });

beforeEach(() => {
  server.use(
    http.get("*/v1/ranking/players", () =>
      HttpResponse.json({ content: [{ country: "global", rank: 1, player, trophies: 80000, rankChange: 1 }] }),
    ),
    http.get("*/v1/ranking/clubs", () =>
      HttpResponse.json({
        content: [
          { country: "global", tag: "#Q0YL8P2GC", name: "하늘 모임", badgeId: 1, badgeImageUrl: null, trophies: 3200000, rank: 1, memberCount: 30, rankChange: null },
        ],
      }),
    ),
    http.get("*/v1/brawlers", () => HttpResponse.json({ content: [brawler(16000000, "쉘리"), brawler(16000001, "콜트")] })),
    http.get("*/v1/ranking/brawlers/:id", () =>
      HttpResponse.json({ content: [{ country: "global", brawlerId: 16000000, rank: 1, player: { ...player, name: "쉘리장인" }, trophies: 2400, rankChange: 0 }] }),
    ),
  );
});

const tabs = () => within(screen.getByRole("navigation", { name: "랭킹 종류" })).getAllByRole("link");

/** 헤더 랭킹 메뉴 켬 · h1 '트로피 랭킹' 과 탭마다의 설명 · 탭 셋(지금 탭 aria-current) · 옆 칸. 랭킹 갱신 시각은 그리지 않는다. */
function expectFrame(current: string, desc: string, sideTitles: string[]) {
  const main = screen.getByRole("main");
  expect(within(main).getByRole("heading", { level: 1, name: "트로피 랭킹" })).toBeInTheDocument();
  expect(within(main).getByText(desc)).toBeInTheDocument();
  const side = within(main).getByRole("complementary", { name: "다른 랭킹" });
  expect(within(side).getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(sideTitles);
  expect(tabs().map((a) => [a.textContent, a.getAttribute("href"), a.getAttribute("aria-current")])).toEqual(
    [
      ["플레이어", "/rankings"],
      ["클럽", "/rankings/clubs"],
      ["브롤러별", "/rankings/brawlers"],
    ].map(([name, href]) => [name, href, name === current ? "page" : null]),
  );
  expect(screen.getAllByRole("link", { name: "랭킹" }).some((a) => a.getAttribute("aria-current") === "page")).toBe(true);
  expect(screen.queryByText(/최근 업데이트/)).toBeNull();
}

describe("/rankings · /rankings/clubs · /rankings/brawlers", () => {
  it("canonical 은 국가 없는 주소", () => {
    expect(playersMetadata.alternates?.canonical).toMatch(/\/rankings$/);
    expect(clubsMetadata.alternates?.canonical).toMatch(/\/rankings\/clubs$/);
    expect(brawlersMetadata.alternates?.canonical).toMatch(/\/rankings\/brawlers$/);
    expect(playersMetadata.robots).toBeUndefined();
  });

  it("플레이어: 탭 · 국가 셀렉트 · 첫 순위 행", async () => {
    window.history.replaceState(null, "", "/rankings");
    renderWithRouter(await PlayersPage(), { pathname: "/rankings" });
    expectFrame("플레이어", "트로피가 가장 많은 플레이어 200명이에요", ["한국 TOP 5", "클럽 TOP 5"]);
    const table = screen.getByRole("table", { name: "글로벌 플레이어 트로피 랭킹" });
    expect(within(table).getByRole("link", { name: "별빛여우" })).toHaveAttribute("href", "/players/%232PQ9L8YV");
    expect(screen.getByRole("combobox", { name: /국가/ })).toHaveTextContent("글로벌");
  });

  it("클럽: 첫 순위 행", async () => {
    window.history.replaceState(null, "", "/rankings/clubs");
    renderWithRouter(await ClubsPage(), { pathname: "/rankings/clubs" });
    expectFrame("클럽", "트로피가 가장 많은 클럽 200곳이에요", ["한국 TOP 5", "플레이어 TOP 5"]);
    const table = screen.getByRole("table", { name: "글로벌 클럽 트로피 랭킹" });
    expect(within(table).getByRole("link", { name: "하늘 모임" })).toHaveAttribute("href", "/clubs/%23Q0YL8P2GC");
  });

  it("브롤러별: 목록의 첫 브롤러 랭킹", async () => {
    window.history.replaceState(null, "", "/rankings/brawlers");
    renderWithRouter(await BrawlersPage(), { pathname: "/rankings/brawlers" });
    expectFrame("브롤러별", "브롤러마다 트로피가 가장 높은 플레이어 200명이에요", ["한국 TOP 5", "클럽 TOP 5"]);
    const table = screen.getByRole("table", { name: "글로벌 쉘리 트로피 랭킹" });
    expect(within(table).getByRole("link", { name: "쉘리장인" })).toBeInTheDocument();
  });
});
