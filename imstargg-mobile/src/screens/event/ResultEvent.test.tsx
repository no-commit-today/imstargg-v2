import patches from "@fixtures/statistics/patches.json";
import result from "@fixtures/statistics/result-event.json";
import { onlineManager, useQueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { getNetworkStateAsync, NetworkStateType } from "expo-network";
import { Dimensions, StyleSheet } from "react-native";
import type { StatsTierRange } from "@/domains/statistics/ranges";
import * as format from "@/lib/format";
import { buildQuery } from "@/lib/http/client";
import { colors } from "~/ds/tokens";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { resultEventReplies } from "../../../tests/setup/replies";
import { ResultEvent } from "./ResultEvent";
import type { ShownEvent } from "./useEvent";
import type { InitialFilter } from "./useStatsFilterState";

const mockNavigate = jest.fn<void, [href: string]>();
jest.mock("expo-router", () => {
  // 새로 만들면 모든 줄이 다시 그려진다
  const router = { navigate: (href: string) => mockNavigate(href), canDismiss: () => false };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

/** 최신 패치의 마지막 전투에서 두 시간이 지났다. */
const NOW = Date.parse("2026-12-06T02:00:00Z");
const EVENT: ShownEvent = {
  event: {
    id: 15001330,
    mapName: "인기 급증",
    mapImageUrl: "https://cdn.test/map.webp",
    mode: { id: 5, name: "브롤볼", iconImageUrl: "https://cdn.test/mode.webp", resultType: "RESULT", colorKey: "brawl-ball" },
  },
  endTime: null,
  ranked: false,
};
const PATCHES = "/v1/statistics/patches";
const [RECENT, BEFORE] = patches.content.map(({ patchDate }) => patchDate) as [string, string];
const eventOf = (tierRange: StatsTierRange, patchDate = RECENT) => `/v1/statistics/brawler/result${buildQuery({ eventId: EVENT.event.id, tierRange, patchDate })}`;
const overallOf = (tierRange: StatsTierRange, patchDate = RECENT) => `/v1/statistics/brawler/result${buildQuery({ tierRange, patchDate })}`;
const [T1000, T1500, T2000, MASTERS] = ["TROPHY_1000_PLUS", "TROPHY_1500_PLUS", "TROPHY_2000_PLUS", "RANKED_MASTERS_PLUS"] as const;
const get = (path: string) => `GET ${path}`;
const server = (): Record<string, object> => ({ [PATCHES]: patches, ...resultEventReplies(EVENT.event.id) });

/** 이 이벤트의 통계에서 고른 줄만. 받은 차례는 적은 차례다. */
const only = (...names: string[]) => ({ ...result, items: names.map((name) => result.items.find(({ brawler }) => brawler.name.ko === name)!) });
/** 모든 브롤러의 표본이 모자라다. */
const UNTIERED = { ...result, items: result.items.map((item) => ({ ...item, tier: null })) };

type Look = { meta: string | null; best: string[]; first: string | undefined; detail: string[] };
/** 저마다의 조건에서 머리의 전투 수와 셋, 표의 첫 줄과 그 펼친 내용. */
const FROM = {
  recent: {
    meta: "290,962전투, 최근 업데이트: 2시간 전",
    best: ["롤라, 전체 대비 +8.8%p", "앰버, 전체 대비 +5.7%p", "코스모, 전체 대비 +5.4%p"],
    first: "선더 프로그, 투척수, 티어 S, 승률 71.6%, 픽률 5.3%",
    detail: ["전체 대비", "+4.0%p", "전체 승률", "67.6%", "전투", "15,349"],
  },
  before: {
    meta: "184,207전투, 최근 업데이트: 2026.11.10",
    best: ["롤라, 전체 대비 +11.8%p", "앰버, 전체 대비 +8.7%p", "코스모, 전체 대비 +8.4%p"],
    first: "선더 프로그, 투척수, 티어 S, 승률 73.6%, 픽률 5.3%",
    detail: ["전체 대비", "+7.0%p", "전체 승률", "66.6%", "전투", "15,349"],
  },
  masters: {
    meta: "61,530전투, 최근 업데이트: 2시간 전",
    best: ["롤라, 전체 대비 +4.8%p", "앰버, 전체 대비 +1.7%p", "코스모, 전체 대비 +1.4%p"],
    first: "선더 프로그, 투척수, 티어 S, 승률 68.6%, 픽률 5.3%",
    detail: ["밴률", "5.3%", "전체 대비", "±0.0%p", "전체 승률", "68.6%", "전투", "15,349"],
  },
} satisfies Record<string, Look>;
/** 머리에 통계가 없고 표도 없다. */
const EMPTY: Look = { meta: null, best: [], first: undefined, detail: [] };

const status = (code: number) => () => new Response(null, { status: code });
/** 열어 줄 때까지 기다리게 하는 답. */
function held(body: object) {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return {
    reply: () => opened.then(() => Response.json(body)),
    /** 답만 오고, 화면은 아직 모른다. 화면에는 다음 박자에 알린다. */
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
/** 시계를 100ms 씩 보낸다. */
async function pass(ms: number) {
  for (let left = ms; left > 0; left -= 100) await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(100, left))));
}

function Page({ initial }: { initial: InitialFilter }) {
  const client = useQueryClient();
  return <ResultEvent shown={EVENT} initial={initial} onRefresh={() => client.invalidateQueries()} />;
}
let replies: Record<string, object>;
let api: ReturnType<typeof mockApi>;
/** 열고 처음 열 줄이 그려질 때까지 기다린다. replies 를 고치면 다음 답이 바뀐다. */
async function open(change: Record<string, object> = {}, initial: InitialFilter = { tierRange: T1000, patchDate: null }) {
  replies = { ...server(), ...change };
  api = mockApi(replies);
  await renderScreen(<Page initial={initial} />);
  await pass(300);
}

const [FAILED, OFFLINE, PREPARING, NOTHING, INSUFFICIENT] = [
  "통계를 불러오지 못했어요",
  "인터넷에 연결되지 않았어요",
  "통계를 준비하고 있어요",
  "해당 조건에 통계 데이터가 없어요",
  "데이터가 부족해요",
];
/** 표의 자리에 선 문구. */
const messages = () => [FAILED, OFFLINE, PREPARING, NOTHING, INSUFFICIENT].filter((text) => screen.queryByText(text));
const [AGAIN, RESET] = ["다시 시도", "초기화"];
const button = (name: string | RegExp) => screen.queryByRole("button", { name });
const press = async (name: string | RegExp) => {
  await fireEvent.press(screen.getByRole("button", { name }));
  await pass(100);
};
const pull = async () => {
  await act(async () => void screen.getByTestId("scroll").props.refreshControl.props.onRefresh());
  await pass(100);
};
const connect = async (on: boolean) => {
  await act(async () => onlineManager.setOnline(on));
  await pass(100);
};
/** 셀렉트를 열어 고른다. */
async function choose(label: string, option: string) {
  await fireEvent.press(screen.getByRole("combobox", { name: new RegExp(`^${label}, `) }));
  await fireEvent.press(within(screen.getByTestId("float")).getByRole("radio", { name: option }));
  await pass(100);
}
/** 셀렉트의 이름과 값. 놓인 차례다. */
const chosen = (): string[] => screen.queryAllByRole("combobox").map(({ props }) => props.accessibilityLabel);
const BASIC_FILTERS = ["티어 구간, 트로피 1,000+", "패치, 11월 11일 패치"];

type Host = typeof screen.container;
const hero = () => within(screen.getByTestId("map-hero"));
const labelsOf = (links: Host[]) => links.map(({ props }): string => props.accessibilityLabel);
const rows = () => labelsOf(screen.queryAllByRole("link", { name: /, 티어 [SABCD], / }));
const names = () => rows().map((label) => label.split(", ")[0]);
const best = () => labelsOf(hero().queryAllByRole("link"));
const look = (): Look => ({
  meta: hero().queryByLabelText(/전투, /)?.props["aria-label"] ?? null,
  best: best(),
  first: rows()[0],
  detail: screen.queryAllByTestId("row-detail").flatMap((detail) => detail.queryAll(({ type }) => type === "Text").map(({ children }) => children.join(""))),
});
/** 표의 머리줄. 없으면 undefined 셋이다. */
const heads = () => ["티어", "승률", "픽률"].map((title) => button(new RegExp(`^${title} 정렬`))?.props.accessibilityLabel);
const NO_HEADS = [undefined, undefined, undefined];
/** 표의 덩어리와, 머리의 덩어리(전투 수의 줄과 셋)의 수. */
const waiting = () => [
  screen.queryByTestId("loading-brawlers") !== null,
  screen.getByTestId("map-hero").queryAll(({ props }) => props["aria-busy"] === true || props.accessibilityState?.busy === true).length,
];
const [WAITING, SETTLED] = [[true, 2], [false, 0]];
/** 새 값을 기다리는 동안 머리 아래에 서는 띠. */
const hasBand = () => screen.getByTestId("scroll").queryAll(({ props }) => StyleSheet.flatten(props.style)?.height === 2).length > 0;
const colorOf = (text: string) => StyleSheet.flatten(screen.getAllByText(text, { includeHiddenElements: true }).at(-1)!.props.style).color;

beforeEach(() => jest.useFakeTimers({ now: NOW }));
afterEach(() => void jest.useRealTimers());

describe("조회", () => {
  test("패치를 기다렸다가 처음 조건의 두 통계를 함께 묻는다", async () => {
    const late = held(patches);
    await open({ [PATCHES]: late.reply }, { tierRange: MASTERS, patchDate: null });
    expect(requestsOf(api)).toEqual([get(PATCHES)]);
    // 표 머리는 진짜다
    expect([waiting(), look(), heads()]).toEqual([WAITING, EMPTY, ["티어 정렬, 내림차순", "승률 정렬", "픽률 정렬"]]);
    await late.open();
    await pass(100);
    expect(requestsOf(api).slice(1).toSorted()).toEqual([eventOf(MASTERS), overallOf(MASTERS)].map(get).toSorted());
    await press("선더 프로그 더 보기");
    expect([waiting(), look()]).toEqual([SETTLED, FROM.masters]);
  });

  test("하나만 온 동안에는 모두 덩어리다", async () => {
    const overall = held(server()[overallOf(T1000)]!);
    await open({ [overallOf(T1000)]: overall.reply });
    expect([waiting(), look()]).toEqual([WAITING, EMPTY]);
    await overall.open();
    expect([waiting(), look()]).toEqual([SETTLED, { ...FROM.recent, detail: [] }]);
  });

  test("당기면 패치와 두 통계를 다시 받는다", async () => {
    await open();
    const before = requestsOf(api).length;
    await pull();
    expect(requestsOf(api).slice(before).toSorted()).toEqual([PATCHES, eventOf(T1000), overallOf(T1000)].map(get).toSorted());
  });

  test("당겨서 온 새 값이 같은 조건에서도 선다", async () => {
    await open();
    await press("선더 프로그 더 보기");
    Object.assign(replies, { [eventOf(T1000)]: server()[eventOf(T1000, BEFORE)], [overallOf(T1000)]: server()[overallOf(T1000, BEFORE)] });
    await pull();
    expect(look()).toEqual({ ...FROM.before, meta: "184,207전투, 최근 업데이트: 2시간 전" });
    // 모든 이벤트의 통계만 바뀌었다
    replies[overallOf(T1000)] = server()[overallOf(T1000)]!;
    await pull();
    expect(look().detail).toEqual(["전체 대비", "+6.0%p", "전체 승률", "67.6%", "전투", "15,349"]);
  });
});

describe("다른 조건을 받는 동안", () => {
  test("받는 동안 표 · 전투 수 · 시각 · 셋이 모두 앞 조건의 것이다", async () => {
    const [event, overall] = [eventOf(T1000, BEFORE), overallOf(T1000, BEFORE)].map((path) => held(server()[path]!));
    await open({ [eventOf(T1000, BEFORE)]: event!.reply, [overallOf(T1000, BEFORE)]: overall!.reply });
    await press("선더 프로그 더 보기");
    expect(look()).toEqual(FROM.recent);
    await choose("패치", "11월 3일 패치");
    // 금방 끝나는 답에는 흐려지지 않는다
    expect([hasBand(), colorOf("선더 프로그"), colorOf("+4.0%p")]).toEqual([false, colors.ink, colors.up]);
    await pass(100);
    expect([hasBand(), colorOf("선더 프로그"), colorOf("+4.0%p"), colorOf("67.6%")]).toEqual([true, ...Array(3).fill(colors["ink-3"])]);
    expect([chosen()[1], look(), waiting()]).toEqual(["패치, 11월 3일 패치", FROM.recent, SETTLED]);
    // 이 이벤트의 통계만 왔다
    await event!.open();
    expect([look(), hasBand()]).toEqual([FROM.recent, true]);
    await overall!.open();
    expect([look(), hasBand(), colorOf("+7.0%p")]).toEqual([FROM.before, false, colors.up]);
  });

  test("조건을 바꿔도 고른 정렬이 남는다", async () => {
    await open();
    await press("승률 정렬");
    await choose("티어 구간", "마스터+");
    expect([heads(), look().meta]).toEqual([["티어 정렬", "승률 정렬, 내림차순", "픽률 정렬"], FROM.masters.meta]);
  });

  test("답이 온 박자에 또 골라도 섞이지 않는다", async () => {
    const [event, overall, next] = [eventOf(T1000, BEFORE), overallOf(T1000, BEFORE), eventOf(T1000)].map((path) => held(server()[path]!));
    await open({
      [eventOf(T1000, BEFORE)]: event!.reply,
      [overallOf(T1000, BEFORE)]: overall!.reply,
      [eventOf(MASTERS, BEFORE)]: next!.reply,
      [overallOf(MASTERS, BEFORE)]: server()[overallOf(MASTERS)]!,
    });
    await press("선더 프로그 더 보기");
    await choose("패치", "11월 3일 패치");
    await event!.open();
    await fireEvent.press(screen.getByRole("combobox", { name: /^티어 구간, / }));
    await overall!.arrive();
    await fireEvent.press(within(screen.getByTestId("float")).getByRole("radio", { name: "마스터+" }));
    await pass(300);
    expect(chosen()).toEqual(["티어 구간, 마스터+", "패치, 11월 3일 패치"]);
    // 스쳐 간 11월 3일의 승률에 최신 패치의 시각이 붙지 않는다
    expect(look()).toEqual(FROM.recent);
  });

  test("앞이 0줄이면 받는 동안 없다고 하지 않는다", async () => {
    const [none, one] = [held(UNTIERED), held(only("선더 프로그"))];
    const overall = server()[overallOf(T1000)]!;
    await open({ [eventOf(T1000)]: UNTIERED, [eventOf(T1500)]: none.reply, [overallOf(T1500)]: overall, [eventOf(T2000)]: one.reply, [overallOf(T2000)]: overall });
    expect([messages(), look(), waiting(), heads()]).toEqual([[INSUFFICIENT], EMPTY, SETTLED, NO_HEADS]);
    await choose("티어 구간", "트로피 1,500+");
    await pass(100);
    // 앞 표가 없으니 띠도 두지 않는다
    expect([messages(), look(), waiting(), hasBand()]).toEqual([[], EMPTY, WAITING, false]);
    await none.open();
    expect([messages(), waiting()]).toEqual([[NOTHING], SETTLED]);
    await choose("티어 구간", "트로피 2,000+");
    expect([messages(), waiting()]).toEqual([[], WAITING]);
    await one.open();
    expect([messages(), look()]).toEqual([[], { ...FROM.recent, best: ["선더 프로그, 전체 대비 +4.0%p"], detail: [] }]);
  });
});

describe("상태", () => {
  test.each([
    ["이 이벤트의 통계", eventOf(MASTERS)],
    ["모든 이벤트의 통계", overallOf(MASTERS)],
  ])("하나만 실패해도 실패이고 그것만 다시 받는다: %s", async (_which, path) => {
    await open({ [path]: status(400) });
    await press("선더 프로그 더 보기");
    await choose("티어 구간", "마스터+");
    // 실패하면 앞 조건의 셋을 남기지 않는다
    const failed = [[FAILED], EMPTY, NO_HEADS, SETTLED];
    expect([messages(), look(), heads(), waiting()]).toEqual(failed);
    const again = held(server()[path]!);
    replies[path] = again.reply;
    const before = requestsOf(api).length;
    await press(AGAIN);
    await pass(500);
    // 앞 표도 덩어리도 나오지 않는다
    expect([messages(), look(), heads(), waiting()]).toEqual(failed);
    expect(button(AGAIN)).toBeBusy();
    await again.open();
    expect([messages(), look()]).toEqual([[], FROM.masters]);
    expect(requestsOf(api).slice(before)).toEqual([get(path)]);
  });

  test("둘 다 실패하면 버튼 하나가 둘을 받고, 둘이 모두 올 때까지 문구가 남는다", async () => {
    await open({ [eventOf(T1000)]: status(400), [overallOf(T1000)]: status(400) });
    expect([messages(), look()]).toEqual([[FAILED], EMPTY]);
    const [event, overall] = [eventOf(T1000), overallOf(T1000)].map((path) => held(server()[path]!));
    Object.assign(replies, { [eventOf(T1000)]: event!.reply, [overallOf(T1000)]: overall!.reply });
    await press(AGAIN);
    await event!.open();
    expect([messages(), waiting()]).toEqual([[FAILED], SETTLED]);
    expect(button(AGAIN)).toBeBusy();
    await overall!.open();
    expect([messages(), look().meta]).toEqual([[], FROM.recent.meta]);
  });

  test("다시 시도한 둘 가운데 하나가 또 실패해도 남은 것을 받는 동안 버튼이 돈다", async () => {
    await open({ [eventOf(T1000)]: status(400), [overallOf(T1000)]: status(400) });
    const overall = held(server()[overallOf(T1000)]!);
    replies[overallOf(T1000)] = overall.reply;
    await press(AGAIN);
    expect(button(AGAIN)).toBeBusy();
    await overall.open();
    expect(button(AGAIN)).not.toBeBusy();
    expect([messages(), look()]).toEqual([[FAILED], EMPTY]);
  });

  test("실패한 조건을 거쳐 다른 조건으로 가면 마지막으로 받은 표가 남는다", async () => {
    const masters = held(server()[eventOf(MASTERS)]!);
    await open({ [eventOf(T1500)]: status(400), [overallOf(T1500)]: status(400), [eventOf(MASTERS)]: masters.reply });
    await press("선더 프로그 더 보기");
    await choose("티어 구간", "트로피 1,500+");
    expect([messages(), look()]).toEqual([[FAILED], EMPTY]);
    await choose("티어 구간", "마스터+");
    expect([messages(), look()]).toEqual([[], FROM.recent]);
    await masters.open();
    expect(look()).toEqual(FROM.masters);
  });

  test("기본 조건이 비면 부족하다고 하고, 다른 조건이면 초기화로 기본 조건에 간다", async () => {
    await open({ [eventOf(T1000)]: UNTIERED, [eventOf(MASTERS)]: UNTIERED });
    expect([messages(), button(RESET), look(), heads()]).toEqual([[INSUFFICIENT], null, EMPTY, NO_HEADS]);
    await choose("티어 구간", "마스터+");
    expect([messages(), look(), heads()]).toEqual([[NOTHING], EMPTY, NO_HEADS]);
    await press(RESET);
    expect([messages(), chosen()]).toEqual([[INSUFFICIENT], BASIC_FILTERS]);
    await screen.unmount();

    // 주소로 받은 조건이 아니라 기본 조건으로 가고, 정렬은 남는다
    await open({ [eventOf(T1000, BEFORE)]: UNTIERED }, { tierRange: T1000, patchDate: BEFORE });
    // 기본 구간이어도 앞 패치는 기본 조건이 아니다
    expect(messages()).toEqual([NOTHING]);
    await press(RESET);
    expect([messages(), chosen(), look().first]).toEqual([[], BASIC_FILTERS, FROM.recent.first]);
  });

  test("패치가 없으면 준비 중이고 통계를 묻지 않는다. 연결이 끊겨도 준비 중이다", async () => {
    await open({ [PATCHES]: { content: [] } });
    const state = () => [messages(), look(), heads(), chosen(), button(AGAIN), waiting()];
    const preparing = [[PREPARING], EMPTY, NO_HEADS, [], null, SETTLED];
    expect(state()).toEqual(preparing);
    await connect(false);
    expect(state()).toEqual(preparing);
    expect(requestsOf(api)).toEqual([get(PATCHES)]);
    await screen.unmount();

    // 보는 중에 사라져도 앞 표가 남지 않는다
    await connect(true);
    await open();
    replies[PATCHES] = { content: [] };
    await pull();
    expect(state()).toEqual(preparing);
    await connect(false);
    expect(state()).toEqual(preparing);
  });

  test("연결 없이 조건을 바꾸면 카드로 알리고 이어지면 스스로 받는다", async () => {
    await open();
    await press("선더 프로그 더 보기");
    await connect(false);
    // 끊긴 것만으로는 바뀌지 않는다
    expect([messages(), look()]).toEqual([[], FROM.recent]);
    await choose("티어 구간", "마스터+");
    expect([messages(), look(), heads(), waiting()]).toEqual([[OFFLINE], EMPTY, NO_HEADS, SETTLED]);
    jest.mocked(getNetworkStateAsync).mockResolvedValue({ type: NetworkStateType.NONE, isConnected: false });
    await press(AGAIN);
    expect(messages()).toEqual([OFFLINE]);
    expect(requestsOf(api)).not.toContain(get(eventOf(MASTERS)));
    await connect(true);
    expect([messages(), look()]).toEqual([[], FROM.masters]);
  });

  // 틀이 갈리면 스크롤을 새로 만들어 자리와 초점을 잃는다
  test("받는 중 · 표 · 실패 · 0줄이 모두 같은 틀이다", async () => {
    const first = held(server()[eventOf(T1000)]!);
    await open({ [eventOf(T1000)]: first.reply, [eventOf(T1500)]: status(400), [overallOf(T1500)]: status(400), [eventOf(MASTERS)]: UNTIERED });
    const frames = [screen.getByTestId("scroll")];
    await first.open();
    frames.push(screen.getByTestId("scroll"));
    for (const [option, message] of [["트로피 1,500+", FAILED], ["마스터+", NOTHING]] as const) {
      await choose("티어 구간", option);
      expect(messages()).toEqual([message]);
      frames.push(screen.getByTestId("scroll"));
    }
    replies[PATCHES] = { content: [] };
    await pull();
    expect(messages()).toEqual([PREPARING]);
    frames.push(screen.getByTestId("scroll"));
    expect(new Set(frames).size).toBe(1);
  });
});

describe("표", () => {
  test("셋은 표의 정렬을 바꿔도 그대로이고 오른 것만 있는 만큼이다", async () => {
    await open();
    expect(names().slice(0, 4)).toEqual(["선더 프로그", "빈스", "루", "멜로디"]);
    await press("픽률 정렬");
    expect([heads(), names().includes("선더 프로그"), best()]).toEqual([["티어 정렬", "승률 정렬", "픽률 정렬, 내림차순"], false, FROM.recent.best]);
    await press("픽률 정렬, 내림차순");
    expect([heads()[2], best()]).toEqual(["픽률 정렬, 오름차순", FROM.recent.best]);
    await screen.unmount();

    // 행크는 내렸고 버즈는 같다
    await open({ [eventOf(T1000)]: only("행크", "루", "버즈", "빈스"), [eventOf(MASTERS)]: only("행크") });
    expect(best()).toEqual(["빈스, 전체 대비 +4.4%p", "루, 전체 대비 +2.2%p"]);
    await choose("티어 구간", "마스터+");
    expect([names(), best(), screen.queryByRole("heading", { name: "평소보다 승률이 높은 브롤러" })]).toEqual([["행크"], [], null]);
  });

  test("밴률은 이벤트의 통계에 있을 때만 있다", async () => {
    // 모든 이벤트의 통계에만 밴률이 있다
    await open({ [overallOf(T1000)]: server()[overallOf(MASTERS)]! });
    await press("선더 프로그 더 보기");
    expect(look().detail[0]).toBe("전체 대비");
    await choose("티어 구간", "마스터+");
    expect(look().detail).toEqual(FROM.masters.detail);
  });

  test("밴률이 있는 표에서 값이 없는 줄은 –, 끝 줄만 모서리가 둥글다", async () => {
    const stats = server()[eventOf(MASTERS)] as { items: { brawler: { id: number }; banRate: number | null }[] };
    const items = stats.items.filter(({ brawler }) => only("선더 프로그", "빈스", "루").items.some((item) => item.brawler.id === brawler.id));
    await open({ [eventOf(MASTERS)]: { ...stats, items: items.map((item) => (item.brawler.id === 16000111 ? { ...item, banRate: null } : item)) } }, { tierRange: MASTERS, patchDate: null });
    await press("선더 프로그 더 보기");
    expect(look().detail.slice(0, 2)).toEqual(["밴률", "–"]);
    const corners = screen.getAllByRole("link", { name: /, 티어 [SABCD], / }).map((row) => StyleSheet.flatten(row.parent!.parent!.props.style)?.borderBottomLeftRadius);
    expect(corners).toEqual([undefined, undefined, 16]);
  });

  test("모든 이벤트의 통계에 없는 브롤러는 견주지 않는다", async () => {
    const overall = server()[overallOf(T1000)] as { items: { brawler: { id: number } }[] };
    await open({ [overallOf(T1000)]: { ...overall, items: overall.items.filter(({ brawler }) => brawler.id !== 16000111) } });
    await press("선더 프로그 더 보기");
    expect(look()).toEqual({ ...FROM.recent, detail: ["전체 대비", "–", "전체 승률", "–", "전투", "15,349"] });
  });

  test("한 줄만 펼쳐도 남은 줄을 다시 그리지 않는다", async () => {
    await open({ [eventOf(T1000)]: only("선더 프로그", "빈스", "루", "행크") });
    const percents = jest.spyOn(format, "formatPercent");
    await press("빈스 더 보기");
    const written = percents.mock.calls.map(([value]) => value);
    // 줄마다 승률을 적는다
    expect(result.items.filter(({ winRate }) => written.includes(winRate)).map(({ brawler }) => brawler.name.ko)).toEqual(["빈스"]);
  });

  test("좁은 화면에서는 픽률이 펼친 내용의 첫 항목이고, 픽률 정렬은 티어 순으로 보인다", async () => {
    await open();
    await press("픽률 정렬");
    const resize = (width: number) => act(async () => Dimensions.set({ window: { ...Dimensions.get("window"), width } }));
    await resize(345);
    expect([heads(), names()[0]]).toEqual([["티어 정렬, 내림차순", "승률 정렬", undefined], "선더 프로그"]);
    await press("선더 프로그 더 보기");
    expect(look().detail).toEqual(["픽률", "5.3%", ...FROM.recent.detail]);
    await resize(346);
    expect(heads()).toEqual(["티어 정렬", "승률 정렬", "픽률 정렬, 내림차순"]);
  });

  test("줄과 셋을 누르면 그 브롤러로 간다", async () => {
    await open();
    await fireEvent.press(screen.getByRole("link", { name: FROM.recent.first }));
    await fireEvent.press(screen.getByRole("link", { name: FROM.recent.best[0] }));
    expect(mockNavigate.mock.calls).toEqual([["/brawlers/16000111"], ["/brawlers/16000053"]]);
  });
});
