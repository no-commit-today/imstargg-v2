import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { delay, http, HttpResponse } from "msw";
import { server } from "../../../../shared/tests/setup/msw";
import { fakeRouter, renderWithRouter, RouterProvider } from "../../../tests/setup/nextRouter";
import { renderWithPendingNavigation } from "../../../tests/setup/pendingNavigation";
import { RECENTS_KEY } from "@/web/recentSearchStorage";
import { HeaderSearchField } from "./HeaderSearchField";

// 합성 값만 쓴다(태그는 게임 태그 문자 [0289CGJLPQRUVY]).
const player = (name: string, tag: string, trophies = 1000) => ({
  tag,
  name,
  nameColor: null,
  iconId: 28000000,
  iconImageUrl: null,
  trophies,
  highestTrophies: trophies,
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
const club = (name: string, tag: string, members = 2) => ({
  tag,
  name,
  description: "",
  type: "OPEN",
  badgeId: 8000000,
  badgeImageUrl: null,
  requiredTrophies: 0,
  trophies: 812440,
  members: Array.from({ length: members }, (_, i) => ({
    tag: `#2PQ${i}`,
    name: `멤버${i}`,
    nameColor: null,
    role: "MEMBER",
    trophies: 1,
    iconId: 1,
  })),
});
const COLT = { id: 16000001, name: { ko: "콜트" }, rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: null, pinImageUrl: null };
const gemMap = (id: number, ko: string) => ({
  id,
  mode: { id: 0, name: { ko: "젬 그랩" }, iconImageUrl: null, resultType: "RESULT" },
  mapName: { ko },
  brawlStarsMapName: null,
  mapImageUrl: null,
});

type Reply = unknown[] | number;
function api(r: { players?: Reply; clubs?: Reply; brawlers?: Reply; events?: Reply } = {}) {
  const seen = { player: [] as URLSearchParams[], stats: [] as URLSearchParams[] };
  const reply = (v: Reply | undefined, slice: boolean) =>
    typeof v === "number"
      ? new HttpResponse(null, { status: v })
      : HttpResponse.json(slice ? { content: v ?? [], hasNext: false } : { content: v ?? [] });
  server.use(
    http.get("*/v1/player/search", ({ request }) => {
      seen.player.push(new URL(request.url).searchParams);
      return reply(r.players, true);
    }),
    http.get("*/v1/club/search", () => reply(r.clubs, true)),
    http.get("*/v1/brawler/search", () => reply(r.brawlers, false)),
    http.get("*/v1/event/search", () => reply(r.events, false)),
    http.get("*/v1/statistics/patches", () =>
      HttpResponse.json({
        content: [
          { patchDate: "2026-11-11", lastBattleAt: "2026-12-05T23:50:26Z" },
          { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T14:59:59Z" },
        ],
      }),
    ),
    http.get("*/v1/statistics/brawler/result", ({ request }) => {
      seen.stats.push(new URL(request.url).searchParams);
      return HttpResponse.json({
        totalBattleCount: 1000,
        items: [{ brawler: COLT, battleCount: 5000, pickRate: 0.1, winRate: 0.558, starPlayerRate: 0.2, tierScore: 90, tier: "S" }],
      });
    }),
  );
  return seen;
}

const field = () => screen.getByRole("searchbox", { name: "통합 검색" });
// setup 의 matchMedia 는 vi.fn 이라 vi.spyOn 이 그 구현을 바꾸고 restoreAllMocks 가 되돌리지 못해 뒤 시험으로 샌다:
// 통째로 바꾸고 afterEach 에서 원래 함수로 되돌린다.
const originalMatchMedia = window.matchMedia;
const stubMatchMedia = (impl: (query: string) => MediaQueryList) => {
  const media = vi.fn(impl);
  window.matchMedia = media;
  return media;
};
const mobile = (matches: boolean) =>
  stubMatchMedia(
    (query: string) =>
      ({
        matches,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }) as MediaQueryList,
  );

beforeEach(() => localStorage.clear());
afterEach(() => {
  window.matchMedia = originalMatchMedia;
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("HeaderSearchField — 홈", () => {
  it("744 미만(matchMedia 참)이면 홈 칸 포커스에 /search 로 push 하고 드롭다운을 열지 않는다", async () => {
    const user = userEvent.setup();
    const media = mobile(true);
    const { router } = renderWithRouter(<HeaderSearchField variant="home" />);
    await user.click(field());
    expect(media).toHaveBeenCalledWith("(max-width: 743.98px)");
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith("/search");
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("데스크탑이면 그 자리에서 드롭다운이 열린다(입력 전: 최근 검색)", async () => {
    const user = userEvent.setup();
    mobile(false);
    const { router } = renderWithRouter(<HeaderSearchField variant="home" />);
    await user.click(field());
    const region = await screen.findByRole("region", { name: "통합 검색" });
    expect(region).toHaveClass("isg-searchdrop", "isg-float");
    expect(within(region).getByRole("heading", { level: 2, name: "최근 검색" })).toBeInTheDocument();
    expect(within(region).getByText("최근 검색이 없어요")).toHaveClass("isg-searchdrop__empty");
    expect(within(region).queryByRole("button", { name: "모두 지우기" })).toBeNull();
    expect(router.push).not.toHaveBeenCalled();
    // 창의 자리는 검색 칸 면(form) 바로 뒤의 isg-home__drop 이다.
    expect(region.closest(".isg-home__drop")).toBe(screen.getByRole("search").nextElementSibling);
  });

  it("닫혀 있을 때는 창의 자리도 없고, 바깥을 누르면 닫힌다", async () => {
    const user = userEvent.setup();
    mobile(false);
    const { container } = renderWithRouter(
      <>
        <HeaderSearchField variant="home" />
        <button type="button">바깥</button>
      </>,
    );
    expect(container.querySelector(".isg-home__drop")).toBeNull();
    await user.click(field());
    await screen.findByRole("region", { name: "통합 검색" });
    await user.click(screen.getByRole("button", { name: "바깥" }));
    await waitFor(() => expect(container.querySelector(".isg-home__drop")).toBeNull());
  });

  it.each(["home", "header"] as const)("%s: 목록의 줄에서 Esc 를 누르면 목록이 닫히고 포커스가 칸으로 돌아온다", async (variant) => {
    const user = userEvent.setup();
    mobile(false);
    api({ brawlers: [COLT] });
    renderWithRouter(<HeaderSearchField variant={variant} />);
    await user.type(field(), "콜트");
    const region = await screen.findByRole("region", { name: "콜트 검색 결과" });
    const row = await within(region).findByRole("link", { name: /콜트/ });
    act(() => row.focus());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(field()).toHaveFocus());
    // 돌려받은 포커스로 다시 열리지 않는다.
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(screen.queryByRole("region")).toBeNull();
    // 닫힌 뒤에도 칸을 누르면 다시 열린다.
    await user.click(field());
    await screen.findByRole("region", { name: "콜트 검색 결과" });
  });

  it("첫 HTML 의 안내 문구는 짧은 쪽이다(폭을 아직 모른다)", () => {
    const page = document.createElement("div");
    page.innerHTML = renderToString(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={fakeRouter()}>
          <HeaderSearchField variant="home" />
        </RouterProvider>
      </QueryClientProvider>,
    );
    expect(page.querySelector("input")).toHaveAttribute("placeholder", "#태그 또는 이름");
  });

  it("form[role=search] 안의 [검색] 제출은 /search?q= 로 간다", async () => {
    const user = userEvent.setup();
    api();
    const { router } = renderWithRouter(<HeaderSearchField variant="home" />);
    await user.type(field(), "콜트");
    await user.click(screen.getByRole("button", { name: "검색" }));
    expect(screen.getByRole("search")).toContainElement(field());
    expect(router.push).toHaveBeenCalledWith("/search?q=%EC%BD%9C%ED%8A%B8");

    await user.type(field(), "러버{Enter}");
    expect(router.push).toHaveBeenLastCalledWith("/search?q=%EC%BD%9C%ED%8A%B8%EB%9F%AC%EB%B2%84");
    expect(router.push).toHaveBeenCalledTimes(2);
  });

  it("안내 문구는 744 미만 '#태그 또는 이름'(보드 HomeMobile), 이상은 데스크탑 문구이고 폭이 바뀌면 따라간다", () => {
    mobile(true);
    const { unmount } = renderWithRouter(<HeaderSearchField variant="home" />);
    expect(field()).toHaveAttribute("placeholder", "#태그 또는 이름");
    unmount();

    let matches = false;
    const listeners: (() => void)[] = [];
    stubMatchMedia(
      (query: string) =>
        ({
          get matches() {
            return matches;
          },
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: (_type: string, l: () => void) => listeners.push(l),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        }) as unknown as MediaQueryList,
    );
    renderWithRouter(<HeaderSearchField variant="home" />);
    expect(field()).toHaveAttribute("placeholder", "#태그 · 플레이어 · 클럽 · 브롤러 · 맵");
    matches = true;
    act(() => listeners.forEach((l) => l()));
    expect(field()).toHaveAttribute("placeholder", "#태그 또는 이름");
  });

  it("헤더 칸은 폭과 상관없이 데스크탑 문구다(744 미만에서는 헤더 칸이 숨는다)", () => {
    mobile(true);
    renderWithRouter(<HeaderSearchField variant="header" />);
    expect(field()).toHaveAttribute("placeholder", "#태그 · 플레이어 · 클럽 · 브롤러 · 맵");
  });

  it("744 미만에서 빈 칸 제출도 /search 로 간다", async () => {
    const user = userEvent.setup();
    mobile(true);
    const { router } = renderWithRouter(<HeaderSearchField variant="home" />);
    await user.click(screen.getByRole("button", { name: "검색" }));
    expect(router.push).toHaveBeenCalledWith("/search");
  });
});

describe("HeaderSearchField — 헤더", () => {
  it("/search 에서는 q 를 입력 칸에 채운다", () => {
    renderWithRouter(<HeaderSearchField variant="header" />, { pathname: "/search", search: "?q=콜트" });
    expect(field()).toHaveValue("콜트");
    expect(field()).toHaveAttribute("aria-keyshortcuts", "/");
    expect(field().parentElement).toHaveClass("isg-search--onheader", "isg-header__search");
  });

  it("다른 주소의 q(브롤러 이름 거르기)는 채우지 않는다", () => {
    renderWithRouter(<HeaderSearchField variant="header" />, { pathname: "/brawlers", search: "?q=콜트" });
    expect(field()).toHaveValue("");
  });

  it("입력하면 묶음 넷(플레이어 · 클럽 · 브롤러 · 이벤트)을 5건씩 보이고, 이름이 꼭 맞는 플레이어가 맨 앞, 브롤러 행에 티어 · 승률", async () => {
    const user = userEvent.setup();
    const seen = api({
      players: [player("콜트러버", "#2YQ8LCU9", 28412), player("콜트", "#Y2R8QPL9C", 27360)],
      clubs: [club("콜트 연구회", "#2PQ9L8YV", 27)],
      brawlers: [COLT],
      events: Array.from({ length: 7 }, (_, i) => gemMap(15000000 + i, `콜트 맵 ${i}`)),
    });
    renderWithRouter(<HeaderSearchField variant="header" />, { pathname: "/brawlers" });
    await user.type(field(), "콜트");

    const region = await screen.findByRole("region", { name: "콜트 검색 결과" });
    // 결과 전에는 묶음 머리만(수 없음), 결과가 오면 수가 붙는다
    await waitFor(() =>
      expect(within(region).getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
        "플레이어2명",
        "클럽1개",
        "브롤러1개",
        "이벤트7개",
      ]),
    );

    const groups = region.querySelectorAll("section.isg-searchdrop__group");
    const playerRows = within(groups[0] as HTMLElement).getAllByRole("link");
    expect(playerRows.map((a) => a.querySelector(".isg-searchdrop__title")!.textContent)).toEqual(["콜트", "콜트러버"]);
    expect(playerRows[0]).toHaveAttribute("href", "/players/%23Y2R8QPL9C");
    expect(playerRows[0].querySelector(".isg-searchdrop__title mark")).toHaveTextContent("콜트");
    expect(playerRows[0].querySelector(".isg-searchdrop__sub")).toHaveTextContent("#Y2R8QPL9C");
    expect(playerRows[0].querySelector(".isg-searchdrop__end")).toHaveTextContent("27,360");
    expect(playerRows[0].querySelector(".isg-avatar--neutral")).toHaveAttribute("aria-hidden", "true");

    const clubRow = within(groups[1] as HTMLElement).getByRole("link");
    expect(clubRow).toHaveAttribute("href", "/clubs/%232PQ9L8YV");
    expect(clubRow.querySelector(".isg-searchdrop__sub")).toHaveTextContent("#2PQ9L8YV · 멤버 27/30");
    expect(clubRow.querySelector(".isg-searchdrop__end")).toHaveTextContent("812,440");

    const brawlerRow = within(groups[2] as HTMLElement).getByRole("link");
    expect(brawlerRow).toHaveAttribute("href", "/brawlers/16000001");
    expect(brawlerRow.querySelector(".isg-searchdrop__sub")).toHaveTextContent("대미지 딜러");
    expect(await within(brawlerRow).findByRole("img", { name: "티어 S" })).toHaveClass("isg-tier--sm");
    expect(brawlerRow.querySelector(".isg-searchdrop__end")).toHaveTextContent("55.8%");
    expect(brawlerRow.querySelector(".isg-avatar")).toHaveAttribute("data-rarity", "rare");

    const eventRows = within(groups[3] as HTMLElement).getAllByRole("link");
    expect(eventRows).toHaveLength(5);
    expect(eventRows[0]).toHaveAttribute("href", "/events/15000000");
    expect(eventRows[0].querySelector(".isg-searchdrop__sub")).toHaveTextContent("젬 그랩");
    expect(eventRows[0].querySelector(".isg-mode.isg-mode--tile")).toHaveAttribute("aria-hidden", "true");

    // 미리보기는 5건, 통계는 트로피 1,000+ · 최신 패치 · 전체 이벤트
    expect(seen.player.at(-1)!.get("limit")).toBe("5");
    expect(seen.stats).toHaveLength(1);
    expect(seen.stats[0].get("tierRange")).toBe("TROPHY_1000_PLUS");
    expect(seen.stats[0].get("patchDate")).toBe("2026-11-11");
    expect(seen.stats[0].has("eventId")).toBe(false);
  });

  it("결과가 없는 묶음은 빈 문구, 실패한 묶음은 그 묶음만 오류 문구", async () => {
    const user = userEvent.setup();
    api({ players: 500, clubs: [club("콜트 연구회", "#2PQ9L8YV")] });
    renderWithRouter(<HeaderSearchField variant="header" />);
    await user.type(field(), "콜트");

    const region = await screen.findByRole("region", { name: "콜트 검색 결과" });
    expect(await within(region).findByText("플레이어를 불러오지 못했어요")).toHaveClass("isg-searchdrop__empty");
    expect(within(region).getByRole("link", { name: /콜트 연구회/ })).toHaveAttribute("href", "/clubs/%232PQ9L8YV");
    expect(within(region).getByText("'콜트'가 들어간 브롤러가 없어요")).toBeInTheDocument();
    expect(within(region).getByText("'콜트'가 들어간 이벤트가 없어요")).toBeInTheDocument();
  });

  it("#태그는 플레이어 · 클럽만, 없는 쪽은 '불러오기' 줄(그 종류 상세로)", async () => {
    const user = userEvent.setup();
    api({ players: [], clubs: [club("콜트 연구회", "#2PQ9L8YV", 27)] });
    renderWithRouter(<HeaderSearchField variant="header" />);
    await user.type(field(), "#2pq9l8yv");

    const region = await screen.findByRole("region", { name: "#2pq9l8yv 검색 결과" });
    const load = await within(region).findByRole("link", { name: /불러오기/ });
    expect(load).toHaveAttribute("href", "/players/%232PQ9L8YV");
    expect(load.querySelector(".isg-searchdrop__title")).toHaveTextContent("#2PQ9L8YV");
    expect(load.querySelector(".isg-searchdrop__go")).toHaveTextContent("불러오기");
    // 클럽 행의 아래 줄 태그를 mark 로
    const clubRow = within(region).getByRole("link", { name: /콜트 연구회/ });
    expect(clubRow.querySelector(".isg-searchdrop__sub mark")).toHaveTextContent("#2PQ9L8YV");
    expect(within(region).queryByRole("heading", { name: /브롤러/ })).toBeNull();
    expect(within(region).queryByRole("heading", { name: /이벤트/ })).toBeNull();
  });

  it("앞 검색어(a)의 늦은 응답이 새 검색어(ab) 아래에 비치지 않는다", async () => {
    const user = userEvent.setup();
    const requested: string[] = [];
    server.use(
      http.get("*/v1/player/search", async ({ request }) => {
        const q = new URL(request.url).searchParams.get("q")!;
        requested.push(q);
        // a: ab 를 친 뒤 · ab 디바운스가 끝나기 전에 온다. ab: 그 뒤로도 한참 걸린다.
        await delay(q === "a" ? 150 : 300);
        return HttpResponse.json({ content: [player(q === "a" ? "첫결과" : "둘결과", "#2PQ9L8YV")], hasNext: false });
      }),
      http.get("*/v1/club/search", () => HttpResponse.json({ content: [], hasNext: false })),
      http.get("*/v1/brawler/search", () => HttpResponse.json({ content: [] })),
      http.get("*/v1/event/search", () => HttpResponse.json({ content: [] })),
    );
    renderWithRouter(<HeaderSearchField variant="header" />);
    await user.type(field(), "a");
    await waitFor(() => expect(requested).toEqual(["a"]));
    await user.type(field(), "b");
    expect(field()).toHaveValue("ab");

    let staleShown = screen.queryByText("첫결과") !== null;
    const observer = new MutationObserver(() => {
      if (screen.queryByText("첫결과")) staleShown = true;
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });

    // 기다리는 동안은 묶음 머리만(앞 결과 줄 없음), 새 결과가 오면 그 줄
    const region = await screen.findByRole("region", { name: "ab 검색 결과" });
    expect(within(region).queryAllByRole("link")).toHaveLength(0);
    expect(await within(region).findByText("둘결과", {}, { timeout: 2000 })).toBeInTheDocument();
    observer.disconnect();
    expect(requested).toEqual(["a", "ab"]);
    expect(staleShown).toBe(false);
  });

  it("Esc 로 닫은 뒤 바로 다시 열면(디바운스 안) 결과가 그대로 다시 보인다", async () => {
    const user = userEvent.setup();
    api({ brawlers: [COLT] });
    renderWithRouter(<HeaderSearchField variant="header" />);
    await user.type(field(), "콜트");
    const region = await screen.findByRole("region", { name: "콜트 검색 결과" });
    await within(region).findByRole("link", { name: /콜트/ });

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("region")).toBeNull());
    await user.keyboard("{ArrowDown}");
    const again = await screen.findByRole("region", { name: "콜트 검색 결과" });
    expect(within(again).getByRole("link", { name: /콜트/ })).toHaveAttribute("href", "/brawlers/16000001");
  });

  it("주소의 q 로 채운 칸은 포커스 전에는 미리보기를 부르지 않는다", async () => {
    const seen = api();
    renderWithRouter(<HeaderSearchField variant="header" />, { pathname: "/search", search: "?q=콜트" });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(seen.player).toHaveLength(0);
  });

  it("고른 줄 없이 Enter 는 /search?q= 로 간다", async () => {
    const user = userEvent.setup();
    api();
    const { router } = renderWithRouter(<HeaderSearchField variant="header" />);
    await user.type(field(), "콜트{Enter}");
    expect(router.push).toHaveBeenCalledWith("/search?q=%EC%BD%9C%ED%8A%B8");
  });

  it("↓ · Enter 로 줄을 고르면 그 주소로 가고 최근 검색에 더하고 목록을 닫는다", async () => {
    const user = userEvent.setup();
    api({ brawlers: [COLT] });
    const { router } = renderWithRouter(<HeaderSearchField variant="header" />);
    await user.type(field(), "콜트");
    const region = await screen.findByRole("region", { name: "콜트 검색 결과" });
    await within(region).findByRole("link", { name: /콜트/ });
    await user.keyboard("{ArrowDown}{Enter}");

    expect(router.push).toHaveBeenCalledWith("/brawlers/16000001");
    const stored = JSON.parse(localStorage.getItem(RECENTS_KEY)!);
    expect(stored).toEqual([
      expect.objectContaining({ type: "brawler", key: "16000001", name: "콜트", sub: "대미지 딜러" }),
    ]);
    await waitFor(() => expect(screen.queryByRole("region")).toBeNull());
  });

  it("입력 전에는 최근 검색: 줄마다 지우기, 머리의 모두 지우기", async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      RECENTS_KEY,
      JSON.stringify([
        { type: "player", key: "#88J8Q9RPV", name: "HelloWorld", imageUrl: null, sub: "#88J8Q9RPV", addedAt: 2 },
        { type: "event", key: "15000007", name: "뜨거운 감자", imageUrl: null, sub: "하이스트", addedAt: 1 },
      ]),
    );
    server.use(
      http.get("*/v1/players/:tag", () => new HttpResponse(null, { status: 500 })),
      http.get("*/v1/events/:id", () => new HttpResponse(null, { status: 500 })),
    );
    renderWithRouter(<HeaderSearchField variant="header" />);
    await user.click(field());

    const region = await screen.findByRole("region", { name: "통합 검색" });
    const rows = within(region).getAllByRole("link");
    expect(rows.map((r) => r.getAttribute("href"))).toEqual(["/players/%2388J8Q9RPV", "/events/15000007"]);
    expect(rows[1].querySelector(".isg-searchdrop__sub")).toHaveTextContent("하이스트");

    await user.click(within(region).getByRole("button", { name: "HelloWorld 지우기" }));
    expect(within(region).getAllByRole("link")).toHaveLength(1);
    await user.click(within(region).getByRole("button", { name: "모두 지우기" }));
    expect(within(region).getByText("최근 검색이 없어요")).toBeInTheDocument();
    expect(localStorage.getItem(RECENTS_KEY)).toBeNull();
  });

  it("'/' 키로 칸에 포커스가 간다(다른 입력 칸 안의 '/' 는 가로채지 않는다)", async () => {
    const user = userEvent.setup();
    renderWithRouter(
      <>
        <input aria-label="다른 칸" />
        <HeaderSearchField variant="header" />
      </>,
    );
    await user.click(screen.getByRole("textbox", { name: "다른 칸" }));
    await user.keyboard("/");
    expect(screen.getByRole("textbox", { name: "다른 칸" })).toHaveValue("/");
    expect(field()).not.toHaveFocus();

    (document.activeElement as HTMLElement).blur();
    await user.keyboard("/");
    expect(field()).toHaveFocus();
    expect(field()).toHaveValue("");
  });
});

describe("HeaderSearchField — 검색 화면(page)", () => {
  it("칸에 포커스가 가고, 입력 전 최근 검색 목록을 칸 뒤에 문서 흐름(isg-searchdrop--page)으로 깐다", async () => {
    mobile(true);
    renderWithRouter(<HeaderSearchField variant="page" />, { pathname: "/search" });
    expect(field()).toHaveAttribute("placeholder", "#태그 또는 이름");
    // 헤더가 아니라 바탕 위의 칸이다.
    expect(field().closest("label")).not.toHaveClass("isg-search--onheader");
    expect(field()).toHaveFocus();
    const region = await screen.findByRole("region", { name: "통합 검색" });
    expect(region).toHaveClass("isg-searchdrop--page");
    expect(field().compareDocumentPosition(region)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(field()).toHaveAttribute("aria-controls", region.id);
  });

  it("Enter 는 /search?q= 로 가고, 빈 칸이면 가지 않는다", async () => {
    const user = userEvent.setup();
    mobile(true);
    api();
    const { router } = renderWithRouter(<HeaderSearchField variant="page" />, { pathname: "/search" });
    await user.type(field(), "{Enter}");
    expect(router.push).not.toHaveBeenCalled();
    await user.type(field(), "콜트{Enter}");
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith("/search?q=%EC%BD%9C%ED%8A%B8");
  });

  it("주소의 q 와 같은 검색어면 목록을 숨기고(서버 결과를 보인다), 다른 검색어를 치면 미리보기를 깐다", async () => {
    const user = userEvent.setup();
    mobile(true);
    api({ brawlers: [COLT] });
    renderWithRouter(<HeaderSearchField variant="page" />, { pathname: "/search", search: "?q=쉘리" });
    expect(field()).toHaveValue("쉘리");
    expect(field()).not.toHaveFocus();
    expect(screen.queryByRole("region")).toBeNull();

    await user.clear(field());
    await user.type(field(), "콜트");
    const region = await screen.findByRole("region", { name: "콜트 검색 결과" });
    expect(region).toHaveClass("isg-searchdrop--page");
    expect(await within(region).findByRole("link", { name: /콜트/ })).toHaveAttribute("href", "/brawlers/16000001");
  });

  // 데스크탑 /search 에서 본문 칸은 숨어 있다: 보이지 않는 목록이 최근 검색 재검증을 내지 않는다.
  it("744 이상(matchMedia 거짓)에서는 page 칸이 열리지 않는다: 목록 없음, 최근 검색 재검증 요청 없음", async () => {
    mobile(false);
    localStorage.setItem(
      RECENTS_KEY,
      JSON.stringify([{ type: "player", key: "#88J8Q9RPV", name: "HelloWorld", imageUrl: null, sub: "#88J8Q9RPV", addedAt: 1 }]),
    );
    let revalidated = 0;
    server.use(
      http.get("*/v1/players/:tag", () => {
        revalidated += 1;
        return HttpResponse.json(player("HelloWorld", "#88J8Q9RPV"));
      }),
    );
    renderWithRouter(<HeaderSearchField variant="page" />, { pathname: "/search" });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("region")).toBeNull();
    expect(revalidated).toBe(0);
  });
});

describe("HeaderSearchField — 이동 대기", () => {
  it("제출은 전환 안에서 push 하고, 대기 동안 검색 칸이 aria-busy 이며(입력은 그대로) 끝나면 풀린다", async () => {
    const user = userEvent.setup();
    api();
    const { router, finish } = renderWithPendingNavigation(<HeaderSearchField variant="header" />);
    expect(field().closest("label")).not.toHaveAttribute("aria-busy");
    await user.type(field(), "콜트");
    await act(async () => {
      await user.keyboard("{Enter}");
    });
    expect(router.push).toHaveBeenCalledWith("/search?q=%EC%BD%9C%ED%8A%B8");
    expect(field().closest("label")).toHaveAttribute("aria-busy", "true");
    expect(field()).toBeEnabled();
    await finish();
    expect(field().closest("label")).not.toHaveAttribute("aria-busy");
  });

  it("드롭다운 줄을 누르면 드롭다운은 닫히고, 대기는 검색 칸이 이어받는다", async () => {
    const user = userEvent.setup();
    api({ brawlers: [COLT] });
    const { router, finish } = renderWithPendingNavigation(<HeaderSearchField variant="header" />);
    await user.type(field(), "콜트");
    const region = await screen.findByRole("region", { name: "콜트 검색 결과" });
    const row = await within(region).findByRole("link", { name: /콜트/ });
    await act(async () => {
      await user.click(row);
    });
    expect(router.push).toHaveBeenCalledWith("/brawlers/16000001");
    expect(screen.queryByRole("region")).toBeNull();
    expect(field().closest("label")).toHaveAttribute("aria-busy", "true");
    await finish();
    expect(field().closest("label")).not.toHaveAttribute("aria-busy");
  });

  it("홈 [검색] 버튼은 대기 동안에도 진행 중이 아니고(대기는 검색 칸 앞 아이콘 하나), 다시 눌러도 이동을 더 부르지 않는다", async () => {
    const user = userEvent.setup();
    mobile(false);
    api();
    const { router, finish } = renderWithPendingNavigation(<HeaderSearchField variant="home" />);
    await user.type(field(), "콜트");
    const button = screen.getByRole("button", { name: "검색" });
    await act(async () => {
      await user.click(button);
    });
    expect(field().closest("label")).toHaveAttribute("aria-busy", "true");
    expect(button).not.toHaveAttribute("aria-busy");
    expect(button).not.toHaveAttribute("aria-disabled");
    expect(button.querySelector("svg")).toBeNull();
    await act(async () => {
      await user.click(button);
    });
    expect(router.push).toHaveBeenCalledTimes(1);
    await finish();
    expect(field().closest("label")).not.toHaveAttribute("aria-busy");
  });
});

describe("HeaderSearchField — 이동 중 다시 제출", () => {
  it("같은 검색어는 무시하고, 바뀐 검색어면 새로 이동한다(최신 이동이 이긴다)", async () => {
    const user = userEvent.setup();
    api();
    const { router, finish } = renderWithPendingNavigation(<HeaderSearchField variant="header" />);
    await user.type(field(), "콜트");
    await act(async () => {
      await user.keyboard("{Enter}");
    });
    await act(async () => {
      await user.keyboard("{Enter}");
    });
    expect(router.push).toHaveBeenCalledTimes(1);

    await user.type(field(), "러버");
    await act(async () => {
      await user.keyboard("{Enter}");
    });
    expect(router.push).toHaveBeenCalledTimes(2);
    expect(router.push).toHaveBeenLastCalledWith("/search?q=%EC%BD%9C%ED%8A%B8%EB%9F%AC%EB%B2%84");
    await finish();
  });
});

describe("HeaderSearchField — 미리보기 대기", () => {
  it("결과를 기다리는 동안 틀이 aria-busy 이고 묶음마다 대기 줄을 그린다(앞 결과 · 빈 문구 없음), 오면 줄로 바뀐다", async () => {
    const user = userEvent.setup();
    server.use(
      http.get("*/v1/player/search", async () => {
        await delay(300);
        return HttpResponse.json({ content: [player("콜트팬", "#2PQ9L8YV")], hasNext: false });
      }),
      http.get("*/v1/club/search", () => HttpResponse.json({ content: [], hasNext: false })),
      http.get("*/v1/brawler/search", () => HttpResponse.json({ content: [] })),
      http.get("*/v1/event/search", () => HttpResponse.json({ content: [] })),
    );
    renderWithRouter(<HeaderSearchField variant="header" />);
    await user.type(field(), "콜");
    const region = await screen.findByRole("region", { name: "콜 검색 결과" });
    expect(region).toHaveClass("isg-searchdrop");
    expect(region).toHaveAttribute("aria-busy", "true");
    expect(region.querySelectorAll(".isg-searchdrop__wait").length).toBe(4);
    expect(within(region).queryAllByRole("link")).toHaveLength(0);
    expect(region.querySelector(".isg-searchdrop__empty")).toBeNull();
    // 기다리는 동안 ↓ Enter 는 그리지 않은 줄을 고르지 않는다
    await user.keyboard("{ArrowDown}");
    expect(field()).not.toHaveAttribute("aria-activedescendant");

    expect(await within(region).findByRole("link", { name: /콜트팬/ }, { timeout: 2000 })).toBeInTheDocument();
    await waitFor(() => expect(region).not.toHaveAttribute("aria-busy"));
    expect(region.querySelector(".isg-searchdrop__wait")).toBeNull();
  });

  it("입력 전 최근 검색은 기다림이 아니다(busy 없음)", async () => {
    const user = userEvent.setup();
    renderWithRouter(<HeaderSearchField variant="header" />);
    await user.click(field());
    const region = await screen.findByRole("region", { name: "통합 검색" });
    expect(region).not.toHaveAttribute("aria-busy");
    expect(region.querySelector(".isg-searchdrop__wait")).toBeNull();
  });
});
