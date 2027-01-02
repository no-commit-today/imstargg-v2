import battles from "@fixtures/player-battles.json";
import tags from "@fixtures/tags.json";
import { onlineManager, useQuery, useQueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { getNetworkStateAsync, NetworkStateType } from "expo-network";
import { Activity, useEffect, useState, type ReactElement, type ReactNode } from "react";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { takeListOpen } from "@/features/renewal/listOpen";
import { toUrlPath } from "@/lib/tag";
import * as time from "@/lib/time";
import { colors } from "~/ds/tokens";
import { useFreshOnOpen } from "~/platform/useFreshOnOpen";
import { playerProfile } from "~/queries/player";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { layOutList, renderScreen } from "../../../tests/setup/render";
import { playerReplies } from "../../../tests/setup/replies";
import { BattlesTab } from "./BattlesTab";
import { TabScreen } from "./TabScreen";

const mockNavigate = jest.fn();
jest.mock("expo-router", () => {
  // 새로 만들면 모든 줄이 다시 그려진다
  const router = { navigate: (href: string) => mockNavigate(href), canDismiss: () => false };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

const TAG = tags.playerOk;
const PROFILE = `/v1/players/${toUrlPath(TAG)}`;
const at = (offset: number) => `${PROFILE}/battles?offset=${offset}&limit=25`;
const [FIRST, SECOND, THIRD] = [at(0), at(25), at(50)];

type BattleDto = (typeof battles.content)[number];
const MINUTE = 60_000;
/** 첫 전투는 시험을 여는 때의 7분 전이다. */
const OPENED = Date.parse(battles.content[0]!.battleTime) + 7 * MINUTE;
/** 픽스처의 전투를 되풀이한다. 시각은 저마다 다르고 새것이 앞이다. */
const many = (count: number): BattleDto[] =>
  Array.from({ length: count }, (_, i) => ({ ...battles.content[i % 30]!, battleTime: new Date(OPENED - (7 + 17 * i) * MINUTE).toISOString() }));
const pageOf = (all: readonly BattleDto[], offset: number) => ({ content: all.slice(offset, offset + 25), hasNext: all.length > offset + 25 });
const pagesOf = (all: readonly BattleDto[]) => Object.fromEntries([FIRST, SECOND, THIRD].map((path, i) => [path, pageOf(all, 25 * i)]));
/** 연 뒤에 끝난 전투. */
const FRESH: BattleDto = { ...battles.content[1]!, battleTime: new Date(OPENED - MINUTE).toISOString() };

const status = (code: number) => () => new Response(null, { status: code });
/** 열어 줄 때까지 기다리게 하는 답. */
function held(reply: () => Response) {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { reply: () => opened.then(reply), open: () => act(async () => open()) };
}
const json = (body: object) => () => Response.json(body);

/** 플레이어 화면이 끼우는 그대로다. */
function Battles({ head }: { head?: ReactNode }) {
  const client = useQueryClient();
  const staleTime = useFreshOnOpen();
  return (
    <TabScreen head={head ?? null} onRefresh={() => client.invalidateQueries()}>
      <BattlesTab tag={TAG} staleTime={staleTime} />
    </TabScreen>
  );
}
/** 화면의 머리를 대신한다. 프로필은 화면이 받고 탭은 읽기만 한다. */
function Head() {
  useQuery(playerProfile(TAG));
  return null;
}

let cover: (covered: boolean) => Promise<void>;
/** 위에 다른 화면이 덮을 수 있는 화면. */
function Covered() {
  const [covered, setCovered] = useState(false);
  useEffect(() => void (cover = (on) => act(async () => setCovered(on))), []);
  return <Activity mode={covered ? "hidden" : "visible"}><Battles /></Activity>;
}

/** 시계를 100ms 씩 보낸다. 긴 목록은 그릴 때마다 다음 열 줄을 잡는다. */
async function pass(ms: number) {
  for (let left = ms; left > 0; left -= 100) await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(100, left))));
}
let replies: Parameters<typeof mockApi>[0];
let api: ReturnType<typeof mockApi>;
/** 열고 받은 줄이 모두 그려질 때까지 기다린다. replies 를 고치면 다음 답이 바뀐다. */
async function open(change: Parameters<typeof mockApi>[0], ui = <Battles />) {
  replies = change;
  api = mockApi(replies);
  const view = await renderScreen(ui);
  await pass(100);
  await layOutList();
  await pass(1_000);
  return view;
}

