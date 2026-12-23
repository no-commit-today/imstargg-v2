import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import Link from "next/link";
import type { ReactElement } from "react";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import { toBrawlerRanking, toClubRanking, toPlayerRanking } from "@/domains/ranking/model";
import { renderWithProviders } from "../../../tests/setup/renderWithProviders";
import { BrawlerRankingScreen } from "./BrawlerRankingScreen";
import { ClubRankingScreen } from "./ClubRankingScreen";
import { PlayerRankingScreen } from "./PlayerRankingScreen";
import { topClubs, topPlayers, type SideRankings } from "../_lib/sideRankings";

/*
 * 랭킹 행과 옆 칸의 줄은 플레이어 · 클럽 상세(요청 때 그리는 쪽, 미리 받기마다 로더가 API 를 여럿 부른다)로 가서 미리 받지 않는다
 * (조정자 결정 2026-12-08). PlayerLinks.prefetch.test.tsx 와 같은 방법: Vitest 의 next/link 는 pages 라우터 Link 이고
 * RouterContext 의 router.prefetch 를 부른다. 운영 빌드에서만 돌아 NODE_ENV 를 바꾼다. 대조 링크가 미리 받는 것을 본 뒤 잰다.
 */
beforeEach(() => {
  window.history.replaceState(null, "", "/rankings");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const player = { tag: "#2PQ9L8YV", name: "별빛여우", nameColor: null, iconId: 28000000, iconImageUrl: null, clubName: "하늘 모임" };
const PLAYER_ROW = { country: "global", rank: 1, player, trophies: 80000, rankChange: null };
const CLUB_ROW = { country: "global", tag: "#Q0YL8P2GC", name: "하늘 모임", badgeId: 8000000, badgeImageUrl: null, trophies: 3200000, rank: 1, memberCount: 30, rankChange: null };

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
const hrefs = (spy: ReturnType<typeof vi.fn>) => spy.mock.calls.map((c) => String((c as unknown[])[0]));
/** 미리 받은 상세 주소. 탭과 '전체 보기' 가 가는 랭킹 쪽은 next/link 기본대로 둔다. */
const details = (spy: ReturnType<typeof vi.fn>) => hrefs(spy).filter((href) => /^\/(players|clubs)\//.test(href));

// next/link 는 한 번 미리 받은 주소를 다시 받지 않아(모듈 단위 기억) 테스트마다 다른 태그를 쓴다.
const sideOf = (playerTag: string, clubTag: string): SideRankings => {
  const row = toPlayerRanking({ ...PLAYER_ROW, player: { ...player, tag: playerTag, name: "옆칸여우" } });
  return { korea: topPlayers([row], "kr"), global: topPlayers([row], "global"), other: topClubs([toClubRanking({ ...CLUB_ROW, tag: clubTag, name: "옆칸 모임" })], "global", "클럽") };
};

describe("랭킹 행 · 옆 칸 줄 링크 미리 받기", () => {
  it("플레이어 랭킹 행(플레이어 상세)을 미리 받지 않는다", async () => {
    const prefetch = renderProd(<PlayerRankingScreen side={sideOf("#8LGCV2Q9", "#8LGCV2QY")} renderedAt={Date.now()} rankings={[toPlayerRanking(PLAYER_ROW)]} />, "/control-players");
    expect(screen.getByRole("link", { name: "1위 옆칸여우" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "별빛여우" })).toHaveAttribute("href", "/players/%232PQ9L8YV");
    await waitFor(() => expect(hrefs(prefetch)).toContain("/control-players"));
    await new Promise((r) => setTimeout(r, 200));
    expect(details(prefetch)).toEqual([]);
  });

  it("클럽 랭킹 행(클럽 상세)을 미리 받지 않는다", async () => {
    const prefetch = renderProd(<ClubRankingScreen side={sideOf("#8LGCV2QP", "#8LGCV2QR")} renderedAt={Date.now()} rankings={[toClubRanking(CLUB_ROW)]} />, "/control-clubs");
    expect(screen.getByRole("link", { name: "하늘 모임" })).toHaveAttribute("href", "/clubs/%23Q0YL8P2GC");
    await waitFor(() => expect(hrefs(prefetch)).toContain("/control-clubs"));
    await new Promise((r) => setTimeout(r, 200));
    expect(details(prefetch)).toEqual([]);
  });

  it("브롤러별 랭킹 행(플레이어 상세)을 미리 받지 않는다", async () => {
    const brawlers = [{ id: 16000000, name: "쉘리", rarity: "RARE" as const, role: "TANK" as const, portraitImageUrl: null, pinImageUrl: null }];
    const prefetch = renderProd(
      <BrawlerRankingScreen
        side={sideOf("#8LGCV2QU", "#8LGCV2QJ")}
        renderedAt={Date.now()}
        brawlers={brawlers}
        rankings={[toBrawlerRanking({ ...PLAYER_ROW, player: { ...player, tag: "#Y2R8QPL9C" }, brawlerId: 16000000 })]}
      />,
      "/control-brawlers",
    );
    expect(screen.getByRole("link", { name: "1위 옆칸여우" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "별빛여우" })).toHaveAttribute("href", "/players/%23Y2R8QPL9C");
    await waitFor(() => expect(hrefs(prefetch)).toContain("/control-brawlers"));
    await new Promise((r) => setTimeout(r, 200));
    expect(details(prefetch)).toEqual([]);
  });
});
