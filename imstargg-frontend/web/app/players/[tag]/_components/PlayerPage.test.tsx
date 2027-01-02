import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { BattleResponse } from "@/domains/battle/dto";
import { toBattle } from "@/domains/battle/model";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { server } from "../../../../../shared/tests/setup/msw";
import { RouterProvider, renderWithRouter } from "../../../../tests/setup/nextRouter";
import { BattlesTab } from "./BattlesTab";
import { PlayerPage } from "./PlayerPage";

/*
 * 갱신 통합 시험(MSW): 없음 화면 → 불러오기 → running → completed 에 refresh, 200 · NOT_FOUND → missing,
 * 진행 중 canRenew → delayed. 프로필이 있으면 머리(이름 · 지표 · 탭)와 탭 내용.
 */

const TAG = "#2LYV0CGPJ";
const ENC = "%232LYV0CGPJ";
const BASE = `*/v1/players/${ENC}`;

const SHELLY = {
  id: 16000000,
  name: { ko: "쉘리", en: "SHELLY" },
  rarity: "STARTING_BRAWLER",
  role: "DAMAGE_DEALER",
  portraitImageUrl: null,
  pinImageUrl: null,
};
const PLAYER = {
  tag: TAG,
  name: "방랑하는고래",
  nameColor: null,
  iconId: 28000000,
  iconImageUrl: null,
  trophies: 57493,
  highestTrophies: 59976,
  expLevel: 352,
  expPoints: 1,
  qualifiedFromChampionshipChallenge: false,
  victories3vs3: 14830,
  victoriesSolo: 1843,
  victoriesDuo: 841,
  bestRoboRumbleTime: 0,
  bestTimeAsBigBrawler: 0,
  totalPrestigeLevel: 35,
  fame: 9124,
  fameTierName: "SOLAR",
  fameTier: "SOLAR",
  fameTierLevel: 2,
  fameTierImageUrl: null,
  rankedSeasonId: 13,
  rankedRank: "MASTERS_2",
  rankedElo: 9250,
  highestSeasonRankedRank: "MASTERS_3",
  highestSeasonRankedElo: 9512,
  highestAllTimeRankedRank: "PRO",
  highestAllTimeRankedElo: 11979,
  club: { tag: "#CQRRY22LV", name: "푸른 하늘 모임" },
};
function battle(result: "VICTORY" | "DEFEAT", trophyChange: number) {
  return {
    battleTime: "2026-12-07T23:00:00.000Z",
    event: null,
    mode: "GEM_GRAB",
    type: "RANKED",
    result,
    duration: 120,
    starPlayerTag: null,
    rank: null,
    trophyChange,
    teams: [[{ tag: TAG, name: "방랑하는고래", rankedRank: null, brawler: { brawler: SHELLY, power: 11, trophies: 900, trophyChange } }]],
  };
}
const OWNED = { brawler: SHELLY, power: 11, rank: 20, trophies: 900, highestTrophies: 950, prestigeLevel: 0, gadgets: [], gears: [], starPowers: [], hyperCharge: null, buffies: null };

function renewal(o: Partial<RenewalResponse>): RenewalResponse {
  return {
    tag: TAG,
    status: "COMPLETED",
    progressing: false,
    canRenew: true,
    requestedAt: "2026-12-08T00:00:00Z",
    executedAt: null,
    renewedAt: "2026-12-08T00:00:09Z",
    ...o,
  };
}
const RUNNING = renewal({ status: "EXECUTING", progressing: true, canRenew: false, renewedAt: null });

type Scenario = {
  /** 프로필이 있는가 */
  found: boolean;
  /** 처음 갱신 상태(null = 404) */
  initial: RenewalResponse | null;
  /** POST 뒤 GET 이 차례로 돌려줄 상태(마지막을 되풀이) */
  after?: RenewalResponse[];
  battles?: unknown[];
  /** POST 뒤의 전투 첫 쪽(없으면 battles 그대로) */
  battlesAfter?: unknown[];
  /** 전투 첫 쪽의 실패 상태 코드 */
  battlesStatus?: number;
  /** 백분위의 실패 상태 코드 */
  percentile?: number;
  /** 프로필 응답에서 바꿀 값 */
  player?: object;
};

const PERCENTILE = { trophy: "64.20", ranked: "0.35", brawlers: [{ brawlerId: SHELLY.id, trophy: "10.00" }] };