const [MORE, AGAIN] = ["더 보기", "다시 시도"];
const [FAILED, OFFLINE, EMPTY, END] = ["전투 기록을 불러오지 못했어요", "인터넷에 연결되지 않았어요", "전투 기록이 없어요. 전적 갱신을 눌러 주세요", "더 이상 기록이 없어요"];
const button = (name: string | RegExp) => screen.queryByRole("button", { name });
const press = (name: string | RegExp) => fireEvent.press(button(name)!);
const rows = () => screen.queryAllByTestId("battle");
/** 줄의 버튼. 읽는 문장에 내 브롤러가 있다. */
const rowButton = (i: number) => within(rows()[i]!).getAllByRole("button")[0]!;
const labelOf = (one: ReturnType<typeof rowButton>): string => one.props.accessibilityLabel;
const pull = () => act(async () => void screen.getByTestId("scroll").props.refreshControl.props.onRefresh());
const connect = (on: boolean) => act(async () => onlineManager.setOnline(on));
const said = () => jest.mocked(AccessibilityInfo.announceForAccessibilityWithOptions).mock.calls.map(([message]) => message);
const writtenIn = (one: ReturnType<typeof rowButton>) => one.queryAll(({ type }) => type === "Text").map(({ children }) => children.join(""));
/** 읽기 초점이 간 것. */
const focused = () =>
  jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mock.calls.map(([target, event]) => {
    // 버튼은 읽는 이름이, 끝 글은 안의 글이 있다
    const { accessibilityLabel, children } = (target as unknown as { props: { accessibilityLabel?: string; children: ReactElement<{ children: string }> } }).props;
    return `${event} ${accessibilityLabel ?? children.props.children}`;
  });
/** 이 글들이 화면에 놓인 차례. 없는 것은 빠진다. */
const inOrder = (...texts: string[]) => writtenIn(screen.container).filter((text) => texts.includes(text));
/** 요약과 모드별 승률이 있는가. */
const summaries = () => [screen.queryByText("역할"), button("모드별 승률")].map((one) => one !== null);
/** 이것이 놓인 면. 바탕을 칠한 가장 가까운 부모다. */
function faceOf(node: ReturnType<typeof rowButton>) {
  let face = node;
  while (!StyleSheet.flatten(face.props.style)?.backgroundColor) face = face.parent!;
  return StyleSheet.flatten(face.props.style);
}

beforeEach(() => jest.useFakeTimers({ now: OPENED }));
afterEach(() => void jest.useRealTimers());

