import players from "@fixtures/players.json";
import tags from "@fixtures/tags.json";
import { focusManager, onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { Profiler, type ComponentType } from "react";
import { AccessibilityInfo, FlatList, Platform } from "react-native";
import type { RenewalResponse, RenewalStatus } from "@/domains/renewal/dto";
import { markListOpen, takeListOpen } from "@/features/renewal/listOpen";
import { routes } from "@/lib/routes";
import { stripHash, toUrlPath } from "@/lib/tag";
import PlayerRoute from "~/app/players/[tag]/index";
import PlayerBrawlersRoute from "~/app/players/[tag]/brawlers";
import SearchRoute from "~/app/search";
import { Text } from "~/ds/Text";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { addRecent, clearRecents, deleteRecent, getRecents, subscribeRecents } from "~/platform/recents";
import { mockApi, requestsOf } from "./setup/api";
import { playerReplies, searchReplies } from "./setup/replies";
import { goBack, openAt, press, wait } from "./setup/router";

const TAG = tags.playerOk;
const OTHER = tags.pool01;
const PLAYER = players.content.find(({ tag }) => tag === TAG)!;
const CLUB = PLAYER.club!;

const PATH = `/v1/players/${toUrlPath(TAG)}`;
const BATTLES = `GET ${PATH}/battles?offset=0&limit=25`;
const PROFILE = `GET ${PATH}`;
const ASK = `GET ${PATH}/renewal`;
const REQUEST = `POST ${PATH}/renewal`;
const OWNED = `GET ${PATH}/brawlers`;
const PERCENTILE = `GET /v1/statistics/players/${toUrlPath(TAG)}/percentile`;
const BRAWLERS = "GET /v1/brawlers";
const SEASONS = ["GET /v1/seasons/brawl-pass", "GET /v1/seasons/ranked"];
const SEASON_STATS = `GET /v1/statistics/players/${toUrlPath(TAG)}/brawler/ranked?seasonNumber=31`;
/** 배틀 탭으로 처음 열 때 묻는 것. */
const FIRST = [BATTLES, PROFILE, ASK, OWNED, PERCENTILE, BRAWLERS];
/** 브롤러 탭으로 처음 열 때 묻는 것. 시즌의 통계는 시즌 목록을 기다린다. */
const FIRST_BRAWLERS = [OWNED, ...SEASONS, PERCENTILE, PROFILE, ASK, BRAWLERS, SEASON_STATS];
/** 갱신이 끝나거나 화면을 새로 열 때 다시 묻는 것. 브롤러 목록은 한 시간 동안 새것이다. */
const AGAIN = [BATTLES, PROFILE, ASK, OWNED, PERCENTILE];

const NOT_SAVED = "플레이어 기록이 아직 없어요";
const LOAD = `${TAG} 플레이어 불러오기`;
const LOADING = "불러오는 중…";
const NO_SUCH_TAG = "게임에 없는 플레이어 태그예요";
const ERROR = "문제가 발생했어요";
const OFFLINE = "인터넷에 연결되지 않았어요";
const DONE = "갱신했어요";
const REFUSED = "갱신하지 못했어요";
const MINUTE = 60_000;

const status = (code: number) => new Response(null, { status: code });
type Reply = () => Response | Promise<Response>;
/** 답을 문으로 막아 두고 연다. */
function gate(reply: Reply) {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { reply: () => opened.then(reply), open: () => act(async () => open()) };
}

/** 서버에 태그마다 한 줄 있는 갱신 기록. 없으면 null 이다. */
let record: RenewalResponse | null;
/** 서버에 저장된 플레이어. 없으면 null 이다. */
let saved: typeof PLAYER | null;
const recordOf = (state: RenewalStatus, progressing: boolean, ago = 0): RenewalResponse => {
  const at = new Date(Date.now() - ago).toISOString();
  return { tag: TAG, status: state, progressing, canRenew: !progressing, requestedAt: at, executedAt: null, renewedAt: state === "COMPLETED" ? at : null };
};
const running = () => recordOf("EXECUTING", true);
const accept = () => Response.json((record = running()));
/** 다른 곳의 갱신이 먼저 가 있어 거절된다. */
const refuse = () => {
  record = running();
  return status(409);
};
/** 워커가 갱신을 끝낸다. 저장된 트로피는 1,000 늘어난다. */
function finish(state: RenewalStatus = "COMPLETED") {
  record = recordOf(state, false);
  if (state === "COMPLETED") saved = { ...PLAYER, trophies: PLAYER.trophies + 1000 };
}
const [TROPHIES, NEW_TROPHIES] = ["57,493", "58,493"];

/** 저장되기 전에는 그 태그의 것이 모두 404 다. */
const whenSaved = (body: () => object) => () => (saved ? Response.json(body()) : status(404));
function server(): Record<string, object> {
  const { [PATH]: _profile, [`${PATH}/renewal`]: _renewal, ...rest } = playerReplies();
  const own = Object.fromEntries(Object.entries(rest).map(([path, body]) => [path, path.includes(toUrlPath(TAG)) ? whenSaved(() => body) : body]));
  return {
    ...playerReplies(OTHER),
    ...own,
    [PROFILE]: whenSaved(() => saved!),
    [ASK]: () => (record ? Response.json(record) : status(404)),
    [REQUEST]: accept,
  };
}

/** 플레이어 화면이 그려질 때마다의 글. 앱이 뜨는 동안의 것은 읽을 수 없어 뺀다. */
let drawn: string[][];
let opened: boolean;
const textsOf = (one = screen.container) => one.queryAll(({ type }) => type === "Text").map(({ children }) => children.join(""));
/** 지금 화면의 글. 가려진 화면의 것은 빼고 센다. */
const look = () => screen.queryAllByTestId("scroll").flatMap((one) => textsOf(one));
const seen = (text: string) => drawn.some((texts) => texts.includes(text));
const recorded = (Route: ComponentType) =>
  function Recorded() {
    return (
      <Profiler id="player" onRender={() => void (opened && drawn.push(look()))}>
        <Route />
      </Profiler>
    );
  };
/** 다른 화면을 대신한다. 뿌리 레이아웃과 플레이어의 경로 파일 둘은 진짜다. */
const Page = () => <ScreenScroll menu={null} head={<Text type="title-2" role="heading">다른 화면</Text>} />;
const ROUTES = {
  index: Page,
  search: Page,
  "clubs/[tag]": Page,
  "brawlers/[id]": Page,
  "players/[tag]/index": recorded(PlayerRoute),
  "players/[tag]/brawlers": recorded(PlayerBrawlersRoute),
};

let replies: ReturnType<typeof server>;
let api: ReturnType<typeof mockApi>;
let view: Awaited<ReturnType<typeof openAt>>;
async function open(initialUrl: string = routes.player(TAG), change: Record<string, object> = {}, pages: Partial<typeof ROUTES> = {}) {
  replies = { ...server(), ...change };
  api = mockApi(replies);
  view = await openAt({ ...ROUTES, ...pages }, initialUrl);
  opened = true;
  await wait(100);
}
const go = async (href: string) => {
  await act(async () => router.navigate(href));
  await wait(100);
};
/** 목록의 줄을 누른다. */
async function goFromList(tag = TAG) {
  markListOpen("player", tag);
  await go(routes.player(tag));
}
const back = async () => {
  expect(await goBack()).toBe(true);
  await wait(100);
};
const count = (line: string) => requestsOf(api).filter((one) => one === line).length;
/** 그 일로 새로 보낸 요청. */
async function asked(work: () => Promise<unknown>) {
  const before = requestsOf(api).length;
  await work();
  await wait(100);
  return requestsOf(api).slice(before);
}
const heading = (name: string) => screen.queryByRole("heading", { name });
const scroll = () => screen.getByTestId("scroll");
/** 지금 화면에 남은 덩어리. */
const waitingBlocks = () =>
  scroll().queryAll(({ type, props, children }) => type === "View" && !children.length && (props["aria-hidden"] ?? props.accessibilityElementsHidden) === true).length;
const pull = () => act(async () => void (await scroll().props.refreshControl.props.onRefresh()));
const connect = (on: boolean) => act(async () => onlineManager.setOnline(on));
const focus = (on: boolean) => act(async () => focusManager.setFocused(on));
const said = () => jest.mocked(AccessibilityInfo.announceForAccessibilityWithOptions).mock.calls.map(([message]) => message);
/** 최근 검색의 이름과 그림. */
const recents = () => getRecents().map(({ key, name, imageUrl }) => [key, name, imageUrl]);
const OLD = { type: "player", key: TAG, name: "옛 이름", imageUrl: null, sub: TAG } as const;
const ELSE = { type: "club", key: CLUB.tag, name: CLUB.name, imageUrl: null, sub: CLUB.tag } as const;

beforeEach(() => {
  jest.replaceProperty(Platform, "OS", "android");
  clearRecents();
  [record, saved, drawn, opened] = [recordOf("COMPLETED", false, 3 * MINUTE), PLAYER, [], false];
});
afterEach(() => {
  takeListOpen("player", TAG);
  takeListOpen("club", CLUB.tag);
});
/** 아직 저장된 적 없는 플레이어다. */
const forget = () => void ([record, saved] = [null, null]);

describe("받기", () => {
  // 안드로이드는 한 서버에 다섯까지만 함께 보내 맨 끝의 것이 기다린다
  test("처음 열면 여섯을 한 번씩 묻고, 브롤러 목록이 마지막이다", async () => {
    await open();
    expect(requestsOf(api)).toEqual(FIRST);
    await wait(2_000);
    expect(requestsOf(api)).toEqual(FIRST);
    expect(heading(PLAYER.name)).toBeOnTheScreen();
    expect(screen.getByText("최근 업데이트: 3분 전")).toBeOnTheScreen();
    expect(screen.getAllByText("상위 64.20%")).toHaveLength(1);
  });

  test("받아 둔 값은 먼저 보이고, 열면서 같은 차례로 다시 받는다", async () => {
    await open("/");
    await go(routes.player(TAG));
    await back();
    drawn = [];
    expect(await asked(() => go(routes.player(TAG)))).toEqual(AGAIN);
    expect(drawn[0]).toEqual(expect.arrayContaining([PLAYER.name, TROPHIES, "14/109"]));
  });

  test.each([`/players/${stripHash(TAG)}`, `/players/${stripHash(TAG).toLowerCase()}`, `/players/%23${stripHash(TAG).toLowerCase()}`, `/players/${stripHash(TAG).toLowerCase()}/brawlers`])("소문자이거나 `#` 이 없는 주소도 같은 플레이어다: %s", async (url) => {
    await open(url);
    expect(requestsOf(api)).toEqual(url.endsWith("/brawlers") ? FIRST_BRAWLERS : FIRST);
    expect(screen.getByText(TAG)).toBeOnTheScreen();
  });

  test.each(["/players/%23AB-C", "/players/abc/brawlers"])("태그 꼴이 아니면 요청이 0 이고 게임에 없는 태그다: %s", async (url) => {
    await open(url);
    expect(heading(NO_SUCH_TAG)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "태그 찾는 법" })).toBeOnTheScreen();
    expect(scroll().props.refreshControl).toBeUndefined();
    expect(requestsOf(api)).toEqual([]);
  });

  test("당기면 모두 다시 받고, 없음 화면도 당기면 다시 본다", async () => {
    await open();
    saved = { ...PLAYER, name: "새 이름" };
    expect((await asked(pull)).toSorted()).toEqual(FIRST.toSorted());
    expect(heading("새 이름")).toBeOnTheScreen();

    forget();
    // 없음 화면이 붙을 때 갱신 상태를 한 번 더 묻는다
    expect((await asked(pull)).toSorted()).toEqual([...FIRST, ASK].toSorted());
    expect(heading(NOT_SAVED)).toBeOnTheScreen();
    saved = PLAYER;
    expect((await asked(pull)).slice(0, 2).toSorted()).toEqual([ASK, PROFILE].toSorted());
    expect(heading(PLAYER.name)).toBeOnTheScreen();
  });
});

