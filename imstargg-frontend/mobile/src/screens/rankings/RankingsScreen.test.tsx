import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { getNetworkStateAsync, NetworkStateType } from "expo-network";
import { Dimensions, StyleSheet } from "react-native";
import * as format from "@/lib/format";
import { colors } from "~/ds/tokens";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { rankingsReplies } from "../../../tests/setup/replies";
import { RankingsScreen } from "./RankingsScreen";

jest.mock("expo-router", () => {
  // 새로 만들면 모든 줄이 다시 그려진다
  const router = { navigate: () => undefined, canDismiss: () => false };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

const BRAWLERS = "/v1/brawlers";
const playersOf = (country: string) => `/v1/ranking/players?country=${country}`;
const clubsOf = (country: string) => `/v1/ranking/clubs?country=${country}`;
const brawlersOf = (id: number, country: string) => `/v1/ranking/brawlers/${id}?country=${country}`;
const [SHELLY, COLT] = [16000000, 16000001];
const get = (path: string) => `GET ${path}`;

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
/** 이 주소의 답을 문으로 막는다. */
const heldAt = (path: string) => held(json(rankingsReplies()[path]!));

/** 시계를 100ms 씩 보낸다. */
async function pass(ms: number) {
  for (let left = ms; left > 0; left -= 100) await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(100, left))));
}
let replies: Record<string, object>;
let api: ReturnType<typeof mockApi>;
/** 열고 첫 줄들이 그려질 때까지 기다린다. replies 를 고치면 다음 답이 바뀐다. */
async function open(change: Record<string, object> = {}, tab: "players" | "clubs" | "brawlers" = "players") {
  replies = { ...rankingsReplies(), ...change };
  api = mockApi(replies);
  await renderScreen(<RankingsScreen tab={tab} />);
  await pass(200);
}
/** 그 일로 새로 보낸 요청. */
async function asked(work: () => Promise<unknown>) {
  const before = requestsOf(api).length;
  await work();
  return requestsOf(api).slice(before);
}

