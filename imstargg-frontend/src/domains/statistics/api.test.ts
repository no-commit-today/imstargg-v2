import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../tests/setup/msw";
import { playerSeasonStats, statsApi } from "@/domains/statistics/api";

const TAG = "#2LYV0CGPJ";
const BODY = { totalBattleCount: 0, content: [] };

/** 플레이어 시즌 통계 주소 아래 요청을 모두 받아 돌려준다. */
function useApi() {
  const calls: URL[] = [];
  server.use(
    http.get("*/v1/statistics/players/:tag/brawler/*", ({ request }) => {
      calls.push(new URL(request.url));
      return HttpResponse.json(BODY);
    }),
  );
  return calls;
}

describe("플레이어 시즌 통계", () => {
  it("trophy 는 brawler/ranked?seasonNumber= 를 부른다(태그는 %23 으로)", async () => {
    const calls = useApi();
    await expect(playerSeasonStats(TAG, "trophy", 32)).resolves.toEqual(BODY);
    expect(calls).toHaveLength(1);
    expect(calls[0].pathname).toBe("/v1/statistics/players/%232LYV0CGPJ/brawler/ranked");
    expect(Object.fromEntries(calls[0].searchParams)).toEqual({ seasonNumber: "32" });
  });

  it("ranked 는 brawler/solo-ranked?seasonId= 를 부른다", async () => {
    const calls = useApi();
    await playerSeasonStats(TAG, "ranked", 7);
    expect(calls).toHaveLength(1);
    expect(calls[0].pathname).toBe("/v1/statistics/players/%232LYV0CGPJ/brawler/solo-ranked");
    expect(Object.fromEntries(calls[0].searchParams)).toEqual({ seasonId: "7" });
  });
});

describe("플레이어 백분위", () => {
  it("playerPercentile 은 태그를 주소에 맞게 바꿔 percentile 을 부른다", async () => {
    const paths: string[] = [];
    server.use(
      http.get("*/v1/statistics/players/:tag/percentile", ({ request }) => {
        paths.push(new URL(request.url).pathname);
        return HttpResponse.json({ trophy: "64.20", ranked: null, brawlers: [{ brawlerId: 16000000, trophy: "10.00" }] });
      }),
    );
    const res = await statsApi.playerPercentile("#2LYV0CGPJ");
    expect(paths).toEqual(["/v1/statistics/players/%232LYV0CGPJ/percentile"]);
    expect(res).toEqual({ trophy: "64.20", ranked: null, brawlers: [{ brawlerId: 16000000, trophy: "10.00" }] });
  });
});
