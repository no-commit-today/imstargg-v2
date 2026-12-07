import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/http/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/http/client")>()),
  apiFetch: vi.fn(),
}));

import { apiFetch } from "@/lib/http/client";
import { playerSeasonRoleStats, playerSeasonStats } from "@/domains/statistics/api";

const mockedApiFetch = vi.mocked(apiFetch);
const TAG = "#ABC123";

describe("플레이어 시즌 통계", () => {
  beforeEach(() => {
    mockedApiFetch.mockReset();
    mockedApiFetch.mockResolvedValue({});
  });

  it("trophy 는 brawler/ranked?seasonNumber= 를 부른다", async () => {
    await playerSeasonStats(TAG, "trophy", 32);
    expect(mockedApiFetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/brawler\/ranked\?seasonNumber=32$/),
      undefined,
    );
  });

  it("ranked 는 brawler/solo-ranked?seasonId= 를 부른다", async () => {
    await playerSeasonStats(TAG, "ranked", 7);
    expect(mockedApiFetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/brawler\/solo-ranked\?seasonId=7$/),
      undefined,
    );
  });

  it("역할별도 brawler-role 경로를 같은 규칙으로 부른다", async () => {
    await playerSeasonRoleStats(TAG, "trophy", 32);
    await playerSeasonRoleStats(TAG, "ranked", 7);
    expect(mockedApiFetch).toHaveBeenNthCalledWith(
      1,
      expect.stringMatching(/\/brawler-role\/ranked\?seasonNumber=32$/),
      undefined,
    );
    expect(mockedApiFetch).toHaveBeenNthCalledWith(
      2,
      expect.stringMatching(/\/brawler-role\/solo-ranked\?seasonId=7$/),
      undefined,
    );
  });
});
