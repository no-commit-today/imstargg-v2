// @vitest-environment node
import { spawn, type ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { server } from "./setup/msw";
import tags from "./fixtures/api/tags.json";

const PORT = 4011;
const BASE = `http://127.0.0.1:${PORT}`;
const enc = (tag: string) => encodeURIComponent(tag);

let child: ChildProcess;

async function waitForHealth(): Promise<void> {
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(`${BASE}/__control/health`);
      if (res.status === 200) return;
    } catch {
      // 아직 뜨지 않았다
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("픽스처 API 가 뜨지 않았다");
}

// 응답 모양은 아래 각 검사가 직접 단언한다.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function json(path: string, init?: RequestInit): Promise<any> {
  const res = await fetch(`${BASE}${path}`, init);
  return await res.json();
}

beforeAll(async () => {
  // MSW 를 쓰지 않는다: 공용 setup 이 켠 가로채기를 끄고 진짜 서버 프로세스에 진짜 fetch.
  server.close();
  child = spawn(process.execPath, [fileURLToPath(new URL("./mockApi.mjs", import.meta.url)), "--port", String(PORT)], {
    stdio: "ignore",
  });
  await waitForHealth();
});

afterAll(() => {
  child.kill("SIGTERM");
});

describe("픽스처 API", () => {
  it("health 와 CORS 를 낸다", async () => {
    const res = await fetch(`${BASE}/__control/health`);
    expect(res.status).toBe(200);
    const pre = await fetch(`${BASE}/v1/brawlers`, {
      method: "OPTIONS",
      headers: {
        Origin: "http://127.0.0.1:3100",
        "Access-Control-Request-Method": "GET",
      },
    });
    expect(pre.status).toBe(204);
    expect(pre.headers.get("access-control-allow-origin")).toBe("*");
    const get = await fetch(`${BASE}/v1/brawlers`);
    expect(get.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("갱신 이력이 없는 태그는 404, POST 뒤 진행 → 완료", async () => {
    await fetch(`${BASE}/__control/reset`, { method: "POST" });
    expect((await fetch(`${BASE}/v1/players/${enc(tags.playerNew)}/renewal`)).status).toBe(404);
    expect((await fetch(`${BASE}/v1/players/${enc(tags.playerNew)}`)).status).toBe(404);

    const posted = await json(`/v1/players/${enc(tags.playerNew)}/renewal`, { method: "POST" });
    expect(posted.progressing).toBe(true);
    expect(posted.canRenew).toBe(false);
    expect(posted.status).toBe("EXECUTING");

    const first = await json(`/v1/players/${enc(tags.playerNew)}/renewal`);
    expect(first.status).toBe("COMPLETED");
    expect(first.progressing).toBe(false);

    const profile = await fetch(`${BASE}/v1/players/${enc(tags.playerNew)}`);
    expect(profile.status).toBe(200);
    expect((await profile.json()).tag).toBe(tags.playerNew);
    expect((await fetch(`${BASE}/v1/players/${enc(tags.playerNew)}/battles?offset=0&limit=20`)).status).toBe(200);
    expect((await fetch(`${BASE}/v1/players/${enc(tags.playerNew)}/brawlers`)).status).toBe(200);
  });

  it("클럽도 같은 순서로 갱신된다", async () => {
    await fetch(`${BASE}/__control/reset`, { method: "POST" });
    expect((await fetch(`${BASE}/v1/clubs/${enc(tags.clubNew)}/renewal`)).status).toBe(404);
    await fetch(`${BASE}/v1/clubs/${enc(tags.clubNew)}/renewal`, { method: "POST" });
    expect((await json(`/v1/clubs/${enc(tags.clubNew)}/renewal`)).status).toBe("COMPLETED");
    expect((await fetch(`${BASE}/v1/clubs/${enc(tags.clubNew)}`)).status).toBe(200);
  });

  it("reset?type= 는 그 종류의 갱신 상태만 지운다(플레이어 · 클럽 E2E 가 서로 다른 일꾼에서 돌아도 엇갈리지 않게)", async () => {
    await fetch(`${BASE}/__control/reset`, { method: "POST" });
    await fetch(`${BASE}/v1/players/${enc(tags.playerNew)}/renewal`, { method: "POST" });
    await fetch(`${BASE}/v1/clubs/${enc(tags.clubNew)}/renewal`, { method: "POST" });

    expect((await fetch(`${BASE}/__control/reset?type=player`, { method: "POST" })).status).toBe(200);
    expect((await fetch(`${BASE}/v1/players/${enc(tags.playerNew)}`)).status).toBe(404);
    expect((await fetch(`${BASE}/v1/clubs/${enc(tags.clubNew)}`)).status).toBe(200);

    await fetch(`${BASE}/v1/players/${enc(tags.playerNew)}/renewal`, { method: "POST" });
    expect((await fetch(`${BASE}/__control/reset?type=club`, { method: "POST" })).status).toBe(200);
    expect((await fetch(`${BASE}/v1/clubs/${enc(tags.clubNew)}`)).status).toBe(404);
    expect((await fetch(`${BASE}/v1/players/${enc(tags.playerNew)}`)).status).toBe(200);
  });

  it("clubEmpty 는 멤버가 없는 클럽이다(멤버 0명 화면)", async () => {
    const club = await json(`/v1/clubs/${enc(tags.clubEmpty)}`);
    expect(club.tag).toBe(tags.clubEmpty);
    expect(club.members).toEqual([]);
  });

  it("playerOk · clubOk 는 처음부터 COMPLETED 이고 프로필이 200", async () => {
    await fetch(`${BASE}/__control/reset`, { method: "POST" });
    expect((await json(`/v1/players/${enc(tags.playerOk)}/renewal`)).status).toBe("COMPLETED");
    expect((await json(`/v1/clubs/${enc(tags.clubOk)}/renewal`)).status).toBe("COMPLETED");
    expect((await fetch(`${BASE}/v1/players/${enc(tags.playerOk)}`)).status).toBe(200);
    expect((await fetch(`${BASE}/v1/clubs/${enc(tags.clubOk)}`)).status).toBe(200);
  });

  it("playerMissing 은 POST 뒤 NOT_FOUND, playerFailed 는 FAILED, playerDelayed 는 progressing+canRenew", async () => {
    await fetch(`${BASE}/__control/reset`, { method: "POST" });
    for (const [key, status] of [
      ["playerMissing", "NOT_FOUND"],
      ["playerFailed", "FAILED"],
    ] as const) {
      const tag = tags[key];
      await fetch(`${BASE}/v1/players/${enc(tag)}/renewal`, { method: "POST" });
      expect((await json(`/v1/players/${enc(tag)}/renewal`)).status).toBe(status);
      expect((await fetch(`${BASE}/v1/players/${enc(tag)}`)).status).toBe(404);
    }

    const tag = tags.playerDelayed;
    await fetch(`${BASE}/v1/players/${enc(tag)}/renewal`, { method: "POST" });
    for (let i = 0; i < 3; i++) {
      const r = await json(`/v1/players/${enc(tag)}/renewal`);
      expect(r.status).toBe("EXECUTING");
      expect(r.progressing).toBe(true);
      expect(r.canRenew).toBe(true);
    }
  });

  it("검색은 q 로 거르고 #태그면 그 태그 하나를 낸다", async () => {
    await fetch(`${BASE}/__control/reset`, { method: "POST" });
    const all = await json(`/v1/player/search?q=${enc("a")}&offset=0&limit=5`);
    expect(all.content.length).toBeLessThanOrEqual(5);

    const ok = await json(`/v1/player/search?q=${enc(tags.playerOk)}&offset=0&limit=20`);
    expect(ok.content).toHaveLength(1);
    expect(ok.content[0].tag).toBe(tags.playerOk);
    expect(ok.hasNext).toBe(false);

    const none = await json(`/v1/player/search?q=${enc(tags.tagNeither)}&offset=0&limit=20`);
    expect(none.content).toEqual([]);

    const clubOnly = await json(`/v1/club/search?q=${enc(tags.tagClubOnly)}&offset=0&limit=20`);
    expect(clubOnly.content.map((c: { tag: string }) => c.tag)).toEqual([tags.tagClubOnly]);
    const playerOfClubOnly = await json(`/v1/player/search?q=${enc(tags.tagClubOnly)}&offset=0&limit=20`);
    expect(playerOfClubOnly.content).toEqual([]);

    const brawlers = await json(`/v1/brawler/search?name=${enc("콜트")}`);
    expect(brawlers.content.map((b: { name: { ko: string } }) => b.name.ko)).toContain("콜트");
    const nobody = await json(`/v1/brawler/search?name=${enc("zzzzzz")}`);
    expect(nobody.content).toEqual([]);
  });

  it("검색은 offset · limit 로 쪽을 나눈다", async () => {
    const page1 = await json(`/v1/player/search?q=&offset=0&limit=20`);
    expect(page1.content).toHaveLength(20);
    expect(page1.hasNext).toBe(true);
    const page2 = await json(`/v1/player/search?q=&offset=20&limit=20`);
    expect(page2.content[0].tag).not.toBe(page1.content[0].tag);
  });

  it("전투 25개 이상에 결과형 · 순위형 · 무승부 · 결과 없음이 섞여 있다", async () => {
    const first = await json(`/v1/players/${enc(tags.playerOk)}/battles?offset=0&limit=100`);
    const b = first.content as Array<{
      result: string | null;
      rank: number | null;
      teams: unknown[][];
    }>;
    expect(b.length).toBeGreaterThanOrEqual(25);
    expect(b.some((x) => x.result === "VICTORY")).toBe(true);
    expect(b.some((x) => x.result === "DEFEAT")).toBe(true);
    expect(b.some((x) => x.result === "DRAW")).toBe(true);
    expect(b.some((x) => x.result === null && x.rank === null)).toBe(true);
    expect(b.some((x) => x.rank !== null && x.teams.length === 10)).toBe(true);
    expect(b.some((x) => x.rank !== null && x.teams.length === 5)).toBe(true);
    const sliced = await json(`/v1/players/${enc(tags.playerOk)}/battles?offset=0&limit=10`);
    expect(sliced.content).toHaveLength(10);
    expect(sliced.hasNext).toBe(true);
  });

  it("이벤트는 결과형 · 순위형 · resultType null 이 모두 있다", async () => {
    const rot = await json(`/v1/events/rotation`);
    const types = new Set(
      rot.content.map((r: { event: { mode: { resultType: string | null } | null } }) => r.event.mode?.resultType ?? null),
    );
    expect(types).toEqual(new Set(["RESULT", "RANK", null]));
    const id = rot.content[0].event.id;
    expect((await json(`/v1/events/${id}`)).id).toBe(id);
    expect((await fetch(`${BASE}/v1/events/1`)).status).toBe(404);
  });

  it("로테이션 시각은 서버가 뜬 때로 옮겨 낸다: 모두 아직 열려 있고, 길이 · 차례는 픽스처 그대로", async () => {
    const rot = (await json(`/v1/events/rotation`)) as { content: { startTime: string; endTime: string }[] };
    const ends = rot.content.map((r) => Date.parse(r.endTime));
    expect(Math.min(...ends)).toBeGreaterThan(Date.now());
    // 픽스처에서 가장 이른 종료는 기준 시각 48분 뒤다(시안의 '48분 남음').
    expect(Math.min(...ends) - Date.now()).toBeLessThanOrEqual(48 * 60_000);
    expect(rot.content.map((r) => Date.parse(r.endTime) - Date.parse(r.startTime))).toContain(24 * 3_600_000);
    expect((await json(`/v1/events/rotation`)).content).toEqual(rot.content);
  });

  it("옛 화면이 부르는 GET 이 모두 200", async () => {
    const t = enc(tags.playerOk);
    const c = enc(tags.clubOk);
    const paths = [
      "/v1/brawlers",
      "/v1/brawlers/16000001",
      "/v1/brawlers/16000001/info",
      "/v1/brawlers/16000016",
      "/v1/brawlers/16000000",
      "/v1/events/ranked",
      "/v1/seasons/brawl-pass",
      "/v1/seasons/ranked",
      "/v1/statistics/patches",
      "/v1/statistics/brawler/result?tierRange=TROPHY_1000_PLUS&patchDate=2026-11-11",
      "/v1/statistics/brawler/result?tierRange=TROPHY_1000_PLUS&patchDate=2026-11-11&eventId=15001330",
      "/v1/statistics/brawler/rank?eventId=15000959&tierRange=TROPHY_1000_PLUS&patchDate=2026-11-11",
      "/v1/statistics/brawler/pair/result?brawlerId=16000001&tierRange=TROPHY_1000_PLUS&patchDate=2026-11-11",
      "/v1/statistics/brawler/trio/result?brawlerId=16000001&tierRange=TROPHY_1000_PLUS&patchDate=2026-11-11",
      "/v1/statistics/brawler/enemy/result?brawlerId=16000001&tierRange=TROPHY_1000_PLUS&patchDate=2026-11-11",
      "/v1/statistics/brawler/item/ownership?brawlerId=16000001&trophyRange=TROPHY_1000_PLUS",
      "/v1/statistics/brawler/event/result?brawlerId=16000001&tierRange=TROPHY_1000_PLUS&patchDate=2026-11-11",
      "/v1/ranking/players?country=global",
      "/v1/ranking/clubs?country=KR",
      "/v1/ranking/brawlers/16000001?country=global",
      `/v1/players/${t}/battles?offset=0&limit=20`,
      `/v1/players/${t}/brawlers`,
      `/v1/statistics/players/${t}/brawler/ranked?seasonNumber=30`,
      `/v1/statistics/players/${t}/brawler/solo-ranked?seasonId=10`,
      `/v1/statistics/players/${t}/brawler-role/ranked?seasonNumber=30`,
      `/v1/statistics/players/${t}/brawler-role/solo-ranked?seasonId=10`,
      `/v1/statistics/players/${t}/percentile`,
      `/v1/clubs/${c}`,
      "/v1/club/search?q=a&offset=0&limit=5",
      `/v1/event/search?name=${enc("젬")}`,
    ];
    for (const p of paths) {
      const res = await fetch(`${BASE}${p}`);
      expect(res.status, p).toBe(200);
      await res.json();
    }
    expect((await fetch(`${BASE}/v1/nope`)).status).toBe(404);
  });

  it("1인 통계는 경쟁전 구간이면 항목마다 banRate 가 pickRate 와 같고, 트로피 구간이면 null 이다", async () => {
    type Item = { banRate: number | null; pickRate: number };
    for (const event of ["", "&eventId=15001330"]) {
      const ranked = await json(`/v1/statistics/brawler/result?tierRange=RANKED_MASTERS_PLUS&patchDate=2026-11-11${event}`);
      expect(ranked.items.length).toBeGreaterThan(0);
      expect(ranked.items.every((x: Item) => x.banRate === x.pickRate)).toBe(true);
      const trophy = await json(`/v1/statistics/brawler/result?tierRange=TROPHY_1000_PLUS&patchDate=2026-11-11${event}`);
      expect(trophy.items.every((x: Item) => x.banRate === null)).toBe(true);
    }
  });

  it("플레이어 백분위는 소수 둘째 자리 글자이고, 보유 브롤러 하나가 빠져 있다", async () => {
    const t = enc(tags.playerOk);
    const body = (await json(`/v1/statistics/players/${t}/percentile`)) as {
      trophy: string | null;
      ranked: string | null;
      brawlers: { brawlerId: number; trophy: string }[];
    };
    expect(body.trophy).toBe("64.20");
    expect(body.ranked).toBe("0.35");

    const values = body.brawlers.map((b) => b.trophy);
    for (const v of values) expect(v).toMatch(/^\d{1,3}\.\d{2}$/);
    expect(values).toContain("10.00");

    const owned = (await json(`/v1/players/${t}/brawlers`)) as { content: { brawler: { id: number } }[] };
    const ownedIds = owned.content.map((b) => b.brawler.id);
    const ids = body.brawlers.map((b) => b.brawlerId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => ownedIds.includes(id))).toBe(true);
    expect(ids).toHaveLength(ownedIds.length - 1);

    expect((await fetch(`${BASE}/v1/statistics/players/${enc(tags.tagNeither)}/percentile`)).status).toBe(404);
  });

  it("피드백 POST 는 id 를 낸다", async () => {
    const res = await json(`/v1/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rating: "SATISFIED", content: "좋아요" }),
    });
    expect(typeof res.id).toBe("number");
  });
});
