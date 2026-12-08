import { describe, expect, it } from "vitest";
import { CACHE_SECONDS, QUERY_STALE_TIME } from "@/lib/cache";

describe("frontend cache policy", () => {
  it("서버 캐시 초", () => {
    expect(CACHE_SECONDS).toEqual({ SHORT: 60, HOUR: 3600, DAY: 86400 });
  });
  it("클라이언트 stale 밀리초", () => {
    expect(QUERY_STALE_TIME).toEqual({ SHORT: 60_000, HOUR: 3_600_000 });
  });
});
