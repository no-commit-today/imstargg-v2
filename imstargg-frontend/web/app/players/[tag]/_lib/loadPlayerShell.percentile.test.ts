// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { delay, http, HttpResponse } from "msw";
import { server } from "../../../../../shared/tests/setup/msw";
import { loadPlayerShell, PERCENTILE_TIMEOUT_MS } from "./loadPlayerShell";

/*
 * 서버 환경(node)이라 apiFetch 의 기본 재시도(GET 2회)와 중단 신호가 살아 있다(jsdom 은 재시도 0 · 신호를 뗀다).
 * 백분위만 다르게 답하고 나머지 다섯은 정상 값이다. 넷 다 실패 경로라 실패마다 남는 경고 한 줄을 지켜본다.
 */

const TAG = "#2LYV0CGPJ";
const ENC = "%232LYV0CGPJ";

const BRAWLER = {
  id: 16000000,
  name: { ko: "쉘리", en: "SHELLY" },
  rarity: "STARTING_BRAWLER",
  role: "DAMAGE_DEALER",
  portraitImageUrl: null,
  pinImageUrl: null,
};
const PLAYER = {
  tag: TAG,
  name: "방랑하는고래",
  nameColor: null,
  iconId: 28000000,
  iconImageUrl: null,
  trophies: 57493,
  highestTrophies: 59976,
  expLevel: 352,
  expPoints: 1,
  qualifiedFromChampionshipChallenge: false,
  victories3vs3: 14830,
  victoriesSolo: 1843,
  victoriesDuo: 841,
  bestRoboRumbleTime: 0,
  bestTimeAsBigBrawler: 0,
  totalPrestigeLevel: 35,
  club: null,
};
const RENEWAL = {
  tag: TAG,
  status: "COMPLETED",
  progressing: false,
  canRenew: true,
  requestedAt: "2026-12-08T00:00:00Z",
  executedAt: null,
  renewedAt: "2026-12-08T00:00:09Z",
};

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  server.use(
    http.get(`*/v1/players/${ENC}`, () => HttpResponse.json(PLAYER)),
    http.get(`*/v1/players/${ENC}/renewal`, () => HttpResponse.json(RENEWAL)),
    http.get(`*/v1/players/${ENC}/battles`, () => HttpResponse.json({ content: [], hasNext: false })),
    http.get(`*/v1/players/${ENC}/brawlers`, () => HttpResponse.json({ content: [] })),
    http.get("*/v1/brawlers", () => HttpResponse.json({ content: [BRAWLER] })),
  );
});

// Vitest 3 부터 이미 spy 인 메서드에 spyOn 하면 같은 spy 를 돌려줘 호출 기록이 이어진다
afterEach(() => {
  vi.restoreAllMocks();
});

/** 실패마다 남는 경고 한 줄. 무엇이 실패했는지 가르는 글자가 들어 있다. */
function expectOneWarning(...parts: string[]) {
  expect(console.warn).toHaveBeenCalledTimes(1);
  const line = String(vi.mocked(console.warn).mock.calls[0][0]);
  expect(line).toContain("백분위");
  for (const part of parts) expect(line).toContain(part);
}

describe("loadPlayerShell 의 백분위(서버 환경)", () => {
  it("백분위가 500 이어도 다시 시도하지 않는다", async () => {
    let n = 0;
    server.use(
      http.get(`*/v1/statistics/players/${ENC}/percentile`, () => {
        n += 1;
        return new HttpResponse(null, { status: 500 });
      }),
    );
    const shell = await loadPlayerShell(TAG);
    expect(n).toBe(1);
    expect(shell.type === "found" && shell.percentile).toBeNull();
    expectOneWarning("ServerError", "500");
  });

  it("백분위가 1초를 넘으면 기다리지 않고 값 없이 답한다", async () => {
    server.use(
      http.get(`*/v1/statistics/players/${ENC}/percentile`, async () => {
        await delay(PERCENTILE_TIMEOUT_MS * 3);
        return HttpResponse.json({ trophy: "64.20", ranked: null, brawlers: [] });
      }),
    );
    const shell = await loadPlayerShell(TAG);
    expect(shell.type === "found" && shell.percentile).toBeNull();
    expectOneWarning("NetworkError", "TimeoutError");
  });

  it("백분위가 JSON 이 아닌 200 이어도 쪽은 그대로이고 백분위만 없다", async () => {
    server.use(
      http.get(`*/v1/statistics/players/${ENC}/percentile`, () =>
        new HttpResponse("<html>gateway</html>", { status: 200, headers: { "Content-Type": "text/html" } }),
      ),
    );
    const shell = await loadPlayerShell(TAG);
    expect(shell.type).toBe("found");
    expect(shell.type === "found" && shell.percentile).toBeNull();
    expectOneWarning("SyntaxError");
  });

  it("백분위가 모양이 다른 200({})이어도 쪽은 그대로이고 백분위만 없다", async () => {
    server.use(http.get(`*/v1/statistics/players/${ENC}/percentile`, () => HttpResponse.json({})));
    const shell = await loadPlayerShell(TAG);
    expect(shell.type).toBe("found");
    expect(shell.type === "found" && shell.percentile).toBeNull();
    expectOneWarning("TypeError");
  });
});
