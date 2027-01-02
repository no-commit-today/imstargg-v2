import players from "@fixtures/players.json";
import tags from "@fixtures/tags.json";
import { useQuery } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useLayoutEffect } from "react";
import { AccessibilityInfo, Platform } from "react-native";
import type { RecentInput } from "@/features/search/recentOf";
import { routes } from "@/lib/routes";
import { toUrlPath } from "@/lib/tag";
import SearchRoute from "~/app/search";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { addRecent, clearRecents } from "~/platform/recents";
import { useFreshOnOpen } from "~/platform/useFreshOnOpen";
import { clubProfile } from "~/queries/club";
import { eventDetail } from "~/queries/event";
import { playerProfile } from "~/queries/player";
import { mockApi, requestsOf } from "./setup/api";
import { layOutList } from "./setup/render";
import { clubReplies, COLT, manyColts, playerReplies, searchReplies } from "./setup/replies";
import { goBack, openAt, press, wait } from "./setup/router";

// ds/motion 은 읽힐 때 한 번만 듣기 시작한다. 시험 사이에 mock 의 기록이 비워져도 되게 여기서 받아 둔다
const [, listener] = jest.mocked(AccessibilityInfo.addEventListener).mock.calls.find(([event]) => event === "reduceMotionChanged")!;
const reduceMotion = (on: boolean) => act(async () => (listener as (on: boolean) => void)(on));

/** 검색을 뺀 화면을 대신한다. 뿌리 레이아웃과 검색의 경로 파일은 진짜다. */
const Page = () => <ScreenScroll menu={null} />;
/** 검색 화면이 보이게 된 그림마다, 그리기 전에 할 일이 끝난 뒤에 부른다. */
let onShow: (() => void) | null = null;
const Search = () => {
  useLayoutEffect(() => void Promise.resolve().then(() => onShow?.()), []);
  return <SearchRoute />;
};
/** 상세에 그려진 이름마다. 답을 기다리면 "기다림", 저장된 적 없으면 "없음" 이다. */
const detailNames: string[] = [];
/** 상세를 대신한다. 열 때마다 새로 받고, 받아 둔 값은 먼저 그린다. */
function useDetail(query: { data?: { name: string } | null }) {
  useLayoutEffect(() => void detailNames.push(query.data === undefined ? "기다림" : (query.data?.name ?? "없음")), [query.data]);
  return <Page />;
}
const PlayerDetail = () => useDetail(useQuery({ ...playerProfile(useLocalSearchParams<{ tag: string }>().tag), staleTime: useFreshOnOpen() }));
const ClubDetail = () => useDetail(useQuery({ ...clubProfile(useLocalSearchParams<{ tag: string }>().tag), staleTime: useFreshOnOpen() }));
const EventDetail = () =>
  useDetail(useQuery({ ...eventDetail(useLocalSearchParams<{ id: string }>().id), select: (event) => event && { name: event.mapName } }));
const ROUTES = { index: Page, search: Search, "players/[tag]": PlayerDetail, "clubs/[tag]": ClubDetail, "events/[id]": EventDetail };

const realTick = setImmediate;
/** act 없이 돌아온다. act 는 그린 뒤에 할 일까지 한 번에 끝내 그사이의 그림이 드러나지 않는다. */
async function backFrameByFrame() {
  const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  env.IS_REACT_ACT_ENVIRONMENT = false;
  router.back();
  for (let i = 0; i < 10; i++) {
    await jest.advanceTimersByTimeAsync(1);
    await new Promise<void>((resolve) => void realTick(resolve));
  }
  env.IS_REACT_ACT_ENVIRONMENT = true;
}

const PLAYER = { type: "player", key: tags.playerOk, name: "방랑하는고래", imageUrl: null, sub: tags.playerOk } as const;
const CLUB = { type: "club", key: tags.clubOk, name: "푸른 하늘 모임", imageUrl: null, sub: tags.clubOk } as const;
/** '콜트' 의 결과. */
const RESULT = ["콜트, 대미지 딜러, 티어 B, 승률 46.2%", "콜트 금고, 하이스트", "콜트장인, #VP2GQ0LYC, 마스터 II, 브롤 연구소, 트로피 42,096", "콜트 연구회, #2PQ9L8YV, 멤버 27/30, 트로피 812,440"];
const RESULT_REQUESTS = Object.keys(searchReplies("콜트", {}, 20)).map((path) => `GET ${path}`);
const PLAYER_ROW = `방랑하는고래, ${tags.playerOk}`;
const CLUB_ROW = `푸른 하늘 모임, ${tags.clubOk}`;