function useApi(s: Scenario) {
  let posted = false;
  let gets = 0;
  let battleGets = 0;
  server.use(
    http.get(BASE, () => (s.found ? HttpResponse.json({ ...PLAYER, ...s.player }) : new HttpResponse(null, { status: 404 }))),
    http.get(`${BASE}/battles`, () => {
      battleGets += 1;
      if (!s.found) return new HttpResponse(null, { status: 404 });
      if (s.battlesStatus) return new HttpResponse(null, { status: s.battlesStatus });
      const list = posted && s.battlesAfter ? s.battlesAfter : (s.battles ?? [battle("VICTORY", 8), battle("DEFEAT", -5), battle("VICTORY", 9)]);
      return HttpResponse.json({ content: list, hasNext: false });
    }),
    http.get(`${BASE}/brawlers`, () => (s.found ? HttpResponse.json({ content: [OWNED] }) : new HttpResponse(null, { status: 404 }))),
    http.get("*/v1/brawlers", () => HttpResponse.json({ content: [SHELLY, { ...SHELLY, id: 16000001 }] })),
    http.get(`*/v1/statistics/players/${ENC}/percentile`, () => {
      if (!s.found) return new HttpResponse(null, { status: 404 });
      if (s.percentile) return new HttpResponse(null, { status: s.percentile });
      return HttpResponse.json(PERCENTILE);
    }),
    http.get(`${BASE}/renewal`, () => {
      if (!posted) return s.initial ? HttpResponse.json(s.initial) : new HttpResponse(null, { status: 404 });
      const list = s.after ?? [RUNNING];
      const next = list[Math.min(gets++, list.length - 1)];
      return HttpResponse.json(next);
    }),
    http.post(`${BASE}/renewal`, () => {
      posted = true;
      return HttpResponse.json(RUNNING);
    }),
  );
  return { battleGets: () => battleGets };
}

async function renderPage(children: ReactNode = <p>탭 내용</p>) {
  const ui = await PlayerPage({ tag: ENC, children });
  return renderWithRouter(ui, { pathname: `/players/${ENC}` });
}

