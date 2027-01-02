import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import type { BrawlerRarity, BrawlerRole } from "@/domains/brawler/dto";
import type { PlayerBrawler } from "@/domains/player/model";
import { toPlayerSeasonStats } from "@/domains/statistics/player";
import { server } from "../../../../../shared/tests/setup/msw";
import { renderWithProviders } from "../../../../tests/setup/renderWithProviders";
import { PlayerBrawlersScreen } from "./PlayerBrawlersScreen";

const TAG = "#2LYV0CGPJ";
const ENC = "%232LYV0CGPJ";

const dto = (id: number, ko: string, role: BrawlerRole, rarity: BrawlerRarity = "EPIC") => ({
  id,
  name: { ko, en: ko },
  rarity,
  role,
  portraitImageUrl: null,
  pinImageUrl: null,
});
const COLT = dto(16000001, "콜트", "DAMAGE_DEALER", "RARE");
const PAM = dto(16000016, "팸", "SUPPORT");
const BULL = dto(16000002, "불", "TANK", "RARE");
const FRANK = dto(16000020, "프랭크", "TANK");

function owned(b: ReturnType<typeof dto>, trophies: number, prestigeLevel = 0): PlayerBrawler {
  return {
    brawler: { id: b.id, name: b.name.ko, rarity: b.rarity as BrawlerRarity, role: b.role as BrawlerRole, portraitImageUrl: null, pinImageUrl: null },
    power: 11,
    rank: 20,
    trophies,
    highestTrophies: trophies + 50,
    prestigeLevel,
    gadgets: [{ item: { id: b.id * 10, name: "가젯", imageUrl: null, rarity: null }, owned: true }],
    gears: [],
    starPowers: [],
    hyperCharge: null,
    buffies: null,
  };
}
const OWNED = [owned(BULL, 918), owned(COLT, 1248, 2), owned(PAM, 1104), owned(FRANK, 840)];

const item = (b: ReturnType<typeof dto>, games: number, w: number, l: number, d = 0) => ({
  brawler: b,
  totalBattleCount: games,
  victoryCount: w,
  defeatCount: l,
  drawCount: d,
  winRate: w / games,
});
const TROPHY_31 = { startBattleDate: "a", endBattleDate: "b", totalBattleCount: 223, items: [item(COLT, 142, 88, 52, 2), item(PAM, 81, 47, 33, 1)] };
const TROPHY_30 = { startBattleDate: "a", endBattleDate: "b", totalBattleCount: 10, items: [item(FRANK, 10, 9, 1)] };
const RANKED_11 = { startBattleDate: "a", endBattleDate: "b", totalBattleCount: 5, items: [item(BULL, 5, 4, 1)] };

type Reply = { body?: Record<string, unknown>; status?: number; wait?: number };

function useStats(replies: Record<string, Reply>) {
  const calls: string[] = [];
  server.use(
    http.get(`*/v1/statistics/players/${ENC}/brawler/:type`, async ({ request, params }) => {
      const sp = new URL(request.url).searchParams;
      const key = `${params.type}:${sp.get("seasonNumber") ?? sp.get("seasonId")}`;
      calls.push(key);
      const r = replies[key] ?? { status: 404 };
      if (r.wait) await delay(r.wait);
      return r.status ? new HttpResponse(null, { status: r.status }) : HttpResponse.json(r.body);
    }),
  );
  return calls;
}

function renderScreen(
  stats: typeof TROPHY_31 | null = TROPHY_31,
  trophyPercentiles: Readonly<Record<number, string>> = {},
  ownedBrawlers: PlayerBrawler[] = OWNED,
) {
  return renderWithProviders(
    <PlayerBrawlersScreen
      tag={TAG}
      owned={ownedBrawlers}
      brawlPassSeasons={[31, 30, 29]}
      rankedSeasons={[11, 10]}
      stats={stats ? { season: 31, value: toPlayerSeasonStats(stats) } : null}
      trophyPercentiles={trophyPercentiles}
    />,
  );
}

/** 콜트만 트로피 백분위가 있다(팸 · 불 · 프랭크는 키가 없다). */
const PERCENTILES = { [COLT.id]: "10.00" };

const rowNames = () => Array.from(document.querySelectorAll("tbody .isg-table__link")).map((a) => a.getAttribute("aria-label"));
const table = () => screen.getByRole("table", { name: "보유 브롤러" });

beforeEach(() => {
  window.history.replaceState(null, "", `/players/${ENC}/brawlers`);
});

