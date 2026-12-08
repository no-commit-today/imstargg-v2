import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import type { BattleResponse } from "@/domains/battle/dto";
import { toBattle } from "@/domains/battle/model";
import { server } from "../../../../tests/setup/msw";
import { renderWithProviders } from "../../../../tests/setup/renderWithProviders";
import { BattlesTab } from "./BattlesTab";

const TAG = "#2LYV0CGPJ";
const ENC = "%232LYV0CGPJ";

const brawler = (id: number, ko: string, role = "TANK") => ({
  id,
  name: { ko, en: ko },
  rarity: "EPIC",
  role,
  portraitImageUrl: `https://cdn.test/portrait/${id}.webp`,
  pinImageUrl: `https://cdn.test/pin/${id}.webp`,
});
const PAM = brawler(16000016, "팸", "SUPPORT");
const GALE = brawler(16000035, "게일", "SUPPORT");
const FRANK = brawler(16000020, "프랭크");
const BYRON = brawler(16000042, "바이런", "SUPPORT");

const player = (tag: string, name: string, b: ReturnType<typeof brawler>, trophies: number | null = 800) => ({
  tag,
  name,
  rankedRank: null,
  brawler: { brawler: b, power: 11, trophies, trophyChange: null },
});
const GEM = { id: 15000007, mode: { id: 0, name: { ko: "젬그랩" }, iconImageUrl: null, resultType: "RESULT" }, mapName: { ko: "암석 광산" }, brawlStarsMapName: null, mapImageUrl: null };
const SHOWDOWN = { id: 15000959, mode: { id: 6, name: { ko: "솔로 쇼다운" }, iconImageUrl: null, resultType: "RANK" }, mapName: { ko: "플라잉 판타지" }, brawlStarsMapName: null, mapImageUrl: null };

function versus(i: number, result: "VICTORY" | "DEFEAT", over: Partial<BattleResponse> = {}): BattleResponse {
  return {
    battleTime: new Date(Date.UTC(2026, 11, 7, 23, 0) - i * 60_000).toISOString(),
    event: GEM as BattleResponse["event"],
    mode: "GEM_GRAB",
    type: "RANKED",
    result,
    duration: 118,
    starPlayerTag: "#OPP1",
    rank: null,
    trophyChange: result === "VICTORY" ? 8 : -6,
    teams: [
      [player(TAG, "방랑하는고래", PAM, 812), player("#MATE", "다람쥐", GALE)],
      [player("#OPP1", "Kairos", FRANK, 840), player("#OPP2", "루미", BYRON, null)],
    ] as BattleResponse["teams"],
    ...over,
  };
}
const SOLO: BattleResponse = {
  ...versus(30, "VICTORY"),
  event: SHOWDOWN as BattleResponse["event"],
  mode: "SOLO_SHOWDOWN",
  result: null,
  rank: 2,
  trophyChange: 7,
  teams: Array.from({ length: 10 }, (_, i) => [i === 1 ? player(TAG, "방랑하는고래", PAM) : player(`#S${i}`, `쇼다운${i}`, FRANK)]) as BattleResponse["teams"],
};

const FIRST = [versus(0, "DEFEAT"), versus(1, "VICTORY", { type: "SOLO_RANKED", trophyChange: null }), versus(2, "VICTORY"), SOLO];
const page = (list: BattleResponse[], hasNext: boolean) => ({ content: list.map(toBattle), hasNext });

type More = { status?: number; wait?: number; body?: { content: BattleResponse[]; hasNext: boolean } };

/** 더 보기(offset 25) 요청을 센다. 차례대로 replies 를 낸다. */
function useMore(replies: More[]) {
  const calls: URLSearchParams[] = [];
  server.use(
    http.get(`*/v1/players/${ENC}/battles`, async ({ request }) => {
      const sp = new URL(request.url).searchParams;
      calls.push(sp);
      const r = replies[Math.min(calls.length - 1, replies.length - 1)] ?? {};
      if (r.wait) await delay(r.wait);
      return r.status ? new HttpResponse(null, { status: r.status }) : HttpResponse.json(r.body ?? { content: [], hasNext: false });
    }),
  );
  return calls;
}

const rows = () => screen.getAllByRole("button", { name: /팀 상세$/ });

