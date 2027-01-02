import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import Link from "next/link";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import type { Brawler } from "@/domains/brawler/model";
import { DEFAULT_BRAWLER_SORT, type BrawlerStatsRow } from "@/domains/statistics/brawlerRows";
import { server } from "../../../../shared/tests/setup/msw";
import { renderWithProviders } from "../../../tests/setup/renderWithProviders";
import { BrawlersTable } from "./BrawlersTable";

/*
 * 목록 행 링크는 미리 받지 않는다(조정자 결정 2026-12-08): 상세는 첫 요청 때 만들어, 화면에 보이는 행마다 미리 받으면
 * 쪽을 그만큼 만든다. next/link 의 미리 받기를 실제로 돌려 본다(src/ds/components/DataTable.prefetch.test.tsx 와 같은 방법):
 * Vitest 의 next/link 는 pages 라우터 Link 이고 RouterContext 의 router.prefetch 를 부른다. 운영 빌드에서만 돌아 NODE_ENV 를 바꾼다.
 */
afterEach(() => {
  vi.unstubAllEnvs();
});

const brawler = (id: number, name: string): Brawler => ({
  id,
  name,
  rarity: "EPIC",
  role: "TANK",
  portraitImageUrl: null,
  pinImageUrl: null,
});
const row = (b: Brawler): BrawlerStatsRow => ({ brawler: b, tier: "A", tierScore: 60, winRate: 0.55, pickRate: 0.05, starPlayerRate: 0.1, battleCount: 1000, banRate: null });

/**
 * 운영 모드로 목록 표를 그린다. 대조로 기본 링크(`control`)를 함께 둔다: 그것이 미리 받아지면 미리 받기가 돌고 있다.
 * next/link 는 한 번 미리 받은 주소를 모듈 안에 기억해 다시 받지 않으므로 시험마다 다른 대조 주소를 쓴다.
 */
function renderTable(control: string) {
  const prefetch = vi.fn(() => Promise.resolve());
  const router = { prefetch, locale: undefined, isLocaleDomain: false } as unknown as NextRouter;
  vi.stubEnv("NODE_ENV", "production");
  renderWithProviders(
    <RouterContext.Provider value={router}>
      <Link href={control}>대조</Link>
      <BrawlersTable
        rows={[row(brawler(16000001, "콜트")), row(brawler(16000016, "팸"))]}
        sort={DEFAULT_BRAWLER_SORT}
        onSort={() => {}}
        busy={false}
        statsFilter={{ tierRange: "TROPHY_1000_PLUS", patchDate: "2026-11-11" }}
        showBan={false}
      />
    </RouterContext.Provider>,
  );
  return prefetch;
}
const hrefs = (spy: ReturnType<typeof vi.fn>) => spy.mock.calls.map((c) => (c as unknown[])[0]);

describe("BrawlersTable — 행 링크 미리 받기", () => {
  it("화면에 보이는 행 링크를 미리 받지 않는다(같은 자리의 기본 링크는 미리 받는다)", async () => {
    const prefetch = renderTable("/control-rows");
    const table = screen.getByRole("table", { name: "브롤러 티어 표" });
    expect(within(table).getByRole("link", { name: "콜트" })).toHaveAttribute("href", "/brawlers/16000001");

    await waitFor(() => expect(prefetch).toHaveBeenCalledWith("/control-rows", "/control-rows", expect.anything()));
    await new Promise((r) => setTimeout(r, 100));
    expect(hrefs(prefetch)).toEqual(["/control-rows"]);
  });

  it("펼친 행의 '상대하기 어려운 브롤러' 핀 링크도 미리 받지 않는다", async () => {
    const enemy = (id: number, ko: string) => ({
      brawler: null,
      enemyBrawler: { id, name: { ko, en: ko }, rarity: "EPIC", role: "TANK", portraitImageUrl: null, pinImageUrl: null },
      battleCount: 2500,
      pickRate: 0.01,
      winRate: 0.4,
    });
    server.use(
      http.get("*/v1/statistics/brawler/enemy/result", () =>
        HttpResponse.json({ content: [enemy(16000002, "불"), enemy(16000020, "프랭크"), enemy(16000026, "비비")] }),
      ),
    );
    const user = userEvent.setup();
    const prefetch = renderTable("/control-pins");
    await user.click(screen.getByRole("button", { name: "콜트 더 보기" }));
    expect(await screen.findByRole("link", { name: "불" })).toHaveAttribute("href", "/brawlers/16000002");

    await waitFor(() => expect(hrefs(prefetch)).toContain("/control-pins"));
    await new Promise((r) => setTimeout(r, 200));
    expect(hrefs(prefetch)).toEqual(["/control-pins"]);
  });
});