describe("PlayerBrawlersScreen", () => {
  it("첫 그림은 서버 값(트로피전 · 최신 시즌): 역할 칸 · 전투 많은 순 표 · 전투 없는 줄은 끝에 흐리게, 다시 부르지 않는다", () => {
    const calls = useStats({});
    renderScreen();
    const roles = screen.getByRole("radiogroup", { name: "역할" });
    const all = within(roles).getByRole("radio", { name: /전체/ });
    expect(all).toHaveAttribute("aria-checked", "true");
    expect(all).toHaveTextContent("60.5%223전투");
    expect(within(roles).getByRole("radio", { name: /탱커/ })).toHaveTextContent("–0전투");
    expect(rowNames()).toEqual(["콜트", "팸", "불", "프랭크"]);
    const dim = document.querySelectorAll("tbody tr[data-dim]");
    expect(dim).toHaveLength(2);
    expect(within(table()).getByText("62.0%")).toBeInTheDocument();
    expect(within(table()).getByText("최고 1,298")).toBeInTheDocument();
    expect(within(table()).getByRole("img", { name: "프레스티지 2" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "트로피전" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("combobox", { name: /시즌 31/ })).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it("경쟁전으로 바꾸면 주소 type=ranked · 최신 경쟁전 시즌 통계, 받는 동안 표 aria-busy", async () => {
    const user = userEvent.setup();
    const calls = useStats({ "solo-ranked:11": { body: RANKED_11, wait: 200 } });
    renderScreen();
    await user.click(screen.getByRole("radio", { name: "경쟁전" }));
    expect(window.location.search).toBe("?type=ranked");
    await waitFor(() => expect(table()).toHaveAttribute("aria-busy", "true"));
    await waitFor(() => expect(table()).not.toHaveAttribute("aria-busy"));
    expect(calls).toEqual(["solo-ranked:11"]);
    expect(rowNames()).toEqual(["불", "콜트", "팸", "프랭크"]);
    expect(screen.getByRole("combobox", { name: /시즌 11/ })).toBeInTheDocument();
  });

  it("유형 · 시즌을 바꾸는 동안 앞 값으로 그린 역할 칸도 aria-busy 이고, 받은 뒤 풀린다", async () => {
    const user = userEvent.setup();
    useStats({ "solo-ranked:11": { body: RANKED_11, wait: 150 }, "solo-ranked:10": { body: RANKED_11, wait: 150 } });
    renderScreen();
    const roles = () => screen.getByRole("radiogroup", { name: "역할" });
    expect(roles()).not.toHaveAttribute("aria-busy");

    await user.click(screen.getByRole("radio", { name: "경쟁전" }));
    await waitFor(() => expect(roles()).toHaveAttribute("aria-busy", "true"));
    await waitFor(() => expect(roles()).not.toHaveAttribute("aria-busy"));

    await user.click(screen.getByRole("combobox", { name: /시즌 11/ }));
    await user.click(screen.getByRole("option", { name: "시즌 10" }));
    await waitFor(() => expect(roles()).toHaveAttribute("aria-busy", "true"));
    await waitFor(() => expect(roles()).not.toHaveAttribute("aria-busy"));
  });

  it("시즌을 고르면 주소 season · 그 시즌 통계", async () => {
    const user = userEvent.setup();
    const calls = useStats({ "ranked:30": { body: TROPHY_30 } });
    renderScreen();
    await user.click(screen.getByRole("combobox", { name: /시즌 31/ }));
    await user.click(screen.getByRole("option", { name: "시즌 30" }));
    expect(window.location.search).toBe("?season=30");
    await waitFor(() => expect(rowNames()[0]).toBe("프랭크"));
    expect(calls).toEqual(["ranked:30"]);
  });

  it("주소로 다른 조건(type=ranked&season=10)에 바로 들어오면 서버 값을 쓰지 않고 그 조건을 받는다", async () => {
    window.history.replaceState(null, "", `/players/${ENC}/brawlers?type=ranked&season=10`);
    const calls = useStats({ "solo-ranked:10": { body: RANKED_11 } });
    renderScreen();
    await waitFor(() => expect(calls).toEqual(["solo-ranked:10"]));
    await waitFor(() => expect(rowNames()[0]).toBe("불"));
  });

  it("역할 칸 · 이름으로 거른다. 이름에 맞는 브롤러가 없으면 문구와 [검색어 지우기]", async () => {
    const user = userEvent.setup();
    useStats({});
    renderScreen();
    await user.click(screen.getByRole("radio", { name: /탱커/ }));
    expect(rowNames()).toEqual(["불", "프랭크"]);
    await user.click(screen.getByRole("radio", { name: /전체/ }));
    await user.type(screen.getByRole("searchbox", { name: "브롤러 이름 검색" }), "콜");
    expect(rowNames()).toEqual(["콜트"]);
    await user.type(screen.getByRole("searchbox", { name: "브롤러 이름 검색" }), "없음");
    expect(screen.getByText("‘콜없음’과 일치하는 브롤러가 없어요")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "검색어 지우기" }));
    expect(rowNames()).toHaveLength(4);
  });

  it("744 미만의 접힌 줄: 펼쳐 역할을 고르면 표를 거르고 접히며, 줄에 그 역할의 승률 · 전투 수가 선다", async () => {
    const user = userEvent.setup();
    useStats({});
    renderScreen();
    const line = document.querySelector<HTMLDetailsElement>("details.isg-rolefold__line")!;
    const summary = line.querySelector("summary")!;
    expect(line.open).toBe(false);
    expect(summary).toHaveTextContent("역할 전체 역할60.5%223전투");
    line.open = true;
    await user.click(screen.getByRole("radio", { name: /서포터/ }));
    expect(rowNames()).toEqual(["팸"]);
    expect(line.open).toBe(false);
    expect(summary).toHaveFocus();
    expect(summary).toHaveTextContent("역할 서포터58.0%81전투");
  });

  it("정렬 셀렉트 · 방향 버튼 · 표 머리 정렬", async () => {
    const user = userEvent.setup();
    useStats({});
    renderScreen();
    const sortGroup = screen.getByRole("group", { name: "정렬" });
    await user.click(within(sortGroup).getByRole("combobox", { name: /정렬/ }));
    await user.click(screen.getByRole("option", { name: "트로피" }));
    expect(rowNames()).toEqual(["콜트", "팸", "불", "프랭크"]);
    await user.click(within(sortGroup).getByRole("button", { name: "내림차순" }));
    expect(rowNames()).toEqual(["팸", "콜트", "프랭크", "불"]);
    await user.click(within(table()).getByRole("button", { name: /승률/ }));
    expect(within(table()).getByRole("columnheader", { name: /승률/ })).toHaveAttribute("aria-sort", "descending");
    expect(rowNames()).toEqual(["콜트", "팸", "불", "프랭크"]);
  });

  it("빈 시즌: '이 시즌 통계 데이터가 없어요', 모든 줄이 흐리고 전투 0 · 승률 –", async () => {
    useStats({});
    renderScreen({ ...TROPHY_31, totalBattleCount: 0, items: [] });
    expect(screen.getByText("이 시즌 통계 데이터가 없어요")).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "역할" })).toBeNull();
    expect(document.querySelectorAll("tbody tr[data-dim]")).toHaveLength(4);
    expect(rowNames()).toEqual(["콜트", "팸", "불", "프랭크"]);
  });

  it("앞 시즌이 빈 시즌이면 다른 시즌을 받는 동안 그 빈 상태를 남기지 않고 받는 중이다", async () => {
    const user = userEvent.setup();
    useStats({ "ranked:30": { body: TROPHY_30, wait: 150 } });
    const { container } = renderScreen({ ...TROPHY_31, totalBattleCount: 0, items: [] });
    const loading = () => container.querySelector(".isg-card[aria-busy='true']");
    expect(screen.getByText("이 시즌 통계 데이터가 없어요")).toBeInTheDocument();

    await user.click(screen.getByRole("combobox", { name: /시즌 31/ }));
    await user.click(screen.getByRole("option", { name: "시즌 30" }));
    await waitFor(() => expect(loading()).not.toBeNull());
    expect(screen.queryByText("이 시즌 통계 데이터가 없어요")).toBeNull();

    await waitFor(() => expect(screen.getByRole("radiogroup", { name: "역할" })).toBeInTheDocument());
    expect(loading()).toBeNull();
    expect(rowNames()[0]).toBe("프랭크");
  });

  it("실패: '통계를 불러오지 못했어요' + [다시 시도], 표의 전투 · 승률은 –", async () => {
    const user = userEvent.setup();
    let fail = true;
    let hits = 0;
    server.use(
      http.get(`*/v1/statistics/players/${ENC}/brawler/:type`, async () => {
        hits += 1;
        if (fail) return new HttpResponse(null, { status: 400 });
        await delay(100);
        return HttpResponse.json(RANKED_11);
      }),
    );
    renderScreen();
    await user.click(screen.getByRole("radio", { name: "경쟁전" }));
    expect(await screen.findByText("통계를 불러오지 못했어요")).toBeInTheDocument();
    expect(within(table()).queryByText("62.0%")).toBeNull();
    fail = false;
    const failedHits = hits;
    const retry = screen.getByRole("button", { name: "다시 시도" });
    await user.click(retry);
    await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
    await user.click(retry);
    await waitFor(() => expect(screen.queryByText("통계를 불러오지 못했어요")).toBeNull());
    expect(rowNames()[0]).toBe("불");
    expect(hits).toBe(failedHits + 1);
    // 누른 단추가 사라져도 포커스가 문서 처음으로 빠지지 않고 절의 제목으로 간다
    expect(screen.getByRole("heading", { name: "보유 브롤러" })).toHaveFocus();
  });

  it("빌드 칸은 정보 창 버튼, 744 미만 펼친 행에 빌드 · 최고 트로피 · 승-패-무 · 프레스티지", async () => {
    const user = userEvent.setup();
    useStats({});
    renderScreen();
    expect(screen.getAllByRole("button", { name: "콜트 빌드 정보" })).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "콜트 더 보기" }));
    const detail = document.getElementById(screen.getByRole("button", { name: "콜트 더 보기" }).getAttribute("aria-controls")!)!;
    expect(within(detail).getByText("88-52-2")).toBeInTheDocument();
    expect(within(detail).getByText("1,298")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "콜트 빌드 정보" })).toHaveLength(2);
  });

  it("버피를 가진 종류의 보유 칸은 빌드 칸 이름 끝에 '· 버피' 가 붙는다", () => {
    useStats({});
    const buffy = (type: string, isOwned: boolean) => ({ item: { type, imageUrl: null }, owned: isOwned });
    const buffies = { gadget: buffy("GADGET", true), starPower: buffy("STAR_POWER", false), hyperCharge: buffy("HYPER_CHARGE", false) };
    renderScreen(TROPHY_31, {}, [{ ...owned(COLT, 1248), buffies }]);
    const build = screen.getByRole("button", { name: "콜트 빌드 정보" });
    expect(within(build).getByRole("img", { name: "가젯 1 보유 · 버피" })).toBeInTheDocument();
  });

  describe("트로피 상위", () => {
    const detailOf = (name: string) =>
      document.getElementById(screen.getByRole("button", { name: `${name} 더 보기` }).getAttribute("aria-controls")!)!;

    it("표에 '트로피 상위' 열이 있고 값은 글자 그대로 % 를 붙인다", () => {
      useStats({});
      renderScreen(TROPHY_31, PERCENTILES);
      expect(screen.getByRole("columnheader", { name: "트로피 상위" })).toBeInTheDocument();
      const row = screen.getByRole("row", { name: /콜트/ });
      // 칸 차례: 브롤러 · 전투 · 승률 · 트로피 · 트로피 상위 · 파워 · 빌드 · 펼침
      expect(within(row).getAllByRole("cell")[4]).toHaveTextContent("10.00%");
    });

    it("값이 없는 브롤러의 칸은 '기록 없음' 이다", () => {
      useStats({});
      renderScreen(TROPHY_31, PERCENTILES);
      const row = screen.getByRole("row", { name: /팸/ });
      expect(within(row).getAllByRole("cell")[4]).toHaveTextContent("기록 없음");
      expect(within(row).getAllByRole("cell")[4]).not.toHaveTextContent("%");
    });

    it("백분위가 통째로 없으면({}) 모든 줄의 칸이 '기록 없음' 이다", () => {
      useStats({});
      renderScreen(TROPHY_31, {});
      for (const name of ["콜트", "팸", "불", "프랭크"]) {
        const cell = within(screen.getByRole("row", { name: new RegExp(name) })).getAllByRole("cell")[4];
        expect(cell).toHaveTextContent("기록 없음");
        expect(cell).not.toHaveTextContent("%");
      }
    });

    it("'트로피 상위' 열 머리는 정렬 버튼이 아니다", () => {
      useStats({});
      renderScreen(TROPHY_31, PERCENTILES);
      const th = screen.getByRole("columnheader", { name: "트로피 상위" });
      expect(within(th).queryByRole("button", { name: "트로피 상위" })).toBeNull();
      expect(within(th).getByRole("button", { name: "트로피 상위 설명" })).toBeInTheDocument();
      expect(th).not.toHaveAttribute("aria-sort");
    });

    it("통계를 불러오지 못해도 '트로피 상위' 는 보인다", async () => {
      const user = userEvent.setup();
      server.use(http.get(`*/v1/statistics/players/${ENC}/brawler/:type`, () => new HttpResponse(null, { status: 400 })));
      renderScreen(TROPHY_31, PERCENTILES);
      await user.click(screen.getByRole("radio", { name: "경쟁전" }));
      expect(await screen.findByText("통계를 불러오지 못했어요")).toBeInTheDocument();
      const row = screen.getByRole("row", { name: /콜트/ });
      expect(within(row).getAllByRole("cell")[4]).toHaveTextContent("10.00%");
    });

    it("통계를 받는 중에도 '트로피 상위' 는 보인다", async () => {
      useStats({ "ranked:31": { body: TROPHY_31, wait: 200 } });
      renderScreen(null, PERCENTILES);
      await waitFor(() => expect(table()).toHaveAttribute("aria-busy", "true"));
      const row = screen.getByRole("row", { name: /콜트/ });
      expect(within(row).getAllByRole("cell")[4]).toHaveTextContent("10.00%");
    });

    it("펼친 내용에는 값이 있을 때만 '트로피 상위' 항목이 있다", async () => {
      const user = userEvent.setup();
      useStats({});
      renderScreen(TROPHY_31, PERCENTILES);

      await user.click(screen.getByRole("button", { name: "콜트 더 보기" }));
      const colt = detailOf("콜트");
      const term = within(colt).getByText("트로피 상위");
      expect(term.tagName).toBe("DT");
      expect(term.nextElementSibling).toHaveTextContent("10.00%");
      // 차례: 빌드 · 트로피 상위 · 최고 트로피
      expect(Array.from(colt.querySelectorAll("dt")).map((dt) => dt.textContent)).toEqual([
        "빌드",
        "트로피 상위",
        "최고 트로피",
        "승-패-무",
        "프레스티지",
      ]);

      await user.click(screen.getByRole("button", { name: "팸 더 보기" }));
      const pam = detailOf("팸");
      expect(within(pam).getByText("최고 트로피")).toBeInTheDocument();
      expect(within(pam).queryByText("트로피 상위")).toBeNull();
    });
  });
});

