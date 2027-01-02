import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { fireEvent, screen } from "@testing-library/react";
import type { BattleResponse } from "@/domains/battle/dto";
import { toBattle } from "@/domains/battle/model";
import type { Player } from "@/domains/player/model";
import { isListOpen, takeListOpen } from "@/features/renewal/listOpen";
import { server } from "../../../../../shared/tests/setup/msw";
import { fakeRouter, RouterProvider } from "../../../../tests/setup/nextRouter";
import { renderWithPagesRouter } from "../../../../tests/setup/pagesRouter";
import { BattlesTab } from "./BattlesTab";
import { PlayerHeader } from "./PlayerHeader";

/* 전투 참가자와 머리의 클럽은 저장돼 있지 않으면 없음 화면이 저절로 불러온다(listOpen). 링크가 그 표시를 남기는지 본다. */

const TAG = "#2LYV0CGPJ";
const brawler = (id: number, ko: string) => ({ id, name: { ko, en: ko }, rarity: "EPIC", role: "TANK", portraitImageUrl: null, pinImageUrl: null });
const participant = (tag: string, name: string, id: number) => ({
  tag,
  name,
  rankedRank: null,
  brawler: { brawler: brawler(id, `b${id}`), power: 11, trophies: 800, trophyChange: null },
});
const VERSUS: BattleResponse = {
  battleTime: "2026-12-07T23:00:00.000Z",
  event: null,
  mode: "GEM_GRAB",
  type: "RANKED",
  result: "VICTORY",
  duration: 100,
  starPlayerTag: null,
  rank: null,
  trophyChange: 8,
  teams: [
    [participant(TAG, "나", 16000001), participant("#MATE", "팀원", 16000016)],
    [participant("#OPP", "상대", 16000020)],
  ] as BattleResponse["teams"],
};
const SOLO: BattleResponse = {
  ...VERSUS,
  battleTime: "2026-12-07T22:00:00.000Z",
  mode: "SOLO_SHOWDOWN",
  result: null,
  rank: 1,
  teams: [[participant(TAG, "나", 16000001)], [participant("#S2", "쇼다운", 16000002)]] as BattleResponse["teams"],
};

const PLAYER: Player = {
  tag: TAG,
  name: "방랑하는고래",
  nameColor: null,
  iconId: 28000000,
  iconImageUrl: null,
  trophies: 57493,
  highestTrophies: 59976,
  expLevel: 352,
  expPoints: 1,
  victories3vs3: 14830,
  victoriesSolo: 1843,
  victoriesDuo: 841,
  totalPrestigeLevel: 35,
  ranked: null,
  fame: null,
  club: { tag: "#CQRRY22LV", name: "푸른 하늘 모임" },
};

describe("플레이어 화면의 링크가 남기는 목록 표시", () => {
  it.each([
    ["팀 표의 우리 팀", VERSUS, "팀원", "#MATE"],
    ["팀 표의 상대 팀", VERSUS, "상대", "#OPP"],
    ["쇼다운 순위 카드", SOLO, "쇼다운", "#S2"],
  ])("펼친 전투 — %s", (_where, battle, name, tag) => {
    renderWithPagesRouter(<BattlesTab tag={TAG} firstPage={{ content: [toBattle(battle)], hasNext: false }} />);
    fireEvent.click(screen.getByRole("button", { name: /팀 상세$/ }));
    fireEvent.click(screen.getByRole("link", { name }));
    expect(isListOpen("player", tag)).toBe(true);
  });

  it("머리의 클럽(두 모양 모두)", () => {
    server.use(http.get("*/v1/players/:tag/renewal", () => new HttpResponse(null, { status: 404 })));
    renderWithPagesRouter(
      <RouterProvider router={fakeRouter()}>
        <PlayerHeader shell={{ type: "found", tag: TAG, player: PLAYER, renewal: null, battles: null, owned: [], brawlerCount: 0, percentile: null }} />
      </RouterProvider>,
    );
    const links = screen.getAllByRole("link", { name: "푸른 하늘 모임" });
    expect(links).toHaveLength(2);
    for (const link of links) {
      fireEvent.click(link);
      expect(takeListOpen("club", "#CQRRY22LV")).toBe(true);
    }
  });
});
