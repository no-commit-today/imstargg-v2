import { beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../shared/tests/setup/msw";
import sitemap from "./sitemap";

const BASE = "https://imstargg.test";

beforeEach(() => {
  server.use(
    http.get("*/v1/brawlers", () => HttpResponse.json({ content: [{ id: 16000001 }] })),
    http.get("*/v1/events/rotation", () => HttpResponse.json({ content: [{ event: { id: 15001330 } }] })),
    http.get("*/v1/events/ranked", () => HttpResponse.json({ content: [{ id: 15000118 }] })),
  );
});

describe("sitemap", () => {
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

  it("API 가 실패하면 던진다(고정 주소만 든 사이트맵을 내보내지 않게)", async () => {
    server.use(http.get("*/v1/brawlers", () => new HttpResponse(null, { status: 503 })));
    await expect(sitemap()).rejects.toThrow();
  });
});
