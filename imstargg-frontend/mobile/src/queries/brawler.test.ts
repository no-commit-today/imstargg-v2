import colt from "@fixtures/brawlers/16000001.json";
import info from "@fixtures/brawler-info.json";
import type { QueryClient } from "@tanstack/react-query";
import { QUERY_STALE_TIME } from "@/lib/cache";
import { ServerError } from "@/lib/http/errors";
import { createQueryClient } from "~/platform/queryClient";
import { mockApi, requestsOf } from "../../tests/setup/api";
import { brawlerDetail, brawlerInfo } from "./brawler";

const ID = colt.brawler.id;
const DETAIL = `/v1/brawlers/${ID}`;
const INFO = `${DETAIL}/info`;
const failure = (status: number) => () => new Response(null, { status });

let client: QueryClient;
beforeEach(() => void (client = createQueryClient()));
afterEach(() => client.clear());

const askBoth = () => Promise.all([client.fetchQuery(brawlerDetail(ID)), client.fetchQuery(brawlerInfo(ID))]);

test("브롤러와 아이템은 모델로, 정보 문서는 받은 그대로 준다", async () => {
  mockApi({ [DETAIL]: colt, [INFO]: info });
  const [detail, document] = await askBoth();
  expect(detail).toMatchObject({ brawler: { id: ID, name: "콜트" }, items: { hyperCharge: { name: "쌍권총" } } });
  expect(document).toEqual(info);
});

test("없는 브롤러와 없는 정보 문서는 오류가 아니라 null 이고, 한 시간 동안 다시 묻지 않는다", async () => {
  const api = mockApi({ [DETAIL]: failure(404), [INFO]: failure(404) });
  const start = Date.now();
  const now = jest.spyOn(Date, "now").mockReturnValue(start);
  expect(await askBoth()).toEqual([null, null]);
  now.mockReturnValue(start + QUERY_STALE_TIME.HOUR - 1);
  expect(await askBoth()).toEqual([null, null]);
  expect(requestsOf(api)).toEqual([`GET ${DETAIL}`, `GET ${INFO}`]);
  now.mockReturnValue(start + QUERY_STALE_TIME.HOUR);
  await askBoth();
  expect(api).toHaveBeenCalledTimes(4);
});

test("503 은 null 이 아니라 오류다", async () => {
  mockApi({ [DETAIL]: failure(503), [INFO]: failure(503) });
  await expect(client.fetchQuery({ ...brawlerDetail(ID), retry: false })).rejects.toBeInstanceOf(ServerError);
  await expect(client.fetchQuery({ ...brawlerInfo(ID), retry: false })).rejects.toBeInstanceOf(ServerError);
});
