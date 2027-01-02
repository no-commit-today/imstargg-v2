import colt from "@fixtures/brawlers/16000001.json";
import rankedEvents from "@fixtures/events/ranked.json";
import rotation from "@fixtures/events/rotation.json";
import eventResult from "@fixtures/statistics/event/16000001.json";
import patches from "@fixtures/statistics/patches.json";
import result from "@fixtures/statistics/result-all.json";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { useState, type ComponentProps } from "react";
import { Dimensions, Pressable, StyleSheet } from "react-native";
import type { BrawlerResponse } from "@/domains/brawler/dto";
import { toBrawler } from "@/domains/brawler/model";
import type { StatsFilter } from "@/domains/statistics/queries";
import type { StatsTierRange } from "@/domains/statistics/ranges";
import { buildQuery } from "@/lib/http/client";
import { colors } from "~/ds/tokens";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { EventsCard } from "./EventsCard";

const mockNavigate = jest.fn<void, [href: string]>();
jest.mock("expo-router", () => {
  const router = { navigate: (href: string) => mockNavigate(href) };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

const COLT = toBrawler(colt.brawler as BrawlerResponse);
const PATCHES = patches.content;
const LATEST = PATCHES[0]!.patchDate;
const [ROTATION, RANKED] = ["/v1/events/rotation", "/v1/events/ranked"];
const overallOf = (tierRange: StatsTierRange) => `/v1/statistics/brawler/result${buildQuery({ tierRange, patchDate: LATEST })}`;
const eventsOf = (tierRange: StatsTierRange) => `/v1/statistics/brawler/event/result${buildQuery({ brawlerId: COLT.id, tierRange, patchDate: LATEST })}`;
const get = (path: string) => `GET ${path}`;

const [T1000, T1500, MYTHIC] = ["TROPHY_1000_PLUS", "TROPHY_1500_PLUS", "RANKED_MYTHIC_PLUS"] as const;
const NOW = Date.parse("2026-12-06T02:00:00Z");
const MINUTE = 60_000;
/** 지금부터 이만큼 뒤에 모두 끝나는 로테이션. */
const live = (left: number) => ({ content: rotation.content.map((item) => ({ ...item, endTime: new Date(NOW + left).toISOString() })) });
const ROTATION_10H = live(601 * MINUTE);
/** 이 브롤러의 승률만 바꾼 1인 통계. */
const overall = (winRate: number) => ({ ...result, items: result.items.map((item) => (item.brawler.id === COLT.id ? { ...item, winRate } : item)) });
/** 이벤트마다의 승률을 이만큼 올린 것. */
const events = (up = 0) => ({ content: eventResult.content.map((item) => ({ ...item, winRate: item.winRate + up })) });
/** 구간마다 승률이 저마다 달라, 다른 구간끼리 빼면 어느 구간에도 없는 차이가 나온다. */
const server = (): Record<string, object> => ({
  [ROTATION]: ROTATION_10H,
  [RANKED]: rankedEvents,
  [overallOf(T1000)]: overall(0.462),
  [eventsOf(T1000)]: events(),
  [overallOf(T1500)]: overall(0.5),
  [eventsOf(T1500)]: events(0.01),
  [overallOf(MYTHIC)]: overall(0.49),
  [eventsOf(MYTHIC)]: events(0.01),
});
/** 저마다의 구간에서 첫 줄. */
const FIRST = {
  [T1000]: "캐빈 피버, 브롤 하키, 10시간 남음, 승률 49.7%, 전체 대비 +3.5%p",
  [T1500]: "캐빈 피버, 브롤 하키, 10시간 남음, 승률 50.7%, 전체 대비 +0.7%p",
  [MYTHIC]: "안전지대, 하이스트, 승률 52.3%, 전체 대비 +3.3%p",
};
const CHIP = { trophy: "현재 진행 중", ranked: "경쟁전 맵" };

const status = (code: number) => () => new Response(null, { status: code });
/** 답을 문으로 막아 둔다. */
function held(body: object) {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return {
    reply: () => opened.then(() => Response.json(body)),
    /** 답만 오고, 화면은 아직 모른다. */
    arrive: () =>
      act(async () => {
        open();
        for (let turn = 0; turn < 50; turn++) await Promise.resolve();
      }),
    open: async () => {
      await act(async () => open());
      await pass(100);
    },
  };
}
async function pass(ms: number) {
  for (let left = ms; left > 0; left -= 100) await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(100, left))));
}