describe("첫 쪽", () => {
  test("요약 · 최근 전투 · 모드별 승률의 차례로 읽힌다", async () => {
    await open(pagesOf(many(30)));
    expect(inOrder("역할", "최근 전투", MORE, "모드별 승률")).toEqual(["역할", "최근 전투", MORE, "모드별 승률"]);
    expect(rows()).toHaveLength(25);
    expect(screen.getByRole("heading", { name: "최근 전투" })).toBeOnTheScreen();
    expect(requestsOf(api)).toEqual([`GET ${FIRST}`]);
    // 줄이 목록의 칸이라 카드의 면을 머리와 끝이 나눠 칠한다
    expect(faceOf(screen.getByRole("heading", { name: "최근 전투" }))).toMatchObject({ backgroundColor: colors.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16 });
    expect(faceOf(rows()[0]!.parent!)).toMatchObject({ backgroundColor: colors.surface, paddingHorizontal: 8, paddingBottom: 4 });
    expect(faceOf(button(MORE)!)).toMatchObject({ backgroundColor: colors.surface, borderBottomLeftRadius: 16, borderBottomRightRadius: 16 });
  });

  test("받는 동안에는 요약과 다섯 줄의 자리이고, 받은 뒤에는 없다", async () => {
    const first = held(json(pageOf(many(3), 0)));
    await open({ [FIRST]: first.reply });
    expect(screen.getByTestId("loading-battles").children).toHaveLength(5);
    expect(screen.getByRole("heading", { name: "최근 전투" })).toBeOnTheScreen();
    expect(summaries()).toEqual([false, false]);
    expect(screen.queryByText(END)).toBeNull();
    await first.open();
    await pass(100);
    expect(screen.queryByTestId("loading-battles")).toBeNull();
    expect(rows()).toHaveLength(3);
    expect(screen.getAllByRole("heading", { name: "최근 전투" })).toHaveLength(1);
  });

  test("첫 쪽이 실패하면 카드 안에 실패이고 머리는 남으며 요약과 모드별 승률이 없다", async () => {
    await open({ [FIRST]: status(500) });
    await pass(200);
    expect(screen.getByRole("heading", { name: "최근 전투" })).toBeOnTheScreen();
    expect(screen.getByText(FAILED)).toBeOnTheScreen();
    expect(button(AGAIN)).toBeEnabled();
    expect(summaries()).toEqual([false, false]);
    expect(rows()).toHaveLength(0);
    expect(screen.queryByText(END)).toBeNull();
    // 저절로 한 번 더 받은 것까지 둘이다
    expect(requestsOf(api)).toHaveLength(2);
  });

  test("다시 시도하는 동안 글이 남고 버튼이 돌며, 또 실패하면 같은 상태다", async () => {
    await open({ [FIRST]: status(400) });
    const again = held(status(400));
    replies[FIRST] = again.reply;
    await press(AGAIN);
    await pass(500);
    expect(screen.getByText(FAILED)).toBeOnTheScreen();
    expect(button(AGAIN)).toBeBusy();
    expect(screen.queryByTestId("loading-battles")).toBeNull();
    await again.open();
    await pass(100);
    expect(screen.getByText(FAILED)).toBeOnTheScreen();
    expect(button(AGAIN)).not.toBeBusy();
    replies[FIRST] = pageOf(many(3), 0);
    await press(AGAIN);
    await pass(100);
    expect(screen.queryByText(FAILED)).toBeNull();
    expect(rows()).toHaveLength(3);
    expect(summaries()).toEqual([true, true]);
  });

  test("전투가 없으면 갱신을 안내하고 끝 글이 없다", async () => {
    await open({ [FIRST]: { content: [], hasNext: false } });
    expect(screen.getByRole("heading", { name: "최근 전투" })).toBeOnTheScreen();
    expect(screen.getByText(EMPTY)).toBeOnTheScreen();
    expect(screen.queryByText(END)).toBeNull();
    expect([button(MORE), button(AGAIN)]).toEqual([null, null]);
    expect(summaries()).toEqual([false, false]);
  });

  test("404 는 프로필이 있으면 전투 없음, 아직 없으면 덩어리다", async () => {
    const profile = held(json(playerReplies()[PROFILE]!));
    const { unmount } = await open({ [FIRST]: status(404), [PROFILE]: profile.reply }, <Battles head={<Head />} />);
    expect(screen.getByTestId("loading-battles")).toBeOnTheScreen();
    expect(screen.queryByText(EMPTY)).toBeNull();
    await profile.open();
    await pass(100);
    expect(screen.getByText(EMPTY)).toBeOnTheScreen();
    expect([screen.queryByTestId("loading-battles"), button(AGAIN)]).toEqual([null, null]);
    await unmount();

    // 저장된 적 없는 것을 먼저 알아도 없음 화면은 갱신 상태를 기다렸다 덮는다
    await open({ [FIRST]: status(404), [PROFILE]: status(404) }, <Battles head={<Head />} />);
    expect(screen.getByTestId("loading-battles")).toBeOnTheScreen();
    expect(screen.queryByText(EMPTY)).toBeNull();
    // 프로필은 읽기만 한다
    expect(requestsOf(api).filter((line) => line === `GET ${PROFILE}`)).toHaveLength(2);
  });

  test("연결이 없으면 연결 없음이고, 연결되면 이어서 받는다", async () => {
    onlineManager.setOnline(false);
    await open(pagesOf(many(3)));
    expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
    expect(screen.queryByTestId("loading-battles")).toBeNull();
    expect(summaries()).toEqual([false, false]);
    expect(requestsOf(api)).toEqual([]);
    // 기기에 다시 물어도 연결이 없으면 그대로다
    jest.mocked(getNetworkStateAsync).mockResolvedValue({ type: NetworkStateType.NONE, isConnected: false });
    await press(AGAIN);
    await pass(100);
    expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
    expect(button(AGAIN)).toBeEnabled();
    await connect(true);
    await pass(100);
    expect(screen.queryByText(OFFLINE)).toBeNull();
    expect(rows()).toHaveLength(3);
    expect(requestsOf(api)).toEqual([`GET ${FIRST}`]);
  });
});

