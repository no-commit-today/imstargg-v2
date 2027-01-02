import { afterEach, describe, expect, it, vi } from "vitest";
import nextConfig from "./next.config";

describe("next.config", () => {
  it("옛 주소 넷을 새 주소로 영구(308) 넘긴다(설계 8절, 쿼리는 Next 가 그대로 넘긴다)", async () => {
    expect(await nextConfig.redirects?.()).toEqual(
      expect.arrayContaining([
        { source: "/players", destination: "/rankings", permanent: true },
        { source: "/clubs", destination: "/rankings/clubs", permanent: true },
        { source: "/players/search", destination: "/search", permanent: true },
        { source: "/clubs/search", destination: "/search", permanent: true },
      ]),
    );
  });

  it("상세(ISR)의 낡은 판 허용 시간은 1시간(기본 1년이면 CDN 이 하루 넘은 판을 내보낸다)", () => {
    expect(nextConfig.expireTime).toBe(3600);
  });

  it("홈도 CDN 에만 잠깐 둔다(정확히 `/` 만이라 요청 때 그리는 플레이어 · 검색에는 붙지 않는다)", async () => {
    const sources = ((await nextConfig.headers?.()) ?? []).map((h) => h.source);
    expect(sources).toContain("/");
    expect(sources.filter((s) => /[:*(]/.test(s) || s.startsWith("/players") || s.startsWith("/search"))).toEqual([]);
  });

  it("정확히 그 넷만 넘긴다(/players/[tag] · /clubs/[tag] 는 그대로)", async () => {
    const list = (await nextConfig.redirects?.()) ?? [];
    expect(list.map((r) => r.source).sort()).toEqual(["/clubs", "/clubs/search", "/players", "/players/search"]);
  });

  describe("/proxy-api rewrite(설정을 읽을 때의 PROXY_API_TARGET)", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.resetModules();
    });
    const load = async (target: string) => {
      vi.stubEnv("PROXY_API_TARGET", target);
      vi.resetModules();
      return (await import("./next.config")).default;
    };

    it("값이 없으면 rewrite 가 없다", async () => {
      expect(await (await load("")).rewrites?.()).toEqual([]);
    });

    it("값이 있으면 /proxy-api 를 그 주소로 넘긴다", async () => {
      expect(await (await load("https://api.test")).rewrites?.()).toEqual([
        { source: "/proxy-api/:path*", destination: "https://api.test/:path*" },
      ]);
    });
  });
});