type Props = ComponentProps<typeof EventsCard>;
/** 구간을 고르는 버튼을 곁에 둔다. */
function Screen(props: Partial<Props>) {
  const [filter, setFilter] = useState<StatsFilter>({ tierRange: T1000, patchDate: LATEST });
  return (
    <>
      {[T1000, T1500, MYTHIC].map((tierRange) => (
        <Pressable key={tierRange} role="button" aria-label={tierRange} onPress={() => setFilter({ tierRange, patchDate: LATEST })} />
      ))}
      <EventsCard brawler={COLT} filter={filter} patches={PATCHES} blocked={null} {...props} />
    </>
  );
}
let replies: Record<string, object>;
let api: ReturnType<typeof mockApi>;
async function open(change: Record<string, object> = {}, props: Partial<Props> = {}) {
  replies = { ...server(), ...change };
  api = mockApi(replies);
  const view = await renderScreen(<Screen {...props} />);
  await pass(200);
  return view;
}
const pressButton = (name: string) => fireEvent.press(screen.getByRole("button", { name }));
const choose = async (tierRange: StatsTierRange) => {
  await pressButton(tierRange);
  await pass(100);
};
const connect = async (on: boolean) => {
  await act(async () => onlineManager.setOnline(on));
  await pass(100);
};

const labels = () => screen.queryAllByRole("link").map(({ props }): string => props.accessibilityLabel);
const names = () => labels().map((one) => one.split(", ")[0]);
const chip = () => Object.values(CHIP).filter((text) => screen.queryByText(text));
const waiting = () => screen.queryByTestId("waiting-events") !== null;
const [FAILED, OFFLINE, PREPARING, INSUFFICIENT, NONE] = [
  "통계를 불러오지 못했어요",
  "인터넷에 연결되지 않았어요",
  "통계를 준비하고 있어요",
  "데이터가 부족해요",
  "평소보다 승률이 높은 이벤트가 없어요",
];
const messages = () => [FAILED, OFFLINE, PREPARING, INSUFFICIENT, NONE].filter((text) => screen.queryByText(text));
const again = () => screen.queryByRole("button", { name: "다시 시도" });
const more = () => screen.queryByRole("button", { name: /^이벤트 / })?.props.accessibilityLabel;
const colorOf = (text: string) => StyleSheet.flatten(screen.getAllByText(text, { includeHiddenElements: true })[0]!.props.style).color;

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  mockNavigate.mockClear();
});
afterEach(() => void jest.useRealTimers());

