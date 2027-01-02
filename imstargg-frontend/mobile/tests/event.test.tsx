import patches from "@fixtures/statistics/patches.json";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { routes } from "@/lib/routes";
import EventsRoute from "~/app/events";
import EventRoute from "~/app/events/[id]";
import { Text } from "~/ds/Text";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { addRecent, clearRecents, getRecents } from "~/platform/recents";
import { mockApi, requestsOf } from "./setup/api";
import { eventReplies } from "./setup/replies";
import { goBack, openAt, press, wait } from "./setup/router";

/** 로테이션에만 있는 결과형, 로테이션과 경쟁전 목록에 모두 있는 결과형, 경쟁전 목록에만 있는 결과형, 순위형, 통계를 모으지 않는 모드. */
const [RESULT, BOTH, RANKED_ONLY, RANK, UNSUPPORTED] = [15001330, 15000007, 15000053, 15000959, 15000920];
const [ROTATION, RANKED, PATCHES] = ["/v1/events/rotation", "/v1/events/ranked", "/v1/statistics/patches"];
const detailOf = (id: number) => `/v1/events/${id}`;
/** 결과형이 기본 조건에서 묻는 두 통계. */
const resultsOf = (id: number) => [`eventId=${id}&`, ""].map((event) => `/v1/statistics/brawler/result?${event}tierRange=TROPHY_1000_PLUS&patchDate=2026-11-11`);
/** 순위형이 기본 조건에서 묻는 통계. */
const RANK_STATS = `/v1/statistics/brawler/rank?eventId=${RANK}&tierRange=TROPHY_1000_PLUS&patchDate=2026-11-11`;
const get = (path: string) => `GET ${path}`;
/** 새로 등록될 패치. */
const NEXT_PATCHES = { content: [{ patchDate: "2026-12-16", lastBattleAt: "2026-12-17T00:00:00Z" }, ...patches.content] };
/** 로테이션에도 경쟁전 목록에도 없는 이벤트. */
const PAST = { ...(eventReplies(RESULT)[detailOf(RESULT)] as object), id: 15000999, mapName: { en: "Past", ko: "지난 맵" } };

const NO_EVENT = "이벤트를 찾을 수 없어요";
const ERROR = "문제가 발생했어요";
const OFFLINE = "인터넷에 연결되지 않았어요";
const NOT_LOADED = "통계를 불러오지 못했어요";
const PREPARING = "통계를 준비하고 있어요";
const NO_STATS = "이 모드는 통계를 제공하지 않아요";
const [LIVE, RANKED_MAP] = ["현재 진행 중", "경쟁전 맵"];
const MINUTE = 60_000;

const status = (code: number) => new Response(null, { status: code });
/** 답을 문으로 막아 둔다. */
function gate(reply: () => Response) {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return {
    reply: () => opened.then(reply),
    open: async () => {
      await act(async () => open());
      await wait(100);
    },
  };
}
/** 이 이벤트가 지금부터 이만큼 뒤에 끝나는 로테이션. */
const endingIn = (id: number, left: number) => ({ content: [{ event: eventReplies(id)[detailOf(id)], startTime: new Date(0).toISOString(), endTime: new Date(Date.now() + left).toISOString() }] });

/** 다른 화면을 대신한다. 뿌리 레이아웃과 목록 · 상세의 경로 파일은 진짜다. */
const Page = () => <ScreenScroll menu={null} head={<Text type="title-2" role="heading">다른 화면</Text>} />;
const ROUTES = { index: Page, search: Page, "events/index": EventsRoute, "events/[id]": EventRoute };

