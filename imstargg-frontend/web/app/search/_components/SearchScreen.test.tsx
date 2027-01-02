import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import type { Brawler } from "@/domains/brawler/model";
import type { Club } from "@/domains/club/model";
import type { BattleEvent } from "@/domains/event/model";
import type { Player } from "@/domains/player/model";
import type { SearchView } from "@/features/search/runSearch";
import { RECENTS_KEY } from "@/web/recentSearchStorage";
import { server } from "../../../../shared/tests/setup/msw";
import { renderWithPendingNavigation } from "../../../tests/setup/pendingNavigation";
import { renderWithRouter } from "../../../tests/setup/nextRouter";
import { SearchScreen } from "./SearchScreen";

// 합성 값만 쓴다(태그는 게임 태그 문자 [0289CGJLPQRUVY] 로 지은 것).
const CHARS = "0289CGJLPQRUVY";
const tagOf = (i: number) => `#${CHARS[i % 14]}${CHARS[Math.floor(i / 14) % 14]}Q9L8Y`;
const player = (i: number, name = `콜트러버${i}`, over: Partial<Player> = {}): Player => ({
  tag: tagOf(i),
  name,
  nameColor: null,
  iconId: 28000000,
  iconImageUrl: null,
  trophies: 40000 - i,
  highestTrophies: 40000,
  expLevel: 100,
  expPoints: 1,
  victories3vs3: 0,
  victoriesSolo: 0,
  victoriesDuo: 0,
  totalPrestigeLevel: 0,
  ranked: null,
  fame: null,
  club: null,
  ...over,
});
const playerDto = (i: number, name: string) => ({
  tag: tagOf(i),
  name,
  nameColor: null,
  iconId: 28000000,
  iconImageUrl: null,
  trophies: 1000,
  highestTrophies: 1000,
  expLevel: 100,
  expPoints: 1,
  qualifiedFromChampionshipChallenge: false,
  victories3vs3: 0,
  victoriesSolo: 0,
  victoriesDuo: 0,
  bestRoboRumbleTime: 0,
  bestTimeAsBigBrawler: 0,
  totalPrestigeLevel: 0,
  club: null,
});
const club = (i: number, name = `콜트 연구회${i}`): Club => ({
  tag: tagOf(100 + i),
  name,
  description: "",
  type: "OPEN",
  badgeId: 8000000,
  badgeImageUrl: null,
  requiredTrophies: 0,
  trophies: 812440,
  members: Array.from({ length: 27 }, (_, m) => ({ tag: `#2P${m}`, name: `m${m}`, nameColor: null, role: "MEMBER" as const, trophies: 1, iconId: 1, iconImageUrl: null })),
});
const COLT: Brawler = { id: 16000001, name: "콜트", rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: null, pinImageUrl: null };
const HEIST: BattleEvent = { id: 15000001, mode: { id: 2, name: "하이스트", iconImageUrl: null, resultType: "RESULT", colorKey: "heist" }, mapName: "콜트 금고", mapImageUrl: null };

const nameView = (over: Partial<SearchView> = {}): SearchView => ({
  query: "콜트",
  mode: "name",
  tag: null,
  players: { status: "ok", items: [player(0, "콜트", { club: { tag: "#2PQ9L8YV", name: "브롤 연구소" }, ranked: { seasonId: 1, current: { rank: "MASTERS_2", elo: 1 }, highestSeason: { rank: null, elo: 0 }, highestAllTime: { rank: null, elo: 0 } } }), player(1)], hasMore: false },
  clubs: { status: "ok", items: [club(0)], hasMore: false },
  brawlers: { status: "ok", items: [{ brawler: COLT, tier: "S", winRate: 0.558 }], hasMore: false },
  events: { status: "ok", items: [HEIST], hasMore: false },
  loadable: { player: false, club: false },
  empty: false,
  ...over,
});

const rowLinks = (el: HTMLElement) =>
  within(el)
    .getAllByRole("link")
    .filter((a) => a.classList.contains("isg-table__link"));
const section = (name: string) => screen.getByRole("region", { name });

