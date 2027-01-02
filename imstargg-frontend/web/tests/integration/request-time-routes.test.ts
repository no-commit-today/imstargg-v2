import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import nextConfig from "../../next.config";
import * as homePage from "../../app/page";
import { loadHomePage } from "../../app/_lib/loadHomePage";
import sitemap, * as sitemapFile from "../../app/sitemap";
import * as brawlersPage from "../../app/brawlers/page";
import { loadBrawlersPage } from "../../app/brawlers/_lib/loadBrawlersPage";
import * as eventsPage from "../../app/events/page";
import { loadEventsPage } from "../../app/events/_lib/loadEventsPage";
import * as brawlerRankingsPage from "../../app/rankings/brawlers/page";
import * as clubRankingsPage from "../../app/rankings/clubs/page";
import * as playerRankingsPage from "../../app/rankings/page";
import { loadBrawlerRankingPage, loadClubRankingPage, loadPlayerRankingPage } from "../../app/rankings/_lib/loadRankings";
import { server } from "../../../shared/tests/setup/msw";

/*
 * 홈 · 목록 · 랭킹 · 사이트맵은 빌드 때 만들어 두지 않고 요청 때 그려 CDN 에만 잠깐 둔다(이슈 #238). Amplify 는 인스턴스마다 Next 캐시를
 * 따로 갖고 새 인스턴스는 빌드 산출물부터 시작해, 빌드 때 만든 HTML 이나 인스턴스에 남은 fetch 캐시가 있으면 낡은 값이 다시 나간다.
 * 셋이 함께여야 값의 나이가 CDN 시간 안에 든다: 요청 때 그리기 · fetch 캐시 안 쓰기 · CDN 헤더. 한 주소에서 하나라도 빠지면 여기서 짚는다.
 */
const ROUTES: { source: string; file: object; load: () => Promise<unknown> }[] = [
  { source: "/", file: homePage, load: loadHomePage },
  { source: "/brawlers", file: brawlersPage, load: loadBrawlersPage },
  { source: "/events", file: eventsPage, load: loadEventsPage },
  { source: "/rankings", file: playerRankingsPage, load: loadPlayerRankingPage },
  { source: "/rankings/clubs", file: clubRankingsPage, load: loadClubRankingPage },
  { source: "/rankings/brawlers", file: brawlerRankingsPage, load: loadBrawlerRankingPage },
  { source: "/sitemap.xml", file: sitemapFile, load: sitemap },
];

const BRAWLER = { id: 16000000, name: { ko: "쉘리" }, rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: null, pinImageUrl: null };

beforeEach(() => {
  const empty = () => HttpResponse.json({ content: [] });
  server.use(
    http.get("*/v1/brawlers", () => HttpResponse.json({ content: [BRAWLER] })),
    http.get("*/v1/statistics/patches", () =>
      HttpResponse.json({ content: [{ patchDate: "2026-11-11", lastBattleAt: "2026-12-05T23:50:26Z" }] }),
    ),
    http.get("*/v1/statistics/brawler/result", () => HttpResponse.json({ totalBattleCount: 0, items: [] })),
    http.get("*/v1/events/rotation", empty),
    http.get("*/v1/events/ranked", empty),
    http.get("*/v1/ranking/players", empty),
    http.get("*/v1/ranking/clubs", empty),
    http.get("*/v1/ranking/brawlers/:id", empty),
  );
});

afterEach(() => vi.restoreAllMocks());

describe("요청 때 그리고 CDN 에만 두는 주소", () => {
  it("CDN 에 60초, 그 뒤 60초는 앞 값을 내보내며 다시 받는다(길어야 약 2분)", async () => {
    expect(await nextConfig.headers?.()).toEqual(
      ROUTES.map(({ source }) => ({
        source,
        headers: [{ key: "Cache-Control", value: "s-maxage=60, stale-while-revalidate=60" }],
      })),
    );
  });

  describe.each(ROUTES)("$source", ({ file, load }) => {
    it("빌드 때 만들어 두지 않는다", () => {
      expect(file).toMatchObject({ dynamic: "force-dynamic" });
      expect(file).not.toHaveProperty("revalidate");
    });

    it("첫 데이터를 모두 fetch 캐시 없이 받는다", async () => {
      const fetchSpy = vi.spyOn(globalThis, "fetch");
      await load();
      const inits = fetchSpy.mock.calls.map(([, init]) => init);
      expect(inits.length).toBeGreaterThan(0);
      for (const init of inits) expect(init).toMatchObject({ cache: "no-store", next: undefined });
    });
  });
});
