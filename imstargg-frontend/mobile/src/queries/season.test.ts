import type { QueryClient } from "@tanstack/react-query";
import { QUERY_STALE_TIME } from "@/lib/cache";
import { createQueryClient } from "~/platform/queryClient";
import { mockApi } from "../../tests/setup/api";
import { playerReplies } from "../../tests/setup/replies";
import { brawlPassSeasons, rankedSeasons } from "./season";

let client: QueryClient;
beforeEach(() => void (client = createQueryClient()));
afterEach(() => client.clear());

const askBoth = () => Promise.all([client.fetchQuery(brawlPassSeasons()), client.fetchQuery(rankedSeasons())]);

test("시즌은 최신이 앞이다", async () => {
  mockApi(playerReplies());
  expect(await askBoth()).toEqual([
    [31, 30, 29, 28],
    [13, 12, 11, 10],
  ]);
});

test("한 시간 안에는 다시 묻지 않는다", async () => {
  const api = mockApi(playerReplies());
  const start = Date.now();
  const now = jest.spyOn(Date, "now").mockReturnValue(start);
  await askBoth();
  now.mockReturnValue(start + QUERY_STALE_TIME.HOUR - 1);
  await askBoth();
  expect(api).toHaveBeenCalledTimes(2);
  now.mockReturnValue(start + QUERY_STALE_TIME.HOUR);
  await askBoth();
  expect(api).toHaveBeenCalledTimes(4);
});
