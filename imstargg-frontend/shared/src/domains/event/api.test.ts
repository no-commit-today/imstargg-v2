import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/http/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/http/client")>()),
  apiFetch: vi.fn(),
}));
vi.mock("@/lib/http/rethrow", () => ({ rethrowIfNextError: vi.fn() }));

import { apiFetch } from "@/lib/http/client";
import { rethrowIfNextError } from "@/lib/http/rethrow";
import { eventApi } from "@/domains/event/api";

const mockedApiFetch = vi.mocked(apiFetch);

describe("eventApi 경쟁전 맵 풀", () => {
  beforeEach(() => {
    mockedApiFetch.mockReset();
    vi.mocked(rethrowIfNextError).mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  // Vitest 3 부터 이미 spy 인 메서드에 spyOn 하면 같은 spy 를 돌려줘 호출 기록이 이어진다
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("경쟁전 맵 풀을 /v1/events/ranked 로 조회한다", async () => {
    mockedApiFetch.mockResolvedValueOnce({ content: [] });
    await eventApi.ranked();
    expect(mockedApiFetch).toHaveBeenCalledWith("/v1/events/ranked", undefined);
  });

  it("경쟁전 맵 풀 조회가 실패하면 빈 목록을 돌려준다", async () => {
    mockedApiFetch.mockRejectedValueOnce(new Error("400"));
    await expect(eventApi.rankedOrEmpty()).resolves.toEqual({ content: [] });
  });

  it("경쟁전 맵 풀 조회가 실패하면 경로와 메시지를 경고로 남긴다", async () => {
    mockedApiFetch.mockRejectedValueOnce(new Error("400"));
    await eventApi.rankedOrEmpty();
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("/v1/events/ranked"));
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("400"));
  });

  it("Next 내부 오류는 삼키지 않고 다시 던진다", async () => {
    const internal = new Error("NEXT_REDIRECT");
    mockedApiFetch.mockRejectedValueOnce(internal);
    vi.mocked(rethrowIfNextError).mockImplementationOnce((e) => {
      throw e;
    });
    await expect(eventApi.rankedOrEmpty()).rejects.toBe(internal);
    expect(console.warn).not.toHaveBeenCalled();
  });

  it("경쟁전 맵 풀 조회가 성공하면 응답을 그대로 돌려준다", async () => {
    mockedApiFetch.mockResolvedValueOnce({ content: [{ id: 1 }] });
    await expect(eventApi.rankedOrEmpty()).resolves.toEqual({ content: [{ id: 1 }] });
  });

  it("이벤트 검색은 /v1/event/search?name= 으로 조회한다", async () => {
    mockedApiFetch.mockResolvedValueOnce({ content: [] });
    await eventApi.search("광산 분쟁");
    expect(mockedApiFetch).toHaveBeenCalledWith("/v1/event/search?name=%EA%B4%91%EC%82%B0+%EB%B6%84%EC%9F%81", undefined);
  });
});
