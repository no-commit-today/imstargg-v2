import clubs from "@fixtures/clubs.json";
import players from "@fixtures/players.json";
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
import { colors, modeColors, rarityColors, textStyles } from "~/ds/tokens";
import { addRecent, clearRecents, getRecents } from "~/platform/recents";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { layOutList, renderScreen } from "../../../tests/setup/render";
import { COLT, manyColts, playerReplies, searchReplies } from "../../../tests/setup/replies";
import * as rowText from "./rowText";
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
/** 이 글의 답이 하나도 오지 않는다. */
const neverFound = (q: string) => Object.fromEntries(Object.keys(searchReplies(q, {}, 20)).map((path) => [path, hanging]));
/** 넷 모두 답이 오지 않는다. */
const HANGING = { [PLAYER_PATH]: hanging, [`/v1/clubs/${toUrlPath(tags.clubOk)}`]: hanging, "/v1/events/15000053": hanging, "/v1/brawlers": hanging };
const keepAll = (entries: readonly RecentInput[] = [PLAYER, EVENT, BRAWLER, CLUB]) => entries.toReversed().forEach(addRecent);

/** 시계를 100ms 씩 보낸다. 긴 목록은 그릴 때마다 다음 열 줄을 잡는다. */
async function pass(ms: number) {
  for (let left = ms; left > 0; left -= 100) await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(100, left))));
}
const field = () => screen.getByRole("searchbox", { name: "통합 검색" });
/** 칸에 든 글. toHaveDisplayValue 는 앞뒤 공백을 빼고 견준다. */
const written = (): string => field().props.value;
const type = (text: string) => fireEvent.changeText(field(), text);
const submit = (text: string) => fireEvent(field(), "submitEditing", { nativeEvent: { text } });
const panel = () => screen.queryByTestId("search-panel");
const headings = () => within(panel()!).getAllByRole("heading").map(({ props }) => props["aria-label"] ?? props.children);
const rows = () => within(panel()!).queryAllByRole("link").map((row) => row.props.accessibilityLabel);
const scroll = () => screen.getByTestId("scroll");
const pull = () => scroll().props.refreshControl?.props;
/** 결과의 줄. 칸 아래에 편 목록의 줄은 뺀다. */
const results = () => within(scroll()).queryAllByRole("link").map((row) => row.props.accessibilityLabel).slice(panel() ? rows().length : 0);
/** 목록이나 화면 안에 그려진 것. 가려 둔 그림과 아이콘도 찾는다. */
const drawn = (type: string, inside = panel()!) => inside.queryAll((node) => node.type === type).map(({ props }) => props);
const icons = (inside?: ReturnType<typeof scroll>) => drawn("RNSVGPath", inside).map(({ d }) => d);
const images = (inside?: ReturnType<typeof scroll>) => drawn("ViewManagerAdapter_ExpoImage", inside).map(({ source }) => source[0]);
/** 칸 안의 글. 읽는 문장은 줄이 가지므로 칸은 가려져 있다. */
const shown = (text: string) => within(scroll()).queryByText(text, { includeHiddenElements: true });
/** 이것이 놓인 면. 바탕을 칠한 가장 가까운 부모다. */
function faceOf(node: ReturnType<typeof scroll>) {
  let face = node;
  while (!StyleSheet.flatten(face.props.style)?.backgroundColor) face = face.parent!;
  return StyleSheet.flatten(face.props.style);
}
const TOP = { backgroundColor: colors.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16 };
const BOTTOM = { backgroundColor: colors.surface, borderBottomLeftRadius: 16, borderBottomRightRadius: 16 };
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
/** 결과의 차례. */
const RESULT_LABELS = [FOUND_LABELS[2], FOUND_LABELS[3], FOUND_LABELS[0], FOUND_LABELS[1]];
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
  const api = mockApi({ ...HANGING, ...searchReplies("콜트", {}, 20) });
  await renderScreen(<SearchScreen q="콜트" />);
  await pass(100);
  expect(written()).toBe("콜트");
  expect(field().props.autoFocus).toBe(false);
  expect(panel()).toBeNull();
  const asked = requestsOf(api);
  expect(asked).toHaveLength(4);
  expect(asked).not.toContain(`GET ${PLAYER_PATH}`);

  // 칸을 지우면 최근 검색이고, 그때 받는다
  await fireEvent.press(button("지우기")!);
  expect(rows()).toEqual([LABELS[0]]);
  expect(requestsOf(api)).toEqual([...asked, `GET ${PLAYER_PATH}`]);

  // 같은 글로 돌아오면 접히고, 그 글로 미리 찾지도 않는다
  await type(" 콜트");
  expect(panel()).toBeNull();
  await pass(1_000);
  expect(requestsOf(api)).toEqual([...asked, `GET ${PLAYER_PATH}`]);
});