const FOUND = { players: [COLT.player], clubs: [COLT.club], brawlers: [COLT.brawler], events: [COLT.event] };
/** 보낼 글마다의 결과. 고치면 다음 답이 바뀐다. */
const results = (): Parameters<typeof mockApi>[0] => ({
  ...searchReplies("콜트", FOUND, 20),
  ...Object.assign({}, ...["쉘리", "고래", "#2PQ9L8YV", "100%", "a&b=c", "콜트 장인"].map((text) => searchReplies(text, {}, 20))),
});

let replies: ReturnType<typeof results>;
let api: ReturnType<typeof mockApi>;
let view: Awaited<ReturnType<typeof openAt>>;
async function open(initialUrl: string, ...recents: RecentInput[]) {
  recents.toReversed().forEach(addRecent);
  replies = { ...results(), ...playerReplies(), ...clubReplies(), ...searchReplies("고래", { players: [players.content[0]!] }), ...searchReplies("콜트", FOUND) };
  api = mockApi(replies);
  view = await openAt(ROUTES, initialUrl);
  await wait(100);
}
const field = () => screen.getByRole("searchbox", { name: "통합 검색" });
/** 칸에 든 글. toHaveDisplayValue 는 앞뒤 공백을 빼고 견준다. */
const written = (): string => field().props.value;
const rowsIn = (panel: ReturnType<typeof screen.getByTestId> | null, options = {}): string[] =>
  panel ? within(panel).queryAllByRole("link", options).map((row) => row.props.accessibilityLabel) : [];
const rows = () => rowsIn(screen.queryByTestId("search-panel"));
/** 결과의 줄. 칸 아래에 편 목록의 줄은 뺀다. 시험용 화면에는 줄이 없다. */
const found = (options = {}) =>
  screen.getAllByTestId("scroll", options).flatMap((one) => rowsIn(one, options)).slice(rowsIn(screen.queryByTestId("search-panel", options), options).length);
const submit = (input: ReturnType<typeof field>, text: string) => fireEvent(input, "submitEditing", { nativeEvent: { text } });
/** 적고 자판의 검색을 누른다. */
async function send(text: string) {
  await fireEvent.changeText(field(), text);
  await submit(field(), text);
}
/** 지금 화면의 검색어. */
const query = () => view.getSearchParams().q;
const back = async () => expect(await goBack()).toBe(true);
const said = () => jest.mocked(AccessibilityInfo.announceForAccessibilityWithOptions).mock.calls.map(([message]) => message);

beforeEach(() => {
  jest.replaceProperty(Platform, "OS", "android");
  clearRecents();
  onShow = null;
  detailNames.length = 0;
});

test("보내면 쌓이고, 뒤로 가면 빈 칸과 최근 검색, 한 번 더 가면 앞 화면이다", async () => {
  await open("/", PLAYER);
  await press("link", "통합 검색");
  await send("콜트");
  await wait(100);
  expect([view.getPathname(), query()]).toEqual(["/search", "콜트"]);
  expect(written()).toBe("콜트");
  expect(found()).toEqual(RESULT);
  expect(screen.queryByTestId("search-panel")).toBeNull();

  await back();
  expect([view.getPathname(), query()]).toEqual(["/search", undefined]);
  expect(written()).toBe("");
  expect(rows()).toEqual([PLAYER_ROW]);
  await back();
  expect(view.getPathname()).toBe("/");
});

test("결과에서 다시 찾았다 뒤로 오면 적던 글이 아니라 그 화면의 검색어다", async () => {
  await open("/search?q=콜트");
  await send("쉘리");
  expect(written()).toBe("쉘리");
  await back();
  expect([query(), written()]).toEqual(["콜트", "콜트"]);
});

