import rotation from "@fixtures/events/rotation.json";
import type { QueryClient } from "@tanstack/react-query";
import { QUERY_STALE_TIME } from "@/lib/cache";
import { ServerError } from "@/lib/http/errors";
import { createQueryClient } from "~/platform/queryClient";
import { mockApi, requestsOf } from "../../tests/setup/api";
import { eventDetail } from "./event";

const { event } = rotation.content[0]!;
const PATH = `/v1/events/${event.id}`;
const failure = (status: number) => () => new Response(null, { status });

let client: QueryClient;
beforeEach(() => void (client = createQueryClient()));
afterEach(() => client.clear());

test("없는 이벤트는 null 이고 503 은 오류다", async () => {
  mockApi({ [PATH]: failure(404) });
  await expect(client.fetchQuery(eventDetail(event.id))).resolves.toBeNull();
  client.clear();
  mockApi({ [PATH]: failure(503) });
  await expect(client.fetchQuery({ ...eventDetail(event.id), retry: false })).rejects.toBeInstanceOf(ServerError);
});

test("번호를 글자로 적어도 같은 이벤트이고, 한 시간 동안 다시 묻지 않는다", async () => {
  const api = mockApi({ [PATH]: event });
  const start = Date.now();
  const now = jest.spyOn(Date, "now").mockReturnValue(start);
  expect(await client.fetchQuery(eventDetail(event.id))).toMatchObject({ id: event.id, mapName: "인기 급증", mode: { name: "브롤볼", colorKey: "brawl-ball" } });
  now.mockReturnValue(start + QUERY_STALE_TIME.HOUR - 1);
  // 저장한 최근 검색의 키는 글자다
  await client.fetchQuery(eventDetail(String(event.id)));
  expect(requestsOf(api)).toEqual([`GET ${PATH}`]);
  now.mockReturnValue(start + QUERY_STALE_TIME.HOUR);
  await client.fetchQuery(eventDetail(event.id));
  expect(api).toHaveBeenCalledTimes(2);
});
