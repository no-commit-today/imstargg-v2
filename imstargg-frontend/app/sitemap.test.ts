import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../tests/setup/msw";
import sitemap, { revalidate } from "./sitemap";

const BASE = "https://imstargg.test";

beforeEach(() => {
  server.use(
    http.get("*/v1/brawlers", () => HttpResponse.json({ content: [{ id: 16000001 }] })),
    http.get("*/v1/events/rotation", () => HttpResponse.json({ content: [{ event: { id: 15001330 } }] })),
    http.get("*/v1/events/ranked", () => HttpResponse.json({ content: [{ id: 15000118 }] })),
  );
});

describe("sitemap", () => {
  it("한 시간마다 다시 만든다(빌드 때 정적 파일로 굳지 않게)", () => {
    expect(revalidate).toBe(3600);
  });

  it("실제 변경 시각을 모르므로 lastModified 를 싣지 않는다", async () => {
    expect((await sitemap()).every((e) => e.lastModified === undefined)).toBe(true);
  });

  it("랭킹은 새 주소 셋을 싣고, 옛 랭킹 주소 · 검색은 싣지 않는다(설계 8절)", async () => {
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).toEqual(
      expect.arrayContaining([`${BASE}/rankings`, `${BASE}/rankings/clubs`, `${BASE}/rankings/brawlers`]),
    );
    expect(urls).not.toContain(`${BASE}/players`);
    expect(urls).not.toContain(`${BASE}/clubs`);
    expect(urls.some((u) => u.startsWith(`${BASE}/search`))).toBe(false);
  });

  it("브롤러 · 이벤트 상세를 싣는다", async () => {
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).toEqual(
      expect.arrayContaining([`${BASE}/brawlers/16000001`, `${BASE}/events/15001330`, `${BASE}/events/15000118`]),
    );
  });

  describe("API 실패", () => {
    afterEach(() => vi.unstubAllEnvs());
    const failBrawlers = () => server.use(http.get("*/v1/brawlers", () => new HttpResponse(null, { status: 503 })));

    it("다시 만들 때는 던진다(ISR 이 앞 판을 남기게, 아홉 개짜리로 굳지 않게)", async () => {
      failBrawlers();
      await expect(sitemap()).rejects.toThrow();
    });

    it("빌드 중에는 그 부분만 비우고 나머지를 싣는다(배포를 막지 않게)", async () => {
      vi.stubEnv("NEXT_PHASE", "phase-production-build");
      failBrawlers();
      const urls = (await sitemap()).map((e) => e.url);
      expect(urls.some((u) => u.startsWith(`${BASE}/brawlers/`))).toBe(false);
      expect(urls).toContain(`${BASE}/events/15001330`);
    });
  });
});