describe("갱신", () => {
  test("누르면 0.5초마다 묻다가 끝나면 멈추고, 프로필을 한 번 다시 받고 새 트로피가 보인다", async () => {
    await open();
    await press("button", "전적 갱신");
    await wait(100);
    expect(screen.getByRole("button", { name: "갱신 중…" })).toBeBusy();
    const before = count(ASK);
    await wait(1_000);
    expect(count(ASK)).toBe(before + 2);
    finish();
    const again = await asked(() => wait(500));
    // 끝난 것을 본 물음 다음이다
    expect(again.slice(1).toSorted()).toEqual(AGAIN.toSorted());
    expect(screen.getByText(DONE)).toBeOnTheScreen();
    expect(screen.getByText(NEW_TROPHIES)).toBeOnTheScreen();
    expect(await asked(() => wait(5_000))).toEqual([]);
    expect(count(REQUEST)).toBe(1);
  });

  test("탭을 옮겨도 '갱신했어요' 가 남고, 다른 화면에 다녀오면 시각이고, 어느 쪽도 다시 읽지 않는다", async () => {
    await open();
    await press("button", "전적 갱신");
    finish();
    await wait(700);
    expect(said()).toEqual([DONE]);
    await press("tab", /^브롤러/);
    await wait(100);
    expect(screen.getByText(DONE)).toBeOnTheScreen();
    await go(routes.search());
    await back();
    expect(screen.queryByText(DONE)).toBeNull();
    expect(screen.getByText("최근 업데이트: 방금 전")).toBeOnTheScreen();
    expect(screen.getByRole("tab", { name: /^브롤러/ })).toBeSelected();
    expect(said()).toEqual([DONE]);
  });

  test("가려진 동안 묻지 않고, 그사이 끝났으면 돌아와서 바로 안다", async () => {
    await open();
    await press("button", "전적 갱신");
    await wait(700);
    await go(routes.search());
    finish();
    expect(await asked(() => wait(3_000))).toEqual([]);
    await back();
    expect(screen.getByText(DONE)).toBeOnTheScreen();
    expect(screen.getByText(NEW_TROPHIES)).toBeOnTheScreen();
    expect(said()).toEqual([DONE]);
  });

  test("앱을 내리면 묻지 않고 돌아오면 잇는다", async () => {
    await open();
    await press("button", "전적 갱신");
    await wait(700);
    await focus(false);
    expect(await asked(() => wait(3_000))).toEqual([]);
    const before = count(ASK);
    await focus(true);
    await wait(1_100);
    expect(count(ASK)).toBeGreaterThanOrEqual(before + 2);
    finish();
    await wait(600);
    expect(screen.getByText(DONE)).toBeOnTheScreen();
  });
});