let replies: Record<string, object>;
let api: ReturnType<typeof mockApi>;
let view: Awaited<ReturnType<typeof openAt>>;
async function open(id: number, change: Record<string, object> = {}, initialUrl: string = routes.event(id)) {
  replies = { ...eventReplies(id), ...change };
  api = mockApi(replies);
  view = await openAt(ROUTES, initialUrl);
  await wait(100);
}
const go = async (href: string) => {
  await act(async () => router.navigate(href));
  await wait(100);
};
const back = async () => {
  expect(await goBack()).toBe(true);
  await wait(100);
};
/** 그 일로 새로 보낸 요청. */
async function asked(work: () => Promise<unknown>) {
  const before = requestsOf(api).length;
  await work();
  await wait(200);
  return requestsOf(api).slice(before).toSorted();
}
const gets = (...paths: string[]) => paths.map(get).toSorted();
/** 몇 분을 한 번에 보낸다. */
const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const connect = (on: boolean) => act(async () => onlineManager.setOnline(on));
const scroll = () => screen.getByTestId("scroll");
/** 당긴다. 답이 막혀 있어도 돌아온다. */
const pull = () => act(async () => void scroll().props.refreshControl.props.onRefresh());
const pick = async (label: string, option: string) => {
  await act(async () => void (await fireEvent.press(screen.getByRole("combobox", { name: new RegExp(`^${label}, `) }))));
  await press("radio", option);
};

const heading = (name: string) => screen.queryByRole("heading", { name });
const hero = () => screen.getByTestId("map-hero");
const inHero = (text: string | RegExp) => within(hero()).queryByText(text) !== null;
const shown = (text: string) => screen.queryByText(text) !== null;
/** 기다리는 자리가 하나라도 있다. */
const isWaiting = () => scroll().queryAll(({ props }) => props["aria-busy"] === true || props.accessibilityState?.busy === true).length > 0;
const picked = (): string[] => screen.queryAllByRole("combobox").map(({ props }) => props.accessibilityLabel);

beforeEach(clearRecents);

describe("주소", () => {
  test.each(["abc", "15001330a", "-1", "1.5"])("숫자가 아닌 주소는 묻지 않고 없는 화면이다: %s", async (id) => {
    await open(RESULT, {}, `/events/${id}`);
    expect(heading(NO_EVENT)).toBeOnTheScreen();
    expect(screen.queryByRole("link", { selected: true })).toBeNull();
    expect(scroll().props.refreshControl).toBeUndefined();
    expect(requestsOf(api)).toEqual([]);
    await press("link", "이벤트 목록");
    expect(view.getPathname()).toBe(routes.events());
    expect(heading("이벤트")).toBeOnTheScreen();
  });

  test("없는 이벤트는 다시 받는 동안에도 없는 화면이고 [이벤트 목록]으로 간다", async () => {
    await open(PAST.id, { [detailOf(PAST.id)]: () => status(404) }, "/");
    await go(routes.events());
    await go(routes.event(PAST.id));
    expect(heading(NO_EVENT)).toBeOnTheScreen();
    const answer = gate(() => status(404));
    replies[detailOf(PAST.id)] = answer.reply;
    await pull();
    await wait(1_000);
    expect(requestsOf(api).filter((line) => line === get(detailOf(PAST.id)))).toHaveLength(2);
    expect(heading(NO_EVENT)).toBeOnTheScreen();
    await answer.open();
    expect(heading(NO_EVENT)).toBeOnTheScreen();
    await press("link", "이벤트 목록");
    await wait(100);
    expect(view.getPathname()).toBe(routes.events());
    // 목록에서 뒤로 가면 없는 화면이 아니라 홈이다
    await back();
    expect(view.getPathname()).toBe("/");
  });

  test.each([["결과형", RESULT], ["순위형", RANK], ["모으지 않는 모드", UNSUPPORTED]])("뒤로 버튼이 있고, 켜진 메뉴를 누르면 목록이다: %s", async (_type, id) => {
    await open(id);
    expect(screen.getByRole("button", { name: "뒤로" })).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: "이벤트", selected: true })).toBeOnTheScreen();
    await press("link", "이벤트");
    await wait(100);
    expect(view.getPathname()).toBe(routes.events());
    expect(heading("이벤트")).toBeOnTheScreen();
  });

  test.each([["결과형", RESULT], ["순위형", RANK]])("주소의 구간과 패치로 열리고 목록에 없는 패치는 최신이다: %s", async (_type, id) => {
    await open(id, {}, `${routes.event(id)}?tier=RANKED_MASTERS_PLUS&patch=2026-11-03`);
    expect(picked()).toEqual(["티어 구간, 마스터+", "패치, 11월 3일 패치"]);
    await screen.unmount();
    await open(id, {}, `${routes.event(id)}?tier=NOPE&patch=2020-01-01`);
    expect(picked()).toEqual(["티어 구간, 트로피 1,000+", "패치, 11월 11일 패치"]);
  });

  test.each([
    ["둘 다", "?tier=RANKED_MASTERS_PLUS&patch=2026-11-03", ["티어 구간, 마스터+", "패치, 11월 3일 패치"]],
    ["구간만", "?tier=RANKED_MASTERS_PLUS", ["티어 구간, 마스터+", "패치, 11월 11일 패치"]],
    ["패치만", "?patch=2026-11-03", ["티어 구간, 트로피 1,000+", "패치, 11월 3일 패치"]],
  ])("같은 이벤트의 조건만 바뀐 주소로 가면 새 조건으로 열리고 한 장이다: %s", async (_which, query, filters) => {
    await open(RESULT, {}, "/");
    await go(routes.event(RESULT));
    await pick("티어 구간", "신화+");
    expect(picked()).toEqual(["티어 구간, 신화+", "패치, 11월 11일 패치"]);
    await go(`${routes.event(RESULT)}${query}`);
    expect(heading("인기 급증")).toBeOnTheScreen();
    expect(picked()).toEqual(filters);
    await back();
    expect(view.getPathname()).toBe("/");
  });

  test("같은 화면의 주소만 다른 이벤트로 바뀌면 고른 구간이 남지 않는다", async () => {
    await open(RESULT, eventReplies(RANKED_ONLY));
    await pick("티어 구간", "신화+");
    await act(async () => router.setParams({ id: String(RANKED_ONLY) }));
    await wait(100);
    expect(heading("인기 급증")).toBeNull();
    expect(picked()).toEqual(["티어 구간, 트로피 1,000+", "패치, 11월 11일 패치"]);
  });
});