test("자판의 검색을 한 박자에 두 번 눌러도 결과는 한 장이고, 뒤로 온 뒤에는 다시 보낼 수 있다", async () => {
  await open("/");
  await press("link", "통합 검색");
  for (const text of ["콜트", "쉘리"]) {
    const input = field();
    await fireEvent.changeText(input, text);
    await act(async () => {
      await submit(input, text);
      await submit(input, text);
    });
    expect(query()).toBe(text);
    // 새 화면이 뜬 뒤에 앞 화면의 칸이 늦게 받은 것
    await submit(input, text);
    await back();
    expect([view.getPathname(), query()]).toEqual(["/search", undefined]);
  }
  await back();
  expect(view.getPathname()).toBe("/");
});

test("줄을 한 박자에 두 번 눌러도 한 장이고, 돌아오면 그 줄이 맨 위다", async () => {
  await open("/", CLUB, PLAYER);
  await press("link", "통합 검색");
  await wait(100);
  expect(rows()).toEqual([CLUB_ROW, PLAYER_ROW]);
  await fireEvent.changeText(field(), " ");
  const row = screen.getByRole("link", { name: PLAYER_ROW });
  await act(async () => {
    await fireEvent.press(row);
    await fireEvent.press(row);
  });
  expect(view.getPathname()).toBe(`/players/${tags.playerOk}`);
  await back();
  expect(view.getPathname()).toBe("/search");
  expect(rows()).toEqual([PLAYER_ROW, CLUB_ROW]);
  expect(written()).toBe("");
});

test("미리보기의 줄을 누르면 넘어가는 동안 그대로이고, 뒤로 오면 앞 글도 미리보기도 비치지 않는다", async () => {
  await open("/search", CLUB);
  await fireEvent.changeText(field(), "고래");
  await wait(300);
  const found = `방랑하는고래, ${tags.playerOk}, 브론즈 I, 푸른 하늘 모임, 트로피 57,493`;
  expect(rows()).toEqual([found]);
  await press("link", found);
  expect(view.getPathname()).toBe(`/players/${tags.playerOk}`);
  await wait(1_000);
  // 넘어가는 움직임 동안 아래에 보이는 화면이다
  const HIDDEN = { includeHiddenElements: true };
  expect(screen.getByRole("searchbox", HIDDEN).props.value).toBe("고래");
  expect(rowsIn(screen.getByTestId("search-panel", HIDDEN), HIDDEN)).toEqual([found]);

  const shown: unknown[] = [];
  onShow = () => shown.push({ text: written(), rows: rows() });
  await backFrameByFrame();
  expect(shown).toEqual([{ text: "", rows: [PLAYER_ROW, CLUB_ROW] }]);
});

test("돌아온 화면은 되돌리기 전의 글로 묻지도 말하지도 않는다", async () => {
  await open("/search", CLUB);
  await fireEvent.changeText(field(), "고래");
  await wait(300);
  const said = jest.mocked(AccessibilityInfo.announceForAccessibilityWithOptions);
  expect(said).toHaveBeenCalledTimes(1);
  await press("link", /^방랑하는고래/);
  // 받아 둔 것이 모두 낡을 때까지 기다려 다시 물으면 드러나게 한다
  await act(async () => void (await jest.advanceTimersByTimeAsync(61_000)));
  const before = requestsOf(api).length;
  await back();
  await wait(1_000);
  expect(requestsOf(api).slice(before).toSorted()).toEqual([`GET /v1/clubs/${toUrlPath(tags.clubOk)}`, `GET /v1/players/${toUrlPath(tags.playerOk)}`]);
  expect(said).toHaveBeenCalledTimes(1);
});

test("결과에서 칸을 지우고 최근 검색을 열었다 돌아오면 결과이고, 최근 검색을 다시 받지 않는다", async () => {
  await open("/search?q=콜트", PLAYER);
  await fireEvent.changeText(field(), "");
  await wait(100);
  await press("link", PLAYER_ROW);
  await act(async () => void (await jest.advanceTimersByTimeAsync(61_000)));
  const before = requestsOf(api).length;
  await back();
  await wait(1_000);
  expect(written()).toBe("콜트");
  expect(screen.queryByTestId("search-panel")).toBeNull();
  // 다시 받는 것은 결과뿐이다
  expect(requestsOf(api).slice(before).toSorted()).toEqual(RESULT_REQUESTS.toSorted());
});