describe("실패", () => {
  test("프로필을 받지 못하면 화면 전체가 오류이고 다시 시도로 이어진다", async () => {
    await open(undefined, { [PROFILE]: () => status(500) });
    await wait(1_100);
    expect(heading(ERROR)).toBeOnTheScreen();
    expect(screen.queryByRole("tab")).toBeNull();
    const profile = gate(() => Response.json(PLAYER));
    replies[PROFILE] = profile.reply;
    await press("button", "다시 시도");
    expect(heading(ERROR)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeBusy();
    await profile.open();
    await wait(100);
    expect(heading(PLAYER.name)).toBeOnTheScreen();
  });

  // 전투와 브롤러는 따로 와서 프로필을 기다리는 동안에도 읽고 옮길 수 있다
  test.each([
    ["끊기면", { online: false, title: OFFLINE, recover: () => connect(true) }],
    ["500 이면", { online: true, title: ERROR, recover: () => press("button", "다시 시도") }],
  ])("프로필을 기다리며 옮긴 탭은 화면이 오류로 바뀌었다 돌아와도 남는다: %s", async (_when, { online, title, recover }) => {
    const profile = gate(() => status(500));
    await open(undefined, { [PROFILE]: profile.reply });
    await press("tab", /^브롤러/);
    await connect(online);
    await profile.open();
    await wait(1_100);
    expect(heading(title)).toBeOnTheScreen();
    replies[PROFILE] = () => Response.json(PLAYER);
    await recover();
    await wait(1_100);
    expect(heading(PLAYER.name)).toBeOnTheScreen();
    expect(screen.getByRole("tab", { name: "브롤러 14/109" })).toBeSelected();
  });

  // 저장된 적 없다고도, 기다리라고도 하지 않는다
  test("갱신 기록이 없어도 프로필의 오류는 없음 화면이 아니라 오류다", async () => {
    record = null;
    await open("/", { [PROFILE]: () => status(500) });
    await goFromList();
    await wait(1_100);
    expect(heading(ERROR)).toBeOnTheScreen();
    expect(count(REQUEST)).toBe(0);
  });

  test("받은 뒤 다시 받기가 실패해도 내용이 남는다", async () => {
    await open();
    for (const line of FIRST) replies[line] = () => status(500);
    await pull();
    await wait(1_100);
    expect(heading(PLAYER.name)).toBeOnTheScreen();
    expect(screen.getByRole("tab", { name: "브롤러 14/109" })).toBeOnTheScreen();
    expect(screen.getByText("상위 64.20%")).toBeOnTheScreen();
    expect(screen.getByText("최근 업데이트: 3분 전")).toBeOnTheScreen();
  });

  test("연결 없이 열면 연결 없음이고 연결되면 이어서 받는다", async () => {
    await open("/");
    await connect(false);
    await go(routes.player(TAG));
    expect(heading(OFFLINE)).toBeOnTheScreen();
    expect(requestsOf(api)).toEqual([]);
    await connect(true);
    await wait(100);
    expect(heading(PLAYER.name)).toBeOnTheScreen();
    expect(screen.getByRole("tab", { name: "브롤러 14/109" })).toBeOnTheScreen();
  });

  test("없는 플레이어인데 갱신 상태를 받지 못하면 없다고 하지 않는다", async () => {
    forget();
    await open("/", { [ASK]: () => status(500) });
    drawn = [];
    await goFromList();
    await wait(1_100);
    expect(heading(ERROR)).toBeOnTheScreen();
    expect(seen(NOT_SAVED)).toBe(false);
    replies[ASK] = () => status(404);
    await press("button", "다시 시도");
    await wait(100);
    expect(heading(NOT_SAVED)).toBeOnTheScreen();
  });

  test("없는 것만 알고 연결이 끊기면 덩어리가 아니라 연결 없음이다", async () => {
    forget();
    const renewal = gate(() => status(404));
    await open(undefined, { [ASK]: renewal.reply });
    expect(screen.getByRole("tab", { name: "배틀" })).toBeOnTheScreen();
    // 답이 오기 전에 떠나면 받던 것이 취소된다
    await go(routes.search());
    await connect(false);
    await back();
    expect(heading(OFFLINE)).toBeOnTheScreen();
    replies[ASK] = () => status(404);
    await connect(true);
    await wait(100);
    expect(heading(NOT_SAVED)).toBeOnTheScreen();
  });

  test.each([
    ["보유 브롤러", OWNED, "브롤러", 1],
    ["브롤러 목록", BRAWLERS, "브롤러", 1],
    ["백분위", PERCENTILE, "브롤러 14/109", 0],
  ])("보유 브롤러 · 브롤러 목록 · 백분위가 실패해도 화면은 그대로이고 개수와 줄만 빠진다: %s", async (_what, line, tab, percentiles) => {
    await open(undefined, { [line]: () => status(500) });
    await wait(1_100);
    expect(heading(PLAYER.name)).toBeOnTheScreen();
    expect(screen.getByRole("tab", { name: tab })).toBeOnTheScreen();
    expect(screen.queryAllByText("상위 64.20%")).toHaveLength(percentiles);
    expect(waitingBlocks()).toBe(0);
    // 다시 받는 동안에도 비운 자리에 덩어리가 돌아오지 않는다
    const answer = gate(() => status(500));
    replies[line] = answer.reply;
    await pull();
    await wait(100);
    expect(waitingBlocks()).toBe(0);
    await answer.open();
    await wait(1_100);
    expect(waitingBlocks()).toBe(0);
  });

  test("연결이 끊긴 채 받아 둔 플레이어를 열면 개수와 백분위의 덩어리가 남지 않는다", async () => {
    await open("/search?q=고래", searchReplies("고래", { players: [PLAYER] }, 20), { search: SearchRoute });
    await connect(false);
    await press("link", new RegExp(`^${PLAYER.name}`));
    await wait(1_000);
    expect(heading(PLAYER.name)).toBeOnTheScreen();
    expect(waitingBlocks()).toBe(0);
    await connect(true);
    await wait(100);
    expect(screen.getByRole("tab", { name: "브롤러 14/109" })).toBeOnTheScreen();
    expect(screen.getByText("상위 64.20%")).toBeOnTheScreen();
  });
});

describe("없음", () => {
  beforeEach(forget);

  test("직접 연 처음 보는 플레이어는 누르기를 기다린다", async () => {
    await open();
    await wait(3_000);
    expect(heading(NOT_SAVED)).toBeOnTheScreen();
    expect(count(REQUEST)).toBe(0);
    expect(count(ASK)).toBe(2);
    await press("button", LOAD);
    finish();
    await wait(700);
    expect(heading(PLAYER.name)).toBeOnTheScreen();
    expect(count(REQUEST)).toBe(1);
  });

  test("없던 플레이어가 그사이 저장됐으면 바로 다시 열어도 상세다", async () => {
    await open("/");
    await go(routes.player(TAG));
    await back();
    finish();
    await go(routes.player(TAG));
    expect(heading(PLAYER.name)).toBeOnTheScreen();
  });

  test("목록에서 연 것은 저절로 한 번 요청해 머리가 된다. '불러오기' 는 비치지 않는다", async () => {
    await open("/");
    drawn = [];
    await goFromList();
    expect(screen.getByRole("button", { name: LOADING })).toBeBusy();
    await wait(1_000);
    finish();
    await wait(600);
    expect(heading(PLAYER.name)).toBeOnTheScreen();
    expect(seen("불러오기")).toBe(false);
    expect(count(REQUEST)).toBe(1);
    expect(seen(REFUSED)).toBe(false);
    // 저장되기 전에 받은 빈 목록으로 0/109 라고 하지 않는다
    expect(drawn.flat().filter((text) => text.endsWith("/109"))).not.toContain("0/109");
    expect(screen.getByRole("tab", { name: "브롤러 14/109" })).toBeOnTheScreen();
    expect(screen.getByText("상위 64.20%")).toBeOnTheScreen();
  });

  test("이미 진행 중인 태그를 목록에서 열어도 요청하지 않는다", async () => {
    record = running();
    await open("/");
    drawn = [];
    await goFromList();
    expect(screen.getByRole("button", { name: LOADING })).toBeBusy();
    finish();
    await wait(600);
    expect(heading(PLAYER.name)).toBeOnTheScreen();
    expect(seen("불러오기")).toBe(false);
    expect(count(REQUEST)).toBe(0);
  });

  test("목록에서 눌렀다가 받기 전에 뒤로 간 태그를 검색에서 열면 누르기를 기다린다", async () => {
    const profile = gate(() => status(404));
    await open("/", { [PROFILE]: profile.reply });
    await goFromList();
    await back();
    replies[PROFILE] = () => status(404);
    await go(routes.player(TAG));
    await wait(1_000);
    expect(screen.getByRole("button", { name: LOAD })).toBeEnabled();
    expect(count(REQUEST)).toBe(0);
  });

  test("불러온 뒤 보유 브롤러를 받지 못하면 개수의 자리가 빈다", async () => {
    await open(undefined, { [OWNED]: () => status(saved ? 500 : 404) });
    await press("button", LOAD);
    finish();
    await wait(1_700);
    expect(heading(PLAYER.name)).toBeOnTheScreen();
    expect(screen.getByRole("tab", { name: "브롤러" })).toBeOnTheScreen();
    expect(waitingBlocks()).toBe(0);
  });

  // 저장되기 전에 받은 빈 목록이 남아 있다
  test("불러온 뒤 보유 브롤러가 늦거나 실패해도 브롤러 탭이 없다고 하지 않는다", async () => {
    const owned = gate(() => status(500));
    await open(undefined, { [OWNED]: () => (saved ? owned.reply() : status(404)) });
    await press("button", LOAD);
    finish();
    await wait(700);
    await press("tab", "브롤러");
    await wait(700);
    const empty = () => screen.queryByText(/통계 데이터가 없어요/);
    expect([empty(), screen.queryByTestId("loading-brawlers") !== null]).toEqual([null, true]);
    await owned.open();
    await wait(1_700);
    expect(screen.getByText("보유 브롤러를 불러오지 못했어요")).toBeOnTheScreen();
    expect(empty()).toBeNull();
    replies[OWNED] = () => Response.json(playerReplies(TAG)[`${PATH}/brawlers`]!);
    await press("button", "다시 시도");
    await wait(300);
    expect(screen.getByRole("link", { name: /^모티스, / })).toBeOnTheScreen();
  });

  test("거절된 뒤 불러와도 머리가 '갱신하지 못했어요' 로 시작하지 않는다", async () => {
    await open(undefined, { [REQUEST]: refuse });
    await press("button", LOAD);
    await wait(600);
    drawn = [];
    finish();
    await wait(600);
    expect(heading(PLAYER.name)).toBeOnTheScreen();
    expect(seen(REFUSED)).toBe(false);
    expect(screen.getByText("최근 업데이트: 방금 전")).toBeOnTheScreen();
  });

  test("불러오기가 끝났는데 프로필을 받지 못하면 다시 시도로 푼다", async () => {
    await open();
    await press("button", LOAD);
    replies[PROFILE] = () => status(500);
    finish();
    await wait(1_700);
    expect(heading(ERROR)).toBeOnTheScreen();
    const profile = gate(() => Response.json(saved!));
    replies[PROFILE] = profile.reply;
    await press("button", "다시 시도");
    await wait(100);
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeBusy();
    await profile.open();
    await wait(100);
    expect(heading(PLAYER.name)).toBeOnTheScreen();
  });

  test("다시 검색을 한 박자에 두 번 눌러도 검색은 한 장이고, 뒤로 오면 적던 태그가 남는다", async () => {
    await open("/players/abc");
    const field = () => screen.getByRole("searchbox", { name: "플레이어 태그" });
    expect(field().props.value).toBe("#ABC");
    await fireEvent.changeText(field(), "#2PP");
    const again = screen.getByRole("link", { name: "다시 검색" });
    await act(async () => {
      await fireEvent.press(again);
      await fireEvent.press(again);
    });
    expect([view.getPathname(), view.getSearchParams().q]).toEqual(["/search", "#2PP"]);
    await back();
    expect(view.getPathname()).toBe("/players/abc");
    expect(field().props.value).toBe("#2PP");
  });
});

describe("이동", () => {
  test("`/brawlers` 로 열면 브롤러 탭이고, 탭을 옮긴 뒤 뒤로 가면 앞 화면이다", async () => {
    await open("/");
    await go(routes.playerBrawlers(TAG));
    expect(screen.getByRole("tab", { name: "브롤러 14/109" })).toBeSelected();
    await press("tab", "배틀");
    expect(screen.getByRole("tab", { name: "배틀" })).toBeSelected();
    expect(screen.getByRole("tab", { name: "브롤러 14/109" })).not.toBeSelected();
    expect(view.getPathname()).toBe(`/players/${TAG}/brawlers`);
    await back();
    expect(view.getPathname()).toBe("/");
  });

  test("탭을 옮겨도 머리와 스크롤이 새로 붙지 않고, 읽기 초점과 자리를 옮기지 않으며, 표의 머리줄은 브롤러 탭에만 붙는다", async () => {
    const toOffset = jest.spyOn(FlatList.prototype, "scrollToOffset");
    await open();
    const parts = () => [scroll(), heading(PLAYER.name), screen.getByRole("tab", { name: /^브롤러/ })];
    const stuck = () => screen.queryByTestId("sticky", { includeHiddenElements: true }) !== null;
    const before = parts();
    expect(stuck()).toBe(false);
    for (const [tab, sticks] of [[/^브롤러/, true], ["배틀", false], [/^브롤러/, true]] as const) {
      await press("tab", tab);
      await wait(100);
      parts().forEach((part, i) => expect(part).toBe(before[i]));
      expect(stuck()).toBe(sticks);
    }
    expect(toOffset).not.toHaveBeenCalled();
    expect(AccessibilityInfo.sendAccessibilityEvent).not.toHaveBeenCalled();
  });

  test("줄을 누르면 그 브롤러로 가고, 펼침과 빌드 단추는 이동하지 않는다", async () => {
    await open(routes.playerBrawlers(TAG));
    await press("button", "콜트 더 보기");
    await press("button", "콜트 빌드 정보");
    expect(screen.getByTestId("dialog")).toBeOnTheScreen();
    expect(view.getPathname()).toBe(`/players/${TAG}/brawlers`);
    await back();
    expect(view.getPathname()).toBe(`/players/${TAG}/brawlers`);

    const row = screen.getByRole("link", { name: /^콜트, / });
    await act(async () => {
      await fireEvent.press(row);
      await fireEvent.press(row);
    });
    expect(view.getPathname()).toBe("/brawlers/16000001");
    await back();
    // 펼친 줄이 그대로다
    expect(screen.getByRole("button", { name: "콜트 더 보기" })).toBeExpanded();
    expect(screen.queryByTestId("dialog")).toBeNull();
  });

  test("바로 다녀오면 갱신 상태만 묻는다", async () => {
    await open();
    await go(routes.search());
    expect(await asked(back)).toEqual([ASK]);
  });

  test("탭을 오가도 다시 받지 않는다", async () => {
    await open();
    expect(await asked(() => press("tab", /^브롤러/))).toEqual([...SEASONS, SEASON_STATS]);
    expect(
      await asked(async () => {
        for (const tab of ["배틀", /^브롤러/, "배틀"]) {
          await press("tab", tab);
          await wait(100);
        }
      }),
    ).toEqual([]);
  });

  test("같은 화면에서 태그만 바뀌면 앞 플레이어의 탭이 남지 않는다", async () => {
    await open();
    await press("tab", /^브롤러/);
    await act(async () => router.setParams({ tag: OTHER }));
    await wait(100);
    expect(screen.getByText(OTHER)).toBeOnTheScreen();
    expect(screen.getByRole("tab", { name: "배틀" })).toBeSelected();
  });

  test("클럽을 누르면 `takeListOpen` 이 참이고 그 클럽의 주소다", async () => {
    await open();
    const club = screen.getByRole("link", { name: `클럽 ${CLUB.name}` });
    await act(async () => {
      await fireEvent.press(club);
      await fireEvent.press(club);
    });
    expect(view.getPathname()).toBe(`/clubs/${CLUB.tag}`);
    expect(takeListOpen("club", CLUB.tag)).toBe(true);
    await back();
    expect(view.getPathname()).toBe(`/players/${TAG}`);
  });

  test("A 에서 다른 플레이어를 지나 다시 A 를 열어 갱신하고 뒤로 두 번 가면 아래의 A 도 새 트로피다", async () => {
    await open("/");
    await go(routes.player(TAG));
    await go(routes.player(OTHER));
    await go(routes.player(TAG));
    await press("button", "전적 갱신");
    finish();
    await wait(700);
    expect(screen.getByText(NEW_TROPHIES)).toBeOnTheScreen();
    await back();
    expect(view.getPathname()).toBe(`/players/${OTHER}`);
    drawn = [];
    await back();
    expect(view.getPathname()).toBe(`/players/${TAG}`);
    expect(screen.getByText(NEW_TROPHIES)).toBeOnTheScreen();
    // 위의 화면에서 누른 것을 여기서 또 알리지 않는다
    expect(seen(DONE)).toBe(false);
    expect(said()).toEqual([DONE]);
    await back();
    expect(view.getPathname()).toBe("/");
  });

  test("검색의 결과에서 연 플레이어는 첫 그림부터 이름이 있다", async () => {
    await open("/search?q=고래", searchReplies("고래", { players: [PLAYER] }, 20), { search: SearchRoute });
    drawn = [];
    await press("link", new RegExp(`^${PLAYER.name}`));
    await wait(100);
    expect(view.getPathname()).toBe(`/players/${TAG}`);
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.filter((texts) => !texts.includes(PLAYER.name) || !texts.includes(TROPHIES))).toEqual([]);
    expect(count(PROFILE)).toBe(1);
  });
});