describe("다시 받기", () => {
  test.each([
    ["결과형", RESULT, [PATCHES, ...resultsOf(RESULT)]],
    ["순위형", RANK, [PATCHES, RANK_STATS]],
    ["모으지 않는 모드", UNSUPPORTED, []],
  ])("목록과 오가도 60초 안이면 묻지 않고 지났으면 지난 것만, 당기면 모두 한 번씩 묻는다: %s", async (_type, id, stats) => {
    await open(id, {}, routes.events());
    expect(requestsOf(api)).toEqual([ROTATION, RANKED].map(get));
    const enter = () => go(routes.event(id));
    // 목록이 받아 둔 둘은 다시 묻지 않는다
    expect(await asked(enter)).toEqual(gets(detailOf(id), ...stats));
    expect(await asked(back)).toEqual([]);
    expect(await asked(enter)).toEqual([]);
    await go(routes.search());
    expect(await asked(back)).toEqual([]);
    await go(routes.search());
    // 상세와 경쟁전 목록은 한 시간 동안 새것이다
    expect(await asked(() => pass(MINUTE))).toEqual([]);
    expect(await asked(back)).toEqual(gets(ROTATION, ...stats));
    expect(await asked(pull)).toEqual(gets(detailOf(id), ROTATION, RANKED, ...stats));
    // 목록의 둘은 상세가 함께 받았다
    expect(await asked(back)).toEqual([]);
    expect(await asked(pull)).toEqual(gets(ROTATION, RANKED));
    // 당긴 것은 가려진 통계도 낡게 한다. 볼 때 받는다
    expect(await asked(enter)).toEqual(gets(detailOf(id), ...stats));
  });
});