beforeEach(() => {
  window.history.replaceState(null, "", "/search?q=%EC%BD%9C%ED%8A%B8");
  localStorage.clear();
});
afterEach(() => localStorage.clear());

describe("SearchScreen — 이름 검색", () => {
  it("첫 렌더는 서버 값: 묶음 머리(h2) 차례 브롤러 · 이벤트 · 플레이어 · 클럽, 첫 줄들, 다시 부르지 않는다", async () => {
    let calls = 0;
    server.use(
      http.get("*/v1/player/search", () => {
        calls += 1;
        return HttpResponse.json({ content: [], hasNext: false });
      }),
      http.get("*/v1/club/search", () => {
        calls += 1;
        return HttpResponse.json({ content: [], hasNext: false });
      }),
    );
    renderWithRouter(<SearchScreen view={nameView()} />, { pathname: "/search" });
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["브롤러", "이벤트", "플레이어", "클럽"]);

    const brawlers = section("브롤러");
    expect(within(brawlers).getByRole("table", { name: "브롤러" })).toBeInTheDocument();
    expect(rowLinks(brawlers).map((a) => [a.getAttribute("aria-label"), a.getAttribute("href")])).toEqual([["콜트", "/brawlers/16000001"]]);
    expect(within(brawlers).getByRole("img", { name: "티어 S" })).toBeInTheDocument();
    expect(within(brawlers).getByText("55.8%")).toHaveClass("isg-table__strong");
    expect(within(brawlers).getByRole("img", { name: "대미지 딜러" })).toHaveClass("isg-table__role");
    expect(within(brawlers).getByText("콜트", { selector: "mark" })).toBeInTheDocument();

    const events = section("이벤트");
    expect(rowLinks(events).map((a) => [a.getAttribute("aria-label"), a.getAttribute("href")])).toEqual([["콜트 금고", "/events/15000001"]]);
    expect(within(events).getByText("하이스트")).toHaveClass("isg-table__sub");
    expect(events.querySelector(".isg-mode--tile")).toHaveAttribute("data-mode", "heist");

    const players = section("플레이어");
    expect(within(players).getAllByRole("columnheader").map((th) => th.textContent)).toEqual(["이름", "클럽", "랭크", "트로피"]);
    expect(within(players).getByRole("columnheader", { name: "클럽" })).toHaveClass("isg-col-desktop");
    expect(rowLinks(players).map((a) => a.getAttribute("aria-label"))).toEqual(["콜트", "콜트러버1"]);
    // 데스크탑 열(클럽 · 랭크)과 744 미만 작은 줄(태그 · 랭크 · 클럽)을 함께 두고 CSS 가 하나를 보인다.
    const [first, second] = within(players).getAllByRole("row").slice(1);
    const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((td) => td.textContent);
    expect(first.querySelector(".isg-table__sub")?.textContent).toBe(`${tagOf(0)} · 마스터 II · 브롤 연구소`);
    expect(first.querySelector(".isg-table__sub .md\\:hidden")).toHaveTextContent("· 마스터 II · 브롤 연구소");
    expect(cells(first).slice(1)).toEqual(["브롤 연구소", "마스터 II", "40,000"]);
    expect(within(first).getAllByRole("cell")[2].querySelector("img")).toHaveAttribute("src", "/assets/ranked/masters_2.png");
    expect(second.querySelector(".isg-table__sub")?.textContent).toBe(`${tagOf(1)} · 클럽 없음`);
    expect(cells(second).slice(1)).toEqual(["클럽 없음", "–기록 없음", "39,999"]);
    expect(within(second).getByText("기록 없음")).toHaveClass("isg-sr");

    const clubs = section("클럽");
    expect(rowLinks(clubs).map((a) => a.getAttribute("href"))).toEqual([`/clubs/${encodeURIComponent(tagOf(100))}`]);
    expect(within(clubs).getByText("· 멤버 27/30")).toHaveClass("isg-table__sub-num");
    expect(within(clubs).getByText("812,440")).toBeInTheDocument();

    // 검색 화면에는 광고가 없다(no-ads 통합 테스트가 import 로 본다).
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toBe(0);
  });

  it("결과가 없는 묶음은 숨기고, 플레이어 · 클럽만 있으면 그 둘만", () => {
    renderWithRouter(
      <SearchScreen view={nameView({ brawlers: { status: "ok", items: [], hasMore: false }, events: { status: "ok", items: [], hasMore: false } })} />,
    );
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["플레이어", "클럽"]);
  });

  it("묶음 하나가 실패하면 그 묶음만 오류 문구 + [다시 시도](쪽을 다시 받는다), 나머지는 그대로", async () => {
    const user = userEvent.setup();
    const { router } = renderWithRouter(<SearchScreen view={nameView({ clubs: { status: "error" } })} />);
    const clubs = section("클럽");
    expect(within(clubs).getByText("클럽을 불러오지 못했어요")).toBeInTheDocument();
    expect(within(clubs).queryByRole("table")).toBeNull();
    await user.click(within(clubs).getByRole("button", { name: "다시 시도" }));
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(rowLinks(section("플레이어"))).toHaveLength(2);
  });

  it("[다시 시도] 는 쪽을 다시 받는 동안 진행 중이고, 다시 눌러도 refresh 를 겹쳐 부르지 않는다", async () => {
    const { router, press, finish } = renderWithPendingNavigation(<SearchScreen view={nameView({ clubs: { status: "error" } })} />);
    router.refresh.mockImplementation(router.push.getMockImplementation()!);
    const clubs = section("클럽");
    const retry = within(clubs).getByRole("button", { name: "다시 시도" });
    expect(retry).not.toHaveAttribute("aria-busy");
    await press(retry);
    expect(retry).toHaveAttribute("aria-busy", "true");
    await press(retry);
    expect(router.refresh).toHaveBeenCalledTimes(1);
    await finish();
    expect(retry).not.toHaveAttribute("aria-busy");
  });

  it("[더 보기]는 같은 검색어의 다음 20건(offset 20)을 받아 붙이고 새로 보인 첫 행으로 포커스, 끝이면 사라진다", async () => {
    const user = userEvent.setup();
    const asked: string[] = [];
    server.use(
      http.get("*/v1/player/search", async ({ request }) => {
        const sp = new URL(request.url).searchParams;
        asked.push(`${sp.get("q")}:${sp.get("offset")}:${sp.get("limit")}`);
        await delay(50);
        return HttpResponse.json({ content: [playerDto(40, "콜트새내기")], hasNext: false });
      }),
    );
    const first = Array.from({ length: 20 }, (_, i) => player(i));
    renderWithRouter(<SearchScreen view={nameView({ players: { status: "ok", items: first, hasMore: true } })} />);
    const players = section("플레이어");
    expect(rowLinks(players)).toHaveLength(20);
    await user.click(within(players).getByRole("button", { name: "더 보기" }));
    await waitFor(() => expect(rowLinks(players)).toHaveLength(21));
    expect(asked).toEqual(["콜트:20:20"]);
    expect(rowLinks(players)[20]).toHaveAttribute("aria-label", "콜트새내기");
    await waitFor(() => expect(rowLinks(players)[20]).toHaveFocus());
    expect(within(players).queryByRole("button", { name: "더 보기" })).toBeNull();
  });

  it("더 보기 실패는 목록 끝의 글자 + [다시 시도](토스트 없음), 다시 시도가 성공하면 붙인다", async () => {
    const user = userEvent.setup();
    let fail = true;
    let hits = 0;
    server.use(
      http.get("*/v1/club/search", async () => {
        hits += 1;
        if (fail) return new HttpResponse(null, { status: 500 });
        await delay(100);
        return HttpResponse.json({ content: [], hasNext: false });
      }),
    );
    renderWithRouter(<SearchScreen view={nameView({ clubs: { status: "ok", items: [club(0)], hasMore: true } })} />);
    const clubs = section("클럽");
    await user.click(within(clubs).getByRole("button", { name: "더 보기" }));
    expect(await within(clubs).findByText("클럽을 불러오지 못했어요")).toBeInTheDocument();
    await waitFor(() => expect(within(clubs).getByRole("button", { name: "다시 시도" })).toHaveFocus());
    fail = false;
    const failedHits = hits;
    const retry = within(clubs).getByRole("button", { name: "다시 시도" });
    await user.click(retry);
    expect(retry).toHaveAttribute("aria-busy", "true");
    await user.click(retry);
    await waitFor(() => expect(within(clubs).queryByText("클럽을 불러오지 못했어요")).toBeNull());
    expect(hits).toBe(failedHits + 1);
    expect(within(clubs).queryByRole("button", { name: "더 보기" })).toBeNull();
    expect(rowLinks(clubs)).toHaveLength(1);
  });

  it("결과 줄을 누르면 최근 검색에 더한다(태그 · 이름 · 그림 · 보조 글)", () => {
    renderWithRouter(<SearchScreen view={nameView()} />);
    const link = rowLinks(section("플레이어"))[0];
    link.addEventListener("click", (e) => e.preventDefault());
    link.click();
    const brawler = rowLinks(section("브롤러"))[0];
    brawler.addEventListener("click", (e) => e.preventDefault());
    brawler.click();
    const stored = JSON.parse(localStorage.getItem(RECENTS_KEY) ?? "[]") as { type: string; key: string; name: string; sub: string }[];
    expect(stored.map((e) => [e.type, e.key, e.name, e.sub])).toEqual([
      ["brawler", "16000001", "콜트", "대미지 딜러"],
      ["player", tagOf(0), "콜트", tagOf(0)],
    ]);
  });
});

