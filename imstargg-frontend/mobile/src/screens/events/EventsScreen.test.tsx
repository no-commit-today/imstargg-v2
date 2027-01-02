import ranked from "@fixtures/events/ranked.json";
import rotation from "@fixtures/events/rotation.json";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, isHiddenFromAccessibility, screen, within } from "@testing-library/react-native";
import * as eventMap from "~/features/event-map/EventMap";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { eventsReplies } from "../../../tests/setup/replies";
import { EventsScreen } from "./EventsScreen";

const mockNavigate = jest.fn();
jest.mock("expo-router", () => {
  // 새로 만들면 모든 카드가 다시 그려진다
  const router = { navigate: (href: string) => mockNavigate(href), canDismiss: () => false };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

const [ROTATION, RANKED] = ["/v1/events/rotation", "/v1/events/ranked"];
const [NOW_TITLE, RANKED_TITLE] = ["현재 진행 중", "경쟁전 맵"];
const [NO_EVENTS, ERROR, OFFLINE] = ["진행 중인 이벤트가 없어요", "문제가 발생했어요", "인터넷에 연결되지 않았어요"];
const [SECOND, MINUTE] = [1_000, 60_000];
const HOUR = 60 * MINUTE;
const get = (path: string) => `GET ${path}`;

const status = (code: number) => () => new Response(null, { status: code });
const hanging = () => new Promise<Response>(() => undefined);
const mapNameOf = (i: number) => rotation.content[i]!.event.mapName.ko;
/** 픽스처의 앞에서부터 이만큼(ms) 뒤에 끝나는 이벤트들. */
const rotationOf = (...lefts: number[]) => ({
  content: lefts.map((left, i) => ({ ...rotation.content[i]!, endTime: new Date(Date.now() + left).toISOString() })),
});

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());
/** 한 번에 보내면 요청의 상한 시간이 먼저 지난다. */
async function pass(ms: number) {
  for (let left = ms; left > 0; left -= 2 * SECOND) await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(2 * SECOND, left))));
}
let replies: Record<string, object>;
let api: ReturnType<typeof mockApi>;
/** 열고 값이 올 때까지 기다린다. replies 를 고치면 다음 답이 바뀐다. */
async function open(change: Record<string, object> = {}) {
  replies = { ...eventsReplies(), ...change };
  api = mockApi(replies);
  await renderScreen(<EventsScreen />);
  await pass(100);
}
const connect = async (on: boolean) => {
  await act(async () => onlineManager.setOnline(on));
  await pass(100);
};
const pull = async () => {
  await act(async () => void screen.getByTestId("scroll").props.refreshControl.props.onRefresh());
  await pass(100);
};
const pressAgain = async () => {
  await fireEvent.press(screen.getByRole("button", { name: "다시 시도" }));
  await pass(100);
};

const heading = (name: string) => screen.queryByRole("heading", { name });
/** 본문의 제목과 카드를 읽는 차례로. */
const read = (): string[] =>
  screen
    .getByTestId("scroll")
    .queryAll((one) => ["heading", "link"].includes(one.props.role) && !isHiddenFromAccessibility(one))
    .map((one) => one.props.accessibilityLabel ?? one.props.children);
/** 그 묶음의 카드. */
const cardsOf = (title: string) => {
  const all = read();
  const from = all.indexOf(title);
  if (from < 0) return null;
  const rest = all.slice(from + 1);
  const end = rest.indexOf(RANKED_TITLE);
  return end < 0 ? rest : rest.slice(0, end);
};
/** 받는 동안의 격자마다 카드의 수. */
const waiting = () =>
  screen
    .getByTestId("scroll")
    .queryAll(({ props }) => props["aria-busy"] === true)
    .map(({ children }) => children.length);

test("진행 중인 이벤트와 경쟁전 맵을 차례로 읽는다", async () => {
  await open();
  expect(read()).toEqual([
    "이벤트",
    NOW_TITLE,
    ...rotation.content.map(({ event }, i) => `${event.mapName.ko}, ${event.mode.name.ko}, ${i + 1}시간 남음`),
    RANKED_TITLE,
    ...ranked.content.map(({ mapName, mode }) => `${mapName.ko}, ${mode.name.ko}`),
  ]);
  expect(requestsOf(api)).toEqual([ROTATION, RANKED].map(get));
  expect(screen.getByRole("link", { name: "이벤트", selected: true })).toBeOnTheScreen();
});

test("곧 끝나는 차례이고, 받은 때 이미 끝난 것은 칩 없이 맨 뒤다", async () => {
  await open({ [ROTATION]: rotationOf(4 * HOUR + MINUTE, -MINUTE, 48 * MINUTE + SECOND) });
  expect(cardsOf(NOW_TITLE)).toEqual(["암석 광산, 젬그랩, 48분 남음", "인기 급증, 브롤볼, 4시간 남음", "플라잉 판타지, 솔로 쇼다운"]);
  expect(screen.getAllByText(/ 남음$/)).toHaveLength(2);
});