test("검색어 없이 열면 칸이 스스로 초점을 받는다", async () => {
  await renderScreen(<SearchScreen q="" />);
  expect(field().props.autoFocus).toBe(true);
  expect(field()).toHaveProp("placeholder", "#태그 또는 이름");
});

test("빈 글이나 지금과 같은 글은 보내지 않는다", async () => {
  mockApi(searchReplies("콜트", {}, 20));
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
  mockApi(searchReplies("콜트", {}, 20));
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
  expect(images()).toEqual([GAME_ART["/assets/gus_sad_pin.png"]]);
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

test("결과에서만 당겨지고, 다른 글을 치는 동안에도 그대로다", async () => {
  const api = mockApi(searchReplies("콜트", FOUND, 20));
  const view = await renderScreen(<SearchScreen q="" />);
  expect(pull()).toBeUndefined();
  await view.unmount();
  await renderScreen(<SearchScreen q="콜트" />);
  await pass(100);
  await type("콜");
  expect(pull()).toMatchObject({ refreshing: false });
  await type("콜트");
  const before = requestsOf(api);
  await act(async () => pull().onRefresh());
  await pass(100);
  expect(requestsOf(api)).toEqual([...before, ...before]);
  expect(pull().refreshing).toBe(false);
  expect(results()).toEqual(RESULT_LABELS);
});

/** 픽스처의 플레이어와 클럽 가운데 이 태그의 것. */
const byTag = (tag: string) => ({ players: players.content.filter((player) => player.tag === tag), clubs: clubs.content.filter((club) => club.tag === tag) });

test("카드마다 한 문장의 줄이고 누르면 상세로 가며 최근 검색에 더한다", async () => {
  mockApi(searchReplies("콜트", FOUND, 20));
  const dismiss = jest.spyOn(Keyboard, "dismiss");
  await renderScreen(<SearchScreen q="콜트" />);
  await pass(100);
  expect(panel()).toBeNull();
  expect(within(scroll()).getAllByRole("heading").map(({ props }) => props.children)).toEqual(["브롤러", "이벤트", "플레이어", "클럽"]);
  expect(results()).toEqual(RESULT_LABELS);
  // 카드로 감싸지 않아도 묶음마다 흰 카드로 보인다
  for (const title of within(scroll()).getAllByRole("heading")) expect(faceOf(title)).toMatchObject(TOP);
  for (const row of within(scroll()).getAllByRole("link")) expect(faceOf(row)).toMatchObject(BOTTOM);
  // 안의 배지와 그림은 따로 읽지 않는다
  expect(screen.queryAllByRole("img")).toEqual([]);
  expect(images(scroll())).toEqual(expect.arrayContaining([GAME_ART["/assets/icon_class_damage.svg"], GAME_ART["/assets/ranked/masters_2.png"]]));
  for (const text of ["#VP2GQ0LYC ·", "마스터 II", "· 브롤 연구소", "42,096", "#2PQ9L8YV", "· 멤버 27/30", "812,440", "하이스트", "46.2%"]) expect(shown(text)).not.toBeNull();
  // 초상은 희귀도의 색, 이벤트의 칸은 모드의 색이다
  const fills = drawn("View", scroll()).map(({ style }) => StyleSheet.flatten(style)?.backgroundColor);
  expect(fills).toEqual(expect.arrayContaining([rarityColors.rare.bg, modeColors.heist.bg]));

  for (const label of RESULT_LABELS) await fireEvent.press(screen.getByRole("link", { name: label }));
  expect(mockNavigate.mock.calls).toEqual([["/brawlers/16000001"], ["/events/15000053"], ["/players/%23VP2GQ0LYC"], ["/clubs/%232PQ9L8YV"]]);
  expect(dismiss).toHaveBeenCalledTimes(4);
  expect(getRecents().map(({ type, name, sub }) => [type, name, sub])).toEqual([
    ["club", "콜트 연구회", "#2PQ9L8YV"],
    ["player", "콜트장인", "#VP2GQ0LYC"],
    ["event", "콜트 금고", "하이스트"],
    ["brawler", "콜트", "대미지 딜러"],
  ]);
  // 고른 순간에는 화면이 그대로다
  expect(results()).toEqual(RESULT_LABELS);
});

test("없는 랭크는 빼고, 없는 클럽은 '클럽 없음', 없는 티어와 승률은 '–' 다", async () => {
  const unranked = { ...COLT.player, tag: "#2Q8YLJ0RP", rankedRank: null };
  const found = { players: [{ ...COLT.player, club: null }, unranked, { ...unranked, tag: "#Y2R8QPL9C", club: null }], brawlers: [{ ...COLT.brawler, id: 1 }] };
  mockApi(searchReplies("콜트", found, 20));
  await renderScreen(<SearchScreen q="콜트" />);
  await pass(100);
  expect(shown("· 클럽 없음")).not.toBeNull();
  expect(shown("#2Q8YLJ0RP · 브롤 연구소")).not.toBeNull();
  expect(shown("#Y2R8QPL9C · 클럽 없음")).not.toBeNull();
  expect(within(scroll()).getAllByText("–", { includeHiddenElements: true })).toHaveLength(2);
  expect(results()[0]).toBe("콜트, 대미지 딜러");
});

test("0건이면 카드 하나다", async () => {
  mockApi(searchReplies("콜트123456", {}, 20));
  await renderScreen(<SearchScreen q="콜트123456" />);
  await pass(100);
  expect(screen.getByText("‘콜트123456’ 검색 결과가 없어요")).toBeOnTheScreen();
  expect(within(scroll()).queryAllByRole("heading")).toEqual([]);
  expect(results()).toEqual([]);
  expect(images(scroll())).toEqual([GAME_ART["/assets/shelly_phew_pin.png"]]);
  // 다른 글을 치는 동안에는 카드가 없다
  await type("콜트1234567");
  expect(screen.queryByText(/검색 결과가 없어요$/)).toBeNull();
});

test("실패한 묶음만 알리고, 다시 시도가 진행 중이다가 채워진다", async () => {
  const replies: Parameters<typeof mockApi>[0] = searchReplies("콜트", FOUND, 20);
  const clubsPath = Object.keys(replies)[1]!;
  const found = replies[clubsPath]!;
  replies[clubsPath] = () => new Response(null, { status: 503 });
  mockApi(replies);
  await renderScreen(<SearchScreen q="콜트" />);
  await pass(1_500);
  expect(results()).toEqual(RESULT_LABELS.slice(0, 3));
  expect(screen.getByRole("heading", { name: "클럽" })).toBeOnTheScreen();
  expect(faceOf(screen.getByText("클럽을 불러오지 못했어요"))).toMatchObject(BOTTOM);
  // 표 머리는 플레이어의 것뿐이다
  expect(within(scroll()).getAllByText("트로피")).toHaveLength(1);

  let open!: () => void;
  replies[clubsPath] = () => new Promise<Response>((resolve) => (open = () => resolve(Response.json(found))));
  const redrawn = jest.spyOn(rowText, "brawlerLabel");
  await fireEvent.press(button("다시 시도")!);
  await pass(100);
  expect(button("다시 시도")).toBeBusy();
  // 다른 줄은 다시 그리지 않는다
  expect(redrawn).not.toHaveBeenCalled();
  expect(results()).toEqual(RESULT_LABELS.slice(0, 3));
  await act(async () => open());
  await pass(100);
  expect(button("다시 시도")).toBeNull();
  expect(results()).toEqual(RESULT_LABELS);
});

test("연결이 없으면 칸은 쓰고 결과 자리에 알리고, 돌아오면 이어서 보인다", async () => {
  onlineManager.setOnline(false);
  const api = mockApi(searchReplies("콜트", FOUND, 20));
  await renderScreen(<SearchScreen q="콜트" />);
  expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
  expect(panel()).toBeNull();
  await type("콜트ㅇ");
  await type("콜트");
  await submit("콜트ㅇ");
  expect(mockPush.mock.calls).toEqual([["/search?q=%EC%BD%9C%ED%8A%B8%E3%85%87"]]);
  expect(requestsOf(api)).toEqual([]);

  await act(async () => onlineManager.setOnline(true));
  await pass(100);
  expect(screen.queryByText(OFFLINE)).toBeNull();
  expect(results()).toEqual(RESULT_LABELS);
  // 받아 둔 결과는 다시 끊겨도 남는다
  await act(async () => onlineManager.setOnline(false));
  expect(screen.queryByText(OFFLINE)).toBeNull();
  expect(results()).toEqual(RESULT_LABELS);
});

test("다른 글을 쳐도 앞 결과가 아래에 남고, 같은 글로 돌아오면 접힌다", async () => {
  mockApi({ ...HANGING, ...searchReplies("콜트", FOUND, 20), ...searchReplies("콜트장", { players: [COLT.player] }) });
  keepAll([PLAYER]);
  await renderScreen(<SearchScreen q="콜트" />);
  await pass(100);
  await type("콜트장");
  await pass(300);
  expect(rows()).toEqual([FOUND_LABELS[0]]);
  expect(screen.getByText("'콜트장'이 들어간 클럽이 없어요")).toBeOnTheScreen();
  expect(results()).toEqual(RESULT_LABELS);

  await type("");
  expect(rows()).toEqual([LABELS[0]]);
  expect(results()).toEqual(RESULT_LABELS);

  await type("콜트");
  expect(panel()).toBeNull();
  expect(results()).toEqual(RESULT_LABELS);
});

test("답이 오기 전에는 머리와 덩어리이고 아무 말도 하지 않는다", async () => {
  mockApi({ ...neverFound("콜트"), ...neverFound(tags.tagBoth) });
  for (const [q, titles] of [["콜트", ["플레이어", "클럽", "브롤러", "이벤트"]], [tags.tagBoth, ["플레이어", "클럽"]]] as const) {
    const view = await renderScreen(<SearchScreen q={q} />);
    await pass(500);
    expect(panel()).toBeBusy();
    expect(headings()).toEqual(titles);
    expect(results()).toEqual([]);
    await view.unmount();
  }
  expect(said()).toEqual([]);
});

test("적는 동안 결과의 줄을 다시 그리지 않는다", async () => {
  mockApi(searchReplies("콜트", FOUND, 20));
  const labels = [jest.spyOn(rowText, "brawlerLabel"), jest.spyOn(rowText, "playerLabel")];
  await renderScreen(<SearchScreen q="콜트" />);
  await pass(100);
  const drawnTimes = () => labels.map(({ mock }) => mock.calls.length);
  const before = drawnTimes();
  expect(before).not.toContain(0);
  for (const text of ["콜", "", "콜트"]) await type(text);
  expect(drawnTimes()).toEqual(before);
});

test("글을 치면 결과 자리의 기다림과 연결 없음은 보이지 않는다", async () => {
  mockApi(neverFound("콜트"));
  await renderScreen(<SearchScreen q="콜트" />);
  expect(panel()).toBeBusy();
  await type("콜트장");
  expect(screen.getAllByTestId("search-panel")).toHaveLength(1);
  await type("");
  expect(screen.getAllByTestId("search-panel")).toHaveLength(1);
  expect(panel()).not.toBeBusy();

  await act(async () => onlineManager.setOnline(false));
  expect(screen.queryByText(OFFLINE)).toBeNull();
  await type("콜트장");
  expect(screen.getAllByText(OFFLINE)).toHaveLength(1);
  await type("콜트");
  expect(screen.getAllByText(OFFLINE)).toHaveLength(1);
});

test("태그 네 경우: 있는 쪽은 태그가 굵은 줄이고, 없는 쪽은 최근 검색에 더하지 않는 불러오기다", async () => {
  const [PLAYER_ROW, CLUB_ROW] = [/^(혼자하는참새|둘다있는여우), /, /^(클럽만있는곳|둘다있는곳), /];
  for (const [tag, wanted, drawnIcons] of [
    [tags.tagPlayerOnly, [PLAYER_ROW, /클럽 불러오기$/], [ICONS.shield, ICONS["chevron-right"]]],
    [tags.tagClubOnly, [/플레이어 불러오기$/, CLUB_ROW], [ICONS.user, ICONS["chevron-right"]]],
    [tags.tagBoth, [PLAYER_ROW, CLUB_ROW], []],
    [tags.tagNeither, [/플레이어 불러오기$/, /클럽 불러오기$/], [ICONS.user, ICONS["chevron-right"], ICONS.shield, ICONS["chevron-right"]]],
  ] as const) {
    clearRecents();
    mockNavigate.mockClear();
    mockApi(searchReplies(tag, byTag(tag), 20));
    const view = await renderScreen(<SearchScreen q={tag} />);
    await pass(100);
    const labels = results();
    expect(labels).toEqual(wanted.map((label) => expect.stringMatching(label)));
    // 칸의 지우기와 태그 찾는 법의 아이콘 뒤에 온다
    expect(icons(scroll()).slice(-drawnIcons.length || Infinity)).toEqual(drawnIcons);
    const bold = within(scroll())
      .queryAllByText(tag, { includeHiddenElements: true })
      .filter(({ props }) => StyleSheet.flatten(props.style).fontWeight === textStyles["data-mark"].fontWeight);
    expect(bold).toHaveLength(labels.filter((label) => !label.endsWith("불러오기")).length);

    for (const label of labels) await fireEvent.press(screen.getByRole("link", { name: label }));
    expect(mockNavigate.mock.calls).toEqual([[`/players/${toUrlPath(tag)}`], [`/clubs/${toUrlPath(tag)}`]]);
    expect(getRecents()).toHaveLength(bold.length);
    expect([isListOpen("player", tag), isListOpen("club", tag)]).toEqual([false, false]);
    await view.unmount();
  }
});

test("결과가 오면 한 번 말하고, 다시 받은 것과 스스로 읽히는 글은 말하지 않는다", async () => {
  mockApi({ ...searchReplies("콜트", FOUND, 20), ...searchReplies("없는글", {}, 20) });
  const view = await renderScreen(<SearchScreen q="콜트" />);
  await pass(100);
  expect(said()).toEqual(["검색 결과 4개"]);
  await act(async () => pull().onRefresh());
  await pass(100);
  expect(said()).toHaveLength(1);
  await view.unmount();

  await renderScreen(<SearchScreen q="없는글" />);
  await pass(100);
  expect(screen.getByText(/^‘없는글’/)).toBeOnTheScreen();
  expect(said()).toHaveLength(1);
});

test("다른 글을 치는 동안 온 결과는 말하지 않고, 그 글로 돌아오면 말한다", async () => {
  let open!: () => void;
  const [playersPath] = Object.keys(searchReplies("콜트", {}, 20));
  mockApi({
    ...searchReplies("콜트", FOUND, 20),
    ...searchReplies("없음"),
    [playersPath!]: () => new Promise<Response>((resolve) => (open = () => resolve(Response.json({ content: [COLT.player], hasNext: false })))),
  });
  await renderScreen(<SearchScreen q="콜트" />);
  await type("없음");
  await pass(300);
  expect(said()).toEqual(["검색 결과 0개"]);
  await act(async () => open());
  await pass(100);
  expect(said()).toEqual(["검색 결과 0개"]);
  await type("콜트");
  expect(said()).toEqual(["검색 결과 0개", "검색 결과 4개"]);
});

const failing = () => new Response(null, { status: 503 });
/** 열어 줄 때까지 기다리게 하는 답. */
function held(body: object) {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { reply: () => opened.then(() => Response.json(body)), open: () => act(async () => open()) };
}
const MORE = "더 보기";
/** 읽기 초점이 간 것의 이름. */
const focused = () =>
  jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mock.calls.map(([target, event]) => {
    const { props } = target as unknown as { props: { accessibilityLabel: string } };
    return `${event} ${props.accessibilityLabel.split(",")[0]}`;
  });
const namesIn = () => results().map((label: string) => label.split(",")[0]);
const names = (kind: string, count: number) => Array.from({ length: count }, (_, i) => `${kind}${i + 1}`);
/** 스무 줄을 넘는 묶음을 열고 모두 그려질 때까지 기다린다. replies 를 고치면 다음 답이 바뀐다. */
async function openMany(found: Parameters<typeof searchReplies>[1]) {
  const replies: Parameters<typeof mockApi>[0] = searchReplies("콜트", found, 20);
  const api = mockApi(replies);
  await renderScreen(<SearchScreen q="콜트" />);
  await pass(100);
  await layOutList();
  await pass(1_000);
  const second = Object.keys(replies).find((path) => path.includes("offset=20"))!;
  return { api, replies, second };
}

test.each([
  ["플레이어", { players: manyColts.players(23) }, "콜트"],
  ["클럽", { clubs: manyColts.clubs(23) }, "콜트 모임"],
] as const)("더 보기 뒤 읽기 초점이 21번째 줄로 간다: %s", async (_title, found, kind) => {
  const { api, replies, second } = await openMany(found);
  expect(namesIn()).toEqual(names(kind, 20));
  expect(faceOf(button(MORE)!)).toMatchObject(BOTTOM);
  // 끝까지 내려도 저절로 묻지 않는다
  await fireEvent(scroll(), "endReached", { distanceFromEnd: 0 });
  const before = requestsOf(api);
  const page = held(replies[second]!);
  replies[second] = page.reply;
  await fireEvent.press(button(MORE)!);
  await pass(500);
  expect(button(MORE)).toBeBusy();
  expect(focused()).toEqual([]);
  await page.open();
  await pass(1_000);
  expect(requestsOf(api)).toEqual([...before, `GET ${second}`]);
  expect(namesIn()).toEqual(names(kind, 23));
  expect(button(MORE)).toBeNull();
  expect(faceOf(within(scroll()).getAllByRole("link").at(-1)!)).toMatchObject(BOTTOM);
  expect(focused()).toEqual([`focus ${kind}21`]);
  // 결과의 수는 처음 온 때만 말한다
  expect(said()).toEqual(["검색 결과 20개"]);
});

test("`#` 없이 태그로 찾아도 첫 쪽을 다시 묻지 않고 이어 받는다", async () => {
  const players = manyColts.players(21);
  const api = mockApi({ ...searchReplies("2pq9l8yv", {}, 20), ...searchReplies("#2PQ9L8YV", { players }, 20) });
  await renderScreen(<SearchScreen q="2pq9l8yv" />);
  await pass(100);
  await layOutList();
  await pass(1_000);
  await fireEvent.press(button(MORE)!);
  await pass(1_000);
  const asked = requestsOf(api).filter((line) => line.includes("/player/search"));
  expect(asked.map((line) => /q=(.+)&offset=(\d+)/.exec(line)!.slice(1))).toEqual([["2pq9l8yv", "0"], ["%232PQ9L8YV", "0"], ["%232PQ9L8YV", "20"]]);
  expect(namesIn()).toEqual([...names("콜트", 21), "#2PQ9L8YV 클럽 불러오기"]);
});

test("이름이 꼭 맞는 플레이어가 다음 쪽에서 와 맨 앞에 서도, 읽기 초점은 보던 끝의 다음 줄로 간다", async () => {
  const players = manyColts.players(23).with(20, { ...COLT.player, name: "콜트" });
  await openMany({ players });
  await fireEvent.press(button(MORE)!);
  await pass(1_000);
  expect(namesIn()).toEqual(["콜트", ...names("콜트", 20), "콜트22", "콜트23"]);
  expect(focused()).toEqual(["focus 콜트22"]);
});

test("더 보기를 받는 동안 다른 글을 치면 읽기 초점을 옮기지 않는다", async () => {
  const { replies, second } = await openMany({ players: manyColts.players(23) });
  const page = held(replies[second]!);
  replies[second] = page.reply;
  await fireEvent.press(button(MORE)!);
  await type("콜트 장");
  await page.open();
  await pass(1_000);
  await type("콜트");
  await pass(1_000);
  expect(namesIn()).toEqual(names("콜트", 23));
  expect(focused()).toEqual([]);
});

test("더 보기가 실패하면 다시 시도로 간다", async () => {
  const { replies, second } = await openMany({ players: manyColts.players(23) });
  const page = replies[second]!;
  replies[second] = failing;
  await fireEvent.press(button(MORE)!);
  await pass(1_500);
  expect(namesIn()).toEqual(names("콜트", 20));
  expect(screen.getByText("플레이어를 불러오지 못했어요").parent).toHaveProp("aria-live", "polite");
  expect(faceOf(button("다시 시도")!)).toMatchObject(BOTTOM);
  expect(button(MORE)).toBeNull();
  expect(focused()).toEqual(["focus 다시 시도"]);

  // 다시 받는 동안 문구가 사라지면 버튼이 위로 튄다
  const again = held(page);
  replies[second] = again.reply;
  await fireEvent.press(button("다시 시도")!);
  await pass(500);
  expect(button("다시 시도")).toBeBusy();
  expect(screen.getByText("플레이어를 불러오지 못했어요")).toBeOnTheScreen();
  await again.open();
  await pass(1_000);
  expect(namesIn()).toEqual(names("콜트", 23));
  expect(screen.queryByText("플레이어를 불러오지 못했어요")).toBeNull();
  expect(focused()).toEqual(["focus 다시 시도", "focus 콜트21"]);
});

test("당겨서 다시 받은 것은 초점을 옮기지 않는다", async () => {
  const { api, replies } = await openMany({ players: manyColts.players(23) });
  await fireEvent.press(button(MORE)!);
  await pass(1_000);
  jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
  const before = requestsOf(api).length;
  // 새 사람이 맨 앞에 들고 하나씩 밀렸다
  Object.assign(replies, searchReplies("콜트", { players: [{ ...COLT.player, name: "콜트새로" }, ...manyColts.players(23)] }, 20));
  await act(async () => pull().onRefresh());
  await pass(1_000);
  expect(namesIn()).toEqual(["콜트새로", ...names("콜트", 23)]);
  expect(pull().refreshing).toBe(false);
  // 두 쪽을 한 번씩만 다시 묻는다
  const asked = requestsOf(api).slice(before).filter((line) => line.includes("/player/search"));
  expect(asked.map((line) => /offset=(\d+)/.exec(line)![1])).toEqual(["0", "20"]);
  expect(focused()).toEqual([]);
});

test("당겨서 다시 받는 동안 더 보기가 잠긴다", async () => {
  const { replies } = await openMany({ players: manyColts.players(23) });
  const [first] = Object.keys(replies);
  const again = held(replies[first!]!);
  replies[first!] = again.reply;
  await act(async () => pull().onRefresh());
  await pass(100);
  expect(button(MORE)).toBeBusy();
  await again.open();
  await pass(100);
  expect(button(MORE)).not.toBeBusy();
});

test("연결 없이 더 보기를 누르면 받은 줄 아래에 알리고, 다시 시도로 이어진다", async () => {
  const { api } = await openMany({ clubs: manyColts.clubs(23) });
  await act(async () => onlineManager.setOnline(false));
  expect(screen.queryByText(OFFLINE)).toBeNull();
  const before = requestsOf(api).length;
  await fireEvent.press(button(MORE)!);
  await pass(1_000);
  expect(namesIn()).toEqual(names("콜트 모임", 20));
  expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
  expect(requestsOf(api)).toHaveLength(before);
  await fireEvent.press(button("다시 시도")!);
  await pass(1_000);
  expect(screen.queryByText(OFFLINE)).toBeNull();
  expect(namesIn()).toEqual(names("콜트 모임", 23));
  expect(focused()).toEqual(["focus 콜트 모임21"]);
});

test("더 보기를 누르고 받는 동안 다른 줄을 다시 그리지 않고, 새 줄만 그린다", async () => {
  const { replies, second } = await openMany({ players: manyColts.players(23), clubs: manyColts.clubs(3), brawlers: [COLT.brawler] });
  const [brawlerLabel, playerLabel, clubLabel] = [jest.spyOn(rowText, "brawlerLabel"), jest.spyOn(rowText, "playerLabel"), jest.spyOn(rowText, "clubLabel")];
  const redrawn = () => [brawlerLabel, playerLabel, clubLabel].map(({ mock }) => mock.calls.length);
  const page = held(replies[second]!);
  replies[second] = page.reply;
  await fireEvent.press(button(MORE)!);
  await pass(500);
  for (const text of ["콜", "", "콜트"]) await type(text);
  expect(redrawn()).toEqual([0, 0, 0]);
  await page.open();
  await pass(1_000);
  expect(new Set(playerLabel.mock.calls.map(([{ name }]) => name))).toEqual(new Set(["콜트21", "콜트22", "콜트23"]));
  // 뒤로 밀린 클럽의 줄은 목록이 다시 만들기도 한다
  expect(brawlerLabel).not.toHaveBeenCalled();
});
