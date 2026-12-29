import tags from "@fixtures/tags.json";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { Keyboard } from "react-native";
import type { RecentInput } from "@/features/search/recentOf";
import { toUrlPath } from "@/lib/tag";
import { addRecent, clearRecents, getRecents } from "~/platform/recents";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { playerReplies } from "../../../tests/setup/replies";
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
const rows = () => within(panel()!).queryAllByRole("link").map((row) => row.props.accessibilityLabel);
const button = (name: string) => screen.queryByRole("button", { name });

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
  mockApi(HANGING);
  await renderScreen(<SearchScreen q="" />);
  await type(" ");
  await fireEvent.press(within(panel()!).getByRole("link"));
  expect(mockNavigate).toHaveBeenCalledTimes(1);
  expect(written()).toBe(" ");
  await type("콜트");
  await submit("콜트");
  expect(mockPush).toHaveBeenCalledTimes(1);
  expect(written()).toBe("콜트");
  expect(panel()).toBeNull();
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