describe("끝", () => {
  test("더 보기는 다음 쪽을 잇고 몇 개인지 알리며, 요약은 첫 쪽 그대로다", async () => {
    // 둘째 쪽은 모두 승리다. 함께 세면 전적이 바뀐다
    const all = many(65).map((battle, i) => (i < 25 ? battle : { ...battle, result: "VICTORY", rank: null })) as BattleDto[];
    await open(pagesOf(all));
    const record = () => writtenIn(screen.container).filter((text) => /^\d+승/.test(text));
    const before = record();
    expect(before).toHaveLength(1);
    // 끝까지 내려도 저절로 받지 않는다
    await fireEvent(screen.getByTestId("scroll"), "endReached", { distanceFromEnd: 0 });
    await pass(100);
    expect(requestsOf(api)).toEqual([`GET ${FIRST}`]);
    const second = held(json(replies[SECOND]!));
    replies[SECOND] = second.reply;
    await press(MORE);
    await pass(500);
    expect(button(MORE)).toBeBusy();
    expect(said()).toEqual([]);
    await second.open();
    await pass(1_000);
    expect(rows()).toHaveLength(50);
    expect(said()).toEqual(["전투 25개를 더 불러왔어요"]);
    await press(MORE);
    await pass(1_000);
    expect(rows()).toHaveLength(65);
    expect(said()).toEqual(["전투 25개를 더 불러왔어요", "전투 15개를 더 불러왔어요"]);
    expect(requestsOf(api)).toEqual([FIRST, SECOND, THIRD].map((path) => `GET ${path}`));
    expect(record()).toEqual(before);
    expect(inOrder(MORE, END, "모드별 승률")).toEqual([END, "모드별 승률"]);
  });

  test("한 박자에 두 번 눌러도 한 쪽만 묻는다", async () => {
    await open(pagesOf(many(60)));
    const more = button(MORE)!;
    await act(async () => {
      await fireEvent.press(more);
      await fireEvent.press(more);
    });
    await pass(1_000);
    expect(requestsOf(api)).toEqual([`GET ${FIRST}`, `GET ${SECOND}`]);
    expect(said()).toEqual(["전투 25개를 더 불러왔어요"]);
  });

  test("더 보기가 실패하면 받은 줄을 두고 끝에서 다시 시도한다", async () => {
    await open({ ...pagesOf(many(30)), [SECOND]: status(500) });
    await press(MORE);
    await pass(1_500);
    expect(rows()).toHaveLength(25);
    expect(summaries()).toEqual([true, true]);
    expect(screen.getByText(FAILED).parent).toHaveProp("aria-live", "polite");
    expect(button(MORE)).toBeNull();
    const second = held(json(pageOf(many(30), 25)));
    replies[SECOND] = second.reply;
    await press(AGAIN);
    await pass(500);
    // 문구가 사라지면 버튼이 위로 튄다
    expect(screen.getByText(FAILED)).toBeOnTheScreen();
    expect(button(AGAIN)).toBeBusy();
    await second.open();
    await pass(1_000);
    expect(rows()).toHaveLength(30);
    expect(screen.queryByText(FAILED)).toBeNull();
    expect(screen.getByText(END)).toBeOnTheScreen();
    expect(said()).toEqual(["전투 5개를 더 불러왔어요"]);
  });

  test("끝이거나 실패면 읽기 초점이 끝 글이나 다시 시도로 가고, 더 남았으면 옮기지 않는다", async () => {
    await open(pagesOf(many(60)));
    await press(MORE);
    await pass(1_000);
    expect(focused()).toEqual([]);
    const third = replies[THIRD]!;
    replies[THIRD] = status(400);
    await press(MORE);
    await pass(1_000);
    expect(focused()).toEqual([`focus ${AGAIN}`]);
    // 또 실패하면 누른 버튼이 그대로 있다
    await press(AGAIN);
    await pass(1_000);
    expect(focused()).toEqual([`focus ${AGAIN}`]);
    replies[THIRD] = third;
    await press(AGAIN);
    await pass(1_000);
    expect(focused()).toEqual([`focus ${AGAIN}`, `focus ${END}`]);
    // 안드로이드는 글만 담은 상자를 만들지 않아 초점이 갈 곳이 없다
    expect(screen.getByText(END).parent).toHaveProp("accessible", true);
    expect(screen.getByText(END).parent).toHaveProp("collapsable", false);
  });

  test("다시 시도가 성공해 더 남았으면 더 보기로 간다", async () => {
    await open({ ...pagesOf(many(60)), [SECOND]: status(400) });
    await press(MORE);
    await pass(1_000);
    replies[SECOND] = pageOf(many(60), 25);
    await press(AGAIN);
    await pass(1_000);
    expect(rows()).toHaveLength(50);
    expect(focused()).toEqual([`focus ${AGAIN}`, `focus ${MORE}`]);
  });

  test("붙은 것이 없거나 저절로 다시 받은 것은 알리지 않는다", async () => {
    await open({ ...pagesOf(many(30)), [SECOND]: { content: [], hasNext: false } });
    await press(MORE);
    await pass(1_000);
    expect(focused()).toEqual([`focus ${END}`]);
    expect(said()).toEqual([]);
    // 다시 받으니 다섯이 늘었다
    replies[SECOND] = pageOf(many(30), 25);
    await pull();
    await pass(1_000);
    expect(rows()).toHaveLength(30);
    expect(said()).toEqual([]);
    expect(focused()).toEqual([`focus ${END}`]);
  });

  test("연결이 끊긴 채 누르면 멈춘 것을 알리고, 다시 시도는 연결을 물어 이어서 받는다", async () => {
    await open(pagesOf(many(60)));
    await connect(false);
    // 끊긴 것만으로는 받은 줄 아래가 바뀌지 않는다
    expect(screen.queryByText(OFFLINE)).toBeNull();
    await press(MORE);
    await pass(500);
    expect(rows()).toHaveLength(25);
    expect(screen.getByText(OFFLINE).parent).toHaveProp("aria-live", "polite");
    expect(button(MORE)).toBeNull();
    expect(button(AGAIN)).toBeEnabled();
    expect(focused()).toEqual([`focus ${AGAIN}`]);

    // 묻는 동안 돌고, 여전히 없으면 그대로다
    let answer!: (state: Awaited<ReturnType<typeof getNetworkStateAsync>>) => void;
    jest.mocked(getNetworkStateAsync).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await press(AGAIN);
    await pass(500);
    expect(button(AGAIN)).toBeBusy();
    await act(async () => answer({ type: NetworkStateType.NONE, isConnected: false }));
    await pass(100);
    expect(button(AGAIN)).toBeEnabled();
    expect(requestsOf(api)).toEqual([`GET ${FIRST}`]);
    expect(focused()).toEqual([`focus ${AGAIN}`]);

    await press(AGAIN);
    await pass(1_000);
    expect(screen.queryByText(OFFLINE)).toBeNull();
    expect(requestsOf(api)).toEqual([`GET ${FIRST}`, `GET ${SECOND}`]);
    expect(rows()).toHaveLength(50);
    expect(said()).toEqual(["전투 25개를 더 불러왔어요"]);
    expect(focused()).toEqual([`focus ${AGAIN}`, `focus ${MORE}`]);
  });

  test("멈춘 채 연결이 저절로 돌아와 이어 받은 것도 누른 것이라 알리고, 다시 시도가 있던 자리의 더 보기로 간다", async () => {
    await open(pagesOf(many(60)));
    await connect(false);
    await press(MORE);
    await pass(500);
    await connect(true);
    await pass(1_000);
    expect(rows()).toHaveLength(50);
    expect([said(), focused()]).toEqual([["전투 25개를 더 불러왔어요"], [`focus ${AGAIN}`, `focus ${MORE}`]]);
  });

  test("다른 화면에 다녀와도 다시 알리거나 초점을 옮기지 않는다", async () => {
    await open(pagesOf(many(30)), <Covered />);
    await press(MORE);
    await pass(1_000);
    const told = [["전투 5개를 더 불러왔어요"], [`focus ${END}`]];
    expect([said(), focused()]).toEqual(told);
    await cover(true);
    await pass(1_000);
    await cover(false);
    await pass(1_000);
    expect(rows()).toHaveLength(30);
    expect([said(), focused()]).toEqual(told);
  });

  // 멈춘 다음 쪽은 화면이 가려질 때 버려진다
  test("멈춘 채 다른 화면에 다녀오면 더 보기로 돌아와 있고, 그리로 초점을 옮기지 않는다", async () => {
    await open(pagesOf(many(60)), <Covered />);
    await connect(false);
    await press(MORE);
    await pass(500);
    expect(focused()).toEqual([`focus ${AGAIN}`]);
    await cover(true);
    await connect(true);
    await pass(1_000);
    await cover(false);
    await pass(1_000);
    expect(button(MORE)).toBeEnabled();
    expect([said(), focused()]).toEqual([[], [`focus ${AGAIN}`]]);
  });
});