test("60초가 지나 최근 검색으로 돌아오면 다시 받는다", async () => {
  await open("/search", PLAYER);
  const asked = () => requestsOf(api).filter((line) => line === `GET /v1/players/${toUrlPath(tags.playerOk)}`).length;
  expect(asked()).toBe(1);
  await send("콜트");
  await act(async () => void (await jest.advanceTimersByTimeAsync(61_000)));
  expect(asked()).toBe(1);
  await back();
  await wait(100);
  expect(asked()).toBe(2);
});

test("결과의 줄을 누르면 넘어가는 동안 그대로이고, 뒤로 오면 기다림 없이 그 결과다", async () => {
  await open("/search?q=콜트");
  await fireEvent.changeText(field(), "콜트 장인");
  await fireEvent.changeText(field(), "콜트");
  expect(found()).toEqual(RESULT);
  await press("link", RESULT[2]!);
  expect(view.getPathname()).toBe("/players/#VP2GQ0LYC");
  await wait(1_000);
  const HIDDEN = { includeHiddenElements: true };
  expect(found(HIDDEN)).toEqual(RESULT);
  expect(screen.queryByTestId("search-panel", HIDDEN)).toBeNull();

  const shown: unknown[] = [];
  onShow = () => shown.push({ text: written(), rows: found(), waiting: screen.queryByTestId("search-panel") !== null });
  const before = requestsOf(api).length;
  await backFrameByFrame();
  expect(shown).toEqual([{ text: "콜트", rows: RESULT, waiting: false }]);
  await wait(1_000);
  expect(found()).toEqual(RESULT);
  // 받은 지 60초가 안 됐다
  expect(requestsOf(api)).toHaveLength(before);
});

test.each([["미리보기", "/search"], ["결과", "/search?q=콜트"]])("%s에서 연 플레이어는 첫 그림에 이름이 있고 열면서 다시 받는다", async (from, url) => {
  await open("/");
  const [playerPath, clubPath] = ["/v1/players/%23VP2GQ0LYC", "/v1/clubs/%232PQ9L8YV"];
  // 앞서 열었을 때는 저장된 적 없는 플레이어였다
  replies[playerPath] = () => new Response(null, { status: 404 });
  await act(async () => router.navigate(routes.player(COLT.player.tag)));
  await wait(100);
  expect(detailNames.splice(0)).toEqual(["기다림", "없음"]);
  await back();

  replies[playerPath] = { ...COLT.player, name: "그새 바꾼 이름" };
  replies[clubPath] = { ...COLT.club, name: "그새 바꾼 모임" };
  await act(async () => router.navigate(url));
  for (const [label, path, names] of [
    [RESULT[2]!, playerPath, ["콜트장인", "그새 바꾼 이름"]],
    [RESULT[3]!, clubPath, ["콜트 연구회", "그새 바꾼 모임"]],
  ] as const) {
    if (from === "미리보기") await fireEvent.changeText(field(), "콜트");
    await wait(300);
    const before = requestsOf(api).length;
    await press("link", label);
    await wait(100);
    expect(detailNames.splice(0)).toEqual(names);
    expect(requestsOf(api)[before]).toBe(`GET ${path}`);
    await back();
  }
});

test.each([["미리보기", "/search"], ["결과", "/search?q=콜트"]])("검색에서 누른 이벤트는 첫 그림부터 이름이 있다: %s", async (from, url) => {
  await open(url);
  if (from === "미리보기") await fireEvent.changeText(field(), "콜트");
  await wait(300);
  const before = requestsOf(api).length;
  await press("link", RESULT[1]!);
  await wait(100);
  expect(view.getPathname()).toBe(`/events/${COLT.event.id}`);
  expect(detailNames).toEqual(["콜트 금고"]);
  // 검색의 이벤트는 상세의 응답과 같다. 한 시간 안에는 다시 묻지 않는다
  expect(requestsOf(api).slice(before)).toEqual([]);
});

test.each([["2pq9l8yv", "미리보기"], ["2pq9l8yv", "결과"], ["#2pq9l8yv", "미리보기"], ["#2pq9l8yv", "결과"]])("%s 로 찾은 클럽도 %s에서 첫 그림에 이름이 있다", async (tag, from) => {
  await open("/search");
  Object.assign(replies, ...([5, 20] as const).flatMap((limit) => [searchReplies("2pq9l8yv", {}, limit), searchReplies("#2PQ9L8YV", { clubs: [COLT.club] }, limit)]));
  if (from === "미리보기") await fireEvent.changeText(field(), tag);
  else await send(tag);
  await wait(500);
  await press("link", RESULT[3]!);
  expect(detailNames.splice(0)).toEqual(["콜트 연구회"]);
});

