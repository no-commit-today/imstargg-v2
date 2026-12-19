import { describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import type { BattleResponse } from "@/domains/battle/dto";
import { toBattle } from "@/domains/battle/model";
import { hydrateAt } from "../../../../tests/setup/hydrateAt";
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

function versus(i: number, result: "VICTORY" | "DEFEAT" | "DRAW", over: Partial<BattleResponse> = {}): BattleResponse {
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
    expect(summary).toHaveTextContent("최근 4전투 · 3승 1패 · 트로피 +9"); // -6 + (경쟁전 없음) + 8 + 7
    expect(within(summary).getByRole("img", { name: "최근 4전투 승률 75%, 3승 1패" })).toBeInTheDocument();
    expect(within(summary).getByRole("list", { name: "역할별 전투 수" })).toBeInTheDocument();
    const list = screen.getByRole("region", { name: "최근 전투" });
    expect(within(list).getAllByRole("listitem").filter((li) => li.classList.contains("isg-result-row"))).toHaveLength(4);
    expect(rows()).toHaveLength(4);
    expect(within(list).getAllByText("암석 광산").length).toBeGreaterThan(0);
    expect(within(list).getAllByText("패배")[0]).toHaveClass("isg-result--defeat");
    expect(within(list).getByText("#2")).toHaveClass("isg-result--rank");
    expect(within(list).getAllByText("경쟁전").length).toBeGreaterThan(0);
    expect(within(list).getByText("솔로 · 10명")).toBeInTheDocument();
    // 모드별 승률은 1024 경계로 두 벌(사이드 카드 · 접는 카드).
    expect(screen.getAllByRole("heading", { name: "모드별 승률" })).toHaveLength(2);
    expect(calls).toHaveLength(0);
  });

  it("무승부가 있으면 승패 사이에 적고, 모두 무승부면 도넛은 패배 색이 아닌 빈 고리다", () => {
    useMore([]);
    const { unmount } = renderWithProviders(<BattlesTab tag={TAG} firstPage={page([versus(1, "VICTORY"), versus(2, "DRAW"), versus(3, "DEFEAT")], false)} />);
    expect(screen.getByRole("img", { name: "최근 3전투 승률 50%, 1승 1무 1패" }).querySelector(".isg-donut__defeat")).not.toBeNull();
    unmount();
    renderWithProviders(<BattlesTab tag={TAG} firstPage={page([versus(1, "DRAW")], false)} />);
    const donut = screen.getByRole("img", { name: "최근 1전투, 0승 1무 0패" });
    expect(donut.querySelector(".isg-donut__track")).not.toBeNull();
    expect(donut.querySelector(".isg-donut__defeat")).toBeNull();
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

  it("더 보기 실패 뒤 다시 시도가 성공하고 다음 쪽이 더 있으면 포커스가 사라진 [다시 시도] 자리의 [더 보기]로 간다", async () => {
    const user = userEvent.setup();
    useMore([{ status: 400 }, { wait: 100, body: { content: [versus(40, "VICTORY")], hasNext: true } }]);
    renderWithProviders(<BattlesTab tag={TAG} firstPage={page(FIRST, true)} />);
    await user.click(screen.getByRole("button", { name: "더 보기" }));
    const retry = await screen.findByRole("button", { name: "다시 시도" });
    await waitFor(() => expect(retry).toHaveFocus());
    await user.click(retry);
    await waitFor(() => expect(rows()).toHaveLength(5));
    expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
    expect(screen.getByRole("button", { name: "더 보기" })).toHaveFocus();
  });

  it("평범한 더 보기가 성공하면 포커스를 옮기지 않는다(받는 동안 옮긴 포커스를 빼앗지 않는다)", async () => {
    const user = userEvent.setup();
    useMore([{ wait: 100, body: { content: [versus(40, "VICTORY")], hasNext: true } }]);
    renderWithProviders(<BattlesTab tag={TAG} firstPage={page(FIRST, true)} />);
    await user.click(screen.getByRole("button", { name: "더 보기" }));
    const row = rows()[0];
    row.focus();
    await waitFor(() => expect(rows()).toHaveLength(5));
    expect(row).toHaveFocus();
  });

  it("평범한 더 보기는 눌러도 단추에 포커스가 없는 브라우저(Safari)에서도 성공 뒤 [더 보기]로 포커스를 옮기지 않는다", async () => {
    const user = userEvent.setup();
    useMore([{ wait: 100, body: { content: [versus(40, "VICTORY")], hasNext: true } }]);
    renderWithProviders(<BattlesTab tag={TAG} firstPage={page(FIRST, true)} />);
    await user.click(screen.getByRole("button", { name: "더 보기" }));
    // Safari · iOS 는 단추를 눌러도 포커스를 주지 않는다: 포커스가 body 에 있다
    (document.activeElement as HTMLElement | null)?.blur();
    expect(document.activeElement).toBe(document.body);
    await waitFor(() => expect(rows()).toHaveLength(5));
    expect(screen.getByRole("button", { name: "더 보기" })).not.toHaveFocus();
    expect(document.activeElement).toBe(document.body);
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
    expect(within(theirs).getByText("스타플레이어")).toBeInTheDocument();
    expect(within(ours).queryByText("스타플레이어")).not.toBeInTheDocument();
    expect(within(theirs).getByText("840")).toBeInTheDocument();
  });

  it("접힌 행: 내가 스타플레이어였던 전투에만 파워 뒤에 별을 둔다", () => {
    useMore([]);
    renderWithProviders(<BattlesTab tag={TAG} firstPage={page([versus(0, "VICTORY", { starPlayerTag: TAG }), versus(1, "DEFEAT"), SOLO], false)} />);
    const marks = screen.getAllByText("스타플레이어");
    expect(marks).toHaveLength(1);
    expect(marks[0].closest("li")).toHaveAttribute("data-result", "victory");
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
    expect(list.querySelector('.isg-state[data-type="error"]')).not.toBeNull();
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
    // 다시 시도가 받은 첫 쪽으로 요약 · 모드별 승률도 그린다(서버 첫 쪽이 있을 때와 같은 글자)
    const summary = screen.getByRole("region", { name: "최근 25전투 요약" });
    expect(summary).toHaveTextContent("최근 4전투 · 3승 1패 · 트로피 +9"); // -6 + (경쟁전 없음) + 8 + 7
    expect(within(summary).getByRole("img", { name: "최근 4전투 승률 75%, 3승 1패" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { name: "모드별 승률" })).toHaveLength(2);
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
    expect(screen.queryByRole("region", { name: "최근 25전투 요약" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "모드별 승률" })).toBeNull();
  });

  it("서버 HTML 과 수화 첫 그림이 같다: 요약 · 모드별 승률이 서버 HTML 에 있고 알림 글자는 비어 있다", async () => {
    useMore([]);
    const at = Date.UTC(2026, 11, 7, 23, 5);
    const { container, serverHtml, errors } = await hydrateAt(() => <BattlesTab tag={TAG} firstPage={page(FIRST, true)} />, at, at);
    expect(serverHtml).toContain("최근 4전투 · ");
    expect(serverHtml).toContain("모드별 승률");
    expect(errors).toEqual([]);
    expect(container.innerHTML).toBe(serverHtml);
    expect(container.querySelector(".isg-sr[role='status']")).toBeEmptyDOMElement();
  });

  it("새 데이터를 받으면 'n분 전' 의 기준 시각을 다시 잡는다", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      // 첫 쪽의 맨 앞 전투가 23:00 이다. 23:05 에 그리고, 23:15 에 다시 받은 쪽에는 23:14 전투가 앞에 붙는다.
      const at = (h: number, m: number) => Date.UTC(2026, 11, 7, h, m);
      vi.setSystemTime(at(23, 5));
      useMore([{ body: { content: [versus(-14, "VICTORY"), ...FIRST], hasNext: false } }]);
      const { queryClient } = renderWithProviders(<BattlesTab tag={TAG} firstPage={page(FIRST, false)} />);
      expect(screen.getByRole("button", { name: "젬그랩 5분 전 팀 상세" })).toBeInTheDocument();

      vi.setSystemTime(at(23, 15));
      await act(() => queryClient.invalidateQueries());
      expect(await screen.findByRole("button", { name: "젬그랩 1분 전 팀 상세" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "젬그랩 15분 전 팀 상세" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "젬그랩 방금 전 팀 상세" })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("팀 상세 패널의 안쪽 상자가 펼침 움직임(isg-reveal)을 단다: 열 때마다 보이는 상자라 열림마다 다시 재생된다", async () => {
    const user = userEvent.setup();
    useMore([]);
    renderWithProviders(<BattlesTab tag={TAG} firstPage={page(FIRST, false)} />);
    const toggle = rows()[0];
    const panel = document.getElementById(toggle.getAttribute("aria-controls")!)!;
    expect(panel).not.toHaveClass("isg-reveal");
    await user.click(toggle);
    const inner = panel.firstElementChild;
    expect(inner).toHaveClass("isg-reveal");
    expect(within(inner as HTMLElement).getByRole("region", { name: "우리 팀 패배" })).toBeInTheDocument();
    // 접으면 패널만 숨고 안쪽은 남는다(다시 열면 hidden 이 풀리며 움직임이 다시 돈다)
    await user.click(toggle);
    expect(panel).toHaveAttribute("hidden");
    expect(panel.firstElementChild).toBe(inner);
  });

  describe("더 보기 알림(화면 밖 상태 글자)", () => {
    const moreStatus = () => screen.getByRole("region", { name: "최근 전투" }).querySelector(".isg-sr[role='status']");

    it("누른 더 보기가 성공하면 '전투 n개를 더 불러왔어요'(n = 붙은 수)를 알리고, 다시 누를 때 비운다", async () => {
      const user = userEvent.setup();
      useMore([
        { body: { content: [versus(40, "VICTORY"), versus(41, "DEFEAT")], hasNext: true } },
        { wait: 200, body: { content: [versus(42, "VICTORY")], hasNext: false } },
      ]);
      renderWithProviders(<BattlesTab tag={TAG} firstPage={page(FIRST, true)} />);
      const status = moreStatus();
      expect(status).toBeEmptyDOMElement();

      await user.click(screen.getByRole("button", { name: "더 보기" }));
      await waitFor(() => expect(status).toHaveTextContent("전투 2개를 더 불러왔어요"));
      expect(rows()).toHaveLength(6);

      await user.click(screen.getByRole("button", { name: "더 보기" }));
      expect(status).toBeEmptyDOMElement();
      await waitFor(() => expect(status).toHaveTextContent("전투 1개를 더 불러왔어요"));
      expect(rows()).toHaveLength(7);
      // 끝 글자로 바뀌어도 같은 자리에 남는다
      expect(moreStatus()).toBe(status);
    });

    it("실패하면 알리지 않고, 다시 시도가 성공하면 알린다", async () => {
      const user = userEvent.setup();
      useMore([{ status: 400 }, { body: { content: [versus(40, "VICTORY")], hasNext: false } }]);
      renderWithProviders(<BattlesTab tag={TAG} firstPage={page(FIRST, true)} />);
      await user.click(screen.getByRole("button", { name: "더 보기" }));
      expect(await screen.findByText("전투 기록을 불러오지 못했어요")).toBeInTheDocument();
      expect(moreStatus()).toBeEmptyDOMElement();
      await user.click(screen.getByRole("button", { name: "다시 시도" }));
      await waitFor(() => expect(moreStatus()).toHaveTextContent("전투 1개를 더 불러왔어요"));
    });

    it("붙은 전투가 없으면 알리지 않는다(끝 글자로 포커스가 간다)", async () => {
      const user = userEvent.setup();
      useMore([{ body: { content: [], hasNext: false } }]);
      renderWithProviders(<BattlesTab tag={TAG} firstPage={page(FIRST, true)} />);
      await user.click(screen.getByRole("button", { name: "더 보기" }));
      await waitFor(() => expect(screen.getByText("더 이상 기록이 없어요")).toHaveFocus());
      expect(moreStatus()).toBeEmptyDOMElement();
    });

    it("갱신 등으로 다시 받은 것은 알리지 않는다", async () => {
      useMore([{ body: { content: [versus(-5, "VICTORY"), ...FIRST], hasNext: false } }]);
      const { queryClient } = renderWithProviders(<BattlesTab tag={TAG} firstPage={page(FIRST, true)} />);
      await act(() => queryClient.invalidateQueries());
      await waitFor(() => expect(rows()).toHaveLength(5));
      expect(moreStatus()).toBeEmptyDOMElement();
    });
  });
});