describe("다시 받기", () => {
  // 그때 다음 쪽을 부르면 다시 받기가 취소되고 새 전투가 빠진 채 새것으로 표시된다
  test("다시 받는 동안 더 보기가 잠기고, 끝나면 새 전투가 맨 위에 있다", async () => {
    await open(pagesOf(many(60)));
    const first = held(json(pageOf([FRESH, ...many(60)], 0)));
    replies[FIRST] = first.reply;
    await pull();
    await pass(500);
    expect(button(MORE)).toBeBusy();
    await press(MORE);
    await first.open();
    await pass(1_000);
    expect(button(MORE)).not.toBeBusy();
    expect(labelOf(rowButton(0))).toContain("1분 전");
    expect(labelOf(rowButton(1))).toContain("7분 전");
    expect(requestsOf(api)).toEqual([`GET ${FIRST}`, `GET ${FIRST}`]);
    expect([said(), focused()]).toEqual([[], []]);
  });

  test("새 전투가 위에 붙어도 펼친 줄은 펼친 채다", async () => {
    await open(pagesOf(many(30)));
    await fireEvent.press(rowButton(0));
    Object.assign(replies, pagesOf([FRESH, ...many(30)]));
    await pull();
    await pass(1_000);
    expect(rowButton(0)).toBeCollapsed();
    expect(rowButton(1)).toBeExpanded();
    expect(within(rows()[1]!).getByTestId("battle-detail")).toBeOnTheScreen();
    expect(screen.getAllByTestId("battle-detail")).toHaveLength(1);
  });

  test("당기면 받아 둔 쪽을 처음부터 모두 받는다", async () => {
    await open(pagesOf(many(75)));
    for (let i = 0; i < 2; i += 1) {
      await press(MORE);
      await pass(1_000);
    }
    expect(rows()).toHaveLength(75);
    const before = requestsOf(api).length;
    await pull();
    await pass(1_000);
    expect(requestsOf(api).slice(before)).toEqual([FIRST, SECOND, THIRD].map((path) => `GET ${path}`));
  });

  test("다시 받기가 실패해도 받은 줄과 더 보기가 그대로다", async () => {
    await open(pagesOf(many(60)));
    replies[FIRST] = status(500);
    await pull();
    await pass(1_500);
    expect(rows()).toHaveLength(25);
    expect(screen.queryByText(FAILED)).toBeNull();
    expect(button(MORE)).toBeEnabled();
    expect(summaries()).toEqual([true, true]);
  });

  test("새로 받으면 몇 분 전을 다시 센다", async () => {
    await open(pagesOf(many(30)));
    expect(labelOf(rowButton(0))).toContain("7분 전");
    // 보고만 있는 동안에는 그대로다
    await act(async () => void (await jest.advanceTimersByTimeAsync(3 * MINUTE)));
    await fireEvent.press(rowButton(2));
    expect(labelOf(rowButton(0))).toContain("7분 전");
    await pull();
    await pass(1_000);
    expect(labelOf(rowButton(0))).toContain("10분 전");
  });
});