test("상세에서 새로 받은 값은 더 보기 뒤에 다시 열어도 앞 값으로 돌아가지 않는다", async () => {
  await open("/");
  const [first, ...rest] = manyColts.players(23);
  Object.assign(replies, searchReplies("콜트", { players: [first!, ...rest] }, 20), { [`/v1/players/${toUrlPath(first!.tag)}`]: { ...first, name: "그새 바꾼 이름" } });
  await act(async () => router.navigate(routes.search("콜트")));
  await wait(100);
  await layOutList();
  await wait(1_000);
  await press("link", /^콜트1, /);
  await wait(100);
  expect(detailNames.splice(0)).toEqual(["콜트1", "그새 바꾼 이름"]);
  await back();
  await wait(1_000);
  await press("button", "더 보기");
  await wait(1_000);
  await press("link", /^콜트1, /);
  await wait(100);
  expect(detailNames.splice(0)).toEqual(["그새 바꾼 이름"]);
});

test("더 본 뒤 상세에 갔다 와도 더 본 줄이 그대로다", async () => {
  await open("/");
  Object.assign(replies, searchReplies("콜트", { ...FOUND, players: manyColts.players(23) }, 20));
  await act(async () => router.navigate(routes.search("콜트")));
  await wait(100);
  await layOutList();
  await wait(1_000);
  await press("button", "더 보기");
  await wait(1_000);
  const all = found();
  expect(all).toHaveLength(26);
  const shown: unknown[] = [];
  onShow = () => shown.push(found());
  for (const [away, asked] of [[1_000, []], [61_000, ["0", "20"]]] as const) {
    await press("link", /^콜트23, /);
    await act(async () => void (await jest.advanceTimersByTimeAsync(away)));
    // 넘어가는 동안 아래에 보이는 화면이다
    expect(found({ includeHiddenElements: true })).toEqual(all);
    const before = requestsOf(api).length;
    shown.length = 0;
    await backFrameByFrame();
    expect(shown).toEqual([all]);
    await wait(1_000);
    expect(found()).toEqual(all);
    // 60초가 지났으면 본 쪽까지 다시 받는다
    const offsets = requestsOf(api).slice(before).flatMap((line) => /player\/search.*offset=(\d+)/.exec(line)?.[1] ?? []);
    expect([away, offsets]).toEqual([away, asked]);
  }
});

test("받는 중에 다른 글을 찾고 돌아와도 실패로 바뀌지 않는다", async () => {
  await open("/");
  const [playersPath, clubsPath] = Object.keys(searchReplies("콜트", {}, 20));
  const opens: (() => void)[] = [];
  for (const path of [playersPath!, clubsPath!]) {
    const body = replies[path]!;
    replies[path] = () => new Promise<Response>((resolve) => void opens.push(() => resolve(Response.json(body))));
  }
  await act(async () => router.navigate(routes.search("콜트")));
  await wait(100);
  expect(screen.getByTestId("search-panel")).toBeBusy();
  await send("쉘리");
  await wait(1_000);

  const failures = () => screen.queryAllByText(/불러오지 못했어요$/).length;
  const shown: unknown[] = [];
  onShow = () => shown.push({ failures: failures(), waiting: screen.queryByTestId("search-panel") !== null });
  await backFrameByFrame();
  expect(shown).toEqual([{ failures: 0, waiting: true }]);
  await wait(1_000);
  expect(failures()).toBe(0);
  await act(async () => opens.forEach((answer) => answer()));
  await wait(100);
  expect(found()).toEqual(RESULT);
});