describe("PlayerPage — 없음 화면의 갱신", () => {
  it("없음 → [불러오기] → running(잠금) → completed 에 router.refresh 한 번", async () => {
    const user = userEvent.setup();
    useApi({ found: false, initial: null, after: [RUNNING, renewal({})] });
    const { router } = await renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "플레이어 기록이 아직 없어요" })).toBeInTheDocument();
    expect(screen.getByText(TAG)).toBeInTheDocument();
    expect(screen.queryByText("탭 내용")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "태그 찾는 법" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: `${TAG} 플레이어 불러오기` }));
    expect(await screen.findByRole("button", { name: "불러오는 중…" })).toHaveAttribute("aria-disabled", "true");
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1), { timeout: 5000 });
  });

  it("200 · NOT_FOUND 면 missing: 태그를 채운 검색 칸과 [다시 검색](/search?q=…)", async () => {
    const user = userEvent.setup();
    useApi({ found: false, initial: null, after: [renewal({ status: "NOT_FOUND", renewedAt: null })] });
    await renderPage();
    await user.click(screen.getByRole("button", { name: `${TAG} 플레이어 불러오기` }));
    expect(await screen.findByRole("heading", { name: "게임에 없는 플레이어 태그예요" }, { timeout: 5000 })).toBeInTheDocument();
    const search = screen.getByRole("search");
    expect(within(search).getByRole("searchbox", { name: "플레이어 태그" })).toHaveValue(TAG);
    expect(within(search).getByRole("link", { name: "다시 검색" })).toHaveAttribute("href", `/search?q=${ENC}`);
  });

  it("전에 NOT_FOUND 로 끝난 태그도 [불러오기] 로 다시 불러와 성공하면 프로필이 보인다", async () => {
    const user = userEvent.setup();
    const api = { found: false, initial: renewal({ status: "NOT_FOUND", renewedAt: null }), after: [RUNNING, renewal({})] };
    useApi(api);
    const { router, queryClient, rerender } = await renderPage();
    await user.click(screen.getByRole("button", { name: `${TAG} 플레이어 불러오기` }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1), { timeout: 5000 });
    // 가짜 라우터의 refresh 는 아무것도 하지 않는다: 프로필이 생긴 서버 화면을 여기서 다시 그린다.
    api.found = true;
    const refreshed = await PlayerPage({ tag: ENC, children: <p>탭 내용</p> });
    rerender(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} pathname={`/players/${ENC}`}>
          {refreshed}
        </RouterProvider>
      </QueryClientProvider>,
    );
    expect(screen.getByRole("heading", { level: 1, name: PLAYER.name })).toBeInTheDocument();
    expect(screen.getByText("탭 내용")).toBeInTheDocument();
  });

  it("진행 중인데 canRenew 면 delayed: 같은 문구에 [다시 시도]", async () => {
    useApi({ found: false, initial: renewal({ status: "EXECUTING", progressing: true, canRenew: true, renewedAt: null }) });
    await renderPage();
    expect(screen.getByRole("heading", { name: "플레이어 기록이 아직 없어요" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeEnabled();
  });
});

describe("PlayerPage — 프로필이 있을 때 갱신", () => {
  // 전투 목록은 서버 첫 쪽을 initialData 로 받아, 캐시가 생긴 뒤에는 새 props 만으로 바뀌지 않는다.
  // 갱신이 끝나면 useRenewal 이 그 태그 아래 쿼리(전투 · 시즌 통계 포함)를 무효화해 다시 받는 것을 고정한다.
  const OPP = { tag: "#OPP", name: "상대", rankedRank: null, brawler: { brawler: SHELLY, power: 10, trophies: 700, trophyChange: null } };
  const duel = (result: "VICTORY" | "DEFEAT", change: number) => {
    const b = battle(result, change);
    return { ...b, teams: [b.teams[0], [OPP]] };
  };

  it("전적 갱신 → running → completed 에 refresh 한 번, 배틀 탭 목록도 다시 받아 새 전투를 그린다", async () => {
    const user = userEvent.setup();
    const first = [duel("VICTORY", 8), duel("DEFEAT", -5), duel("VICTORY", 9)];
    const api = useApi({ found: true, initial: renewal({}), after: [RUNNING, renewal({})], battles: first, battlesAfter: [duel("DEFEAT", -7), ...first] });
    const firstPage = { content: (first as unknown as BattleResponse[]).map(toBattle), hasNext: false };
    const { router } = await renderPage(<BattlesTab tag={TAG} firstPage={firstPage} />);
    const toggles = () => screen.getAllByRole("button", { name: /팀 상세$/ });
    expect(toggles()).toHaveLength(3);
    const before = api.battleGets();

    await user.click(screen.getByRole("button", { name: "전적 갱신" }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1), { timeout: 5000 });
    await waitFor(() => expect(toggles()).toHaveLength(4));
    expect(api.battleGets()).toBeGreaterThan(before);
  });
});

/** 머리의 기록 칸(README ProfileHero). */
const record = (label: string) => screen.getByText(label, { selector: ".isg-profile__label" }).closest<HTMLElement>(".isg-profile__record")!;
const recordLabels = () => [...document.querySelectorAll(".isg-profile__label")].map((e) => e.textContent);
const subs = (label: string) => [...record(label).querySelectorAll(".isg-profile__sub")].map((e) => e.textContent);
const lines = () => [...document.querySelectorAll(".isg-profile__line")].map((e) => e.textContent);

describe("PlayerPage — 머리", () => {
  // Vitest 3 부터 이미 spy 인 메서드에 spyOn 하면 같은 spy 를 돌려줘 호출 기록이 이어진다
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("이름 · 태그 · 클럽 · 기록 네 칸 · 744 미만의 두 줄 · 탭(보유/전체), 그리고 탭 내용", async () => {
    useApi({ found: true, initial: renewal({}) });
    await renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "방랑하는고래" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: `태그 ${TAG} 복사` })).toBeInTheDocument();
    // 클럽 링크 · 명성 · 승리 줄은 744 경계로 두 벌(jsdom 은 CSS 를 몰라 둘 다 보인다).
    const clubs = screen.getAllByRole("link", { name: "푸른 하늘 모임" });
    expect(clubs.map((a) => a.getAttribute("href"))).toEqual(["/clubs/%23CQRRY22LV", "/clubs/%23CQRRY22LV"]);
    expect(recordLabels()).toEqual(["트로피", "경쟁전 시즌 13", "명성", "승리"]);
    expect(record("트로피")).toHaveTextContent("57,493");
    expect(record("경쟁전 시즌 13")).toHaveTextContent("마스터 II");
    // 점수는 값 줄(744 이상)과 첫 작은 줄(744 미만)에 한 벌씩 있고 CSS 가 하나만 보인다.
    expect(record("경쟁전 시즌 13").querySelector(".isg-profile__value .isg-profile__wide")).toHaveTextContent("9,250");
    expect(record("명성")).toHaveTextContent("태양 II9,124레벨 352 · 프레스티지 35");
    expect(record("명성")).toHaveClass("isg-profile__wide");
    expect(record("승리")).toHaveTextContent("14,8303v3솔로 1,843 · 듀오 841");
    expect(lines()).toEqual(["레벨 352·프레스티지 35·태양 명성 II 9,124", "3v3 승 14,830·쇼다운 승 2,684·푸른 하늘 모임"]);
    // 최근 25전투의 값은 머리가 아니라 요약 카드에 있다.
    expect(screen.queryByText("최근 25전투 승률")).toBeNull();
    const tabs = screen.getByRole("navigation", { name: "플레이어 보기" });
    expect(within(tabs).getByRole("link", { name: "배틀" })).toHaveAttribute("aria-current", "page");
    expect(within(tabs).getByRole("link", { name: /브롤러/ })).toHaveTextContent("1/2");
    expect(screen.getByText("탭 내용")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "전적 갱신" })).toBeInTheDocument();
  });

  it("머리에 백분위를 '최고' 줄 앞에 보이고 '엘로' 라는 말은 없다", async () => {
    useApi({ found: true, initial: renewal({}) });
    await renderPage();
    expect(screen.getByText("상위 64.20%")).toBeInTheDocument();
    expect(screen.queryByText(/엘로/)).toBeNull();
    // 트로피는 두 조각을 744 이상에서 한 줄로 잇는다(미만은 한 줄씩). 경쟁전은 줄이 둘이다.
    expect(subs("트로피")).toEqual(["상위 64.20%최고 59,976"]);
    expect(record("트로피").querySelector(".isg-profile__sub")).toHaveClass("isg-profile__sub--join");
    expect(subs("경쟁전 시즌 13")).toEqual(["9,250 · 상위 0.35%", "최고 마스터 III 9,512 · 프로 11,979"]);
  });

  it("백분위가 없으면 '상위' 줄이 없고 자리표시도 없다", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    useApi({ found: true, initial: renewal({}), percentile: 404 });
    await renderPage();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("NotFoundError"));
    expect(screen.getByRole("heading", { level: 1, name: "방랑하는고래" })).toBeInTheDocument();
    expect(screen.queryByText(/상위/)).toBeNull();
    expect(screen.queryByText(/엘로/)).toBeNull();
    expect(subs("트로피")).toEqual(["최고 59,976"]);
    expect(subs("경쟁전 시즌 13")).toEqual(["9,250", "최고 마스터 III 9,512 · 프로 11,979"]);
  });

  it("순위표 그림은 꾸밈이다", async () => {
    useApi({ found: true, initial: renewal({}) });
    await renderPage();
    const icons = [...document.querySelectorAll('img[src="/assets/icon_leaderboards.png"]')];
    expect(icons.length).toBeGreaterThan(0);
    icons.forEach((img) => expect(img).toHaveAttribute("alt", ""));
  });

  it.each([
    ["경쟁전 기록이 없으면", { rankedSeasonId: null, rankedRank: null, rankedElo: null }],
    ["지금 랭크가 없으면", { rankedRank: null, rankedElo: 0 }],
  ])("%s 경쟁전 칸이 없고('–' 없음) 명성이 744 미만의 둘째 칸이 된다", async (_, player) => {
    useApi({ found: true, initial: renewal({}), player });
    await renderPage();
    expect(recordLabels()).toEqual(["트로피", "명성", "승리"]);
    expect(record("명성")).not.toHaveClass("isg-profile__wide");
    expect(lines()).toEqual(["3v3 승 14,830·쇼다운 승 2,684·푸른 하늘 모임"]);
    expect(document.querySelector(".isg-profile")).not.toHaveTextContent("–");
  });

  it("명성도 없으면 그 자리는 레벨 칸이다", async () => {
    // 값을 받기 전에 갱신이 끊긴 계정: 명성 등급 이름이 비고 경쟁전도 없다
    const player = { fame: 0, fameTierName: "", fameTier: null, fameTierLevel: null };
    useApi({ found: true, initial: renewal({}), player });
    await renderPage();
    expect(recordLabels()).toEqual(["트로피", "레벨", "승리"]);
    expect(record("레벨")).toHaveTextContent("352프레스티지 35");
  });

  it("전투 첫 쪽이 실패해도(500) 머리와 탭 내용은 그대로 그린다", async () => {
    useApi({ found: true, initial: renewal({}), battlesStatus: 500 });
    await renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "방랑하는고래" })).toBeInTheDocument();
    expect(recordLabels()).toEqual(["트로피", "경쟁전 시즌 13", "명성", "승리"]);
    expect(screen.getByText("탭 내용")).toBeInTheDocument();
  });

  it("태그 복사: 토스트 없이 아이콘이 바뀌고 aria-live 로 알린다", async () => {
    const user = userEvent.setup();
    useApi({ found: true, initial: renewal({}) });
    await renderPage();
    await user.click(screen.getByRole("button", { name: `태그 ${TAG} 복사` }));
    expect(await navigator.clipboard.readText()).toBe(TAG);
    expect(await screen.findByText("태그를 복사했어요")).toHaveAttribute("aria-live", "polite");
  });

  it("그리지 않는 것: 전투 유형 칩 · 모드 셀렉트", async () => {
    useApi({ found: true, initial: renewal({}) });
    await renderPage();
    expect(screen.queryByRole("radiogroup", { name: "전투 유형" })).toBeNull();
    expect(screen.queryByText("전체 모드")).toBeNull();
    expect(screen.queryByText("트로피전")).toBeNull();
  });
});
