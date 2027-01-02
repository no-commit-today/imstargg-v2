import { afterEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../../../shared/tests/setup/msw";
import { loadPlayerShell } from "./loadPlayerShell";

const TAG = "#2LYV0CGPJ";
const ENC = "%232LYV0CGPJ";

const PLAYER = {
  tag: TAG,
  name: "방랑하는고래",
  nameColor: null,
  iconId: 28000000,
  iconImageUrl: "https://cdn.test/player/icon/28000000.webp",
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
  club: { tag: "#CQRRY22LV", name: "푸른 하늘 모임" },
};
const BRAWLER = {
  id: 16000000,
  name: { ko: "쉘리", en: "SHELLY" },
  rarity: "STARTING_BRAWLER",
  role: "DAMAGE_DEALER",
  portraitImageUrl: null,
  pinImageUrl: null,
};
const BATTLE = {
  battleTime: "2026-12-07T23:00:00.000Z",
  event: null,
  mode: "GEM_GRAB",
  type: "RANKED",
  result: "VICTORY",
  duration: 120,
  starPlayerTag: null,
  rank: null,
  trophyChange: 8,
  teams: [[{ tag: TAG, name: "방랑하는고래", rankedRank: null, brawler: { brawler: BRAWLER, power: 11, trophies: 900, trophyChange: 8 } }]],
};
const OWNED = {
  brawler: BRAWLER,
  power: 11,
  rank: 20,
  trophies: 900,
  highestTrophies: 950,
  prestigeLevel: 0,
  gadgets: [],
  gears: [],
  starPowers: [],
  hyperCharge: null,
  buffies: null,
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

const PERCENTILE = { trophy: "64.20", ranked: "0.35", brawlers: [{ brawlerId: BRAWLER.id, trophy: "10.00" }] };

type Opts = { player?: number; renewal?: number; battles?: number; owned?: number; list?: number; percentile?: number };

/** 상태 코드를 주면 그 응답, 아니면 정상 값. 받은 요청 주소를 돌려준다. */
function useApi(opts: Opts = {}) {
  const calls: URL[] = [];
  const reply = (status: number | undefined, body: Record<string, unknown>) => (status ? new HttpResponse(null, { status }) : HttpResponse.json(body));
  server.use(
    http.get(`*/v1/players/${ENC}`, ({ request }) => {
      calls.push(new URL(request.url));
      return reply(opts.player, PLAYER);
    }),
    http.get(`*/v1/players/${ENC}/renewal`, ({ request }) => {
      calls.push(new URL(request.url));
      return reply(opts.renewal, RENEWAL);
    }),
    http.get(`*/v1/players/${ENC}/battles`, ({ request }) => {
      calls.push(new URL(request.url));
      return reply(opts.battles, { content: [BATTLE], hasNext: true });
    }),
    http.get(`*/v1/players/${ENC}/brawlers`, ({ request }) => {
      calls.push(new URL(request.url));
      return reply(opts.owned, { content: [OWNED] });
    }),
    http.get("*/v1/brawlers", ({ request }) => {
      calls.push(new URL(request.url));
      return reply(opts.list, { content: [BRAWLER, { ...BRAWLER, id: 16000001 }, { ...BRAWLER, id: 16000002 }] });
    }),
    http.get(`*/v1/statistics/players/${ENC}/percentile`, ({ request }) => {
      calls.push(new URL(request.url));
      return reply(opts.percentile, PERCENTILE);
    }),
  );
  return calls;
}

describe("loadPlayerShell", () => {
  // Vitest 3 부터 이미 spy 인 메서드에 spyOn 하면 같은 spy 를 돌려줘 호출 기록이 이어진다
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("프로필 · 갱신 상태 · 전투 첫 쪽(25) · 보유 브롤러 · 브롤러 수를 한 번에 받는다", async () => {
    const calls = useApi();
    const shell = await loadPlayerShell("%232lyv0cgpj");
    expect(shell.type).toBe("found");
    if (shell.type !== "found") return;
    expect(shell.tag).toBe(TAG);
    expect(shell.player.name).toBe("방랑하는고래");
    expect(shell.renewal?.status).toBe("COMPLETED");
    expect(shell.battles?.content).toHaveLength(1);
    expect(shell.battles?.hasNext).toBe(true);
    expect(shell.battles?.content[0].teams[0][0].brawler.brawler?.name).toBe("쉘리");
    expect(shell.owned.map((o) => o.brawler?.id)).toEqual([16000000]);
    expect(shell.brawlerCount).toBe(3);
    const battles = calls.find((u) => u.pathname.endsWith("/battles"))!;
    expect(battles.searchParams.get("offset")).toBe("0");
    expect(battles.searchParams.get("limit")).toBe("25");
  });

  it("백분위를 프로필과 함께 받아 글자 그대로 싣고 경고를 남기지 않는다", async () => {
    const warn = vi.spyOn(console, "warn");
    const calls = useApi();
    const shell = await loadPlayerShell(TAG);
    expect(shell.type).toBe("found");
    if (shell.type !== "found") return;
    expect(shell.percentile).toEqual({ trophy: "64.20", ranked: "0.35", brawlerTrophies: { [BRAWLER.id]: "10.00" } });
    expect(calls.filter((u) => u.pathname.endsWith("/percentile"))).toHaveLength(1);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    [404, "NotFoundError"],
    [500, "ServerError"],
  ])("백분위가 %d 이어도 프로필은 그대로이고 백분위만 없다: 실패는 경고 한 줄(%s)로 남는다", async (status, errorName) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    useApi({ percentile: status });
    const shell = await loadPlayerShell(TAG);
    expect(shell.type).toBe("found");
    if (shell.type !== "found") return;
    expect(shell.percentile).toBeNull();
    expect(shell.player.tag).toBe(TAG);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("백분위"));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(errorName));
  });

  it("프로필 404 는 없음이다: 함께 404 인 전투 · 보유 브롤러 때문에 던지지 않고 갱신 상태를 넘긴다", async () => {
    useApi({ player: 404, battles: 404, owned: 404, renewal: 404 });
    const shell = await loadPlayerShell(TAG);
    expect(shell).toEqual({ type: "missing", tag: TAG, renewal: null });
  });

  it("프로필 404 라도 갱신 상태가 있으면 그대로 넘긴다(진행 중 · 게임에 없음)", async () => {
    useApi({ player: 404, battles: 404, owned: 404 });
    const shell = await loadPlayerShell(TAG);
    expect(shell.type).toBe("missing");
    expect(shell.renewal?.status).toBe("COMPLETED");
  });

  it("프로필이 있으면 전투 · 보유 브롤러의 404 는 빈 목록이다", async () => {
    useApi({ battles: 404, owned: 404 });
    const shell = await loadPlayerShell(TAG);
    if (shell.type !== "found") throw new Error("found 여야 한다");
    expect(shell.battles).toEqual({ content: [], hasNext: false });
    expect(shell.owned).toEqual([]);
  });

  // 전투 첫 쪽만은 카드 안 상태(보드 · DS 'battles-error')라 쪽 전체를 오류로 만들지 않는다: null 로 넘긴다('없음'과 다르다).
  it.each([400, 500])("전투 첫 쪽 실패(%i)는 던지지 않고 battles: null, 나머지는 그대로다", async (status) => {
    useApi({ battles: status });
    const shell = await loadPlayerShell(TAG);
    if (shell.type !== "found") throw new Error("found 여야 한다");
    expect(shell.battles).toBeNull();
    expect(shell.player.name).toBe("방랑하는고래");
    expect(shell.owned.map((o) => o.brawler?.id)).toEqual([16000000]);
    expect(shell.brawlerCount).toBe(3);
  });

  it.each<[string, Opts]>([
    ["프로필", { player: 400 }],
    ["갱신 상태", { renewal: 400 }],
    ["보유 브롤러", { owned: 400 }],
    ["브롤러 목록", { list: 400 }],
  ])("%s 실패(404 밖)는 삼키지 않는다", async (_name, opts) => {
    useApi(opts);
    await expect(loadPlayerShell(TAG)).rejects.toThrow();
  });

  it("없는 프로필이어도 갱신 상태 실패(404 밖)는 던진다", async () => {
    useApi({ player: 404, battles: 404, owned: 404, renewal: 400 });
    await expect(loadPlayerShell(TAG)).rejects.toThrow();
  });

  // 백엔드는 영숫자 밖 문자에 500(재시도까지 네 엔드포인트 × 3번), 게임 문자 밖 영숫자(O)에 404 를 낸다.
  // 주소로 들어온 태그가 게임 태그 꼴이 아니면 부르지 않고 없음(missing, 갱신 상태 null)으로 넘긴다: 화면이 '게임에 없는 태그'를 그린다.
  it.each([
    ["영숫자 밖 문자", "abc!", "#ABC!"],
    ["인코딩된 공백이 섞인 글", "%23abc%20", "#ABC"],
    ["게임 문자 밖 영숫자(O)", "%23PO0L", "#PO0L"],
  ])("%s(%s)는 API 를 부르지 않고 없음이다", async (_name, raw, tag) => {
    const calls: string[] = [];
    server.use(
      http.all("*", ({ request }) => {
        calls.push(request.url);
        return new HttpResponse(null, { status: 500 });
      }),
    );
    await expect(loadPlayerShell(raw)).resolves.toEqual({ type: "missing", tag, renewal: null });
    expect(calls).toEqual([]);
  });
});