describe("줄", () => {
  test("평소보다 승률이 높은 것이 차이 큰 순으로 서고 한 문장으로 읽힌다", async () => {
    await open();
    expect(screen.getByRole("heading", { name: "잘 맞는 이벤트" })).toBeOnTheScreen();
    expect(labels()).toEqual([
      FIRST[T1000],
      "레이어 케이크, 바운티, 10시간 남음, 승률 48.4%, 전체 대비 +2.2%p",
      "인기 급증, 브롤볼, 10시간 남음, 승률 47.4%, 전체 대비 +1.2%p",
    ]);
    expect(screen.queryAllByRole("img")).toEqual([]);
    expect(requestsOf(api).toSorted()).toEqual([ROTATION, overallOf(T1000), eventsOf(T1000)].map(get).toSorted());
  });

  test("셋을 보이고 나머지를 편다", async () => {
    await open();
    expect([names().length, more()]).toEqual([3, "이벤트 2개 더 보기"]);
    await pressButton("이벤트 2개 더 보기");
    expect(names()).toEqual(["캐빈 피버", "레이어 케이크", "인기 급증", "오픈 필드", "녹아웃 그라운드"]);
    // 구간을 바꿔도 펼친 채다
    await choose(T1500);
    expect([names().length, more()]).toEqual([1, undefined]);
    await choose(T1000);
    expect(names()).toHaveLength(5);
    await pressButton("이벤트 접기");
    expect([names().length, more()]).toEqual([3, "이벤트 2개 더 보기"]);
  });

  test("경쟁전 구간은 이번 시즌 맵끼리 견주고 남은 시간이 없다", async () => {
    await open();
    const before = requestsOf(api).length;
    await choose(MYTHIC);
    expect([labels()[0], chip()]).toEqual([FIRST[MYTHIC], [CHIP.ranked]]);
    expect(requestsOf(api).slice(before).toSorted()).toEqual([RANKED, overallOf(MYTHIC), eventsOf(MYTHIC)].map(get).toSorted());
  });

  test("칩의 그림이 앱에 있다", async () => {
    await open();
    const picture = (text: string) => screen.getByText(text).parent!.queryAll(({ type }) => type.includes("ExpoImage")).map(({ props }) => props.recyclingKey);
    expect(picture(CHIP.trophy)).toEqual(["/assets/icon_trophy.webp"]);
    await choose(MYTHIC);
    expect(picture(CHIP.ranked)).toEqual(["/assets/icon_ranked_front.png"]);
  });

  test("끝난 이벤트에는 남은 시간이 없다", async () => {
    await open({ [ROTATION]: live(1.5 * MINUTE) });
    expect(labels()[0]).toBe("캐빈 피버, 브롤 하키, 1분 남음, 승률 49.7%, 전체 대비 +3.5%p");
    replies[ROTATION] = () => new Promise(() => undefined);
    // 다시 받는 동안에도 줄은 남는다
    await act(async () => void (await jest.advanceTimersByTimeAsync(3 * MINUTE)));
    expect(labels()[0]).toBe("캐빈 피버, 브롤 하키, 승률 49.7%, 전체 대비 +3.5%p");
    expect(screen.queryByText(/남음|종료/, { includeHiddenElements: true })).toBeNull();
  });

  test("남은 시간과 함께 들지 않는 화면에서는 모드 이름을 빼고, 문장에는 남긴다", async () => {
    const resize = (width: number, fontScale: number) => Dimensions.set({ window: { ...Dimensions.get("window"), width, fontScale } });
    const mode = (name: string) => screen.queryByText(name, { includeHiddenElements: true });
    for (const [width, scale, shown] of [[360, 1, true], [360, 1.3, false], [412, 1.3, true]] as const) {
      resize(width, scale);
      await open();
      expect([width, scale, mode("브롤 하키") !== null]).toEqual([width, scale, shown]);
      expect(labels()[0]).toBe(FIRST[T1000]);
      expect(screen.getAllByText(/10시간 남음$/, { includeHiddenElements: true })[0]!.props.children).toBe(shown ? "\u00a0· 10시간 남음" : "10시간 남음");
      await screen.unmount();
    }
    // 경쟁전 맵에는 남은 시간이 없어 이름이 든다
    resize(360, 1.3);
    await open();
    await choose(MYTHIC);
    expect(mode("하이스트")).not.toBeNull();
  });

  test("줄을 누르면 고른 구간을 실은 이벤트 상세로 간다", async () => {
    await open();
    await fireEvent.press(screen.getAllByRole("link")[0]!);
    await choose(MYTHIC);
    await fireEvent.press(screen.getAllByRole("link")[0]!);
    expect(mockNavigate.mock.calls).toEqual([["/events/15001222"], ["/events/15000019?tier=RANKED_MYTHIC_PLUS"]]);
  });
});

