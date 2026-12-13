import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Link from "next/link";
import type { ReactElement } from "react";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import type { BattleResponse } from "@/domains/battle/dto";
import { toBattle } from "@/domains/battle/model";
import type { PlayerBrawler } from "@/domains/player/model";
import { toPlayerSeasonStats } from "@/domains/statistics/player";
import { renderWithProviders } from "../../../../tests/setup/renderWithProviders";
import { BattlesTab } from "./BattlesTab";
import { PlayerBrawlersScreen } from "./PlayerBrawlersScreen";

/*
 * 플레이어 · 클럽 · 브롤러 상세로 가는 목록 링크는 미리 받지 않는다(조정자 결정 2026-12-08): 플레이어 · 클럽은 요청 때 그리는 쪽이라
 * 미리 받기마다 로더가 API 를 부르고, 펼친 전투 하나에 플레이어 링크가 열 개 남짓이다. BrawlersTable.prefetch.test.tsx 와 같은 방법:
 * Vitest 의 next/link 는 pages 라우터 Link 이고 RouterContext 의 router.prefetch 를 부른다. 운영 빌드에서만 돌아 NODE_ENV 를 바꾼다.
 */
afterEach(() => {
  vi.unstubAllEnvs();
});

const TAG = "#2LYV0CGPJ";
const brawler = (id: number, ko: string) => ({ id, name: { ko, en: ko }, rarity: "EPIC", role: "TANK", portraitImageUrl: null, pinImageUrl: null });
const player = (tag: string, name: string, id: number) => ({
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
    [player(TAG, "나", 16000001), player("#MATE", "팀원", 16000016)],
    [player("#OPP", "상대", 16000020)],
  ] as BattleResponse["teams"],
};
const SOLO: BattleResponse = {
  ...VERSUS,
  battleTime: "2026-12-07T22:00:00.000Z",
  mode: "SOLO_SHOWDOWN",
  result: null,
  rank: 1,
  teams: [[player(TAG, "나", 16000001)], [player("#S2", "쇼다운", 16000002)]] as BattleResponse["teams"],
};

function renderProd(ui: ReactElement, control: string) {
  const prefetch = vi.fn(() => Promise.resolve());
  const router = { prefetch, locale: undefined, isLocaleDomain: false } as unknown as NextRouter;
  vi.stubEnv("NODE_ENV", "production");
  renderWithProviders(
    <RouterContext.Provider value={router}>
      <Link href={control}>대조</Link>
      {ui}
    </RouterContext.Provider>,
  );
  return prefetch;
}
const hrefs = (spy: ReturnType<typeof vi.fn>) => spy.mock.calls.map((c) => (c as unknown[])[0]);

describe("플레이어 화면의 목록 링크 미리 받기", () => {
  it("배틀 탭: 많이 쓴 브롤러 · 펼친 팀 카드 · 쇼다운 순위 카드의 링크를 미리 받지 않는다", async () => {
    const user = userEvent.setup();
    const prefetch = renderProd(
      <BattlesTab tag={TAG} firstPage={{ content: [VERSUS, SOLO].map(toBattle), hasNext: false }} />,
      "/control-battles",
    );
    for (const toggle of screen.getAllByRole("button", { name: /팀 상세$/ })) await user.click(toggle);
    expect(screen.getAllByRole("link", { name: "팀원" })[0]).toHaveAttribute("href", "/players/%23MATE");
    expect(screen.getByRole("link", { name: "쇼다운" })).toHaveAttribute("href", "/players/%23S2");
    expect(screen.getByRole("link", { name: /b16000001/ })).toHaveAttribute("href", "/brawlers/16000001");

    await waitFor(() => expect(hrefs(prefetch)).toContain("/control-battles"));
    await new Promise((r) => setTimeout(r, 200));
    expect(hrefs(prefetch)).toEqual(["/control-battles"]);
  });

  it("브롤러 탭: 보유 브롤러 행 링크를 미리 받지 않는다", async () => {
    const owned: PlayerBrawler = {
      brawler: { id: 16000001, name: "콜트", rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: null, pinImageUrl: null },
      power: 11,
      rank: 20,
      trophies: 900,
      highestTrophies: 950,
      prestigeLevel: 0,
      gadgets: [],
      gears: [],
      starPowers: [],
      hyperCharge: null,
      buffies: null,
    };
    const prefetch = renderProd(
      <PlayerBrawlersScreen
        tag={TAG}
        owned={[owned]}
        brawlPassSeasons={[31]}
        rankedSeasons={[]}
        stats={{ season: 31, value: toPlayerSeasonStats({ startBattleDate: "a", endBattleDate: "b", totalBattleCount: 0, items: [] }) }}
        trophyPercentiles={{}}
      />,
      "/control-owned",
    );
    expect(screen.getByRole("link", { name: "콜트" })).toHaveAttribute("href", "/brawlers/16000001");
    await waitFor(() => expect(hrefs(prefetch)).toContain("/control-owned"));
    await new Promise((r) => setTimeout(r, 200));
    expect(hrefs(prefetch)).toEqual(["/control-owned"]);
  });
});