/*
 * 정렬 움직임(FLIP): jsdom 은 배치를 하지 않아 offsetTop · offsetHeight 가 늘 0 이다. 행 자리를 형제 차례 × 48px 로 두어
 * 정렬 전에 자리를 쟀는지(capture)를 행의 isg-move 로 본다(useRowMove.test 와 같은 가짜).
 */
describe("PlayerBrawlersScreen — 정렬 움직임", () => {
  let restore: (() => void) | null = null;
  beforeEach(() => {
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetTop");
    Object.defineProperty(HTMLElement.prototype, "offsetTop", {
      configurable: true,
      get(this: HTMLElement) {
        return this.parentElement ? Array.from(this.parentElement.children).indexOf(this) * 48 : 0;
      },
    });
    const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", { configurable: true, get: () => 48 });
    restore = () => {
      if (original) Object.defineProperty(HTMLElement.prototype, "offsetTop", original);
      if (height) Object.defineProperty(HTMLElement.prototype, "offsetHeight", height);
    };
  });
  afterEach(() => restore?.());

  const moving = () => Array.from(document.querySelectorAll<HTMLElement>("tbody tr.isg-table__row.isg-move")).map((r) => r.dataset.rowKey);

  it("방향 버튼으로 정렬을 바꿔도 자리를 먼저 재어 행이 새 자리로 미끄러진다", async () => {
    const user = userEvent.setup();
    useStats({});
    renderScreen();
    expect(rowNames()).toEqual(["콜트", "팸", "불", "프랭크"]);
    await user.click(within(screen.getByRole("group", { name: "정렬" })).getByRole("button", { name: "내림차순" }));
    expect(rowNames()).not.toEqual(["콜트", "팸", "불", "프랭크"]);
    expect(moving().length).toBeGreaterThan(0);
  });

  it("정렬 셀렉트로 기준을 바꿔도 자리를 먼저 재어 행이 새 자리로 미끄러진다", async () => {
    const user = userEvent.setup();
    useStats({});
    renderScreen();
    await user.click(within(screen.getByRole("group", { name: "정렬" })).getByRole("combobox", { name: /정렬/ }));
    await user.click(screen.getByRole("option", { name: "이름" }));
    expect(rowNames()).not.toEqual(["콜트", "팸", "불", "프랭크"]);
    expect(moving().length).toBeGreaterThan(0);
  });
});