describe("다른 구간을 받는 동안", () => {
  test.each([
    ["모든 이벤트의 통계", overallOf(T1500), eventsOf(T1500)],
    ["이벤트마다의 통계", eventsOf(T1500), overallOf(T1500)],
  ])("두 통계가 따로 와도 늘 같은 구간끼리 뺀다: %s 가 먼저 온다", async (_which, first, second) => {
    const [early, late] = [first, second].map((path) => held(server()[path]!));
    await open({ [first]: early!.reply, [second]: late!.reply });
    await choose(T1500);
    expect(labels()[0]).toBe(FIRST[T1000]);
    await early!.open();
    expect([labels()[0], names().length]).toEqual([FIRST[T1000], 3]);
    await late!.open();
    expect([labels()[0], names().length]).toEqual([FIRST[T1500], 1]);
  });

  test("답이 온 박자에 또 고르면 보이던 표가 그대로 남는다", async () => {
    const [first, second] = [overallOf(T1500), eventsOf(T1500)].map((path) => held(server()[path]!));
    const never = () => new Promise(() => undefined);
    await open({ [overallOf(T1500)]: first!.reply, [eventsOf(T1500)]: second!.reply, [overallOf(MYTHIC)]: never, [eventsOf(MYTHIC)]: never });
    await choose(T1500);
    await first!.open();
    await second!.arrive();
    await choose(MYTHIC);
    await pass(300);
    expect([labels()[0], chip()]).toEqual([FIRST[T1000], [CHIP.trophy]]);
  });

  test("받는 동안 칩과 주소가 앞 구간의 것이다", async () => {
    const maps = held(rankedEvents);
    await open({ [RANKED]: maps.reply });
    await choose(MYTHIC);
    // 금방 끝나는 답에는 흐려지지 않는다
    expect(colorOf("캐빈 피버")).toBe(colors.ink);
    await pass(100);
    expect([colorOf("캐빈 피버"), colorOf("49.7%"), colorOf("전체 대비 +3.5%p")]).toEqual(Array(3).fill(colors["ink-3"]));
    // 통계는 왔고 경쟁전 맵만 오지 않았다
    expect([labels()[0], chip()]).toEqual([FIRST[T1000], [CHIP.trophy]]);
    await fireEvent.press(screen.getAllByRole("link")[0]!);
    expect(mockNavigate.mock.calls).toEqual([["/events/15001222"]]);
    await maps.open();
    expect([labels()[0], chip()]).toEqual([FIRST[MYTHIC], [CHIP.ranked]]);
    expect(colorOf("전체 대비 +3.3%p")).toBe(colors["ink-2"]);
  });

  test("앞 구간에 줄이 없었으면 덩어리이고 칩은 새 구간의 것이다", async () => {
    const [none, next] = [held({ content: [] }), held(server()[eventsOf(MYTHIC)]!)];
    await open({ [eventsOf(T1000)]: { content: [] }, [eventsOf(T1500)]: none.reply, [eventsOf(MYTHIC)]: next.reply });
    expect(messages()).toEqual([INSUFFICIENT]);
    await choose(T1500);
    expect([messages(), waiting()]).toEqual([[], true]);
    await none.open();
    expect([messages(), waiting()]).toEqual([[INSUFFICIENT], false]);
    await choose(MYTHIC);
    expect([messages(), waiting(), chip()]).toEqual([[], true, [CHIP.ranked]]);
    await next.open();
    expect(labels()[0]).toBe(FIRST[MYTHIC]);
  });
});