describe("이벤트", () => {
  test.each([["로테이션", RESULT, "인기 급증"], ["경쟁전 목록", RANKED_ONLY, "뜨거운 감자"]])("로테이션이나 경쟁전 목록에 있으면 상세를 기다리지 않는다: %s", async (_list, id, name) => {
    const detail = gate(() => Response.json(eventReplies(id)[detailOf(id)]));
    await open(id, { [detailOf(id)]: detail.reply });
    expect(heading(name)).toBeOnTheScreen();
    // 종류를 알아 거르기도 바로 서고 통계도 묻는다
    expect(picked()).toHaveLength(2);
    const asked = [detailOf(id), ROTATION, RANKED, PATCHES, ...resultsOf(id)].map(get);
    expect(requestsOf(api)).toEqual(asked);
    await detail.open();
    expect(heading(name)).toBeOnTheScreen();
    expect(requestsOf(api)).toEqual(asked);
  });

  test("상세만 받지 못해도 아는 이벤트면 보인다", async () => {
    await open(RESULT, { [detailOf(RESULT)]: () => status(500) });
    await wait(1_100);
    expect(heading("인기 급증")).toBeOnTheScreen();
    expect(heading(ERROR)).toBeNull();
  });

  test("모르는 이벤트를 받는 동안에는 이름도 표의 자리도 비워 두고 모으지 않는 모드라고 하지 않는다", async () => {
    const detail = gate(() => Response.json(PAST));
    await open(PAST.id, { [detailOf(PAST.id)]: detail.reply });
    expect(hero()).toBeBusy();
    expect(screen.queryAllByRole("heading")).toEqual([]);
    expect(picked()).toEqual([]);
    expect(screen.queryByTestId("loading-brawlers")).toBeNull();
    expect(shown(NO_STATS)).toBe(false);
    await detail.open();
    expect(heading("지난 맵")).toBeOnTheScreen();
    // 종류를 안 뒤에 패치를 묻는다
    await wait(100);
    // 지난 맵은 남은 시간도 칩도 없지만 통계는 본다
    expect([inHero(/ 남음$/), inHero(LIVE), inHero(RANKED_MAP)]).toEqual([false, false, false]);
    expect(picked()).toHaveLength(2);
  });

  test("모르는 이벤트를 받지 못하면 화면 전체가 오류다", async () => {
    await open(PAST.id, { [detailOf(PAST.id)]: () => status(500) });
    await wait(1_100);
    expect(heading(ERROR)).toBeOnTheScreen();
    replies[detailOf(PAST.id)] = PAST;
    await press("button", "다시 시도");
    await wait(100);
    expect(heading("지난 맵")).toBeOnTheScreen();
  });

  test("연결 없이 열면 연결 없음이고 이어지면 받는다", async () => {
    await open(PAST.id, { [detailOf(PAST.id)]: PAST }, "/");
    await connect(false);
    await go(routes.event(PAST.id));
    expect(heading(OFFLINE)).toBeOnTheScreen();
    await connect(true);
    await wait(100);
    expect(heading("지난 맵")).toBeOnTheScreen();
  });

  test("통계를 모으지 않는 모드는 통계도 패치도 묻지 않고 상태 칩이 없다", async () => {
    const event = eventReplies(UNSUPPORTED)[detailOf(UNSUPPORTED)];
    await open(UNSUPPORTED, { [RANKED]: { content: [event] } });
    expect(heading("대형 전투 분지")).toBeOnTheScreen();
    expect(shown(NO_STATS)).toBe(true);
    expect([inHero(/ 남음$/), inHero(LIVE), inHero(RANKED_MAP)]).toEqual([true, false, false]);
    expect(picked()).toEqual([]);
    expect(requestsOf(api)).toEqual([detailOf(UNSUPPORTED), ROTATION, RANKED].map(get));
  });

  test("모드가 없는 이벤트도 그렇다", async () => {
    await open(PAST.id, { [detailOf(PAST.id)]: { ...PAST, mode: null } });
    expect(heading("지난 맵")).toBeOnTheScreen();
    expect(inHero("이벤트")).toBe(true);
    expect(shown(NO_STATS)).toBe(true);
    expect(requestsOf(api)).toEqual([detailOf(PAST.id), ROTATION, RANKED].map(get));
  });

  test("남은 시간과 현재 진행 중이 함께 사라지고 경쟁전 맵은 남는다", async () => {
    await open(BOTH, { [ROTATION]: endingIn(BOTH, 70_000) });
    const look = () => [inHero(/ 남음$/), inHero(LIVE), inHero(RANKED_MAP)];
    expect(look()).toEqual([true, true, true]);
    const looks = new Set<string>();
    // 한 번에 보내면 조회의 상한 시간이 먼저 지난다
    for (let left = 120_000; left > 0; left -= 2_000) {
      await pass(2_000);
      looks.add(String(look()));
    }
    expect([...looks]).toEqual(["true,true,true", "false,false,true"]);
  });

  test("최근 검색에 있으면 고치고 없으면 더하지 않는다", async () => {
    await open(RESULT);
    expect(getRecents()).toEqual([]);
    await screen.unmount();
    addRecent({ type: "event", key: String(RESULT), name: "옛 이름", imageUrl: null, sub: "옛 모드" });
    addRecent({ type: "event", key: String(RANK), name: "플라잉 판타지", imageUrl: null, sub: "솔로 쇼다운" });
    await open(RESULT);
    expect(getRecents().map(({ name, imageUrl, sub }) => [name, imageUrl, sub])).toEqual([
      ["플라잉 판타지", null, "솔로 쇼다운"],
      ["인기 급증", "https://cdn.imstargg.com/event/mode/icon/5.webp", "브롤볼"],
    ]);
  });
});