test("60초가 지나 결과로 돌아오면 앞 결과를 둔 채 다시 받아 바꾼다", async () => {
  await open("/search?q=콜트");
  await press("link", RESULT[3]!);
  await act(async () => void (await jest.advanceTimersByTimeAsync(61_000)));
  const [playersPath] = Object.keys(searchReplies("콜트", {}, 20));
  let answer!: () => void;
  replies[playersPath!] = () => new Promise<Response>((resolve) => (answer = () => resolve(Response.json({ content: [{ ...COLT.player, trophies: 42_100 }], hasNext: false }))));
  const before = requestsOf(api).length;
  const shown: unknown[] = [];
  onShow = () => shown.push({ rows: found(), waiting: screen.queryByTestId("search-panel") !== null });
  await backFrameByFrame();
  expect(shown).toEqual([{ rows: RESULT, waiting: false }]);
  await wait(500);
  expect(found()).toEqual(RESULT);
  await act(async () => answer());
  await wait(100);
  expect(found()).toEqual(RESULT.map((label) => label.replace("42,096", "42,100")));
  expect(requestsOf(api).slice(before).toSorted()).toEqual(RESULT_REQUESTS.toSorted());
});

test("미리보기에서 말한 글을 보내면 결과에서 또 말하지 않고, 말하기 전에 보내면 결과에서 한 번 말한다", async () => {
  await open("/search");
  await fireEvent.changeText(field(), "콜트");
  await wait(300);
  expect(said()).toEqual(["검색 결과 4개"]);
  await submit(field(), "콜트");
  await wait(1_000);
  expect(found()).toEqual(RESULT);
  expect(said()).toHaveLength(1);

  await back();
  await send("콜트");
  await wait(1_000);
  expect(said()).toHaveLength(2);
  // 상세에 다녀와도 다시 말하지 않는다
  await press("link", RESULT[0]!);
  await back();
  await wait(1_000);
  expect(said()).toHaveLength(2);
});

test("미리보기에서 줄을 골라 다녀온 뒤 같은 글을 바로 보내면 결과에서 말한다", async () => {
  await open("/search");
  await fireEvent.changeText(field(), "콜트");
  await wait(300);
  await press("link", RESULT[2]!);
  await back();
  await send("콜트");
  await wait(1_000);
  expect(found()).toEqual(RESULT);
  expect(said()).toEqual(["검색 결과 4개", "검색 결과 4개"]);
});

test("같은 화면에서 `q` 만 바뀌면 앞 결과가 남지 않는다", async () => {
  await open("/search?q=콜트");
  expect(found()).toEqual(RESULT);
  let answer!: () => void;
  const [playersPath] = Object.keys(searchReplies("쉘리", {}, 20));
  replies[playersPath!] = () => new Promise<Response>((resolve) => (answer = () => resolve(Response.json({ content: [{ ...COLT.player, name: "쉘리장인" }], hasNext: false }))));
  await act(async () => router.navigate(routes.search("쉘리")));
  expect(found()).toEqual([]);
  expect(screen.getByTestId("search-panel")).toBeBusy();
  await act(async () => answer());
  await wait(100);
  expect(found()).toEqual([RESULT[2]!.replace("콜트장인", "쉘리장인")]);
});

test.each(["#2PQ9L8YV", "100%", "a&b=c", "콜트 장인"])("%s 가 주소를 지나도 그대로다", async (text) => {
  await open("/search");
  await send(text);
  expect(view.getPathname()).toBe("/search");
  expect(written()).toBe(text);
});

test("주소의 검색어는 여럿이면 첫 값이고 앞뒤 공백을 뺀다", async () => {
  await open("/search?q=%20콜트%20&q=쉘리");
  expect(written()).toBe("콜트");
});

test("같은 화면에서 `q` 만 바뀌면 칸도 새 글이다", async () => {
  await open("/search?q=콜트");
  await fireEvent.changeText(field(), "콜트장");
  await act(async () => router.navigate(routes.search("쉘리")));
  expect(written()).toBe("쉘리");
  await back();
  expect(view.getPathname()).toBe("/");
});

test("검색어가 있는 화면만 미끄러지지 않고, 움직임 줄이기면 모두 미끄러지지 않는다", async () => {
  await open("/");
  await press("link", "통합 검색");
  await send("콜트");
  const animations = () => view.container.queryAll(({ type }) => type === "RNSScreen").map(({ props }) => props.stackAnimation);
  expect(animations()).toEqual(["default", "default", "none"]);
  await reduceMotion(true);
  expect(animations()).toEqual(["none", "none", "none"]);
  await reduceMotion(false);
});
