import { afterEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../../shared/tests/setup/msw";
import { loadEventsPage } from "./loadEventsPage";

const mode = (id: number, ko: string, resultType: "RESULT" | "RANK" | null, colorKey: string | null = null) => ({
  id,
  name: { ko, en: ko },
  iconImageUrl: `https://cdn.test/mode/${id}.webp`,
  resultType,
  colorKey,
});
const event = (id: number, map: string, m: ReturnType<typeof mode> | null) => ({
  id,
  mode: m,
  mapName: { ko: map },
  brawlStarsMapName: null,
  mapImageUrl: `https://cdn.test/map/${id}.webp`,
});
const BALL = mode(5, "브롤볼", "RESULT", "brawl-ball");
const HEIST = mode(2, "하이스트", "RESULT");
const ROTATION = {
  content: [
    { event: event(15001330, "인기 급증", BALL), startTime: "2026-12-05T08:00:00Z", endTime: "2026-12-06T08:00:00Z" },
  ],
};
const RANKED = { content: [event(15000053, "뜨거운 감자", HEIST)] };

function useApi(opts: { rotationStatus?: number; rankedStatus?: number } = {}) {
  server.use(
    http.get("*/v1/events/rotation", () =>
      opts.rotationStatus ? new HttpResponse(null, { status: opts.rotationStatus }) : HttpResponse.json(ROTATION),
    ),
    http.get("*/v1/events/ranked", () =>
      opts.rankedStatus ? new HttpResponse(null, { status: opts.rankedStatus }) : HttpResponse.json(RANKED),
    ),
  );
}

afterEach(() => vi.restoreAllMocks());

describe("loadEventsPage", () => {
  it("로테이션(받은 순서 그대로)과 경쟁전 맵, 그린 시각을 돌려준다", async () => {
    useApi();
    const before = Date.now();
    const data = await loadEventsPage();

    expect(data.rotation).toEqual([
      {
        event: {
          id: 15001330,
          mode: { id: 5, name: "브롤볼", iconImageUrl: "https://cdn.test/mode/5.webp", resultType: "RESULT", colorKey: "brawl-ball" },
          mapName: "인기 급증",
          mapImageUrl: "https://cdn.test/map/15001330.webp",
        },
        startTime: "2026-12-05T08:00:00Z",
        endTime: "2026-12-06T08:00:00Z",
      },
    ]);
    expect(data.ranked.map((e) => [e.id, e.mapName, e.mode?.name])).toEqual([[15000053, "뜨거운 감자", "하이스트"]]);
    expect(data.renderedAt).toBeGreaterThanOrEqual(before);
    expect(data.renderedAt).toBeLessThanOrEqual(Date.now());
  });

  it("경쟁전 맵이 실패하면 빈 목록으로 그린다(rankedOrEmpty)", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    useApi({ rankedStatus: 500 });
    const data = await loadEventsPage();
    expect(data.rotation).toHaveLength(1);
    expect(data.ranked).toEqual([]);
  });

  // 서버 GET 은 다시 시도한 뒤에도 실패하면 던진다: 빌드 · 다시 그리기가 실패해 앞 쪽이 그대로 남는다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절).
  it("로테이션이 실패하면 던진다", async () => {
    useApi({ rotationStatus: 503 });
    await expect(loadEventsPage()).rejects.toThrow();
  });
});