describe.each([["결과형", RESULT, "인기 급증"], ["순위형", RANK, "플라잉 판타지"]])("거르기: %s", (_type, id, name) => {
  test("새 패치가 등록되면 고르지 않은 사람은 새 패치로 옮겨 가고, 고른 사람은 남는다", async () => {
    for (const [choose, patch] of [
      [async () => undefined, "패치, 12월 16일 패치"],
      [() => pick("패치", "11월 3일 패치"), "패치, 11월 3일 패치"],
    ] as const) {
      await open(id);
      await choose();
      replies[PATCHES] = NEXT_PATCHES;
      await go(routes.search());
      await pass(MINUTE);
      await back();
      expect(picked()).toEqual(["티어 구간, 트로피 1,000+", patch]);
      await screen.unmount();
    }
  });

  test("패치를 받는 동안에는 구간만 고를 수 있고 준비 중이라고 하지 않는다", async () => {
    const list = gate(() => Response.json(patches));
    await open(id, { [PATCHES]: list.reply });
    expect(picked()).toEqual(["티어 구간, 트로피 1,000+"]);
    expect(isWaiting()).toBe(true);
    expect(shown(PREPARING)).toBe(false);
    await list.open();
    expect(picked()).toHaveLength(2);
  });

  test("패치가 없으면 준비 중이고 연결이 끊겨도 그대로다", async () => {
    await open(id, { [PATCHES]: { content: [] } });
    expect(shown(PREPARING)).toBe(true);
    expect(picked()).toEqual([]);
    await connect(false);
    expect(shown(PREPARING)).toBe(true);
    expect(shown(OFFLINE)).toBe(false);
  });

  test("패치를 받지 못하면 그 카드만 실패다", async () => {
    await open(id, { [PATCHES]: () => status(500) });
    await wait(1_100);
    expect(heading(name)).toBeOnTheScreen();
    expect(shown(NOT_LOADED)).toBe(true);
    // 패치 셀렉트의 자리도 덩어리로 남지 않는다
    expect(picked()).toEqual(["티어 구간, 트로피 1,000+"]);
    expect(isWaiting()).toBe(false);
    // 고른 구간은 되살아난 뒤에도 남는다
    await pick("티어 구간", "신화+");
    const list = gate(() => Response.json(patches));
    replies[PATCHES] = list.reply;
    await press("button", "다시 시도");
    expect(shown(NOT_LOADED)).toBe(true);
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeBusy();
    await list.open();
    expect(shown(NOT_LOADED)).toBe(false);
    expect(picked()).toEqual(["티어 구간, 신화+", "패치, 11월 11일 패치"]);
  });

  test("연결이 끊겨 패치를 받지 못하면 연결 없음이고 이어지면 보인다", async () => {
    const list = gate(() => Response.json(patches));
    await open(id, { [PATCHES]: list.reply });
    await connect(false);
    expect(heading(name)).toBeOnTheScreen();
    expect(shown(OFFLINE)).toBe(true);
    await connect(true);
    expect(shown(OFFLINE)).toBe(false);
    await list.open();
    expect(picked()).toHaveLength(2);
  });
});
