import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../setup/msw";
import { loadStatsPatches } from "@app/_lib/loadStatsPatches";

describe("loadStatsPatches", () => {
  it("패치 목록을 받는다", async () => {
    server.use(
      http.get("*/v1/statistics/patches", () =>
        HttpResponse.json({
          content: [
            { patchDate: "2026-11-11", lastBattleAt: "2026-11-16T05:00:00Z" },
            { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T05:00:00Z" },
          ],
        }),
      ),
    );

    expect(await loadStatsPatches()).toEqual([
      { patchDate: "2026-11-11", lastBattleAt: "2026-11-16T05:00:00Z" },
      { patchDate: "2026-11-03", lastBattleAt: "2026-11-10T05:00:00Z" },
    ]);
  });

  it("응답이 500 이면 빈 목록이다", async () => {
    server.use(
      http.get("*/v1/statistics/patches", () => new HttpResponse(null, { status: 500 })),
    );

    expect(await loadStatsPatches()).toEqual([]);
  });

  it("네트워크 오류면 빈 목록이다", async () => {
    server.use(http.get("*/v1/statistics/patches", () => HttpResponse.error()));

    expect(await loadStatsPatches()).toEqual([]);
  });
});
