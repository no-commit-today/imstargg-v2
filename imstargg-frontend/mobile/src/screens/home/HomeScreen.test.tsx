import rotation from "@fixtures/events/rotation.json";
import patches from "@fixtures/statistics/patches.json";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, isHiddenFromAccessibility, screen, within } from "@testing-library/react-native";
import { getNetworkStateAsync, NetworkStateType, type NetworkState } from "expo-network";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { homeReplies } from "../../../tests/setup/replies";
import { HomeScreen } from "./HomeScreen";

const mockNavigate = jest.fn();
jest.mock("expo-router", () => {
  const router = { navigate: (href: string) => mockNavigate(href), canDismiss: () => false };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

const MINUTE = 60_000;
const ROTATION = "/v1/events/rotation";
const BRAWLERS = "/v1/brawlers";
const PATCHES = "/v1/statistics/patches";
const STATS = `/v1/statistics/brawler/result?tierRange=TROPHY_1000_PLUS&patchDate=${patches.content[0]!.patchDate}`;
const ALL = [ROTATION, BRAWLERS, PATCHES, STATS].map((path) => `GET ${path}`);

const EVENTS = "지금 진행 중";
const TOPS = "이번 패치 티어 상위";
const OFFLINE = "인터넷에 연결되지 않았어요";
const MAPS = rotation.content.map(({ event }) => event.mapName.ko);
const TOP_NAMES = ["선더 프로그", "빈스", "루"];

const missing = () => new Response(null, { status: 404 });
const hanging = () => new Promise<Response>(() => undefined);
/** 픽스처의 앞에서부터 이만큼(분) 뒤에 끝나는 이벤트들. */
const rotationOf = (...minutes: number[]) => ({
  content: minutes.map((left, i) => ({ ...rotation.content[i]!, endTime: new Date(Date.now() + left * MINUTE).toISOString() })),
});

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());
const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

let api: ReturnType<typeof mockApi>;
async function open(replies: Parameters<typeof mockApi>[0] = {}) {
  api = mockApi({ ...homeReplies(), ...replies });
  await renderScreen(<HomeScreen />);
  await pass(100);
}
const setOnline = (online: boolean) => act(async () => onlineManager.setOnline(online));
async function pull() {
  await act(async () => screen.getByTestId("scroll").props.refreshControl.props.onRefresh());
  await pass(100);
}

const heading = (name: string) => screen.queryByRole("heading", { name });
/** 읽는 차례의 제목 · 링크 · 버튼. 카드는 첫 이름만 적는다. */
const read = (roles = ["heading", "link", "button"]): string[] =>
  screen.container
    .queryAll((one) => roles.includes(one.props.role) && !isHiddenFromAccessibility(one))
    .map((one) => {
      const name: string = one.props.accessibilityLabel ?? (one.type === "Text" ? one : within(one).getByText(/./)).props.children;
      return name.split(", ")[0]!;
    });
const cards = () => read(["link"]).filter((name) => [...MAPS, ...TOP_NAMES].includes(name));
const failures = () => screen.queryAllByText(/문제가 발생했어요|불러오지 못했어요|연결되지 않았어요/);

test("머리 · 진행 중 · 티어 상위 · 하단의 차례로 읽힌다", async () => {
  await open();
  expect(read()).toEqual([
    ...["브롤러", "이벤트", "랭킹"],
    ...["브롤스타즈 전적 · 브롤러 통계", "통합 검색", "검색", "태그 찾는 법"],
    ...[EVENTS, "이벤트 전체", ...MAPS],
    ...[TOPS, "브롤러 전체", ...TOP_NAMES],
    ...["소개", "이용약관", "개인정보처리방침", "의견 보내기", "Supercell's Fan Content Policy"],
  ]);
});

test("곧 끝나는 순서이고 이미 끝난 것은 맨 뒤다", async () => {
  await open({ [ROTATION]: rotationOf(240, -1, 48), [BRAWLERS]: missing });
  expect(cards()).toEqual(["암석 광산", "인기 급증", "플라잉 판타지"]);
});

test("보고 있는 동안 끝나도 다시 받기 전에는 자리를 바꾸지 않는다", async () => {
  let answer!: (response: Response) => void;
  const replies = [() => Response.json(rotationOf(1, 48, 240)), () => new Promise<Response>((resolve) => (answer = resolve))];
  await open({ [ROTATION]: () => replies.shift()!(), [BRAWLERS]: missing });
  await pass(1.5 * MINUTE);
  expect(requestsOf(api).filter((line) => line === `GET ${ROTATION}`)).toHaveLength(2);
  // 그사이 화면이 다시 그려져도 받은 시각의 차례다
  await setOnline(false);
  await setOnline(true);
  expect(screen.getByRole("link", { name: "인기 급증, 브롤볼" })).toBeOnTheScreen();
  expect(cards()).toEqual(["인기 급증", "플라잉 판타지", "암석 광산"]);

  await act(async () => answer(Response.json(rotationOf(-1, 48, 240))));
  await pass(100);
  expect(cards()).toEqual(["플라잉 판타지", "암석 광산", "인기 급증"]);
});

test("받는 동안 제목과 전체 버튼은 진짜이고 카드는 읽히지 않는다", async () => {
  await open({ [ROTATION]: hanging, [STATS]: hanging });
  for (const [name, more, href] of [[EVENTS, "이벤트 전체", "/events"], [TOPS, "브롤러 전체", "/brawlers"]] as const) {
    expect(heading(name)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("link", { name: more }));
    expect(mockNavigate).toHaveBeenLastCalledWith(href);
  }
  expect(read(["link"])).toEqual(["브롤러", "이벤트", "랭킹", "통합 검색", "검색", "이벤트 전체", "브롤러 전체", "소개", "이용약관", "개인정보처리방침", "Supercell's Fan Content Policy"]);
});

test.each([
  ["로테이션", ROTATION, EVENTS, TOP_NAMES],
  ["브롤러 목록", BRAWLERS, TOPS, MAPS],
  ["통계", STATS, TOPS, MAPS],
  ["통계의 패치", PATCHES, TOPS, MAPS],
])("로테이션 · 브롤러 목록 · 통계 가운데 하나를 받지 못하면 그 묶음만 조용히 없다: %s", async (_name, path, gone, left) => {
  await open({ [path]: missing });
  expect(heading(gone)).toBeNull();
  expect(cards()).toEqual(left);
  expect(failures()).toEqual([]);
});

test("로테이션이 비면 그 묶음이 없다", async () => {
  await open({ [ROTATION]: { content: [] } });
  expect(heading(EVENTS)).toBeNull();
  expect(cards()).toEqual(TOP_NAMES);
});

test("패치가 없으면 통계를 부르지 않고 티어 상위가 없다", async () => {
  await open({ [PATCHES]: { content: [] } });
  expect(requestsOf(api)).toEqual(ALL.slice(0, 3));
  expect(heading(TOPS)).toBeNull();
  expect(cards()).toEqual(MAPS);
});

test("연결이 없으면 카드 하나로 알리고 검색 칸은 눌린다", async () => {
  onlineManager.setOnline(false);
  await open();
  expect(requestsOf(api)).toEqual([]);
  expect(screen.getAllByText(OFFLINE)).toHaveLength(1);
  expect(read()).toEqual([
    ...["브롤러", "이벤트", "랭킹"],
    ...["브롤스타즈 전적 · 브롤러 통계", "통합 검색", "검색", "태그 찾는 법"],
    "다시 시도",
    ...["소개", "이용약관", "개인정보처리방침", "의견 보내기", "Supercell's Fan Content Policy"],
  ]);
  await fireEvent.press(screen.getByRole("link", { name: "통합 검색" }));
  expect(mockNavigate.mock.calls).toEqual([["/search"]]);
});

test("다시 시도는 연결을 묻고 그동안 진행 중이며, 연결되면 이어서 받는다", async () => {
  onlineManager.setOnline(false);
  await open();
  let answer!: (state: NetworkState) => void;
  jest.mocked(getNetworkStateAsync).mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await fireEvent.press(screen.getByRole("button", { name: "다시 시도" }));
  expect(screen.getByRole("button", { name: "다시 시도" })).toBeBusy();
  expect(requestsOf(api)).toEqual([]);

  await act(async () => answer({ type: NetworkStateType.WIFI, isConnected: true }));
  await pass(100);
  expect(screen.queryByText(OFFLINE)).toBeNull();
  expect(cards()).toEqual([...MAPS, ...TOP_NAMES]);
});

test.each([
  ["진행 중", STATS, TOPS, MAPS],
  ["티어 상위", ROTATION, EVENTS, TOP_NAMES],
])("한 묶음을 받고 끊기면 그 묶음만 남고 카드는 없다: %s", async (_name, path, gone, left) => {
  await open({ [path]: hanging });
  expect(heading(gone)).toBeOnTheScreen();
  await setOnline(false);
  expect(heading(gone)).toBeNull();
  expect(cards()).toEqual(left);
  expect(screen.queryByText(OFFLINE)).toBeNull();
});

test("당기면 넷을 모두 다시 받고 실패했던 묶음도 돌아온다", async () => {
  const replies = [missing, () => Response.json(rotationOf(48, 240))];
  await open({ [ROTATION]: () => replies.shift()!() });
  expect(cards()).toEqual(TOP_NAMES);
  await pull();
  expect(requestsOf(api).slice(ALL.length)).toEqual(ALL);
  expect(cards()).toEqual([...MAPS.slice(0, 2), ...TOP_NAMES]);
});

test("받은 뒤 503 이 와도 카드가 남는다", async () => {
  await open();
  api.mockImplementation(async () => new Response(null, { status: 503 }));
  await pull();
  // 다시 받기까지 1초를 쉰다
  await pass(1_000);
  expect(requestsOf(api)).toHaveLength(ALL.length * 3);
  expect(cards()).toEqual([...MAPS, ...TOP_NAMES]);
  expect(failures()).toEqual([]);
});

test("새 패치가 등록되면 그 통계가 올 때까지 앞 패치의 카드가 남는다", async () => {
  const replies = [patches, { content: [{ ...patches.content[0]!, patchDate: "2027-01-05" }, ...patches.content] }];
  let answer!: (response: Response) => void;
  await open({
    [PATCHES]: () => Response.json(replies.shift()),
    [STATS.replace(patches.content[0]!.patchDate, "2027-01-05")]: () => new Promise<Response>((resolve) => (answer = resolve)),
  });
  await pull();
  expect(requestsOf(api).at(-1)).toContain("patchDate=2027-01-05");
  expect(cards()).toEqual([...MAPS, ...TOP_NAMES]);

  await act(async () => answer(Response.json({ content: [] })));
  await pass(100);
  expect(heading(TOPS)).toBeNull();
});

test("하단에서 의견 보내기를 연다", async () => {
  await open();
  await fireEvent.press(screen.getByRole("button", { name: "의견 보내기" }));
  expect(within(screen.getByTestId("dialog")).getByRole("heading", { name: "의견 보내기" })).toBeOnTheScreen();
});