test("보는 동안 끝나면 칩만 사라지고 자리는 그대로다. 다시 받으면 뒤로 가고, 새 목록이 오면 사라진다", async () => {
  // 시계의 첫 박자(30초) 바로 앞에 끝나고, 끝난 2초 뒤에 다시 받는다
  const ending = rotationOf(29.5 * SECOND, 4.5 * HOUR, 8.5 * HOUR);
  await open({ [ROTATION]: ending });
  const [ENDING, NEXT, LAST] = ["인기 급증, 브롤볼", "플라잉 판타지, 솔로 쇼다운, 4시간 남음", "암석 광산, 젬그랩, 8시간 남음"];
  expect(cardsOf(NOW_TITLE)).toEqual([`${ENDING}, 1분 미만 남음`, NEXT, LAST]);
  await pass(30 * SECOND);
  expect(requestsOf(api)).toHaveLength(2);
  expect(cardsOf(NOW_TITLE)).toEqual([ENDING, NEXT, LAST]);
  // 서버의 목록이 아직 그대로다
  await pass(2 * SECOND);
  expect(requestsOf(api).slice(2)).toEqual([get(ROTATION)]);
  expect(cardsOf(NOW_TITLE)).toEqual([NEXT, LAST, ENDING]);
  replies[ROTATION] = { content: ending.content.slice(1) };
  await pass(MINUTE);
  expect(requestsOf(api).slice(2)).toEqual([get(ROTATION), get(ROTATION)]);
  expect(cardsOf(NOW_TITLE)).toEqual([NEXT, LAST]);
});

test("30초가 지나도 글이 그대로인 카드는 다시 그리지 않는다", async () => {
  await open({ [ROTATION]: rotationOf(4 * HOUR + MINUTE, 48 * MINUTE + 10 * SECOND, 25 * HOUR) });
  const drawn = jest.spyOn(eventMap, "EventMap");
  await pass(30 * SECOND);
  expect(drawn.mock.calls.map(([{ event, left }]) => [event.mapName, left])).toEqual([[mapNameOf(1), "47분 남음"]]);
  // 같은 목록을 다시 받아도 그렇다
  drawn.mockClear();
  await pull();
  expect(requestsOf(api).slice(2)).toEqual([ROTATION, RANKED].map(get));
  expect(drawn).not.toHaveBeenCalled();
});

test("두 묶음에 같은 이벤트가 있어도 둘 다 보인다", async () => {
  await open();
  expect(cardsOf(NOW_TITLE)).toContain("암석 광산, 젬그랩, 3시간 남음");
  expect(cardsOf(RANKED_TITLE)).toContain("암석 광산, 젬그랩");
});

test.each([
  ["없거나", { content: [] }],
  ["실패하면", status(500)],
])("경쟁전 맵이 없거나 실패하면 묶음째 없다: %s", async (_when, reply) => {
  await open({ [RANKED]: reply });
  await pass(1.1 * SECOND);
  expect(heading(RANKED_TITLE)).toBeNull();
  expect(screen.queryByText("이번 시즌 경쟁전에 나오는 맵이에요")).toBeNull();
  expect(cardsOf(NOW_TITLE)).toHaveLength(rotation.content.length);
  expect(waiting()).toEqual([]);
  expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
});

test("받아 둔 두 묶음은 다시 받지 못해도 남는다", async () => {
  await open();
  const before = read();
  Object.assign(replies, { [ROTATION]: status(500), [RANKED]: status(500) });
  await pull();
  await pass(1.1 * SECOND);
  expect(requestsOf(api)).toHaveLength(6);
  expect(read()).toEqual(before);
});

test("로테이션이 비면 없다고 하고, 경쟁전 맵은 보인다", async () => {
  await open({ [ROTATION]: { content: [] } });
  expect(within(screen.getByTestId("scroll")).getByText(NO_EVENTS)).toBeOnTheScreen();
  expect(cardsOf(NOW_TITLE)).toEqual([]);
  expect(cardsOf(RANKED_TITLE)).toHaveLength(ranked.content.length);
});

test("로테이션을 받지 못하면 화면 전체가 오류이고, 다시 시도하면 두 묶음이 다 온다", async () => {
  await open({ [ROTATION]: status(500), [RANKED]: status(500) });
  await pass(1.1 * SECOND);
  expect(read()).toEqual([ERROR, "홈으로"]);
  Object.assign(replies, eventsReplies());
  await pressAgain();
  expect(cardsOf(NOW_TITLE)).toHaveLength(rotation.content.length);
  expect(cardsOf(RANKED_TITLE)).toHaveLength(ranked.content.length);
});

test("연결이 없으면 화면 전체가 연결 없음이고, 이어지면 받는다", async () => {
  onlineManager.setOnline(false);
  await open();
  expect(read()).toEqual([OFFLINE]);
  expect(requestsOf(api)).toEqual([]);
  await connect(true);
  expect(cardsOf(NOW_TITLE)).toHaveLength(rotation.content.length);
  expect(cardsOf(RANKED_TITLE)).toHaveLength(ranked.content.length);
});

test("경쟁전 맵을 받는 중에 끊기면 덩어리를 남기지 않는다", async () => {
  await open({ [RANKED]: hanging });
  expect(waiting()).toEqual([6]);
  await connect(false);
  expect(heading(RANKED_TITLE)).toBeNull();
  expect(waiting()).toEqual([]);
  expect(cardsOf(NOW_TITLE)).toHaveLength(rotation.content.length);
});

test("받는 동안 제목은 진짜이고 카드는 읽히지 않는다", async () => {
  await open({ [ROTATION]: hanging, [RANKED]: hanging });
  expect(read()).toEqual(["이벤트", NOW_TITLE, RANKED_TITLE]);
  expect(waiting()).toEqual([9, 6]);
});

test("카드를 누르면 그 이벤트로 간다", async () => {
  await open();
  await fireEvent.press(screen.getByRole("link", { name: /^플라잉 판타지, 솔로 쇼다운/ }));
  await fireEvent.press(screen.getByRole("link", { name: "뜨거운 감자, 하이스트" }));
  expect(mockNavigate.mock.calls).toEqual([["/events/15000959"], ["/events/15000053"]]);
});
