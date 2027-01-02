import patches from "@fixtures/statistics/patches.json";
import rank from "@fixtures/statistics/rank.json";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { getNetworkStateAsync, NetworkStateType } from "expo-network";
import { Dimensions, StyleSheet } from "react-native";
import type { StatsTierRange } from "@/domains/statistics/ranges";
import { buildQuery } from "@/lib/http/client";
import { routes } from "@/lib/routes";
import { colors } from "~/ds/tokens";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { eventReplies } from "../../../tests/setup/replies";
import { EventScreen } from "./EventScreen";

const mockNavigate = jest.fn<void, [href: string]>();
jest.mock("expo-router", () => {
  // 새로 만들면 모든 줄이 다시 그려진다
  const router = { navigate: (href: string) => mockNavigate(href), canDismiss: () => false };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

/** 최신 패치의 마지막 전투에서 두 시간이 지났다. */
const NOW = Date.parse("2026-12-06T02:00:00Z");
/** 솔로 쇼다운의 플라잉 판타지. */
const EVENT = 15000959;
const PATCHES = "/v1/statistics/patches";
const [RECENT, BEFORE, NEXT] = ["2026-11-11", "2026-11-03", "2026-12-06"];
const statsOf = (tierRange: StatsTierRange, patchDate = RECENT) => `/v1/statistics/brawler/rank${buildQuery({ eventId: EVENT, tierRange, patchDate })}`;
const [BASIC, BASIC_BEFORE, MASTERS, MASTERS_BEFORE, TROPHY_1500] = [
  statsOf("TROPHY_1000_PLUS"),
  statsOf("TROPHY_1000_PLUS", BEFORE),
  statsOf("RANKED_MASTERS_PLUS"),
  statsOf("RANKED_MASTERS_PLUS", BEFORE),
  statsOf("TROPHY_1500_PLUS"),
];
const get = (path: string) => `GET ${path}`;

/** 받은 차례는 적은 차례다. */
const ranks = (...rows: [name: string, averageRank: number, totalBattleCount: number][]) => ({
  content: rows.map(([name, averageRank, totalBattleCount]) => ({ brawler: rank.content.find(({ brawler }) => brawler.name.ko === name)!.brawler, averageRank, totalBattleCount })),
});
const NOTHING = { content: [] };
/** 새 패치가 등록됐다. */
const NEXT_PATCH = { content: [{ patchDate: NEXT, lastBattleAt: "2026-12-06T01:30:00Z" }, ...patches.content] };
/** 저마다의 조건에서 콜트의 평균 순위가 다르다. */
const STATS = {
  [BASIC]: ranks(["콜트", 3.9, 2_137], ["쉘리", 3.2, 1_200], ["발리", 3.4, 6_822], ["엘 프리모", 6.2, 1_570]),
  [BASIC_BEFORE]: ranks(["쉘리", 4.4, 900], ["콜트", 4.1, 1_800]),
  [MASTERS]: ranks(["콜트", 2.7, 310]),
};
/** 저마다의 조건에서 콜트의 평균 순위와 머리의 시각. */
const FROM = {
  recent: ["평균 순위 3.9위", "최근 업데이트: 2시간 전"],
  before: ["평균 순위 4.1위", "최근 업데이트: 2026.11.10"],
  masters: ["평균 순위 2.7위", "최근 업데이트: 2시간 전"],
};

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
/** 열고 첫 답까지 기다린다. replies 를 고치면 다음 답이 바뀐다. */
async function open(change: Record<string, object> = {}, tierRange: StatsTierRange = "TROPHY_1000_PLUS", patchDate: string | null = null) {
  replies = { ...eventReplies(EVENT), ...STATS, ...change };
  api = mockApi(replies);
  const view = await renderScreen(<EventScreen id={EVENT} tierRange={tierRange} patchDate={patchDate} />);
  await pass(200);
  return view;
}
/** 물은 통계. */
const asked = () => requestsOf(api).filter((line) => line.includes("/v1/statistics/brawler/"));

const [FAILED, OFFLINE, PREPARING, INSUFFICIENT, NO_RESULT] = ["통계를 불러오지 못했어요", "인터넷에 연결되지 않았어요", "통계를 준비하고 있어요", "데이터가 부족해요", "해당 조건에 통계 데이터가 없어요"];
/** 표의 자리에 선 문구. */
const messages = () => [FAILED, OFFLINE, PREPARING, INSUFFICIENT, NO_RESULT].filter((text) => screen.queryByText(text));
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
const resize = (width: number, fontScale: number) => act(async () => Dimensions.set({ window: { width, height: 915, scale: 2.625, fontScale } }));

/** 셀렉트의 이름과 값. 놓인 차례다. */
const chosen = (): string[] => screen.queryAllByRole("combobox").map(({ props }) => props.accessibilityLabel);
const filters = (tierRange: string, patch: string) => [`티어 구간, ${tierRange}`, `패치, ${patch}`];
const BASIC_FILTERS = filters("트로피 1,000+", "11월 11일 패치");
const openSelect = (label: "티어 구간" | "패치") => fireEvent.press(screen.getByRole("combobox", { name: new RegExp(`^${label}, `) }));
const pick = (option: string) => fireEvent.press(within(screen.getByTestId("float")).getByRole("radio", { name: option }));
/** 셀렉트를 열어 고른다. */
async function choose(label: "티어 구간" | "패치", option: string) {
  await openSelect(label);
  await pick(option);
  await pass(100);
}

const labels = () => screen.queryAllByRole("link", { name: /, 평균 순위 / }).map(({ props }): string => props.accessibilityLabel);
const names = () => labels().map((label) => label.split(", ")[0]);
const hero = () => screen.getByTestId("map-hero");
/** 머리의 시각. 받는 중이면 '덩어리', 없으면 null 이다. */
const since = () => {
  const line = within(hero()).queryByLabelText(/업데이트/);
  const isWaiting = hero().queryAll(({ props }) => props["aria-busy"] === true).length > 0;
  return line ? line.props["aria-label"] : isWaiting ? "덩어리" : null;
};
/** 콜트의 평균 순위와 머리의 시각. */
const look = () => [labels().find((label) => label.startsWith("콜트, "))?.split(", ")[2], since()];
const BLANK = [undefined, null];
/** 표의 머리줄. 없으면 undefined 둘이다. */
const heads = () => ["평균 순위", "전투"].map((title) => button(new RegExp(`^${title} 정렬`))?.props.accessibilityLabel);
const [BY_RANK, NO_HEADS] = [["평균 순위 정렬, 오름차순", "전투 정렬"], [undefined, undefined]];
/** 받는 동안의 열두 줄. */
const waiting = () => screen.queryByTestId("loading-ranks") !== null;
/** 새 값을 기다리는 동안 머리 아래에 서는 띠. */
const hasBand = () => screen.getByTestId("scroll").queryAll(({ props }) => StyleSheet.flatten(props.style)?.height === 2).length > 0;
const isDim = (name: string) => StyleSheet.flatten(screen.getByText(name, { includeHiddenElements: true }).props.style).color === colors["ink-3"];

beforeEach(() => jest.useFakeTimers({ now: NOW }));
afterEach(() => void jest.useRealTimers());

describe("표", () => {
  test("처음은 평균 순위가 낮은 순이다", async () => {
    await open();
    expect(heads()).toEqual(BY_RANK);
    // 이름과 숫자를 한 문장으로 읽고, 펼치는 단추는 없다
    expect(labels()).toEqual([
      "쉘리, 대미지 딜러, 평균 순위 3.2위, 전투 1,200",
      "발리, 투척수, 평균 순위 3.4위, 전투 6,822",
      "콜트, 대미지 딜러, 평균 순위 3.9위, 전투 2,137",
      "엘 프리모, 탱커, 평균 순위 6.2위, 전투 1,570",
    ]);
    expect(button(/더 보기$/)).toBeNull();
  });

  test("전투로 정렬하면 많은 순부터다", async () => {
    await open();
    await press("전투 정렬");
    expect(heads()).toEqual(["평균 순위 정렬", "전투 정렬, 내림차순"]);
    expect(names()).toEqual(["발리", "콜트", "엘 프리모", "쉘리"]);
    await press("전투 정렬, 내림차순");
    expect([heads()[1], names()]).toEqual(["전투 정렬, 오름차순", ["쉘리", "엘 프리모", "콜트", "발리"]]);
  });

  test("머리에 전투 수와 셋이 없고 시각은 있다", async () => {
    await open();
    expect(since()).toBe("최근 업데이트: 2시간 전");
    expect([within(hero()).queryByText(/전투|승률/), within(hero()).queryAllByRole("link")]).toEqual([null, []]);
  });

  test("줄을 누르면 그 브롤러로 간다", async () => {
    await open();
    await fireEvent.press(screen.getByRole("link", { name: /^발리, / }));
    expect(mockNavigate.mock.calls).toEqual([[routes.brawler(16000006)]]);
  });

  test("세 글자 이름이 들지 않으면 전투 열이 없고 문장에는 있다", async () => {
    await open();
    await resize(320, 1.3);
    expect(heads()).toEqual(["평균 순위 정렬, 오름차순", undefined]);
    expect(labels()[0]).toBe("쉘리, 대미지 딜러, 평균 순위 3.2위, 전투 1,200");
    const written = (text: string) => screen.queryByText(text, { includeHiddenElements: true }) !== null;
    expect(["3.2위", "1,200"].map(written)).toEqual([true, false]);
  });

  test("받는 동안의 열두 줄은 이름 칸을 넘지 않고, 전투의 덩어리는 열이 있을 때만 있다", async () => {
    await open({ [BASIC]: held(json(STATS[BASIC]!)).reply });
    /** 줄마다의 덩어리의 폭. 초상 · 이름 · 역할 · 평균 순위 · 전투의 차례다. */
    const blocks = () =>
      screen
        .getByTestId("loading-ranks")
        .children.map((row) => (row as typeof screen.container).queryAll(({ props }) => props["aria-hidden"] === true).map(({ props }) => StyleSheet.flatten(props.style).width));
    // 폭을 정하면 좁은 화면에서 평균 순위의 열로 넘어간다
    expect(blocks()).toEqual(Array(12).fill([52, "100%", 16, 36, 48]));
    await resize(320, 1.3);
    expect(blocks()).toEqual(Array(12).fill([52, "100%", 16, 36]));
  });

  test("끝 줄만 모서리가 둥글다", async () => {
    await open();
    const corners = () => screen.getAllByRole("link", { name: /, 평균 순위 / }).map((row) => StyleSheet.flatten(row.parent!.parent!.props.style)?.borderBottomLeftRadius);
    expect(corners()).toEqual([undefined, undefined, undefined, 16]);
    await choose("패치", "11월 3일 패치");
    expect(corners()).toEqual([undefined, 16]);
  });

  test("줄 높이가 모두 같아 그리지 않은 줄의 자리도 안다", async () => {
    await open();
    const third = () => screen.getByTestId("scroll").props.getItemLayout(null, 2);
    expect(third()).toEqual({ index: 2, length: 48, offset: 96 });
    await resize(412, 1.3);
    expect(third()).toEqual({ index: 2, length: 52, offset: 104 });
  });

  test("전투로 정렬한 채 열이 사라지면 평균 순위 순으로 보인다", async () => {
    await open();
    await press("전투 정렬");
    // 표는 창보다 양옆 16 씩 좁다
    for (const [narrow, wide, scale] of [[313, 314, 1], [340, 341, 1.3]] as const) {
      await resize(narrow, scale);
      expect([heads(), names()[0]]).toEqual([["평균 순위 정렬, 오름차순", undefined], "쉘리"]);
      // 고른 정렬은 열과 함께 돌아온다
      await resize(wide, scale);
      expect([heads(), names()[0]]).toEqual([["평균 순위 정렬", "전투 정렬, 내림차순"], "발리"]);
    }
  });
});

describe("조건", () => {
  test("주소의 조건으로 묻고, 통계는 패치를 기다린다", async () => {
    const late = held(json(patches));
    await open({ [PATCHES]: late.reply }, "TROPHY_1000_PLUS", BEFORE);
    expect([asked(), waiting(), since()]).toEqual([[], true, "덩어리"]);
    // 표 머리는 진짜다
    expect(heads()).toEqual(BY_RANK);
    await late.open();
    await pass(100);
    expect([asked(), waiting(), look()]).toEqual([[get(BASIC_BEFORE)], false, FROM.before]);
  });

  test("다른 조건을 받는 동안 표와 시각이 앞 조건의 것이다", async () => {
    const before = held(json(STATS[BASIC_BEFORE]!));
    await open({ [BASIC_BEFORE]: before.reply });
    await choose("패치", "11월 3일 패치");
    // 금방 끝나는 답에는 흐려지지 않는다
    expect([hasBand(), isDim("콜트")]).toEqual([false, false]);
    await pass(100);
    expect([hasBand(), isDim("콜트")]).toEqual([true, true]);
    expect([chosen()[1], look(), waiting()]).toEqual(["패치, 11월 3일 패치", FROM.recent, false]);
    await before.open();
    expect([hasBand(), isDim("콜트"), look()]).toEqual([false, false, FROM.before]);
  });

  test("답이 온 박자에 또 골라도 섞이지 않는다", async () => {
    const [before, masters] = [BASIC_BEFORE, MASTERS].map((path) => held(json(STATS[path]!)));
    await open({ [BASIC_BEFORE]: before!.reply, [MASTERS_BEFORE]: masters!.reply });
    await choose("패치", "11월 3일 패치");
    await openSelect("티어 구간");
    await before!.arrive();
    await pick("마스터+");
    await pass(300);
    expect(chosen()).toEqual(filters("마스터+", "11월 3일 패치"));
    // 스쳐 간 11월 3일의 순위에 최신 패치의 시각이 붙지 않는다
    expect(look()).toEqual(FROM.recent);
    await masters!.open();
    expect(look()).toEqual(["평균 순위 2.7위", "최근 업데이트: 2026.11.10"]);
  });

  test("새 패치가 등록되면 새 통계가 올 때까지 앞 패치의 표와 시각이다", async () => {
    const late = held(json(ranks(["콜트", 5.5, 40])));
    await open();
    Object.assign(replies, { [PATCHES]: NEXT_PATCH, [statsOf("TROPHY_1000_PLUS", NEXT)]: late.reply });
    await pull();
    expect([chosen()[1], look()]).toEqual(["패치, 12월 6일 패치", FROM.recent]);
    await late.open();
    expect(look()).toEqual(["평균 순위 5.5위", "최근 업데이트: 30분 전"]);
  });

  test("당기면 같은 조건의 새 값으로 바뀐다", async () => {
    await open();
    replies[BASIC] = ranks(["콜트", 1.5, 77]);
    await pull();
    expect([asked(), labels()]).toEqual([[get(BASIC), get(BASIC)], ["콜트, 대미지 딜러, 평균 순위 1.5위, 전투 77"]]);
  });
});

describe("상태마다의 문구", () => {
  test("받지 못하면 실패이고 머리의 시각도 없다. 다시 시도가 끝날 때까지 문구가 남는다", async () => {
    await open({ [MASTERS]: status(400) });
    await choose("티어 구간", "마스터+");
    // 앞 구간의 표와 시각이 새 구간의 것으로 읽히지 않는다
    const failed = [[FAILED], BLANK, NO_HEADS, filters("마스터+", "11월 11일 패치")];
    const state = () => [messages(), look(), heads(), chosen()];
    expect(state()).toEqual(failed);
    const again = held(json(STATS[MASTERS]!));
    replies[MASTERS] = again.reply;
    await press(AGAIN);
    await pass(500);
    expect([state(), waiting()]).toEqual([failed, false]);
    expect(button(AGAIN)).toBeBusy();
    await again.open();
    expect([messages(), look()]).toEqual([[], FROM.masters]);
  });

  test("실패한 조건을 거쳐 다른 조건으로 가면 마지막으로 받은 표가 남는다", async () => {
    const masters = held(json(STATS[MASTERS]!));
    await open({ [TROPHY_1500]: status(400), [MASTERS]: masters.reply });
    await choose("티어 구간", "트로피 1,500+");
    expect(messages()).toEqual([FAILED]);
    await choose("티어 구간", "마스터+");
    expect([messages(), look()]).toEqual([[], FROM.recent]);
    await masters.open();
    expect(look()).toEqual(FROM.masters);
  });

  test("연결 없이 조건을 바꾸면 연결 없음이고 이어지면 스스로 받는다", async () => {
    await open();
    await connect(false);
    // 끊긴 것만으로는 바뀌지 않는다
    expect([messages(), look()]).toEqual([[], FROM.recent]);
    await choose("티어 구간", "마스터+");
    expect([messages(), look(), heads(), waiting()]).toEqual([[OFFLINE], BLANK, NO_HEADS, false]);
    jest.mocked(getNetworkStateAsync).mockResolvedValue({ type: NetworkStateType.NONE, isConnected: false });
    await press(AGAIN);
    expect([messages(), asked()]).toEqual([[OFFLINE], [get(BASIC)]]);
    await connect(true);
    expect([messages(), look()]).toEqual([[], FROM.masters]);
  });

  test("기본 조건이 0줄이면 부족하다고 하고 버튼이 없다", async () => {
    await open({ [BASIC]: NOTHING });
    expect([messages(), look(), heads(), button(RESET), chosen()]).toEqual([[INSUFFICIENT], BLANK, NO_HEADS, null, BASIC_FILTERS]);
  });

  test("다른 조건이 0줄이면 없다고 하고, 초기화는 주소의 조건이 아니라 기본 조건으로 간다", async () => {
    await open({ [MASTERS_BEFORE]: NOTHING }, "RANKED_MASTERS_PLUS", BEFORE);
    expect([messages(), look(), heads(), chosen()]).toEqual([[NO_RESULT], BLANK, NO_HEADS, filters("마스터+", "11월 3일 패치")]);
    await press(RESET);
    await pass(100);
    expect([messages(), look(), chosen()]).toEqual([[], FROM.recent, BASIC_FILTERS]);
  });

  test("앞 결과가 0줄이면 받는 동안 없다고 하지 않는다", async () => {
    const masters = held(json(STATS[MASTERS]!));
    await open({ [BASIC]: NOTHING, [MASTERS]: masters.reply });
    await choose("티어 구간", "마스터+");
    await pass(100);
    // 앞 표가 없으니 시각도 비우고 띠도 두지 않는다
    expect([messages(), waiting(), look(), heads(), hasBand()]).toEqual([[], true, [undefined, "덩어리"], BY_RANK, false]);
    await masters.open();
    expect([waiting(), look()]).toEqual([false, FROM.masters]);
  });

  test("패치가 없으면 준비 중이고 통계를 묻지 않는다. 연결이 끊겨도 준비 중이다", async () => {
    const view = await open({ [PATCHES]: NOTHING });
    const state = () => [messages(), look(), heads(), chosen(), button(AGAIN)];
    const prepared = [[PREPARING], BLANK, NO_HEADS, [], null];
    expect(state()).toEqual(prepared);
    await connect(false);
    expect([state(), asked()]).toEqual([prepared, []]);
    await view.unmount();

    // 보는 중에 사라져도 앞 표가 남지 않는다
    await connect(true);
    await open();
    replies[PATCHES] = NOTHING;
    await pull();
    expect(state()).toEqual(prepared);
    await connect(false);
    expect(state()).toEqual(prepared);
  });

  // 틀이 바뀌면 스크롤을 새로 만들어 내려 둔 자리와 읽기 초점을 잃는다
  test("상태가 바뀌어도 같은 목록 안에 선다", async () => {
    const first = held(json(STATS[BASIC]!));
    await open({ [BASIC]: first.reply, [TROPHY_1500]: status(400), [MASTERS]: NOTHING });
    const list = screen.getByTestId("scroll");
    const same = () => screen.getByTestId("scroll") === list;
    expect([waiting(), same()]).toEqual([true, true]);
    await first.open();
    expect([names().length, same()]).toEqual([4, true]);
    await choose("티어 구간", "트로피 1,500+");
    expect([messages(), same()]).toEqual([[FAILED], true]);
    await choose("티어 구간", "마스터+");
    expect([messages(), same()]).toEqual([[NO_RESULT], true]);
    replies[PATCHES] = NOTHING;
    await pull();
    expect([messages(), same()]).toEqual([[PREPARING], true]);
  });
});
