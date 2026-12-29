import tags from "@fixtures/tags.json";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { getNetworkStateAsync, NetworkStateType, type NetworkState } from "expo-network";
import { AccessibilityInfo, Keyboard, StyleSheet } from "react-native";
import { isListOpen } from "@/features/renewal/listOpen";
import type { RecentInput } from "@/features/search/recentOf";
import { toUrlPath } from "@/lib/tag";
import { GAME_ART } from "~/ds/gameArt";
import { ICONS } from "~/ds/icons";
import { rarityColors, textStyles } from "~/ds/tokens";
import { addRecent, clearRecents, getRecents } from "~/platform/recents";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { COLT, playerReplies, searchReplies } from "../../../tests/setup/replies";
import { SearchScreen } from "./SearchScreen";

const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock("expo-router", () => {
  const router = { push: (href: string) => mockPush(href), navigate: (href: string) => mockNavigate(href), canDismiss: () => false };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

const PLAYER = { type: "player", key: tags.playerOk, name: "옛 이름", imageUrl: null, sub: tags.playerOk } as const;
const EVENT = { type: "event", key: "15000053", name: "뜨거운 감자", imageUrl: null, sub: "하이스트" } as const;
const BRAWLER = { type: "brawler", key: "16000001", name: "콜트", imageUrl: null, sub: "대미지 딜러" } as const;
const CLUB = { type: "club", key: tags.clubOk, name: "모임", imageUrl: null, sub: tags.clubOk } as const;
const PLAYER_PATH = `/v1/players/${toUrlPath(tags.playerOk)}`;
const LABELS = [`옛 이름, ${tags.playerOk}`, "뜨거운 감자, 하이스트", "콜트, 대미지 딜러", `모임, ${tags.clubOk}`];

const hanging = () => new Promise<Response>(() => undefined);
/** 넷 모두 답이 오지 않는다. */
const HANGING = { [PLAYER_PATH]: hanging, [`/v1/clubs/${toUrlPath(tags.clubOk)}`]: hanging, "/v1/events/15000053": hanging, "/v1/brawlers": hanging };
const keepAll = (entries: readonly RecentInput[] = [PLAYER, EVENT, BRAWLER, CLUB]) => entries.toReversed().forEach(addRecent);

const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const field = () => screen.getByRole("searchbox", { name: "통합 검색" });
/** 칸에 든 글. toHaveDisplayValue 는 앞뒤 공백을 빼고 견준다. */
const written = (): string => field().props.value;
const type = (text: string) => fireEvent.changeText(field(), text);
const submit = (text: string) => fireEvent(field(), "submitEditing", { nativeEvent: { text } });
const panel = () => screen.queryByTestId("search-panel");
const headings = () => within(panel()!).getAllByRole("heading").map(({ props }) => props["aria-label"] ?? props.children);
const rows = () => within(panel()!).queryAllByRole("link").map((row) => row.props.accessibilityLabel);
/** 목록 안에 그려진 것. 가려 둔 그림과 아이콘도 찾는다. */
const drawn = (type: string) => panel()!.queryAll((node) => node.type === type).map(({ props }) => props);
const icons = () => drawn("RNSVGPath").map(({ d }) => d);
const button = (name: string) => screen.queryByRole("button", { name });
const said = () => jest.mocked(AccessibilityInfo.announceForAccessibilityWithOptions).mock.calls.map(([message]) => message);

const FOUND = { players: [COLT.player], clubs: [COLT.club], brawlers: [COLT.brawler], events: [COLT.event] };
/** 앞에서부터 플레이어 · 클럽 · 브롤러 · 이벤트. */
const FOUND_LABELS = [
  "콜트장인, #VP2GQ0LYC, 마스터 II, 브롤 연구소, 트로피 42,096",
  "콜트 연구회, #2PQ9L8YV, 멤버 27/30, 트로피 812,440",
  "콜트, 대미지 딜러, 티어 B, 승률 46.2%",
  "콜트 금고, 하이스트",
];
const OFFLINE = "인터넷에 연결되지 않았어요";

beforeEach(() => {
  jest.useFakeTimers();
  clearRecents();
});
afterEach(() => void jest.useRealTimers());

test("칸이 비면 저장한 최근 검색이 답을 기다리지 않고 보인다", async () => {
  keepAll();
  let answer!: (response: Response) => void;
  const api = mockApi({ ...HANGING, [PLAYER_PATH]: () => new Promise<Response>((resolve) => (answer = resolve)) });
  await renderScreen(<SearchScreen q="" />);
  expect(requestsOf(api)).toHaveLength(4);
  expect(screen.getByRole("heading", { name: "최근 검색" })).toBeOnTheScreen();
  expect(rows()).toEqual(LABELS);
  expect(screen.queryAllByRole("img")).toEqual([]);

  await act(async () => answer(Response.json(playerReplies()[PLAYER_PATH])));
  await pass(100);
  expect(rows()).toEqual([`방랑하는고래, ${tags.playerOk}`, ...LABELS.slice(1)]);
});

test("하나를 지우고 모두 지우면 버튼도 사라진다", async () => {
  keepAll();
  mockApi(HANGING);
  await renderScreen(<SearchScreen q="" />);
  await fireEvent.press(button("콜트 지우기")!);
  expect(rows()).toEqual(LABELS.filter((label) => !label.startsWith("콜트")));
  expect(getRecents().map(({ key }) => key)).toEqual([PLAYER.key, EVENT.key, CLUB.key]);
  expect(screen.queryByText("최근 검색이 없어요")).toBeNull();

  await fireEvent.press(button("모두 지우기")!);
  expect(rows()).toEqual([]);
  expect(getRecents()).toEqual([]);
  expect(screen.getByText("최근 검색이 없어요")).toBeOnTheScreen();
  expect(button("모두 지우기")).toBeNull();
  expect(mockNavigate).not.toHaveBeenCalled();
});

test("줄을 누르면 키보드를 내리고 그 상세로 간다", async () => {
  keepAll([PLAYER]);
  mockApi(HANGING);
  const dismiss = jest.spyOn(Keyboard, "dismiss");
  await renderScreen(<SearchScreen q="" />);
  await fireEvent.press(within(panel()!).getByRole("link"));
  expect(mockNavigate.mock.calls).toEqual([[`/players/${toUrlPath(tags.playerOk)}`]]);
  expect(mockPush).not.toHaveBeenCalled();
  expect(dismiss).toHaveBeenCalledTimes(1);
});

test("결과를 볼 때는 스스로 초점을 받지 않고 최근 검색도 받지 않는다", async () => {
  keepAll([PLAYER]);
  const api = mockApi(HANGING);
  await renderScreen(<SearchScreen q="콜트" />);
  expect(written()).toBe("콜트");
  expect(field().props.autoFocus).toBe(false);
  expect(panel()).toBeNull();
  expect(requestsOf(api)).toEqual([]);

  // 칸을 지우면 최근 검색이고, 그때 받는다
  await fireEvent.press(button("지우기")!);
  expect(rows()).toEqual([LABELS[0]]);
  expect(requestsOf(api)).toEqual([`GET ${PLAYER_PATH}`]);

  // 같은 글로 돌아오면 접히고, 그 글로 미리 찾지도 않는다
  await type(" 콜트");
  expect(panel()).toBeNull();
  await pass(1_000);
  expect(requestsOf(api)).toEqual([`GET ${PLAYER_PATH}`]);
});

test("검색어 없이 열면 칸이 스스로 초점을 받는다", async () => {
  await renderScreen(<SearchScreen q="" />);
  expect(field().props.autoFocus).toBe(true);
  expect(field()).toHaveProp("placeholder", "#태그 또는 이름");
});

test("빈 글이나 지금과 같은 글은 보내지 않는다", async () => {
  const dismiss = jest.spyOn(Keyboard, "dismiss");
  const view = await renderScreen(<SearchScreen q="" />);
  for (const text of ["", "  "]) {
    await type(text);
    await submit(text);
  }
  await view.unmount();
  await renderScreen(<SearchScreen q="콜트" />);
  for (const text of ["콜트", " 콜트 "]) {
    await type(text);
    await submit(text);
    expect(written()).toBe(text);
  }
  expect(mockPush).not.toHaveBeenCalled();
  expect(dismiss).not.toHaveBeenCalled();
});

// 이동은 다음 그림에서 일어난다. 떠나며 칸을 되돌리면 그사이에 빈 칸과 최근 검색이 비친다
test("보내거나 줄을 고른 순간에는 화면이 그대로다", async () => {
  keepAll([PLAYER]);
  mockApi({ ...HANGING, ...searchReplies("콜트", FOUND) });
  await renderScreen(<SearchScreen q="" />);
  await type(" ");
  await fireEvent.press(within(panel()!).getByRole("link"));
  expect(mockNavigate).toHaveBeenCalledTimes(1);
  expect(written()).toBe(" ");

  await type("콜트");
  await pass(300);
  await fireEvent.press(screen.getByRole("link", { name: FOUND_LABELS[0] }));
  await submit("콜트");
  expect(mockNavigate).toHaveBeenCalledTimes(2);
  expect(mockPush).toHaveBeenCalledTimes(1);
  await pass(1_000);
  expect(written()).toBe("콜트");
  expect(rows()).toEqual(FOUND_LABELS);
});

test("앞뒤 공백은 빼고 보내되 칸의 글은 적은 그대로다", async () => {
  const dismiss = jest.spyOn(Keyboard, "dismiss");
  await renderScreen(<SearchScreen q="" />);
  for (const text of [" ", " a", " a B", " a B "]) {
    await type(text);
    expect(written()).toBe(text);
  }
  await submit(" a B ");
  expect(mockPush.mock.calls).toEqual([["/search?q=a%20B"]]);
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(dismiss).toHaveBeenCalledTimes(1);
});

test("태그 찾는 법은 `q` 가 있을 때만 있고, 글을 고쳐도 남는다", async () => {
  const view = await renderScreen(<SearchScreen q="" />);
  expect(button("태그 찾는 법")).toBeNull();
  await type("콜");
  expect(button("태그 찾는 법")).toBeNull();
  await view.unmount();

  await renderScreen(<SearchScreen q="콜트" />);
  for (const text of ["콜트장인", "", "콜트"]) {
    await type(text);
    expect(button("태그 찾는 법")).toBeOnTheScreen();
  }
});

test("치면 미리보기이고 줄을 누르면 그 상세로 가며 최근 검색에 더한다", async () => {
  mockApi(searchReplies("콜트", FOUND));
  const dismiss = jest.spyOn(Keyboard, "dismiss");
  await renderScreen(<SearchScreen q="" />);
  await type("콜트 ");
  // 답이 오기 전에는 머리와 덩어리다
  expect(headings()).toEqual(["플레이어", "클럽", "브롤러", "이벤트"]);
  expect(panel()).toBeBusy();
  expect(rows()).toEqual([]);

  await pass(300);
  expect(panel()).not.toBeBusy();
  expect(headings()).toEqual(["플레이어 1명", "클럽 1개", "브롤러 1개", "이벤트 1개"]);
  expect(rows()).toEqual(FOUND_LABELS);
  expect(button("콜트장인 지우기")).toBeNull();
  expect(button("모두 지우기")).toBeNull();
  // 안의 배지는 따로 읽지 않는다
  expect(screen.queryAllByRole("img")).toEqual([]);
  expect(within(panel()!).getByRole("img", { name: "티어 B", includeHiddenElements: true })).toBeOnTheScreen();
  // 초상의 바탕은 희귀도의 색이다
  expect(drawn("View").map(({ style }) => StyleSheet.flatten(style)?.backgroundColor)).toContain(rarityColors.rare.bg);

  for (const label of FOUND_LABELS) await fireEvent.press(screen.getByRole("link", { name: label }));
  expect(mockNavigate.mock.calls).toEqual([["/players/%23VP2GQ0LYC"], ["/clubs/%232PQ9L8YV"], ["/brawlers/16000001"], ["/events/15000053"]]);
  expect(dismiss).toHaveBeenCalledTimes(4);
  // 자주 바뀌는 랭크와 트로피는 남기지 않는다
  expect(getRecents().toReversed()).toEqual([
    { type: "player", key: "#VP2GQ0LYC", name: "콜트장인", imageUrl: COLT.player.iconImageUrl, sub: "#VP2GQ0LYC", addedAt: expect.any(Number) },
    { type: "club", key: "#2PQ9L8YV", name: "콜트 연구회", imageUrl: COLT.club.badgeImageUrl, sub: "#2PQ9L8YV", addedAt: expect.any(Number) },
    { type: "brawler", key: "16000001", name: "콜트", imageUrl: COLT.brawler.portraitImageUrl, sub: "대미지 딜러", addedAt: expect.any(Number) },
    { type: "event", key: "15000053", name: "콜트 금고", imageUrl: COLT.event.mode.iconImageUrl, sub: "하이스트", addedAt: expect.any(Number) },
  ]);
});

test("이름으로 찾으면 이름이, 태그로 찾으면 태그가 굵다", async () => {
  mockApi({ ...searchReplies("콜트", { players: [COLT.player] }), ...searchReplies("#VP2GQ0LYC", { players: [COLT.player] }) });
  await renderScreen(<SearchScreen q="" />);
  const bold = () =>
    within(panel()!)
      .getAllByText(/./, { includeHiddenElements: true })
      .filter(({ props }) => StyleSheet.flatten(props.style).fontWeight === textStyles.mark.fontWeight)
      .map(({ props }) => props.children);
  await type("콜트");
  await pass(300);
  expect(bold()).toEqual(["콜트"]);
  await type("#vp2gq0lyc");
  await pass(300);
  expect(bold()).toEqual(["#VP2GQ0LYC"]);
});

test("불러오기 줄은 최근 검색에 더하지 않고 저절로 불러오게도 하지 않는다", async () => {
  mockApi(searchReplies("#2PQ9L8YV"));
  await renderScreen(<SearchScreen q="" />);
  await type("#2pq9l8yv");
  await pass(300);
  expect(rows()).toEqual(["#2PQ9L8YV 플레이어 불러오기", "#2PQ9L8YV 클럽 불러오기"]);
  // 이름을 모르니 첫 글자 대신 사람과 방패다
  expect(icons()).toEqual([ICONS.user, ICONS["chevron-right"], ICONS.shield, ICONS["chevron-right"]]);
  for (const name of rows()) await fireEvent.press(screen.getByRole("link", { name }));
  expect(mockNavigate.mock.calls).toEqual([["/players/%232PQ9L8YV"], ["/clubs/%232PQ9L8YV"]]);
  expect(getRecents()).toEqual([]);
  expect([isListOpen("player", "#2PQ9L8YV"), isListOpen("club", "#2PQ9L8YV")]).toEqual([false, false]);
});

test("결과가 오면 한 번 말하고, 기다리는 동안과 최근 검색에서는 말하지 않는다", async () => {
  keepAll([PLAYER]);
  const events = Array.from({ length: 7 }, (_, i) => ({ ...COLT.event, id: i }));
  mockApi({ ...HANGING, ...searchReplies("콜트", { ...FOUND, events }), ...searchReplies("#2PQ9L8YV", { clubs: [COLT.club] }) });
  await renderScreen(<SearchScreen q="" />);
  await pass(1_000);
  await type("콜트");
  await pass(199);
  expect(said()).toEqual([]);
  await pass(100);
  // 받은 일곱이 아니라 보이는 다섯을 센다
  expect(said()).toEqual(["검색 결과 8개"]);
  await type("콜트 ");
  await pass(1_000);
  expect(said()).toHaveLength(1);

  await type("");
  await type("#2pq9l8yv");
  await pass(300);
  expect(said()).toEqual(["검색 결과 8개", "검색 결과 2개"]);
});

test("오타를 고쳐 앞 글로 돌아오면 다시 한 번만 말한다", async () => {
  mockApi(searchReplies("콜트", FOUND));
  await renderScreen(<SearchScreen q="" />);
  await type("콜트");
  await pass(300);
  await type("콜트ㅇ");
  await pass(100);
  await type("콜트");
  await pass(1_000);
  expect(said()).toEqual(["검색 결과 4개", "검색 결과 4개"]);
});

test("연결이 없으면 덩어리 대신 알리고, 다시 시도 뒤 이어서 보인다", async () => {
  onlineManager.setOnline(false);
  const api = mockApi(searchReplies("콜트", FOUND));
  await renderScreen(<SearchScreen q="" />);
  await type("콜트");
  expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
  expect(within(panel()!).queryAllByRole("heading")).toEqual([]);
  expect(drawn("ViewManagerAdapter_ExpoImage").map(({ source }) => source[0])).toEqual([GAME_ART["/assets/gus_sad_pin.png"]]);
  await pass(1_000);
  expect(requestsOf(api)).toEqual([]);

  let answer!: (state: NetworkState) => void;
  const ask = () => jest.mocked(getNetworkStateAsync).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  ask();
  await fireEvent.press(button("다시 시도")!);
  expect(button("다시 시도")).toBeBusy();
  await act(async () => answer({ type: NetworkStateType.NONE, isConnected: false }));
  expect(button("다시 시도")).not.toBeBusy();

  ask();
  await fireEvent.press(button("다시 시도")!);
  await act(async () => answer({ type: NetworkStateType.WIFI, isConnected: true }));
  await pass(100);
  expect(screen.queryByText(OFFLINE)).toBeNull();
  expect(rows()).toEqual(FOUND_LABELS);
  expect(requestsOf(api)).toHaveLength(6);
});

test("받아 둔 미리보기는 연결이 끊겨도 남는다", async () => {
  mockApi(searchReplies("콜트", FOUND));
  await renderScreen(<SearchScreen q="" />);
  await type("콜트");
  await pass(300);
  await act(async () => onlineManager.setOnline(false));
  expect(rows()).toEqual(FOUND_LABELS);
});

test("연결이 없어도 최근 검색은 보이고 지워진다", async () => {
  onlineManager.setOnline(false);
  keepAll();
  mockApi({});
  await renderScreen(<SearchScreen q="" />);
  expect(rows()).toEqual(LABELS);
  expect(screen.queryByText(OFFLINE)).toBeNull();
  await fireEvent.press(button("콜트 지우기")!);
  expect(rows()).toEqual(LABELS.filter((label) => !label.startsWith("콜트")));
  await fireEvent.press(button("모두 지우기")!);
  expect(screen.getByText("최근 검색이 없어요")).toBeOnTheScreen();
});

test("결과를 보다 다른 글을 치면 미리보기를 편다", async () => {
  mockApi(searchReplies("콜트장", { players: [COLT.player] }));
  await renderScreen(<SearchScreen q="콜트" />);
  await type("콜트장");
  await pass(300);
  expect(rows()).toEqual([FOUND_LABELS[0]]);
  expect(screen.getByText("'콜트장'이 들어간 클럽이 없어요")).toBeOnTheScreen();
  await type("콜트");
  expect(panel()).toBeNull();
});
