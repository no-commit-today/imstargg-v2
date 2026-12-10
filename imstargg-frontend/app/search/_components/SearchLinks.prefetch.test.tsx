import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import Link from "next/link";
import type { ReactElement } from "react";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import type { SearchView } from "@/features/search/runSearch";
import { renderWithRouter } from "../../../tests/setup/nextRouter";
import { SearchScreen } from "./SearchScreen";

/*
 * 검색 결과 줄은 미리 받지 않는다(조정자 결정 2026-12-08): 플레이어 · 클럽 상세는 요청 때 그리는 쪽이라 미리 받기마다 로더가
 * API 를 여럿 부르고, 브롤러 · 이벤트 상세도 첫 요청 때 만든다. PlayerLinks.prefetch.test.tsx 와 같은 방법(운영 모드 ·
 * pages Link 의 router.prefetch). next/link 는 한 번 받은 주소를 다시 받지 않아 테스트마다 다른 주소를 쓴다.
 */
beforeEach(() => {
  window.history.replaceState(null, "", "/search");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

function renderProd(ui: ReactElement, control: string) {
  const prefetch = vi.fn(() => Promise.resolve());
  const router = { prefetch, locale: undefined, isLocaleDomain: false } as unknown as NextRouter;
  vi.stubEnv("NODE_ENV", "production");
  renderWithRouter(
    <RouterContext.Provider value={router}>
      <Link href={control}>대조</Link>
      {ui}
    </RouterContext.Provider>,
  );
  return prefetch;
}
const hrefs = (spy: ReturnType<typeof vi.fn>) => spy.mock.calls.map((c) => (c as unknown[])[0]);

const base = {
  tag: null,
  loadable: { player: false, club: false },
  empty: false,
} as const;

describe("통합 검색 결과 줄 미리 받기", () => {
  it("이름 검색: 플레이어 · 클럽 · 브롤러 · 이벤트 줄을 미리 받지 않는다", async () => {
    const view: SearchView = {
      ...base,
      query: "콜트",
      mode: "name",
      players: {
        status: "ok",
        hasMore: false,
        items: [
          {
            tag: "#Y2R8QPL9C",
            name: "콜트",
            nameColor: null,
            iconId: 1,
            iconImageUrl: null,
            trophies: 1,
            highestTrophies: 1,
            expLevel: 1,
            expPoints: 1,
            victories3vs3: 0,
            victoriesSolo: 0,
            victoriesDuo: 0,
            totalPrestigeLevel: 0,
            ranked: null,
            fame: null,
            club: null,
          },
        ],
      },
      clubs: {
        status: "ok",
        hasMore: false,
        items: [{ tag: "#2PQ9L8YV", name: "콜트 연구회", description: "", type: "OPEN", badgeId: 1, badgeImageUrl: null, requiredTrophies: 0, trophies: 1, members: [] }],
      },
      brawlers: {
        status: "ok",
        hasMore: false,
        items: [{ brawler: { id: 16000001, name: "콜트", rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: null, pinImageUrl: null }, tier: "S", winRate: 0.5 }],
      },
      events: {
        status: "ok",
        hasMore: false,
        items: [{ id: 15000001, mode: { id: 2, name: "하이스트", iconImageUrl: null, resultType: "RESULT", colorKey: "heist" }, mapName: "콜트 금고", mapImageUrl: null }],
      },
    };
    const prefetch = renderProd(<SearchScreen view={view} />, "/control-name");
    expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(
      expect.arrayContaining(["/players/%23Y2R8QPL9C", "/clubs/%232PQ9L8YV", "/brawlers/16000001", "/events/15000001"]),
    );
    await waitFor(() => expect(hrefs(prefetch)).toContain("/control-name"));
    await new Promise((r) => setTimeout(r, 200));
    expect(hrefs(prefetch)).toEqual(["/control-name"]);
  });

  it("#태그: '불러오기' 줄(플레이어 · 클럽 상세)을 미리 받지 않는다", async () => {
    const view: SearchView = {
      ...base,
      query: "#LLVVG29P",
      mode: "tag",
      tag: "#LLVVG29P",
      players: { status: "ok", items: [], hasMore: false },
      clubs: { status: "ok", items: [], hasMore: false },
      brawlers: { status: "hidden" },
      events: { status: "hidden" },
      loadable: { player: true, club: true },
    };
    const prefetch = renderProd(<SearchScreen view={view} />, "/control-tag");
    expect(screen.getByRole("link", { name: "#LLVVG29P 플레이어 불러오기" })).toHaveAttribute("href", "/players/%23LLVVG29P");
    expect(screen.getByRole("link", { name: "#LLVVG29P 클럽 불러오기" })).toHaveAttribute("href", "/clubs/%23LLVVG29P");
    await waitFor(() => expect(hrefs(prefetch)).toContain("/control-tag"));
    await new Promise((r) => setTimeout(r, 200));
    expect(hrefs(prefetch)).toEqual(["/control-tag"]);
  });
});
