import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

describe("parseEnv", () => {
  it("API 주소가 없으면 변수 이름을 담아 던진다", () => {
    expect(() => parseEnv({})).toThrow(/NEXT_PUBLIC_API_BASE_URL/);
  });
  it("URL 이 아니면 던진다", () => {
    expect(() => parseEnv({ NEXT_PUBLIC_API_BASE_URL: "x" })).toThrow(/NEXT_PUBLIC_API_BASE_URL/);
  });
  it("사이트 주소 기본값은 https://imstargg.com", () => {
    const env = parseEnv({ NEXT_PUBLIC_API_BASE_URL: "https://api.test" });
    expect(env.NEXT_PUBLIC_SITE_URL).toBe("https://imstargg.com");
    expect(env.NEXT_PUBLIC_API_BASE_URL).toBe("https://api.test");
  });
});
