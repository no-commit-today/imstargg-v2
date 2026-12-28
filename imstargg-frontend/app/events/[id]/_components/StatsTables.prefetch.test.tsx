import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import Link from "next/link";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import type { ReactElement } from "react";
import type { Brawler } from "@/domains/brawler/model";
import type { BattleEvent } from "@/domains/event/model";
import { DEFAULT_RANK_SORT, toRankRows } from "@/domains/statistics/rankRows";
import { DEFAULT_RESULT_SORT, joinResultRows } from "@/domains/statistics/resultRows";
import { toResultRowView } from "../_lib/resultRows";
import { MapHero } from "./MapHero";
import { RankStatsTable } from "./RankStatsTable";
import { ResultStatsTable } from "./ResultStatsTable";
import { STATS_TITLE_ID } from "./StatsParts";

/*
 * 표 행과 머리의 셋(브롤러 상세 링크)은 미리 받지 않는다(조정자 결정 2026-12-08, /brawlers 와 같다): 브롤러 상세는 첫 요청 때 만들어
 * 화면에 보이는 행(100명 남짓)마다 미리 받으면 쪽을 그만큼 만든다. BrawlersTable.prefetch.test.tsx 와 같은 방법:
 * Vitest 의 next/link 는 pages 라우터 Link 이고 RouterContext 의 router.prefetch 를 부른다. 운영 빌드에서만 돌아 NODE_ENV 를 바꾼다.
 */
afterEach(() => {
  vi.unstubAllEnvs();
});

const brawler = (id: number, name: string): Brawler => ({ id, name, rarity: "EPIC", role: "TANK", portraitImageUrl: null, pinImageUrl: null });
const COLT = brawler(16000001, "콜트");
const PAM = brawler(16000016, "팸");
const item = (b: Brawler) => ({ brawler: b, battleCount: 1000, pickRate: 0.05, winRate: 0.55, starPlayerRate: 0.1, tierScore: 60, tier: "A" as const, banRate: null });

function renderTable(control: string, table: ReactElement) {
  const prefetch = vi.fn(() => Promise.resolve());
  const router = { prefetch, locale: undefined, isLocaleDomain: false } as unknown as NextRouter;
  vi.stubEnv("NODE_ENV", "production");
  render(
    <RouterContext.Provider value={router}>
      <h2 id={STATS_TITLE_ID}>이벤트 통계</h2>
      <Link href={control}>대조</Link>
      {table}
    </RouterContext.Provider>,
  );
  return prefetch;
}
const hrefs = (spy: ReturnType<typeof vi.fn>) => spy.mock.calls.map((c) => (c as unknown[])[0]);

describe("이벤트 통계 표 — 행 링크 미리 받기", () => {
  it.each([
    [
      "결과형",
      "/control-result",
      <ResultStatsTable key="r" rows={joinResultRows([item(COLT), item(PAM)], [])} sort={DEFAULT_RESULT_SORT} onSort={() => {}} busy={false} showBan={false} />,
    ],
    [
      "순위형",
      "/control-rank",
      <RankStatsTable
        key="k"
        rows={toRankRows([
          { brawler: COLT, totalBattleCount: 900, averageRank: 3.1 },
          { brawler: PAM, totalBattleCount: 800, averageRank: 3.4 },
        ])}
        sort={DEFAULT_RANK_SORT}
        onSort={() => {}}
        busy={false}
      />,
    ],
  ])("%s: 화면에 보이는 행 링크를 미리 받지 않는다(같은 자리의 기본 링크는 미리 받는다)", async (_, control, table) => {
    const prefetch = renderTable(control, table);
    expect(within(screen.getByRole("table", { name: "이벤트 통계" })).getByRole("link", { name: "콜트" })).toHaveAttribute(
      "href",
      "/brawlers/16000001",
    );
    await waitFor(() => expect(prefetch).toHaveBeenCalledWith(control, control, expect.anything()));
    await new Promise((r) => setTimeout(r, 100));
    expect(hrefs(prefetch)).toEqual([control]);
  });
});

describe("머리의 브롤러 셋 — 링크 미리 받기", () => {
  it("미리 받지 않는다(경로의 '이벤트' 는 미리 받는다)", async () => {
    const event: BattleEvent = { id: 15001330, mode: null, mapName: "인기 급증", mapImageUrl: null };
    const brawlers = joinResultRows([item(COLT), item(PAM)], []).map(toResultRowView);
    const prefetch = renderTable(
      "/control-hero",
      <MapHero event={event} endTime={null} renderedAt={Date.now()} ranked={false} tracked brawlers={brawlers} />,
    );
    expect(within(screen.getByRole("region", { name: "인기 급증" })).getAllByRole("link")).toHaveLength(2);
    await waitFor(() => expect(hrefs(prefetch)).toEqual(expect.arrayContaining(["/control-hero", "/events"])));
    await new Promise((r) => setTimeout(r, 100));
    expect(hrefs(prefetch).sort()).toEqual(["/control-hero", "/events"]);
  });
});