describe("탭과 최근 검색", () => {
  test("개수는 '보유/전체' 이고 받는 동안에는 이름만 읽힌다", async () => {
    const owned = gate(() => Response.json(playerReplies()[`${PATH}/brawlers`]));
    await open(undefined, { [OWNED]: owned.reply });
    expect(screen.getByRole("tab", { name: "브롤러" })).toBeOnTheScreen();
    expect(waitingBlocks()).toBe(1);
    await owned.open();
    await wait(100);
    expect(screen.getByRole("tab", { name: "브롤러 14/109" })).toBeOnTheScreen();
    expect(waitingBlocks()).toBe(0);
  });

  test("최근 검색에 있으면 이름과 그림이 새것이 되고, 없으면 더하지 않는다", async () => {
    addRecent(OLD);
    addRecent(ELSE);
    await open("/");
    await go(routes.player(OTHER));
    expect(recents()).toEqual([[CLUB.tag, CLUB.name, null], [TAG, OLD.name, null]]);
    await go(routes.player(TAG));
    expect(recents()).toEqual([[CLUB.tag, CLUB.name, null], [TAG, PLAYER.name, PLAYER.iconImageUrl]]);
    expect(getRecents()[1]!.sub).toBe(TAG);
    // 이름이 그대로면 트로피가 바뀌어도 다시 쓰지 않는다
    const before = getRecents();
    saved = { ...PLAYER, trophies: 1 };
    await pull();
    await wait(100);
    expect(getRecents()).toBe(before);
    saved = { ...PLAYER, name: "새 이름" };
    await pull();
    await wait(100);
    expect(recents()[1]).toEqual([TAG, "새 이름", PLAYER.iconImageUrl]);
    saved = { ...saved, iconImageUrl: "https://cdn.imstargg.com/player/icon/28000001.webp" };
    await pull();
    await wait(100);
    expect(recents()[1]).toEqual([TAG, "새 이름", saved.iconImageUrl]);
  });

  test("불러오기를 눌러 온 플레이어는 최근 검색의 맨 앞에 남고, 목록에서 열어 저절로 불러온 플레이어는 남지 않는다", async () => {
    forget();
    addRecent(ELSE);
    await open("/");
    await goFromList();
    finish();
    await wait(700);
    expect(heading(PLAYER.name)).toBeOnTheScreen();
    expect(recents()).toEqual([[CLUB.tag, CLUB.name, null]]);

    await back();
    forget();
    await go(routes.player(TAG));
    await press("button", LOAD);
    finish();
    await wait(700);
    expect(heading(PLAYER.name)).toBeOnTheScreen();
    expect(recents()).toEqual([[TAG, PLAYER.name, PLAYER.iconImageUrl], [CLUB.tag, CLUB.name, null]]);
    expect(getRecents()[0]).toMatchObject({ type: "player", sub: TAG });
  });

  test("끝난 뒤 프로필을 받지 못해 다시 시도로 이어도 남는다", async () => {
    forget();
    await open();
    await press("button", LOAD);
    replies[PROFILE] = () => status(500);
    finish();
    await wait(1_700);
    expect(recents()).toEqual([]);
    replies[PROFILE] = whenSaved(() => saved!);
    await press("button", "다시 시도");
    await wait(100);
    expect(recents()).toEqual([[TAG, PLAYER.name, PLAYER.iconImageUrl]]);
  });

  test("불러오기를 누르고 나갔다가 끝나기 전에 다시 열어도 남는다", async () => {
    forget();
    await open("/");
    await go(routes.player(TAG));
    await press("button", LOAD);
    await back();
    await go(routes.player(TAG));
    finish();
    await wait(700);
    expect(heading(PLAYER.name)).toBeOnTheScreen();
    expect(recents()).toEqual([[TAG, PLAYER.name, PLAYER.iconImageUrl]]);
  });

  test("불러오기에 실패했거나 게임에 없는 태그면 남지 않는다", async () => {
    forget();
    await open(undefined, { [REQUEST]: () => status(503) });
    await press("button", LOAD);
    await wait(100);
    expect(screen.getByText("불러오지 못했어요")).toBeOnTheScreen();
    expect(recents()).toEqual([]);
    replies[REQUEST] = accept;
    await press("button", "다시 시도");
    finish("NOT_FOUND");
    await wait(700);
    expect(heading(NO_SUCH_TAG)).toBeOnTheScreen();
    expect(recents()).toEqual([]);
  });

  test("다른 화면에 다녀와도 다시 더하지 않는다", async () => {
    forget();
    await open();
    await press("button", LOAD);
    finish();
    await wait(700);
    expect(recents()).toHaveLength(1);
    await go(routes.search());
    deleteRecent("player", TAG);
    await back();
    expect(recents()).toEqual([]);
    // 돌아와 이름이 바뀌어도 지운 것이 되살아나지 않는다
    saved = { ...PLAYER, name: "새 이름" };
    await pull();
    await wait(100);
    expect(heading("새 이름")).toBeOnTheScreen();
    expect(recents()).toEqual([]);
  });

  test("위의 화면이 새로 고친 이름을 돌아온 화면이 앞의 이름으로 되돌리지 않는다", async () => {
    addRecent(OLD);
    await open("/");
    await go(routes.player(TAG));
    await go(routes.player(OTHER));
    saved = { ...PLAYER, name: "새 이름" };
    await go(routes.player(TAG));
    expect(recents()[0]![1]).toBe("새 이름");
    await back();
    const names: string[] = [];
    const stop = subscribeRecents(() => names.push(getRecents()[0]!.name));
    await back();
    stop();
    expect(names).not.toContain(PLAYER.name);
    expect(heading("새 이름")).toBeOnTheScreen();
  });
});
