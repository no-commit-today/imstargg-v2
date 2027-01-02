import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../../../shared/tests/setup/msw";
import { playerMetadata } from "./playerMetadata";

const TAG = "#2LYV0CGPJ";
const ENC = "%232LYV0CGPJ";
const PLAYER = {
  tag: TAG,
  name: "방랑하는고래",
  nameColor: null,
  iconId: 1,
  trophies: 57493,
  highestTrophies: 1,
  expLevel: 1,
  expPoints: 1,
  qualifiedFromChampionshipChallenge: false,
  victories3vs3: 1,
  victoriesSolo: 1,
  victoriesDuo: 1,
  bestRoboRumbleTime: 0,
  bestTimeAsBigBrawler: 0,
  totalPrestigeLevel: 0,
  club: null,
};

function useApi(found: boolean) {
  const notFound = () => new HttpResponse(null, { status: 404 });
  server.use(
    http.get(`*/v1/players/${ENC}`, () => (found ? HttpResponse.json(PLAYER) : notFound())),
    http.get(`*/v1/players/${ENC}/renewal`, notFound),
    http.get(`*/v1/players/${ENC}/battles`, () => (found ? HttpResponse.json({ content: [], hasNext: false }) : notFound())),
    http.get(`*/v1/players/${ENC}/brawlers`, () => (found ? HttpResponse.json({ content: [] }) : notFound())),
    http.get("*/v1/brawlers", () => HttpResponse.json({ content: [] })),
    http.get(`*/v1/statistics/players/${ENC}/percentile`, () =>
      found ? HttpResponse.json({ trophy: null, ranked: null, brawlers: [] }) : notFound(),
    ),
  );
}

describe("playerMetadata", () => {
  it("배틀 탭: 이름 · 태그 제목, 그림은 같은 자리의 opengraph-image 파일(설정에 넣지 않는다)", async () => {
    useApi(true);
    const m = await playerMetadata(ENC, "battles");
    expect(m.title).toBe("방랑하는고래 (#2LYV0CGPJ) | ImStarGG");
    expect(m.alternates?.canonical).toMatch(/\/players\/%232LYV0CGPJ$/);
    expect(m.openGraph?.images).toBeUndefined();
  });

  it("브롤러 탭: 제목 · 주소는 브롤러 탭, 그림은 [tag] 자리의 같은 opengraph-image · twitter-image", async () => {
    useApi(true);
    const m = await playerMetadata(ENC, "brawlers");
    expect(m.title).toBe("방랑하는고래 (#2LYV0CGPJ) 브롤러 | ImStarGG");
    expect(m.alternates?.canonical).toMatch(/\/players\/%232LYV0CGPJ\/brawlers$/);
    expect(m.openGraph?.images).toEqual([{ url: "/players/%232LYV0CGPJ/opengraph-image", width: 1200, height: 630 }]);
    expect(m.twitter?.images).toEqual(["/players/%232LYV0CGPJ/twitter-image"]);
  });

  it("없는 플레이어는 색인하지 않는다", async () => {
    useApi(false);
    const m = await playerMetadata(ENC, "battles");
    expect(m.title).toBe("플레이어 기록이 아직 없어요 | ImStarGG");
    expect(m.robots).toEqual({ index: false, follow: false });
  });

  it("주소의 잘못된 태그는 부르지 않고 '게임에 없는 플레이어 태그예요' 제목 · 색인 안 함(두 탭)", async () => {
    for (const tab of ["battles", "brawlers"] as const) {
      const m = await playerMetadata("abc!", tab);
      expect(m.title).toBe("게임에 없는 플레이어 태그예요 | ImStarGG");
      expect(m.robots).toEqual({ index: false, follow: false });
    }
  });
});
