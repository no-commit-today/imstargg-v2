import rankedEvents from "@fixtures/events/ranked.json";
import { act } from "@testing-library/react-native";
import { mockApi } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { useEvent } from "./useEvent";

const ID = 15001330;
const DETAIL = `/v1/events/${ID}`;
const ROTATION = "/v1/events/rotation";
const EVENT = { ...rankedEvents.content[0]!, id: ID };

/** 그릴 때마다 보일 것을 적는다. */
const drawn = jest.fn<void, [shown: ReturnType<typeof useEvent>["shown"]]>();
function Probe() {
  drawn(useEvent(ID).shown);
  return null;
}
/** 시계를 2초씩 보낸다. 한 번에 보내면 조회의 상한 시간이 먼저 지난다. */
async function pass(ms: number) {
  for (let left = ms; left > 0; left -= 2_000) await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(2_000, left))));
}

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

test("상세를 받지 못한 이벤트가 로테이션에서 빠져도 보던 이벤트가 남는다", async () => {
  const replies: Record<string, object> = {
    [DETAIL]: () => new Response(null, { status: 500 }),
    [ROTATION]: { content: [{ event: EVENT, startTime: new Date(0).toISOString(), endTime: new Date(Date.now() + 10_000).toISOString() }] },
    "/v1/events/ranked": { content: [] },
  };
  mockApi(replies);
  await renderScreen(<Probe />);
  await pass(4_000);
  expect(drawn.mock.lastCall![0]).toMatchObject({ event: { id: ID }, ranked: false });
  expect(drawn.mock.lastCall![0]!.endTime).not.toBeNull();
  replies[ROTATION] = { content: [] };
  drawn.mockClear();
  await pass(20_000);
  expect(drawn.mock.lastCall![0]).toMatchObject({ event: { id: ID }, endTime: null, ranked: false });
  expect(drawn.mock.calls.filter(([shown]) => !shown)).toEqual([]);
});
