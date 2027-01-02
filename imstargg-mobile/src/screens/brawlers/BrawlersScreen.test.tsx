import patches from "@fixtures/statistics/patches.json";
import result from "@fixtures/statistics/result-all.json";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { getNetworkStateAsync, NetworkStateType } from "expo-network";
import { DeviceEventEmitter, Dimensions, FlatList, StyleSheet, TextInput } from "react-native";
import type { StatsTierRange } from "@/domains/statistics/ranges";
import * as format from "@/lib/format";
import { buildQuery } from "@/lib/http/client";
import { colors } from "~/ds/tokens";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { brawlersReplies } from "../../../tests/setup/replies";
import { BrawlersScreen } from "./BrawlersScreen";

jest.mock("expo-router", () => {
  // 새로 만들면 모든 줄이 다시 그려진다
  const router = { navigate: () => undefined, canDismiss: () => false };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

/** 최신 패치의 마지막 전투에서 두 시간이 지났다. */
const NOW = Date.parse("2026-12-06T02:00:00Z");
const [BRAWLERS, PATCHES] = ["/v1/brawlers", "/v1/statistics/patches"];
const [RECENT, BEFORE, NEXT] = ["2026-11-11", "2026-11-03", "2026-12-06"];
const statsOf = (tierRange: StatsTierRange, patchDate = RECENT) => `/v1/statistics/brawler/result${buildQuery({ tierRange, patchDate })}`;
const enemiesOf = (tierRange: StatsTierRange, patchDate = RECENT) => `/v1/statistics/brawler/enemy/result${buildQuery({ brawlerId: 16000111, tierRange, patchDate })}`;
const [BASIC, BASIC_BEFORE, MASTERS] = [statsOf("TROPHY_1000_PLUS"), statsOf("TROPHY_1000_PLUS", BEFORE), statsOf("RANKED_MASTERS_PLUS")];
const [TROPHY_1500, TROPHY_2000] = [statsOf("TROPHY_1500_PLUS"), statsOf("TROPHY_2000_PLUS")];
const get = (path: string) => `GET ${path}`;

/** 최신 패치의 통계에서 고른 줄만. 받은 차례는 적은 차례다. */
const only = (...names: string[]) => ({ ...result, items: names.map((name) => result.items.find(({ brawler }) => brawler.name.ko === name)!) });
/** 모든 브롤러의 표본이 모자라다. */
const UNTIERED = { ...result, items: result.items.map((item) => ({ ...item, tier: null })) };
/** 새 패치가 등록됐다. */
const NEXT_PATCH = { content: [{ patchDate: NEXT, lastBattleAt: "2026-12-06T01:30:00Z" }, ...patches.content] };
const NEXT_STATS = { ...only("콜트"), totalBattleCount: 5_120 };

/** 저마다의 조건에서 선더 프로그의 승률과 전투 수 줄. */
const FROM = {
  recent: ["승률 67.6%", "12,381,058전투 · 최근 업데이트: 2시간 전"],
  before: ["승률 64.8%", "8,204,116전투 · 최근 업데이트: 2026.11.10"],
  masters: ["승률 60.1%", "1,284,302전투 · 최근 업데이트: 2시간 전"],
};
/** 저마다의 조건에서 선더 프로그가 상대하기 어려운 셋. */
const ENEMIES = { recent: ["빈스", "행크", "루"], before: ["행크", "루", "올리"], masters: ["루", "올리", "애쉬"] };

const status = (code: number) => () => new Response(null, { status: code });
const json = (body: object) => () => Response.json(body);
/** 열어 줄 때까지 기다리게 하는 답. */
function held(reply: () => Response) {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return {
    reply: () => opened.then(reply),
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
let replies: Record<string, object>;
let api: ReturnType<typeof mockApi>;
/** 열고 첫 줄들이 그려질 때까지 기다린다. replies 를 고치면 다음 답이 바뀐다. */
async function open(change: Record<string, object> = {}) {
  replies = { ...brawlersReplies(), ...change };
  api = mockApi(replies);
  const view = await renderScreen(<BrawlersScreen />);
  await pass(200);
  return view;
}

const [FAILED, OFFLINE, PREPARING, NOTHING, ERROR] = ["통계를 불러오지 못했어요", "인터넷에 연결되지 않았어요", "통계를 준비하고 있어요", "해당 조건에 통계 데이터가 없어요", "문제가 발생했어요"];
/** 표의 자리에 선 문구. */
const messages = () => [FAILED, OFFLINE, PREPARING, NOTHING].filter((text) => screen.queryByText(text));
const AGAIN = "다시 시도";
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

/** 셀렉트의 이름과 값. 놓인 차례다. */
const chosen = (): string[] => screen.queryAllByRole("combobox").map(({ props }) => props.accessibilityLabel);
const filters = (tierRange: string, role: string, patch: string) => [`티어 구간, ${tierRange}`, `역할, ${role}`, `패치, ${patch}`];
const BASIC_FILTERS = filters("트로피 1,000+", "전체 역할", "11월 11일 패치");
/** 셀렉트를 열어 고른다. */
async function choose(label: string, option: string) {
  await fireEvent.press(screen.getByRole("combobox", { name: new RegExp(`^${label}, `) }));
  await fireEvent.press(within(screen.getByTestId("float")).getByRole("radio", { name: option }));
  await pass(100);
}
const field = () => screen.getByRole("searchbox", { name: "브롤러 이름 검색" });
async function type(text: string) {
  await fireEvent.changeText(field(), text);
  await pass(100);
}

const labels = () => screen.queryAllByRole("link", { name: /, 티어 [SABCD], / }).map(({ props }): string => props.accessibilityLabel);
const names = () => labels().map((label) => label.split(", ")[0]);
/** 펼친 줄의 핀. */
const pins = () => screen.queryAllByTestId("row-detail").flatMap((detail) => within(detail).queryAllByRole("link").map(({ props }): string => props.accessibilityLabel));
/** 선더 프로그의 승률과 전투 수 줄. 줄이 덩어리면 '덩어리', 없으면 null 이다. */
const look = () => {
  const line = screen.queryByTestId("stats-line");
  const count = line && within(line).queryByText(/전투/);
  return [labels().find((label) => label.startsWith("선더 프로그, "))?.split(", ")[3], count ? count.children.join("") : line && "덩어리"];
};
/** 표의 머리줄. 없으면 undefined 셋이다. */
const heads = () => ["티어", "승률", "픽률"].map((title) => button(new RegExp(`^${title} 정렬`))?.props.accessibilityLabel);
const NO_HEADS = [undefined, undefined, undefined];
/** 받는 동안의 열두 줄. */
const waiting = () => screen.queryByTestId("loading-brawlers") !== null;
/** 새 값을 기다리는 동안 머리 아래에 서는 띠. */
const hasBand = () => screen.getByTestId("scroll").queryAll(({ props }) => StyleSheet.flatten(props.style)?.height === 2).length > 0;
const isDim = (name: string) => StyleSheet.flatten(screen.getByText(name, { includeHiddenElements: true }).props.style).color === colors["ink-3"];

beforeEach(() => jest.useFakeTimers({ now: NOW }));
afterEach(() => void jest.useRealTimers());

describe("조회", () => {
  test("처음 열면 셋을 묻고 통계만 패치를 기다린다", async () => {
    const late = held(json(patches));
    await open({ [PATCHES]: late.reply });
    expect(requestsOf(api).toSorted()).toEqual([BRAWLERS, PATCHES].map(get));
    expect([chosen(), waiting(), look()]).toEqual([["티어 구간, 트로피 1,000+", "역할, 전체 역할"], true, [undefined, "덩어리"]]);
    // 표 머리는 진짜다
    expect(heads()).toEqual(["티어 정렬, 내림차순", "승률 정렬", "픽률 정렬"]);
    await late.open();
    expect(requestsOf(api).slice(2)).toEqual([get(BASIC)]);
    await pass(100);
    expect([chosen(), waiting(), look()]).toEqual([BASIC_FILTERS, false, FROM.recent]);
    await pass(2_000);
    expect(requestsOf(api)).toHaveLength(3);
  });

  test("새 패치가 등록되면 고르지 않은 사람은 새 패치로 옮겨 가고, 고른 사람은 남는다", async () => {
    const late = held(json(NEXT_STATS));
    const next = { [PATCHES]: NEXT_PATCH, [statsOf("TROPHY_1000_PLUS", NEXT)]: late.reply };
    const view = await open();
    Object.assign(replies, next);
    await pull();
    // 새 패치의 통계가 올 때까지 앞 패치의 표와 시각이다
    expect([chosen()[2], look()]).toEqual(["패치, 12월 6일 패치", FROM.recent]);
    await late.open();
    expect([names(), look()[1]]).toEqual([["콜트"], "5,120전투 · 최근 업데이트: 30분 전"]);
    await view.unmount();

    await open();
    await choose("패치", "11월 3일 패치");
    Object.assign(replies, next);
    await pull();
    expect([chosen()[2], look()]).toEqual(["패치, 11월 3일 패치", FROM.before]);
    // 고른 패치가 목록에서 사라지면 최신이다. 그사이 앞 표의 시각은 알 수 없다
    replies[PATCHES] = { content: [NEXT_PATCH.content[0]] };
    replies[statsOf("TROPHY_1000_PLUS", NEXT)] = held(json(NEXT_STATS)).reply;
    await pull();
    expect([chosen()[2], look()]).toEqual(["패치, 12월 6일 패치", [FROM.before[0], "8,204,116전투"]]);
  });

  test("브롤러 목록을 받지 못해도 표가 선다", async () => {
    await open({ [BRAWLERS]: status(400) });
    expect([look(), names().length, messages(), button(AGAIN)]).toEqual([FROM.recent, 20, [], null]);
  });

  test("당기면 모두 다시 받는다", async () => {
    await open();
    await press("선더 프로그 더 보기");
    // 트로피 구간에는 밴이 없다
    expect([pins(), screen.queryByText("밴률")]).toEqual([ENEMIES.recent, null]);
    const before = requestsOf(api).length;
    await pull();
    expect(requestsOf(api).slice(before).toSorted()).toEqual([BRAWLERS, PATCHES, BASIC, enemiesOf("TROPHY_1000_PLUS")].map(get).toSorted());
  });
});

describe("거르기와 정렬", () => {
  test("역할과 이름은 묻지 않고 거르고, 밴률 항목은 그대로다", async () => {
    const { items } = result;
    const ranked = { ...result, items: items.map((item) => ({ ...item, banRate: item.brawler.role === "TANK" ? null : item.pickRate })) };
    await open({ [MASTERS]: ranked });
    await choose("티어 구간", "마스터+");
    const before = requestsOf(api).length;
    await choose("역할", "탱커");
    expect(names().slice(0, 4)).toEqual(["행크", "애쉬", "올리", "엘 프리모"]);
    await type(" 행 ");
    expect([names(), look()[1]]).toEqual([["행크"], FROM.recent[1]]);
    expect(requestsOf(api)).toHaveLength(before);
    // 남은 줄에 밴률이 없어도 표에는 있다
    await press("행크 더 보기");
    const detail = within(screen.getByTestId("row-detail"));
    expect([detail.queryByText("밴률"), detail.queryByLabelText("기록 없음")]).not.toContain(null);
  });

  test("처음은 티어가 높은 순이고 쉬는 열은 내림차순부터다", async () => {
    await open();
    expect(heads()).toEqual(["티어 정렬, 내림차순", "승률 정렬", "픽률 정렬"]);
    expect(names().slice(0, 10)).toEqual(["선더 프로그", "빈스", "루", "행크", "멜로디", "미스터 P", "게일", "애쉬", "올리", "엘 프리모"]);
    await press("승률 정렬");
    expect(heads()).toEqual(["티어 정렬", "승률 정렬, 내림차순", "픽률 정렬"]);
    expect(names().slice(0, 4)).toEqual(["선더 프로그", "빈스", "행크", "루"]);
    await press("승률 정렬, 내림차순");
    expect(heads()[1]).toBe("승률 정렬, 오름차순");
    await press("픽률 정렬");
    expect(heads()).toEqual(["티어 정렬", "승률 정렬", "픽률 정렬, 내림차순"]);
    expect(names().slice(0, 4)).toEqual(["모티스", "에드거", "콜트", "리코"]);
  });

  test("같은 점수는 받은 차례다", async () => {
    // 게일 · 애쉬 · 올리는 63 으로 같다
    await open({ [BASIC]: only("올리", "행크", "게일", "애쉬") });
    expect(names()).toEqual(["행크", "올리", "게일", "애쉬"]);
    await press("티어 정렬, 내림차순");
    expect(names()).toEqual(["올리", "게일", "애쉬", "행크"]);
  });

  test("정렬을 바꿔도 펼친 줄은 펼친 채다", async () => {
    await open();
    await press("선더 프로그 더 보기");
    await press("승률 정렬");
    expect(button("선더 프로그 더 보기")).toBeExpanded();
    expect([screen.getAllByTestId("row-detail").length, pins()]).toEqual([1, ENEMIES.recent]);
  });

  // 한 글자마다 모든 줄을 그리면 자판이 끊긴다
  test("이름을 치거나 한 줄을 펼쳐도 남은 줄을 다시 그리지 않는다", async () => {
    await open({ [BASIC]: only("선더 프로그", "빈스", "콜트", "콜레트") });
    const percents = jest.spyOn(format, "formatPercent");
    /** 그사이 그려진 줄. 줄마다 승률을 적는다. */
    const drawn = () => {
      const written = percents.mock.calls.map(([value]) => value);
      percents.mockClear();
      return result.items.filter(({ winRate }) => written.includes(winRate)).map(({ brawler }) => brawler.name.ko);
    };
    await press("선더 프로그 더 보기");
    expect(drawn()).toEqual(["선더 프로그"]);
    await type("콜");
    // 끝줄이던 콜트는 그대로 끝줄이다
    expect(names()).toEqual(["콜레트", "콜트"]);
    expect(drawn()).toEqual([]);
  });

  test("픽률로 정렬한 채 폭이 좁아지면 티어 순으로 보이고, 돌아오면 픽률 순이다", async () => {
    await open();
    await press("픽률 정렬");
    const resize = (width: number, fontScale: number) => act(async () => Dimensions.set({ window: { width, height: 915, scale: 2.625, fontScale } }));
    // 표는 창보다 양옆 16 씩 좁다
    for (const [narrow, wide, scale] of [[345, 346, 1], [374, 375, 1.3]] as const) {
      await resize(narrow, scale);
      expect([heads(), names()[0]]).toEqual([["티어 정렬, 내림차순", "승률 정렬", undefined], "선더 프로그"]);
      await resize(wide, scale);
      expect([heads(), names()[0]]).toEqual([["티어 정렬", "승률 정렬", "픽률 정렬, 내림차순"], "모티스"]);
    }
  });
});

describe("상태", () => {
  test("다른 조건을 받는 동안 앞 줄과 앞 전투 수 · 시각, 앞 조건의 상대가 남는다", async () => {
    const before = held(json(brawlersReplies()[BASIC_BEFORE]!));
    await open({ [BASIC_BEFORE]: before.reply });
    await press("선더 프로그 더 보기");
    await choose("패치", "11월 3일 패치");
    // 금방 끝나는 답에는 흐려지지 않는다
    expect([hasBand(), isDim("선더 프로그")]).toEqual([false, false]);
    await pass(100);
    expect([hasBand(), isDim("선더 프로그")]).toEqual([true, true]);
    expect([chosen()[2], look(), pins(), waiting()]).toEqual(["패치, 11월 3일 패치", FROM.recent, ENEMIES.recent, false]);
    expect(requestsOf(api)).not.toContain(get(enemiesOf("TROPHY_1000_PLUS", BEFORE)));
    await before.open();
    expect([hasBand(), isDim("선더 프로그")]).toEqual([false, false]);
    expect([look(), pins()]).toEqual([FROM.before, ENEMIES.before]);
  });

  test("답이 온 박자에 또 고르면 보이던 표가 그대로 남는다", async () => {
    const [before, masters] = [BASIC_BEFORE, MASTERS].map((path) => held(json(brawlersReplies()[path]!)));
    await open({ [BASIC_BEFORE]: before!.reply, [statsOf("RANKED_MASTERS_PLUS", BEFORE)]: masters!.reply });
    await press("선더 프로그 더 보기");
    await choose("패치", "11월 3일 패치");
    await fireEvent.press(screen.getByRole("combobox", { name: /^티어 구간, / }));
    await before!.arrive();
    await fireEvent.press(within(screen.getByTestId("float")).getByRole("radio", { name: "마스터+" }));
    await pass(300);
    expect(chosen()).toEqual(filters("마스터+", "전체 역할", "11월 3일 패치"));
    // 스쳐 간 11월 3일의 승률에 최신 패치의 시각과 상대가 붙지 않는다
    expect([look(), pins()]).toEqual([FROM.recent, ENEMIES.recent]);
  });

  test("실패한 조건을 거쳐 다른 조건으로 가면 마지막으로 받은 표가 남는다", async () => {
    const masters = held(json(brawlersReplies()[MASTERS]!));
    await open({ [TROPHY_1500]: status(400), [MASTERS]: masters.reply });
    await press("선더 프로그 더 보기");
    await choose("티어 구간", "트로피 1,500+");
    expect([messages(), look(), heads()]).toEqual([[FAILED], [undefined, null], NO_HEADS]);
    await choose("티어 구간", "마스터+");
    expect([messages(), look(), pins()]).toEqual([[], FROM.recent, ENEMIES.recent]);
    await masters.open();
    expect([look(), pins()]).toEqual([FROM.masters, ENEMIES.masters]);
  });

  test("다시 시도가 끝날 때까지 문구가 남는다", async () => {
    await open({ [MASTERS]: status(400) });
    await choose("티어 구간", "마스터+");
    const failed = [[FAILED], [undefined, null], NO_HEADS];
    expect([messages(), look(), heads()]).toEqual(failed);
    const again = held(json(brawlersReplies()[MASTERS]!));
    replies[MASTERS] = again.reply;
    const before = requestsOf(api).length;
    await press(AGAIN);
    await pass(500);
    // 앞 표도 덩어리도 나오지 않는다
    expect([messages(), look(), heads()]).toEqual(failed);
    expect(waiting()).toBe(false);
    expect(button(AGAIN)).toBeBusy();
    await again.open();
    expect([messages(), look()]).toEqual([[], FROM.masters]);
    expect(requestsOf(api).slice(before)).toEqual([get(MASTERS)]);
  });

  test("앞 결과가 0줄이면 받는 동안 없다고 하지 않는다", async () => {
    const [none, one] = [held(json(only("행크"))), held(json(only("선더 프로그")))];
    await open({ [BASIC]: only("행크"), [TROPHY_1500]: none.reply, [TROPHY_2000]: one.reply });
    await choose("역할", "투척수");
    expect(messages()).toEqual([NOTHING]);
    await choose("티어 구간", "트로피 1,500+");
    await pass(100);
    // 앞 표가 없으니 전투 수도 비우고 띠도 두지 않는다
    expect([messages(), waiting(), look()[1], hasBand()]).toEqual([[], true, "덩어리", false]);
    await none.open();
    expect([messages(), waiting(), look()[1]]).toEqual([[NOTHING], false, FROM.recent[1]]);
    await choose("티어 구간", "트로피 2,000+");
    await one.open();
    expect([messages(), names()]).toEqual([[], ["선더 프로그"]]);
  });

  test("이름이 없으면 이름부터 말하고, 지우면 칸에 초점이 간다", async () => {
    await open({ [BASIC]: only("행크", "콜트") });
    await choose("역할", "투척수");
    await type("콜라 ");
    expect(screen.getByText("‘콜라’와 일치하는 브롤러가 없어요")).toBeOnTheScreen();
    expect([messages(), look()[1], heads()]).toEqual([[], FROM.recent[1], NO_HEADS]);
    await type("콜린");
    expect(screen.getByText("‘콜린’과 일치하는 브롤러가 없어요")).toBeOnTheScreen();
    const focus = jest.spyOn(TextInput.prototype, "focus");
    await press("검색어 지우기");
    await pass(300);
    expect(focus).toHaveBeenCalledTimes(1);
    expect([field().props.value, messages()]).toEqual(["", [NOTHING]]);
  });

  test("초기화는 티어 구간 · 패치 · 역할을 되돌리고 정렬은 둔다", async () => {
    await open({ [statsOf("RANKED_MASTERS_PLUS", BEFORE)]: only("행크") });
    await press("승률 정렬");
    await choose("티어 구간", "마스터+");
    await choose("패치", "11월 3일 패치");
    await choose("역할", "투척수");
    expect([messages(), chosen()]).toEqual([[NOTHING], filters("마스터+", "투척수", "11월 3일 패치")]);
    await press("초기화");
    expect([messages(), chosen(), look()]).toEqual([[], BASIC_FILTERS, FROM.recent]);
    expect(heads()[1]).toBe("승률 정렬, 내림차순");
    // 고르지 않은 것으로 돌아가 새 패치를 따라간다
    Object.assign(replies, { [PATCHES]: NEXT_PATCH, [statsOf("TROPHY_1000_PLUS", NEXT)]: NEXT_STATS });
    await pull();
    expect(chosen()[2]).toBe("패치, 12월 6일 패치");
  });

  test("패치가 없으면 준비 중이고 통계를 묻지 않는다. 연결이 끊겨도 준비 중이다", async () => {
    const view = await open({ [PATCHES]: { content: [] } });
    const state = () => [messages(), look(), heads(), chosen(), button(AGAIN)];
    const prepared = [[PREPARING], [undefined, null], NO_HEADS, BASIC_FILTERS.slice(0, 2), null];
    expect(state()).toEqual(prepared);
    await connect(false);
    expect(state()).toEqual(prepared);
    expect(requestsOf(api).toSorted()).toEqual([BRAWLERS, PATCHES].map(get));
    await view.unmount();

    // 보는 중에 사라져도 앞 표가 남지 않는다
    await connect(true);
    await open();
    replies[PATCHES] = { content: [] };
    await pull();
    expect([state(), names()]).toEqual([prepared, []]);
  });

  test("기본 조건이 비면 준비 중이고 다른 조건이 비면 없다고 한다", async () => {
    await open({ [BASIC]: UNTIERED, [MASTERS]: UNTIERED });
    expect([messages(), look(), heads(), button("초기화")]).toEqual([[PREPARING], [undefined, null], NO_HEADS, null]);
    await choose("티어 구간", "마스터+");
    expect([messages(), look()[1]]).toEqual([[NOTHING], FROM.recent[1]]);
    await press("초기화");
    expect(messages()).toEqual([PREPARING]);
    // 거르기 전에 줄이 있으면 준비 중이 아니다
    replies[BASIC] = only("행크");
    await pull();
    await choose("역할", "투척수");
    expect(messages()).toEqual([NOTHING]);
    // 처음 받는 기본 조건은 올 때까지 준비 중이라고 하지 않는다
    await choose("티어 구간", "마스터+");
    const next = held(json(NEXT_STATS));
    Object.assign(replies, { [PATCHES]: NEXT_PATCH, [statsOf("RANKED_MASTERS_PLUS", NEXT)]: UNTIERED, [statsOf("TROPHY_1000_PLUS", NEXT)]: next.reply });
    await pull();
    await press("초기화");
    await pass(100);
    expect([messages(), waiting()]).toEqual([[], true]);
    await next.open();
    expect(names()).toEqual(["콜트"]);
  });

  test("패치를 받지 못하면 화면 전체가 오류이고, 되살아나면 고른 티어 구간이 남아 있다", async () => {
    const late = held(status(400));
    await open({ [PATCHES]: late.reply });
    await choose("티어 구간", "마스터+");
    await late.open();
    expect(screen.getByRole("heading", { name: ERROR })).toBeOnTheScreen();
    expect([chosen(), messages()]).toEqual([[], []]);
    replies[PATCHES] = patches;
    await press(AGAIN);
    await pass(100);
    expect([chosen(), look()]).toEqual([filters("마스터+", "전체 역할", "11월 11일 패치"), FROM.masters]);
    expect(requestsOf(api)).not.toContain(get(BASIC));
  });

  test("연결 없이 열면 화면 전체가 연결 없음이고, 이어지면 스스로 받는다", async () => {
    onlineManager.setOnline(false);
    await open();
    expect(screen.getByRole("heading", { name: OFFLINE })).toBeOnTheScreen();
    expect([chosen(), requestsOf(api)]).toEqual([[], []]);
    await connect(true);
    await pass(100);
    expect([chosen(), look()]).toEqual([BASIC_FILTERS, FROM.recent]);
  });

  test("연결 없이 조건을 바꾸면 카드로 알리고 이어지면 스스로 받는다", async () => {
    await open();
    await connect(false);
    // 끊긴 것만으로는 바뀌지 않는다
    expect([messages(), look()]).toEqual([[], FROM.recent]);
    await choose("티어 구간", "마스터+");
    await pass(100);
    expect([messages(), look(), heads(), waiting()]).toEqual([[OFFLINE], [undefined, null], NO_HEADS, false]);
    jest.mocked(getNetworkStateAsync).mockResolvedValue({ type: NetworkStateType.NONE, isConnected: false });
    await press(AGAIN);
    expect(messages()).toEqual([OFFLINE]);
    expect(requestsOf(api)).not.toContain(get(MASTERS));
    await connect(true);
    expect([messages(), look()]).toEqual([[], FROM.masters]);
  });
});

describe("자리", () => {
  const LINE_Y = 64;
  const minHeight = () => StyleSheet.flatten(screen.getByTestId("scroll").props.contentContainerStyle).minHeight;
  /** 칸의 위에 거르기 줄까지의 8 만 남긴다. */
  const OFFSET = 48 + LINE_Y - 8;
  const KEPT = OFFSET + 12 + 875;
  /** 놓으면 거르기 줄까지만이다. 내린 채 줄이 줄어도 셀렉트가 제자리에 있다. */
  const FREE = 48 + LINE_Y + 875;
  const placeName = () => fireEvent(screen.getByTestId("name-line"), "layout", { nativeEvent: { layout: { x: 16, y: LINE_Y, width: 380, height: 44 } } });

  test("칸에 초점이 있거나 글이 있는 동안 위에 붙잡고, 지우고 나가면 놓는다", async () => {
    const toOffset = jest.spyOn(FlatList.prototype, "scrollToOffset");
    await open();
    await placeName();
    expect([minHeight(), toOffset.mock.calls]).toEqual([FREE, []]);
    await fireEvent(field(), "focus");
    await pass(100);
    expect(minHeight()).toBe(KEPT);
    expect(toOffset.mock.calls).toEqual([[{ offset: OFFSET, animated: false }]]);
    await type("없는 이름");
    await fireEvent(field(), "blur");
    await pass(100);
    expect(minHeight()).toBe(KEPT);
    await type("");
    expect(minHeight()).toBe(FREE);
    // 놓은 뒤에는 다른 칸의 키보드가 떠도 밀지 않는다
    await act(async () => DeviceEventEmitter.emit("keyboardDidShow", { endCoordinates: { height: 300 } }));
    expect(toOffset).toHaveBeenCalledTimes(1);
  });

  // 사라지는 칸은 초점이 나갔다고 알려 주지 않는다
  test("칸에 초점이 있는 채 화면이 오류가 되면 붙잡은 것을 놓는다", async () => {
    const late = held(status(400));
    await open({ [PATCHES]: late.reply });
    await placeName();
    await fireEvent(field(), "focus");
    expect(minHeight()).toBe(KEPT);
    await late.open();
    replies[PATCHES] = patches;
    await press(AGAIN);
    await pass(100);
    expect([look(), minHeight()]).toEqual([FROM.recent, FREE]);
  });
});