const [FAILED, OFFLINE, NOTHING, ERROR] = ["랭킹을 불러오지 못했어요", "인터넷에 연결되지 않았어요", "랭킹 기록이 없어요", "문제가 발생했어요"];
/** 표의 자리에 선 문구. */
const messages = () => [FAILED, OFFLINE, NOTHING].filter((text) => screen.queryByText(text));
const AGAIN = "다시 시도";
const again = () => screen.queryByRole("button", { name: AGAIN });
const pressAgain = async () => {
  await fireEvent.press(again()!);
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

async function goTo(tab: "플레이어" | "클럽" | "브롤러별") {
  await fireEvent.press(screen.getByRole("tab", { name: tab }));
  await pass(100);
}
const currentTab = () => screen.queryByRole("tab", { selected: true })?.props.accessibilityLabel;
/** 셀렉트의 이름과 값. 놓인 차례다. */
const chosen = (): string[] => screen.queryAllByRole("combobox").map(({ props }) => props.accessibilityLabel);
const openSelect = (label: string) => fireEvent.press(screen.getByRole("combobox", { name: new RegExp(`^${label}, `) }));
const pick = (option: string) => fireEvent.press(within(screen.getByTestId("float")).getByRole("radio", { name: option }));
/** 셀렉트를 열어 고른다. */
async function choose(label: "국가" | "브롤러", option: string) {
  await openSelect(label);
  await pick(option);
  await pass(100);
}

const labels = () => screen.queryAllByRole("link", { name: /^\d+위, / }).map(({ props }): string => props.accessibilityLabel);
/** 보이는 줄이 누구의 것인가('한국 클럽'). 여럿이면 섞인 것이다. */
const shown = () => [...new Set(labels().map((label) => /(글로벌|한국|일본) \D+(?=\d)/.exec(label)?.[0]))];
/** 표의 머리줄. 없으면 비었다. */
const heads = () => {
  const sticky = screen.queryByTestId("sticky", { includeHiddenElements: true });
  return sticky ? within(sticky).queryAllByText(/./, { includeHiddenElements: true }).map(({ children }) => children.join("")) : [];
};
const PLAYER_HEADS = ["순위", "플레이어", "트로피"];
const CLUB_HEADS = ["순위", "클럽", "트로피"];
/** 받는 동안의 열네 줄. */
const waiting = () => screen.queryByTestId("loading-rankings") !== null;
/** 새 값을 기다리는 동안 머리 아래에 서는 띠. */
const hasBand = () => screen.getByTestId("scroll").queryAll(({ props }) => StyleSheet.flatten(props.style)?.height === 2).length > 0;
const isDim = (name: string) => StyleSheet.flatten(screen.getByText(name, { includeHiddenElements: true }).props.style).color === colors["ink-3"];
/** 표의 자리에 선 것. 줄의 주인, 덩어리, 문구다. */
const body = () => [shown(), waiting(), messages()] as const;

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

describe("조건", () => {
  test("탭마다 설명과 표의 머리가 다르고, 처음 여는 탭만 묻는다", async () => {
    await open();
    const look = () => [screen.getByText(/이에요$/).children.join(""), heads(), chosen(), shown()];
    const players = ["트로피가 가장 많은 플레이어 200명이에요", PLAYER_HEADS, ["국가, 글로벌"], ["글로벌 플레이어"]];
    expect([look(), requestsOf(api)]).toEqual([players, [get(playersOf("global"))]]);
    expect(await asked(() => goTo("클럽"))).toEqual([get(clubsOf("global"))]);
    expect(look()).toEqual(["트로피가 가장 많은 클럽 200곳이에요", CLUB_HEADS, ["국가, 글로벌"], ["글로벌 클럽"]]);
    expect(await asked(() => goTo("브롤러별"))).toEqual([BRAWLERS, brawlersOf(SHELLY, "global")].map(get));
    expect(look()).toEqual(["브롤러마다 트로피가 가장 높은 플레이어 200명이에요", PLAYER_HEADS, ["국가, 글로벌", "브롤러, 쉘리"], ["글로벌 쉘리"]]);
    expect(await asked(() => goTo("플레이어"))).toEqual([]);
    expect([look(), currentTab()]).toEqual([players, "플레이어"]);
  });

  test("국가를 바꾸는 동안 앞 줄이 흐리게 남고 새 줄은 한 번에 선다", async () => {
    const koreans = heldAt(playersOf("kr"));
    await open({ [playersOf("kr")]: koreans.reply });
    await choose("국가", "한국");
    // 금방 끝나는 답에는 흐려지지 않는다
    expect([hasBand(), isDim("글로벌 플레이어1")]).toEqual([false, false]);
    await pass(100);
    expect([chosen(), body(), hasBand(), isDim("글로벌 플레이어1")]).toEqual([["국가, 한국"], [["글로벌 플레이어"], false, []], true, true]);
    await koreans.open();
    expect([body(), hasBand(), isDim("한국 플레이어1")]).toEqual([[["한국 플레이어"], false, []], false, false]);
  });

  test("클럽을 받는 동안 플레이어의 줄이 보이지 않는다", async () => {
    const [clubs, players] = [heldAt(clubsOf("global")), heldAt(playersOf("kr"))];
    await open({ [clubsOf("global")]: clubs.reply, [playersOf("kr")]: players.reply });
    await goTo("클럽");
    await pass(100);
    expect([body(), heads(), hasBand()]).toEqual([[[], true, []], CLUB_HEADS, false]);
    await clubs.open();
    expect(body()).toEqual([["글로벌 클럽"], false, []]);
    // 거꾸로도 그렇다
    await choose("국가", "한국");
    await goTo("플레이어");
    expect([body(), heads()]).toEqual([[[], true, []], PLAYER_HEADS]);
    await players.open();
    expect(shown()).toEqual(["한국 플레이어"]);
  });

  test("국가를 연달아 바꾸면 마지막 것만 서고 늦은 답이 덮지 않는다", async () => {
    const [koreans, japanese] = [heldAt(playersOf("kr")), heldAt(playersOf("jp"))];
    await open({ [playersOf("kr")]: koreans.reply, [playersOf("jp")]: japanese.reply });
    await choose("국가", "한국");
    await choose("국가", "일본");
    expect(shown()).toEqual(["글로벌 플레이어"]);
    await japanese.open();
    expect(shown()).toEqual(["일본 플레이어"]);
    await koreans.open();
    expect([chosen(), body(), hasBand()]).toEqual([["국가, 일본"], [["일본 플레이어"], false, []], false]);
  });

  test("답이 온 박자에 또 고르면 한 국가의 줄만 흐리게 남는다", async () => {
    const [koreans, japanese] = [heldAt(playersOf("kr")), heldAt(playersOf("jp"))];
    await open({ [playersOf("kr")]: koreans.reply, [playersOf("jp")]: japanese.reply });
    await choose("국가", "한국");
    await openSelect("국가");
    await koreans.arrive();
    await pick("일본");
    await pass(300);
    expect([chosen(), shown().length, waiting(), hasBand()]).toEqual([["국가, 일본"], 1, false, true]);
    expect(isDim(`${shown()[0]}1`)).toBe(true);
    await japanese.open();
    expect([body(), hasBand(), isDim("일본 플레이어1")]).toEqual([[["일본 플레이어"], false, []], false, false]);
  });

  test("실패한 국가를 거쳐 다른 국가로 가면 마지막으로 받은 줄이 남는다", async () => {
    const japanese = heldAt(playersOf("jp"));
    await open({ [playersOf("kr")]: status(400), [playersOf("jp")]: japanese.reply });
    await choose("국가", "한국");
    expect([body(), heads()]).toEqual([[[], false, [FAILED]], []]);
    await choose("국가", "일본");
    expect(body()).toEqual([["글로벌 플레이어"], false, []]);
    await japanese.open();
    expect(shown()).toEqual(["일본 플레이어"]);
  });

  test("브롤러를 고르지 않으면 목록의 첫 브롤러다", async () => {
    const list = heldAt(BRAWLERS);
    await open({ [BRAWLERS]: list.reply }, "brawlers");
    /** 브롤러 셀렉트가 올 자리의 덩어리. */
    const hasBlock = () => screen.getByTestId("scroll").queryAll(({ props }) => {
      const { width, height } = StyleSheet.flatten(props.style) ?? {};
      return width === 88 && height === 36;
    }).length > 0;
    expect([chosen(), hasBlock(), body(), requestsOf(api)]).toEqual([["국가, 글로벌"], true, [[], true, []], [get(BRAWLERS)]]);
    await list.open();
    await pass(100);
    expect([chosen(), hasBlock(), shown()]).toEqual([["국가, 글로벌", "브롤러, 쉘리"], false, ["글로벌 쉘리"]]);
    expect(requestsOf(api).slice(1)).toEqual([get(brawlersOf(SHELLY, "global"))]);
  });

  test("탭을 옮겨도 국가와 브롤러가 남는다", async () => {
    await open({}, "brawlers");
    await choose("브롤러", "콜트");
    await choose("국가", "한국");
    expect(shown()).toEqual(["한국 콜트"]);
    expect(await asked(() => goTo("클럽"))).toEqual([get(clubsOf("kr"))]);
    expect([chosen(), shown()]).toEqual([["국가, 한국"], ["한국 클럽"]]);
    expect(await asked(() => goTo("브롤러별"))).toEqual([]);
    expect([chosen(), shown()]).toEqual([["국가, 한국", "브롤러, 콜트"], ["한국 콜트"]]);
    expect(requestsOf(api)).toContain(get(brawlersOf(COLT, "kr")));
  });

  test("폭 346 미만 · 1.3배에서는 국가가 탭 아래로 간다", async () => {
    await open();
    const isBeside = () => within(screen.getByLabelText("랭킹 종류").parent!).queryByRole("combobox") !== null;
    for (const [width, scale, beside] of [[412, 1, true], [320, 1, true], [320, 1.15, false], [346, 1.3, true], [345, 1.3, false]] as const) {
      await resize(width, scale);
      expect([width, scale, isBeside(), chosen()]).toEqual([width, scale, beside, ["국가, 글로벌"]]);
    }
  });

  test("클럽의 태그는 폭 412 에만 있고, 320 · 1.3배에는 멤버의 수만 있다. 끝 줄만 모서리가 둥글다", async () => {
    const clubs = rankingsReplies()[clubsOf("global")] as { content: { club: { tag: string } }[] };
    await open({ [clubsOf("global")]: { content: clubs.content.slice(0, 3) } }, "clubs");
    const tags = () => screen.queryAllByText(/^#[0-9A-Z]+$/, { includeHiddenElements: true }).length;
    const corners = () => screen.getAllByRole("link", { name: /^\d+위, / }).map((row) => StyleSheet.flatten(row.parent!.parent!.props.style)?.borderBottomLeftRadius);
    expect(tags()).toBe(3);
    expect(corners()).toEqual([undefined, undefined, 16]);
    await resize(360, 1);
    const members = () => screen.queryAllByText(/\d\/30$/, { includeHiddenElements: true }).map(({ children }) => children.join(""));
    expect([tags(), members()]).toEqual([0, ["멤버 20/30", "멤버 21/30", "멤버 22/30"]]);
    await resize(320, 1.3);
    expect([tags(), members()]).toEqual([0, ["20/30", "21/30", "22/30"]]);
  });

  test("한 탭의 설명이 두 줄이 되는 화면에서는 세 탭의 머리가 모두 두 줄만큼 높다", async () => {
    await open();
    const headHeight = () => StyleSheet.flatten(screen.getByRole("heading", { name: "트로피 랭킹" }).parent!.parent!.props.style).minHeight;
    for (const [width, scale, lines] of [[412, 1, 1], [412, 1.3, 1], [360, 1.15, 1], [360, 1.2, 2], [360, 1.3, 2]] as const) {
      await resize(width, scale);
      for (const tab of ["플레이어", "클럽", "브롤러별"] as const) {
        await goTo(tab);
        // 제목 28 과 설명의 줄마다 18, 그 사이 2
        expect(headHeight()).toBeCloseTo((28 + 18 * lines) * scale + 2);
      }
    }
  });
});

describe("상태", () => {
  test("앞 결과가 0줄이면 받는 동안 없다고 하지 않는다", async () => {
    const japanese = heldAt(playersOf("jp"));
    await open({ [playersOf("jp")]: japanese.reply });
    await choose("국가", "중국");
    expect(messages()).toEqual([NOTHING]);
    await choose("국가", "일본");
    await pass(100);
    expect([body(), heads(), hasBand()]).toEqual([[[], true, []], PLAYER_HEADS, false]);
    await japanese.open();
    expect(body()).toEqual([["일본 플레이어"], false, []]);
  });

  test("0줄이면 기록이 없다고 하고 표의 머리가 없다", async () => {
    await open();
    await choose("국가", "중국");
    expect([body(), heads(), again()]).toEqual([[[], false, [NOTHING]], [], null]);
    expect([chosen(), currentTab()]).toEqual([["국가, 중국"], "플레이어"]);
  });

  test("처음부터 받지 못하면 화면 전체가 오류이고, 되살아나면 고른 탭이다", async () => {
    const players = held(status(400));
    const clubs = held(status(400));
    await open({ [playersOf("global")]: players.reply, [clubsOf("global")]: clubs.reply });
    await goTo("클럽");
    await clubs.open();
    expect(screen.getByRole("heading", { name: ERROR })).toBeOnTheScreen();
    expect([currentTab(), chosen(), messages()]).toEqual([undefined, [], []]);
    replies[clubsOf("global")] = rankingsReplies()[clubsOf("global")]!;
    expect(await asked(pressAgain)).toEqual([get(clubsOf("global"))]);
    await pass(100);
    expect([currentTab(), chosen(), shown()]).toEqual(["클럽", ["국가, 글로벌"], ["글로벌 클럽"]]);
  });

  test("연결 없이 열면 화면 전체가 연결 없음이고, 이어지면 스스로 받는다", async () => {
    onlineManager.setOnline(false);
    await open({}, "brawlers");
    expect(screen.getByRole("heading", { name: OFFLINE })).toBeOnTheScreen();
    expect([currentTab(), requestsOf(api)]).toEqual([undefined, []]);
    await connect(true);
    await pass(200);
    expect([currentTab(), shown()]).toEqual(["브롤러별", ["글로벌 쉘리"]]);
  });

  test("받은 뒤의 실패와 연결 없음은 카드이고 탭과 셀렉트가 남는다", async () => {
    await open({ [playersOf("kr")]: status(400) });
    await choose("국가", "한국");
    expect([body(), heads(), currentTab(), chosen()]).toEqual([[[], false, [FAILED]], [], "플레이어", ["국가, 한국"]]);
    // 다시 시도가 끝날 때까지 문구가 남는다
    const koreans = heldAt(playersOf("kr"));
    replies[playersOf("kr")] = koreans.reply;
    await pressAgain();
    expect([body(), heads()]).toEqual([[[], false, [FAILED]], []]);
    expect(again()).toBeBusy();
    await koreans.open();
    expect(body()).toEqual([["한국 플레이어"], false, []]);

    await connect(false);
    // 끊긴 것만으로는 바뀌지 않는다
    expect(body()).toEqual([["한국 플레이어"], false, []]);
    await goTo("클럽");
    expect([body(), heads(), currentTab(), chosen()]).toEqual([[[], false, [OFFLINE]], [], "클럽", ["국가, 한국"]]);
  });

  test("연결이 이어지면 고른 국가를 스스로 받는다", async () => {
    await open();
    await connect(false);
    await choose("국가", "한국");
    await pass(100);
    expect(body()).toEqual([[], false, [OFFLINE]]);
    jest.mocked(getNetworkStateAsync).mockResolvedValue({ type: NetworkStateType.NONE, isConnected: false });
    expect(await asked(pressAgain)).toEqual([]);
    expect(messages()).toEqual([OFFLINE]);
    expect(await asked(() => connect(true))).toEqual([get(playersOf("kr"))]);
    expect([chosen(), body()]).toEqual([["국가, 한국"], [["한국 플레이어"], false, []]]);
  });

  test("브롤러 목록이 비면 랭킹을 묻지 않고 기록이 없다고 한다. 연결이 끊겨도 그렇다", async () => {
    await open({ [BRAWLERS]: { content: [] } }, "brawlers");
    const state = () => [body(), heads(), chosen(), again(), hasBand()];
    const nothing = [[[], false, [NOTHING]], [], ["국가, 글로벌"], null, false];
    expect(state()).toEqual(nothing);
    await connect(false);
    expect(state()).toEqual(nothing);
    expect(requestsOf(api)).toEqual([get(BRAWLERS)]);
    await connect(true);
    // 보는 중에 비어도 앞 줄이 남지 않는다
    replies[BRAWLERS] = rankingsReplies()[BRAWLERS]!;
    await pull();
    await pass(100);
    expect(shown()).toEqual(["글로벌 쉘리"]);
    replies[BRAWLERS] = { content: [] };
    await pull();
    expect(state()).toEqual(nothing);
  });

  test("브롤러 목록을 받지 못하면 다시 시도가 그것을 받는다", async () => {
    await open({ [BRAWLERS]: status(400) });
    await goTo("브롤러별");
    expect([body(), heads(), currentTab(), chosen()]).toEqual([[[], false, [FAILED]], [], "브롤러별", ["국가, 글로벌"]]);
    replies[BRAWLERS] = rankingsReplies()[BRAWLERS]!;
    expect(await asked(async () => {
      await pressAgain();
      await pass(100);
    })).toEqual([BRAWLERS, brawlersOf(SHELLY, "global")].map(get));
    expect([chosen(), body()]).toEqual([["국가, 글로벌", "브롤러, 쉘리"], [["글로벌 쉘리"], false, []]]);
  });

  test("당기면 다시 받고, 같은 값이면 줄을 다시 그리지 않는다", async () => {
    await open({}, "brawlers");
    const written = jest.spyOn(format, "formatNumber");
    expect((await asked(pull)).toSorted()).toEqual([BRAWLERS, brawlersOf(SHELLY, "global")].map(get).toSorted());
    expect([shown(), written.mock.calls]).toEqual([["글로벌 쉘리"], []]);
    const [first, ...rest] = (rankingsReplies()[brawlersOf(SHELLY, "global")] as { content: { trophies: number }[] }).content;
    replies[brawlersOf(SHELLY, "global")] = { content: [{ ...first!, trophies: 9_999 }, ...rest] };
    await pull();
    expect(written.mock.calls.map(([value]) => value)).toEqual([9_999]);
  });

  test("탭을 오가도 다시 묻지 않고, 당기면 보이는 탭만 묻고 다른 탭은 볼 때 묻는다", async () => {
    await open();
    await goTo("클럽");
    expect(await asked(() => goTo("플레이어"))).toEqual([]);
    expect(await asked(pull)).toEqual([get(playersOf("global"))]);
    expect(await asked(() => goTo("클럽"))).toEqual([get(clubsOf("global"))]);
  });
});
