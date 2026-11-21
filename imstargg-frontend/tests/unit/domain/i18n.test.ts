import { describe, it, expect } from "vitest";
import type { MessagesResponse } from "@/api/types";
import { pickName } from "@/domain/i18n";

// 백엔드가 프론트의 Language 보다 먼저 언어를 더한 응답
const futureLanguageOnly = { ja: "シェリー" } as unknown as MessagesResponse;

describe("pickName", () => {
  it("prefers ko", () => {
    expect(pickName({ ko: "셸리", en: "Shelly" })).toBe("셸리");
  });
  it("falls back to en when ko absent", () => {
    expect(pickName({ en: "Shelly" })).toBe("Shelly");
  });
  it("ko·en 이 없으면 원본 이름을 쓴다", () => {
    expect(pickName({}, "Hard Rock Mine")).toBe("Hard Rock Mine");
  });
  it("en 이 있으면 원본 이름보다 en 을 쓴다", () => {
    expect(pickName({ en: "Hard Rock Mine" }, "HARD ROCK MINE")).toBe("Hard Rock Mine");
  });
  it("모르는 언어보다 원본 이름을 먼저 쓴다", () => {
    expect(pickName(futureLanguageOnly, "Shelly")).toBe("Shelly");
  });
  it("원본 이름도 없으면 모르는 언어라도 쓴다", () => {
    expect(pickName(futureLanguageOnly)).toBe("シェリー");
    expect(pickName(futureLanguageOnly, null)).toBe("シェリー");
  });
  it("returns unknown for null/undefined", () => {
    expect(pickName(undefined)).toBe("(unknown)");
    expect(pickName(null)).toBe("(unknown)");
  });
  it("returns unknown for empty object", () => {
    expect(pickName({})).toBe("(unknown)");
    expect(pickName({}, null)).toBe("(unknown)");
  });
  it("메시지가 아예 없어도 원본 이름을 쓴다", () => {
    expect(pickName(undefined, "Hard Rock Mine")).toBe("Hard Rock Mine");
  });
});