describe("상태", () => {
  test("나은 것이 없는 것과 부족한 것을 가른다", async () => {
    await open({ [overallOf(T1000)]: overall(0.7), [eventsOf(T1500)]: { content: [] } });
    expect([messages(), chip()]).toEqual([[NONE], [CHIP.trophy]]);
    await choose(T1500);
    expect(messages()).toEqual([INSUFFICIENT]);
  });

  test("이 브롤러의 승률을 모르면 견주지 않는다", async () => {
    await open({ [overallOf(T1000)]: { ...result, items: [] } });
    expect([messages(), labels()]).toEqual([[INSUFFICIENT], []]);
  });

  test("로테이션까지 와야 그리고, 그때까지 [더 보기]의 자리도 비워 둔다", async () => {
    const maps = held(ROTATION_10H);
    await open({ [ROTATION]: maps.reply });
    expect([waiting(), labels(), chip()]).toEqual([true, [], [CHIP.trophy]]);
    const slots = (screen.getByTestId("waiting-events").children as (typeof screen.container)[]).map(({ props }) => StyleSheet.flatten(props.style).height);
    expect(slots.at(-1)).toBe(60);
    await maps.open();
    expect([waiting(), labels()[0]]).toEqual([false, FIRST[T1000]]);
  });

  test("실패한 것만 다시 받는다", async () => {
    await open({ [overallOf(T1000)]: status(400), [ROTATION]: status(400) });
    expect([messages(), labels()]).toEqual([[FAILED], []]);
    const next = held(ROTATION_10H);
    Object.assign(replies, { [overallOf(T1000)]: overall(0.462), [ROTATION]: next.reply });
    const before = requestsOf(api).length;
    await pressButton("다시 시도");
    await pass(300);
    expect(requestsOf(api).slice(before).toSorted()).toEqual([ROTATION, overallOf(T1000)].map(get).toSorted());
    // 하나가 남아 있는 동안 덩어리로 바뀌지 않는다
    expect([messages(), waiting()]).toEqual([[FAILED], false]);
    expect(again()).toBeBusy();
    await next.open();
    expect([messages(), labels()[0]]).toEqual([[], FIRST[T1000]]);
  });

  test("실패한 구간을 거쳐 다른 구간으로 가면 마지막으로 받은 표가 남는다", async () => {
    const next = held(server()[eventsOf(MYTHIC)]!);
    await open({ [eventsOf(T1500)]: status(400), [eventsOf(MYTHIC)]: next.reply });
    await choose(T1500);
    expect([messages(), labels(), chip()]).toEqual([[FAILED], [], [CHIP.trophy]]);
    await choose(MYTHIC);
    expect([messages(), labels()[0], chip()]).toEqual([[], FIRST[T1000], [CHIP.trophy]]);
    await next.open();
    expect([labels()[0], chip()]).toEqual([FIRST[MYTHIC], [CHIP.ranked]]);
  });

  test("연결 없이 구간을 바꾸면 알리고 이어지면 스스로 받는다", async () => {
    await open();
    await connect(false);
    expect([messages(), labels()[0]]).toEqual([[], FIRST[T1000]]);
    await choose(T1500);
    expect([messages(), labels()]).toEqual([[OFFLINE], []]);
    await connect(true);
    expect([messages(), labels()[0]]).toEqual([[], FIRST[T1500]]);
  });

  test("패치를 모르는 동안 덩어리이고, 없으면 준비 중이고, 받지 못했으면 실패다. 칩은 없다", async () => {
    const retry = jest.fn();
    const blocked = { offline: false, failed: true, retrying: false, retry, data: undefined };
    for (const [props, shown] of [
      [{ patches: undefined }, [[], true]],
      [{ patches: [] }, [[PREPARING], false]],
      [{ patches: undefined, blocked }, [[FAILED], false]],
    ] as const) {
      const view = await open({}, { ...props, patches: props.patches as Props["patches"], filter: null });
      expect([messages(), waiting()]).toEqual(shown);
      expect([chip(), requestsOf(api)]).toEqual([[], []]);
      if (again()) await pressButton("다시 시도");
      await view.unmount();
    }
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