describe("SearchScreen — 태그 · 0건", () => {
  it("#태그: 브롤러 · 이벤트 묶음 없음, 없는 쪽은 '불러오기 ›' 줄(그 종류 상세로), 있는 쪽은 태그를 굵게", () => {
    const tag = tagOf(100);
    renderWithRouter(
      <SearchScreen
        view={nameView({
          query: tag,
          mode: "tag",
          tag,
          players: { status: "ok", items: [], hasMore: false },
          clubs: { status: "ok", items: [club(0)], hasMore: false },
          brawlers: { status: "hidden" },
          events: { status: "hidden" },
          loadable: { player: true, club: false },
        })}
      />,
    );
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["플레이어", "클럽"]);
    const players = section("플레이어");
    const load = within(players).getByRole("link", { name: `${tag} 플레이어 불러오기` });
    expect(load).toHaveAttribute("href", `/players/${encodeURIComponent(tag)}`);
    expect(within(players).getByText("불러오기", { selector: "td" })).toHaveClass("text-right");
    expect(within(players).getByText(tag)).toHaveClass("isg-table__title");
    expect(within(section("클럽")).getByText(tag, { selector: "mark" })).toBeInTheDocument();
  });

  it("'불러오기' 줄은 최근 검색에 더하지 않는다", () => {
    const tag = tagOf(5);
    renderWithRouter(
      <SearchScreen
        view={nameView({
          query: tag,
          mode: "tag",
          tag,
          players: { status: "ok", items: [], hasMore: false },
          clubs: { status: "ok", items: [], hasMore: false },
          brawlers: { status: "hidden" },
          events: { status: "hidden" },
          loadable: { player: true, club: true },
        })}
      />,
    );
    const link = screen.getByRole("link", { name: `${tag} 클럽 불러오기` });
    link.addEventListener("click", (e) => e.preventDefault());
    link.click();
    expect(localStorage.getItem(RECENTS_KEY)).toBeNull();
  });

  it("0건이면 묶음 없이 '‘…’ 검색 결과가 없어요' 상태 카드", () => {
    renderWithRouter(
      <SearchScreen
        view={nameView({
          query: "없는검색어",
          players: { status: "ok", items: [], hasMore: false },
          clubs: { status: "ok", items: [], hasMore: false },
          brawlers: { status: "ok", items: [], hasMore: false },
          events: { status: "ok", items: [], hasMore: false },
          empty: true,
        })}
      />,
    );
    expect(screen.getByText("‘없는검색어’ 검색 결과가 없어요")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