describe("줄", () => {
  test("한 줄을 펼치면 그 줄만 다시 그린다", async () => {
    await open(pagesOf(many(30)));
    const drawn = jest.spyOn(time, "formatRelativeTime");
    await fireEvent.press(rowButton(0));
    await pass(1_000);
    expect(rowButton(0)).toBeExpanded();
    expect(drawn.mock.calls.map(([iso]) => iso)).toEqual([many(1)[0]!.battleTime]);
  });

  test("둘째 줄도 함께 펼쳐진다", async () => {
    await open(pagesOf(many(30)));
    await fireEvent.press(rowButton(0));
    await fireEvent.press(rowButton(1));
    expect([0, 1, 2].map((i) => within(rows()[i]!).queryByRole("heading", { name: /^우리 팀/ })?.props["aria-label"])).toEqual(["우리 팀 패배", "우리 팀 승리", undefined]);
    await fireEvent.press(rowButton(0));
    expect(rowButton(0)).toBeCollapsed();
    expect(rowButton(1)).toBeExpanded();
  });

  test("다른 플레이어를 누르면 `takeListOpen` 이 참이고 그 주소로 간다", async () => {
    await open(pagesOf(many(3)));
    await fireEvent.press(rowButton(0));
    const other = battles.content[0]!.teams.flat().find(({ tag }) => tag !== TAG)!;
    await fireEvent.press(screen.getByRole("link", { name: new RegExp(`^${other.name}, `) }));
    expect(mockNavigate.mock.calls).toEqual([[`/players/${toUrlPath(other.tag)}`]]);
    expect(takeListOpen("player", other.tag)).toBe(true);
  });
});
