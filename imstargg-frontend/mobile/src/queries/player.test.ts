import {
  focusManager,
  QueryObserver,
  type QueryClient,
  type QueryKey,
  type QueryObserverOptions,
  type QueryObserverResult,
} from "@tanstack/react-query";
import { waitFor } from "@testing-library/react-native";
import tags from "@fixtures/tags.json";
import { queryKeys } from "@/domains/queryKeys";
import { QUERY_STALE_TIME } from "@/lib/cache";
import { ServerError } from "@/lib/http/errors";
import { stripHash, toUrlPath } from "@/lib/tag";
import { createQueryClient } from "~/platform/queryClient";
import { mockApi, requestsOf } from "../../tests/setup/api";
import { playerReplies } from "../../tests/setup/replies";
import { ownedBrawlers, playerPercentile, playerProfile } from "./player";

const TAG = tags.playerOk;
const PROFILE = `/v1/players/${toUrlPath(TAG)}`;
const BRAWLERS = `${PROFILE}/brawlers`;
const PERCENTILE = `/v1/statistics/players/${toUrlPath(TAG)}/percentile`;
const failure = (status: number) => () => new Response(null, { status });

let client: QueryClient;
let leave: (() => void)[];
beforeEach(() => {
  client = createQueryClient();
  client.mount();
  leave = [];
});
afterEach(() => {
  for (const unsubscribe of leave) unsubscribe();
  client.unmount();
  client.clear();
});

/** 화면처럼 그 조회를 본다. 시험이 끝나면 떠난다. */
function watch<T, K extends QueryKey>(
  options: QueryObserverOptions<T, Error, T, T, K>,
  onChange: (result: QueryObserverResult<T>) => void = () => undefined,
) {
  leave.push(new QueryObserver(client, options).subscribe(onChange));
}
const settled = () => waitFor(() => expect(client.isFetching()).toBe(0));
/** 앱을 나갔다 온다. 돌아와서 받는 것은 다음 박자에 시작된다. */
async function goAwayAndBack() {
  focusManager.setFocused(false);
  focusManager.setFocused(true);
  await new Promise((resolve) => setTimeout(resolve));
  await settled();
}

test("저장된 적 없는 플레이어는 오류가 아니라 null 이다", async () => {
  mockApi({ [PROFILE]: failure(404) });
  await expect(client.fetchQuery(playerProfile(TAG))).resolves.toBeNull();
});

test("503 은 null 이 아니라 오류다", async () => {
  mockApi({ [PROFILE]: failure(503) });
  await expect(client.fetchQuery({ ...playerProfile(TAG), retry: false })).rejects.toBeInstanceOf(ServerError);
});

test("없는 플레이어는 앱을 나갔다 오거나 무효가 돼도 기다림으로 돌아가지 않고, 저장되면 바로 값이 된다", async () => {
  let reply = failure(404);
  const api = mockApi({ [PROFILE]: () => reply() });
  const seen: string[] = [];
  watch(playerProfile(TAG), ({ status, fetchStatus, data }) => {
    const now = `${status} ${fetchStatus} ${data && data.name}`;
    if (seen.at(-1) !== now) seen.push(now);
  });
  await settled();
  await goAwayAndBack();
  expect(api).toHaveBeenCalledTimes(1);

  // 1분이 지나 돌아오면 다시 받는다
  jest.spyOn(Date, "now").mockReturnValue(Date.now() + QUERY_STALE_TIME.SHORT);
  await goAwayAndBack();
  expect(api).toHaveBeenCalledTimes(2);
  await client.invalidateQueries();
  expect(api).toHaveBeenCalledTimes(3);
  reply = () => Response.json(playerReplies()[PROFILE]);
  await client.invalidateQueries();

  const again = ["success fetching null", "success idle null"];
  expect(seen).toEqual(["pending fetching undefined", "success idle null", ...again, ...again, "success fetching null", "success idle 방랑하는고래"]);
});

test("보유 브롤러의 404 는 빈 목록이다", async () => {
  mockApi({ [BRAWLERS]: failure(404) });
  await expect(client.fetchQuery(ownedBrawlers(TAG))).resolves.toEqual([]);
});

test("백분위는 503 에도 한 번만 묻고, 모양이 다른 답도 오류다", async () => {
  const api = mockApi({ [PERCENTILE]: failure(503) });
  await expect(client.fetchQuery(playerPercentile(TAG))).rejects.toBeInstanceOf(ServerError);
  expect(api).toHaveBeenCalledTimes(1);
  mockApi({ [PERCENTILE]: { trophy: "64.20", ranked: null } });
  await expect(client.fetchQuery(playerPercentile(TAG))).rejects.toThrow();
});

test("`#` 과 대소문자가 달라도 한 번만 묻는다", async () => {
  const api = mockApi(playerReplies());
  for (const written of [TAG, stripHash(TAG).toLowerCase(), toUrlPath(TAG)]) {
    expect(await client.fetchQuery(playerProfile(written))).toMatchObject({ tag: TAG });
    expect(await client.fetchQuery(ownedBrawlers(written))).not.toHaveLength(0);
    expect(await client.fetchQuery(playerPercentile(written))).toMatchObject({ trophy: "64.20" });
  }
  expect(requestsOf(api)).toEqual([PROFILE, BRAWLERS, PERCENTILE].map((path) => `GET ${path}`));
});

test("그 태그를 무효로 하면 프로필 · 보유 브롤러 · 백분위를 함께 다시 받는다", async () => {
  const api = mockApi(playerReplies());
  watch(playerProfile(TAG));
  watch(ownedBrawlers(TAG));
  watch(playerPercentile(TAG));
  await settled();
  api.mockClear();
  await client.invalidateQueries({ queryKey: queryKeys.player.byTag(TAG) });
  expect(requestsOf(api)).toEqual([PROFILE, BRAWLERS, PERCENTILE].map((path) => `GET ${path}`));
});
