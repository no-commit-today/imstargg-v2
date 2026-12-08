import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/http/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/http/client")>()),
  apiFetch: vi.fn(),
}));

import { apiFetch } from "@/lib/http/client";
import { brawlerApi } from "@/domains/brawler/api";

const mockedApiFetch = vi.mocked(apiFetch);

describe("brawlerApi", () => {
  beforeEach(() => {
    mockedApiFetch.mockReset();
    mockedApiFetch.mockResolvedValue({ content: [] });
  });

  it("목록을 /v1/brawlers 로 조회한다", async () => {
    await brawlerApi.list();
    expect(mockedApiFetch).toHaveBeenCalledWith("/v1/brawlers", undefined);
  });

  it("검색은 /v1/brawler/search?name= 으로 조회한다", async () => {
    await brawlerApi.search("쉘리");
    expect(mockedApiFetch).toHaveBeenCalledWith("/v1/brawler/search?name=%EC%89%98%EB%A6%AC", undefined);
  });
});