describe("BattlesTab", () => {
  it("첫 그림은 서버의 첫 쪽: 요약 '최근 N전투 · W승 L패' · 전투 행 · 모드별 승률, 첫 렌더에 다시 부르지 않는다", () => {
    const calls = useMore([]);
    renderWithProviders(<BattlesTab tag={TAG} firstPage={page(FIRST, true)} />);
    const summary = screen.getByRole("region", { name: "최근 25전투 요약" });
    expect(summary).toHaveTextContent("최근 4전투 · 3승 1패");
    expect(within(summary).getByRole("img", { name: "최근 4전투 승률 75%, 3승 1패" })).toBeInTheDocument();
    expect(within(summary).getByRole("list", { name: "역할별 전투 수" })).toBeInTheDocument();
    const list = screen.getByRole("region", { name: "최근 전투" });
    expect(within(list).getAllByRole("listitem").filter((li) => li.classList.contains("isg-result-row"))).toHaveLength(4);
    expect(rows()).toHaveLength(4);
    expect(within(list).getAllByText("암석 광산").length).toBeGreaterThan(0);
    expect(within(list).getAllByText("패배")[0]).toHaveClass("isg-result--loss");
    expect(within(list).getByText("#2")).toHaveClass("isg-result--rank");
    expect(within(list).getAllByText("경쟁전").length).toBeGreaterThan(0);
    expect(within(list).getByText("솔로 · 10명")).toBeInTheDocument();
    // 모드별 승률은 1024 경계로 두 벌(사이드 카드 · 접는 카드).
    expect(screen.getAllByRole("heading", { name: "모드별 승률" })).toHaveLength(2);
    expect(calls).toHaveLength(0);
  });

  it("더 보기: 다음 쪽(offset 25)을 붙이고, 끝이면 '더 이상 기록이 없어요'", async () => {
    const user = userEvent.setup();
    const calls = useMore([{ body: { content: [versus(40, "VICTORY")], hasNext: false } }]);
    renderWithProviders(<BattlesTab tag={TAG} firstPage={page(FIRST, true)} />);
    await user.click(screen.getByRole("button", { name: "더 보기" }));
    await waitFor(() => expect(rows()).toHaveLength(5));
    expect(calls[0].get("offset")).toBe("25");
    expect(calls[0].get("limit")).toBe("25");
    expect(screen.queryByRole("button", { name: "더 보기" })).toBeNull();
    expect(screen.getByText("더 이상 기록이 없어요")).toBeInTheDocument();
  });

  it("더 보기 실패는 토스트 없이 목록 끝의 글자 + [다시 시도], 다시 시도가 붙인다", async () => {
    const user = userEvent.setup();
    const calls = useMore([{ status: 400 }, { wait: 100, body: { content: [versus(40, "VICTORY")], hasNext: false } }]);
    renderWithProviders(<BattlesTab tag={TAG} firstPage={page(FIRST, true)} />);
    await user.click(screen.getByRole("button", { name: "더 보기" }));
    expect(await screen.findByText("전투 기록을 불러오지 못했어요")).toBeInTheDocument();
    expect(rows()).toHaveLength(4);
    const retry = screen.getByRole("button", { name: "다시 시도" });
    await user.click(retry);
    // 다시 받는 동안 진행 중이고, 다시 눌러도 요청이 겹치지 않는다
    expect(retry).toHaveAttribute("aria-busy", "true");
    await user.click(retry);
    await waitFor(() => expect(rows()).toHaveLength(5));
    expect(calls).toHaveLength(2);
    expect(screen.queryByText("전투 기록을 불러오지 못했어요")).toBeNull();
  });

  it("받는 중에는 더 보기가 잠긴다(aria-busy)", async () => {
    const user = userEvent.setup();
    useMore([{ wait: 300, body: { content: [], hasNext: false } }]);
    renderWithProviders(<BattlesTab tag={TAG} firstPage={page(FIRST, true)} />);
    await user.click(screen.getByRole("button", { name: "더 보기" }));
    expect(screen.getByRole("button", { name: "더 보기" })).toHaveAttribute("aria-busy", "true");
    await screen.findByText("더 이상 기록이 없어요");
  });

  it("펼치면 팀 카드: 우리 팀(결과) · 상대 팀, 내 줄 · 스타, 플레이어 링크. 처음 펼칠 때 그린다", async () => {
    const user = userEvent.setup();
    useMore([]);
    renderWithProviders(<BattlesTab tag={TAG} firstPage={page(FIRST, false)} />);
    const toggle = rows()[0];
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    const panel = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    expect(panel).toHaveAttribute("hidden");
    expect(panel).toBeEmptyDOMElement();
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(panel).not.toHaveAttribute("hidden");
    const ours = within(panel).getByRole("region", { name: "우리 팀 패배" });
    const theirs = within(panel).getByRole("region", { name: "상대 팀 승리" });
    expect(within(ours).getByRole("link", { name: "방랑하는고래" })).toHaveAttribute("href", "/players/%232LYV0CGPJ");
    expect(within(ours).getByRole("link", { name: "방랑하는고래" }).closest("li")).toHaveAttribute("data-me");
    expect(within(theirs).getByText("스타")).toBeInTheDocument();
    expect(within(theirs).getByText("840")).toBeInTheDocument();
  });

  it("쇼다운을 펼치면 순위 카드 열 장, 내 카드 표시", async () => {
    const user = userEvent.setup();
    useMore([]);
    renderWithProviders(<BattlesTab tag={TAG} firstPage={page(FIRST, false)} />);
    const toggle = screen.getByRole("button", { name: /^솔로 쇼다운 .*팀 상세$/ });
    await user.click(toggle);
    const panel = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    const cards = within(panel).getAllByRole("listitem");
    expect(cards).toHaveLength(10);
    expect(cards[1]).toHaveAttribute("data-me");
    expect(cards[1]).toHaveTextContent("#2");
  });

  it("전투가 없으면 '최근 전투 기록이 없어요', 요약 · 모드별 승률 카드가 없다", () => {
    useMore([]);
    renderWithProviders(<BattlesTab tag={TAG} firstPage={page([], false)} />);
    expect(screen.getByText("최근 전투 기록이 없어요")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "최근 25전투 요약" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "모드별 승률" })).toBeNull();
    expect(screen.queryByText("더 이상 기록이 없어요")).toBeNull();
  });

  it("그리지 않는 것: 유형 칩 · 모드 셀렉트 · 처치 · 사망 · 피해량 · 밴", async () => {
    const user = userEvent.setup();
    useMore([]);
    renderWithProviders(<BattlesTab tag={TAG} firstPage={page(FIRST, false)} />);
    for (const toggle of rows()) await user.click(toggle);
    expect(screen.queryByRole("radiogroup", { name: "전투 유형" })).toBeNull();
    expect(screen.queryByText("전체 모드")).toBeNull();
    expect(screen.queryByText(/처치|사망|피해/)).toBeNull();
    expect(screen.queryByText("밴")).toBeNull();
  });

  // 서버가 전투 첫 쪽을 받지 못했으면(battles: null) 카드 안 상태다: 마운트에 다시 부르지 않고 [다시 시도] 로 받는다.
  it("첫 쪽이 없으면(서버 실패) 카드 안 '전투 기록을 불러오지 못했어요' + [다시 시도], 요약 · 모드별 승률 없음, 다시 시도가 받아 그린다", async () => {
    const user = userEvent.setup();
    const calls = useMore([{ wait: 100, body: { content: FIRST, hasNext: false } }]);
    renderWithProviders(<BattlesTab tag={TAG} firstPage={null} />);
    const list = screen.getByRole("region", { name: "최근 전투" });
    expect(within(list).getByText("전투 기록을 불러오지 못했어요")).toBeInTheDocument();
    expect(list.querySelector('.isg-state[data-kind="error"]')).not.toBeNull();
    expect(screen.queryByRole("region", { name: "최근 25전투 요약" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "모드별 승률" })).toBeNull();
    expect(screen.queryByText("최근 전투 기록이 없어요")).toBeNull();
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toHaveLength(0);

    const retry = within(list).getByRole("button", { name: "다시 시도" });
    await user.click(retry);
    expect(retry).toHaveAttribute("aria-busy", "true");
    await user.click(retry);
    await waitFor(() => expect(rows()).toHaveLength(4));
    expect(calls).toHaveLength(1);
    expect(calls[0].get("offset")).toBe("0");
    expect(screen.queryByText("전투 기록을 불러오지 못했어요")).toBeNull();
  });

  it("첫 쪽이 없을 때 [다시 시도] 도 실패하면 같은 상태로 남는다", async () => {
    const user = userEvent.setup();
    const calls = useMore([{ status: 500 }]);
    renderWithProviders(<BattlesTab tag={TAG} firstPage={null} />);
    await user.click(screen.getByRole("button", { name: "다시 시도" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    await waitFor(() => expect(screen.getByRole("button", { name: "다시 시도" })).not.toHaveAttribute("aria-busy", "true"));
    expect(screen.getByText("전투 기록을 불러오지 못했어요")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /팀 상세$/ })).toBeNull();
  });
});
