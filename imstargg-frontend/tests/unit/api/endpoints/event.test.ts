import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/client", () => ({ apiFetch: vi.fn() }));

import { apiFetch } from "@/api/client";
import { eventApi } from "@/api/endpoints/event";

const mockedApiFetch = vi.mocked(apiFetch);

describe("eventApi 경쟁전 맵 풀", () => {
  beforeEach(() => {
    mockedApiFetch.mockReset();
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

  it("경쟁전 맵 풀 조회가 성공하면 응답을 그대로 돌려준다", async () => {
    mockedApiFetch.mockResolvedValueOnce({ content: [{ id: 1 }] });
    await expect(eventApi.rankedOrEmpty()).resolves.toEqual({ content: [{ id: 1 }] });
  });
});
