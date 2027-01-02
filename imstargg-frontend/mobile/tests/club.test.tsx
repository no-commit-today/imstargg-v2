import clubs from "@fixtures/clubs.json";
import players from "@fixtures/players.json";
import tags from "@fixtures/tags.json";
import { focusManager, onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { Profiler } from "react";
import type { RenewalResponse, RenewalStatus } from "@/domains/renewal/dto";
import { markListOpen, takeListOpen } from "@/features/renewal/listOpen";
import * as format from "@/lib/format";
import { routes } from "@/lib/routes";
import { stripHash, toUrlPath } from "@/lib/tag";
import ClubRoute from "~/app/clubs/[tag]";
import { Text } from "~/ds/Text";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { addRecent, clearRecents, deleteRecent, getRecents } from "~/platform/recents";
import { mockApi, requestsOf } from "./setup/api";
import { layOutList } from "./setup/render";
import { clubReplies } from "./setup/replies";
import { goBack, openAt, press, wait } from "./setup/router";

const TAG = tags.clubOk;
const OTHER = tags.clubEmpty;
const clubOf = (tag: string) => clubs.content.find((club) => club.tag === tag)!;
/** 멤버 25명. */
const CLUB = clubOf(TAG);
const MEMBER = CLUB.members[0]!;

const PATH = `/v1/clubs/${toUrlPath(TAG)}`;
const PROFILE = `GET ${PATH}`;
const ASK = `GET ${PATH}/renewal`;
const REQUEST = `POST ${PATH}/renewal`;
/** 열 때마다 묻는 것. 글자의 차례다. */
const FIRST = [PROFILE, ASK];

const NOT_SAVED = "클럽 기록이 아직 없어요";
const LOAD = `${TAG} 클럽 불러오기`;
const LOADING = "불러오는 중…";
const NO_SUCH_TAG = "게임에 없는 클럽 태그예요";
const ERROR = "문제가 발생했어요";
const OFFLINE = "인터넷에 연결되지 않았어요";
const NEVER = "최근 업데이트 없음";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const status = (code: number) => new Response(null, { status: code });
type Reply = () => Response | Promise<Response>;
/** 답을 문으로 막아 두고 연다. */
function gate(reply: Reply) {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { reply: () => opened.then(reply), open: () => act(async () => open()) };
}

const NEW_NAME = "새 이름";
/** 서버에 태그마다 한 줄 있는 갱신 기록. 없으면 null 이다. */
let record: RenewalResponse | null;
/** 서버에 저장된 클럽. 없으면 null 이다. */
let saved: typeof CLUB | null;
const recordOf = (state: RenewalStatus, progressing: boolean, ago = 0): RenewalResponse => {
  const at = new Date(Date.now() - ago).toISOString();
  return { tag: TAG, status: state, progressing, canRenew: !progressing, requestedAt: at, executedAt: null, renewedAt: state === "COMPLETED" ? at : null };
};
const running = () => recordOf("EXECUTING", true);
/** 워커가 갱신을 끝낸다. 저장된 이름이 바뀐다. */
function finish(state: RenewalStatus = "COMPLETED") {
  record = recordOf(state, false);
  if (state === "COMPLETED") saved = { ...CLUB, name: NEW_NAME };
}
/** 아직 저장된 적 없는 클럽이다. */
const forget = () => void ([record, saved] = [null, null]);

const whenSaved = () => (saved ? Response.json(saved) : status(404));
const server = (): Record<string, object> => ({
  ...clubReplies(OTHER),
  [PROFILE]: whenSaved,
  [ASK]: () => (record ? Response.json(record) : status(404)),
  [REQUEST]: () => Response.json((record = running())),
});

/** 클럽 화면이 그려질 때마다 보인 것. 같은 것이 이어지면 하나로 적고, 읽을 수 없는 앱이 뜨는 동안의 것은 뺀다. */
let shown: string[];
let opened: boolean;
const look = () => {
  const button = (name: string) => screen.queryByRole("button", { name });
  if (heading(ERROR) || heading(OFFLINE)) return "실패";
  if (heading(NOT_SAVED)) return button(LOAD) ? "불러오기" : button(LOADING) ? LOADING : "없음";
  return heading(CLUB.name) || heading(NEW_NAME) ? "상세" : "덩어리";
};
const note = () => {
  if (!opened) return;
  const now = look();
  if (shown.at(-1) !== now) shown.push(now);
};
const Club = () => <Profiler id="club" onRender={note}><ClubRoute /></Profiler>;
/** 다른 화면을 대신한다. 뿌리 레이아웃과 클럽의 경로 파일은 진짜다. */
const Page = () => <ScreenScroll menu={null} head={<Text type="title-2" role="heading">다른 화면</Text>} />;
const ROUTES = { index: Page, search: Page, rankings: Page, "players/[tag]/index": Page, "clubs/[tag]": Club };

let replies: ReturnType<typeof server>;
let api: ReturnType<typeof mockApi>;
let view: Awaited<ReturnType<typeof openAt>>;
async function open(initialUrl: string = routes.club(TAG), change: Record<string, object> = {}) {
  replies = { ...server(), ...change };
  api = mockApi(replies);
  view = await openAt(ROUTES, initialUrl);
  opened = true;
  await wait(100);
}
const go = async (href: string) => {
  await act(async () => router.navigate(href));
  await wait(100);
};
/** 목록의 줄을 누른다. */
async function goFromList() {
  markListOpen("club", TAG);
  await go(routes.club(TAG));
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
  return requestsOf(api).slice(before).toSorted();
}
const heading = (name: string) => screen.queryByRole("heading", { name });
const scroll = () => screen.getByTestId("scroll");
const rows = () => screen.queryAllByRole("link", { name: /, 트로피 [\d,]+$/ });
const names = () => rows().map(({ props }) => (props.accessibilityLabel as string).split(", ")[0]);
/** 줄을 모두 그린다. */
async function drawAll() {
  await layOutList();
  await wait(300);
}
const pull = () => act(async () => void (await scroll().props.refreshControl.props.onRefresh()));
const connect = (on: boolean) => act(async () => onlineManager.setOnline(on));
/** 최근 검색의 이름과 그림. */
const recents = () => getRecents().map(({ key, name, imageUrl }) => [key, name, imageUrl]);
const PLAYER = players.content.find(({ tag }) => tag === MEMBER.tag)!;
const ELSE = { type: "player", key: PLAYER.tag, name: PLAYER.name, imageUrl: null, sub: PLAYER.tag } as const;

beforeEach(() => {
  clearRecents();
  [record, saved, shown, opened] = [recordOf("COMPLETED", false, 10 * MINUTE), CLUB, [], false];
});
afterEach(() => {
  takeListOpen("club", TAG);
  takeListOpen("player", MEMBER.tag);
});

describe("받기", () => {
  test("열면 클럽 하나와 갱신 상태를 부르고, 받기 전에도 태그가 보인다", async () => {
    const club = gate(whenSaved);
    await open(undefined, { [PROFILE]: club.reply });
    expect(screen.getByText(TAG)).toBeOnTheScreen();
    expect(look()).toBe("덩어리");
    await club.open();
    await wait(2_000);
    expect(heading(CLUB.name)).toBeOnTheScreen();
    expect(screen.getByText("25명")).toBeOnTheScreen();
    expect(screen.getByText("최근 업데이트: 10분 전")).toBeOnTheScreen();
    expect(requestsOf(api).toSorted()).toEqual(FIRST);
  });

  test("받아 둔 값은 먼저 보이고, 열 때마다 다시 받는다", async () => {
    await open("/");
    await go(routes.club(TAG));
    await back();
    shown = [];
    expect(await asked(() => go(routes.club(TAG)))).toEqual(FIRST);
    expect(shown).toEqual(["상세"]);
  });

  test.each([`/clubs/${stripHash(TAG)}`, `/clubs/${stripHash(TAG).toLowerCase()}`, `/clubs/%23${stripHash(TAG).toLowerCase()}`])("소문자이거나 `#` 이 없는 주소도 같은 클럽이다: %s", async (url) => {
    await open(url);
    expect(requestsOf(api).toSorted()).toEqual(FIRST);
    expect(heading(CLUB.name)).toBeOnTheScreen();
    expect(screen.getByText(TAG)).toBeOnTheScreen();
  });

  test.each(["/clubs/abc!", "/clubs/%23PO0L"])("`abc!` 는 아무것도 부르지 않고 불러오기가 없다: %s", async (url) => {
    await open(url);
    expect(heading(NO_SUCH_TAG)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /불러오기$/ })).toBeNull();
    expect(screen.getByRole("link", { name: "랭킹" })).not.toBeSelected();
    expect(scroll().props.refreshControl).toBeUndefined();
    expect(requestsOf(api)).toEqual([]);
  });

  test("당기면 새 이름이 보이고, 없음 화면도 당기면 다시 본다", async () => {
    await open();
    saved = { ...CLUB, name: NEW_NAME };
    expect(await asked(pull)).toEqual(FIRST);
    expect(heading(NEW_NAME)).toBeOnTheScreen();

    forget();
    await pull();
    await wait(100);
    expect(heading(NOT_SAVED)).toBeOnTheScreen();
    saved = CLUB;
    shown = [];
    expect(await asked(pull)).toEqual(expect.arrayContaining(FIRST));
    expect(heading(CLUB.name)).toBeOnTheScreen();
    expect(shown).toEqual(["불러오기", "상세"]);
  });
});

describe("갱신", () => {
  test("누르면 묻다가 끝나면 멈추고, 클럽을 다시 받아 새 이름이 보인다", async () => {
    await open();
    await press("button", "갱신");
    await wait(600);
    expect(screen.getByRole("button", { name: "갱신 중…" })).toBeBusy();
    finish();
    await wait(600);
    expect(screen.getByText("갱신했어요")).toBeOnTheScreen();
    expect(heading(NEW_NAME)).toBeOnTheScreen();
    expect(await asked(() => wait(5_000))).toEqual([]);
    expect([count(REQUEST), count(PROFILE)]).toEqual([1, 2]);
  });

  test("갱신을 누르고 묻는 3초 동안 다시 그린 줄이 없다", async () => {
    await open();
    await drawAll();
    expect(rows()).toHaveLength(15);
    const drawn = jest.spyOn(format, "formatNumber");
    // 물을 때마다 다른 답이다. 같은 답이면 화면이 다시 그려지지 않아 아무것도 보지 못한다
    replies[ASK] = () => Response.json({ ...running(), executedAt: new Date().toISOString() });
    await press("button", "갱신");
    const before = count(ASK);
    await wait(3_000);
    expect(screen.getByRole("button", { name: "갱신 중…" })).toBeOnTheScreen();
    expect(count(ASK)).toBeGreaterThanOrEqual(before + 5);
    expect(drawn.mock.calls.filter(([trophies]) => CLUB.members.some((one) => one.trophies === trophies))).toEqual([]);
  });
});

describe("없음", () => {
  beforeEach(forget);

  test("불러오기를 누르면 덩어리가 끼지 않고 상세가 된다", async () => {
    await open("/");
    await go(routes.club(TAG));
    await wait(3_000);
    expect(count(REQUEST)).toBe(0);
    await press("button", LOAD);
    await wait(1_000);
    finish();
    await wait(600);
    expect(shown).toEqual(["덩어리", "불러오기", LOADING, "상세"]);
    expect(count(REQUEST)).toBe(1);
  });

  test("목록에서 눌러 왔으면 POST 한 번, 이미 진행 중이면 POST 가 없다", async () => {
    await open("/");
    await goFromList();
    expect(look()).toBe(LOADING);
    finish();
    await wait(600);
    expect(shown).toEqual(["덩어리", LOADING, "상세"]);
    expect(count(REQUEST)).toBe(1);

    await back();
    [record, saved, shown] = [running(), null, []];
    await goFromList();
    expect(look()).toBe(LOADING);
    finish();
    await wait(600);
    expect(look()).toBe("상세");
    expect(shown).not.toContain("불러오기");
    expect(count(REQUEST)).toBe(1);
  });

  test("갱신 상태가 오기 전에는 없음 화면이 아니다", async () => {
    record = running();
    const renewal = gate(() => Response.json(record));
    await open("/", { [ASK]: renewal.reply });
    await goFromList();
    await wait(1_000);
    expect(shown).toEqual(["덩어리"]);
    expect(screen.getByText(TAG)).toBeOnTheScreen();
    await renewal.open();
    await wait(100);
    expect(shown).toEqual(["덩어리", LOADING]);
    expect(count(REQUEST)).toBe(0);
  });

  test("목록에서 눌렀다가 받기 전에 뒤로 간 태그를 검색에서 열면 누르기를 기다린다", async () => {
    const club = gate(() => status(404));
    await open("/", { [PROFILE]: club.reply });
    await goFromList();
    await back();
    replies[PROFILE] = whenSaved;
    await go(routes.club(TAG));
    await wait(1_000);
    expect(screen.getByRole("button", { name: LOAD })).toBeEnabled();
    expect(count(REQUEST)).toBe(0);
  });

  test("불러오기가 끝났는데 클럽을 못 받으면 다시 시도로 푼다", async () => {
    await open();
    await press("button", LOAD);
    replies[PROFILE] = () => status(500);
    finish();
    await wait(1_700);
    expect(heading(ERROR)).toBeOnTheScreen();
    const club = gate(whenSaved);
    replies[PROFILE] = club.reply;
    await press("button", "다시 시도");
    await wait(100);
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeBusy();
    await club.open();
    await wait(100);
    expect(look()).toBe("상세");
  });

  test("불러왔는데 게임에 없는 태그면 태그를 채운 칸이 뜬다", async () => {
    await open();
    await press("button", LOAD);
    finish("NOT_FOUND");
    await wait(700);
    expect(heading(NO_SUCH_TAG)).toBeOnTheScreen();
    expect(screen.getByRole("searchbox", { name: "클럽 태그" }).props.value).toBe(TAG);
  });

  test("없음 화면의 태그 찾는 법은 클럽 태그부터 연다", async () => {
    await open();
    await press("button", "태그 찾는 법");
    expect(screen.getByRole("radio", { name: "클럽 태그" })).toBeChecked();
  });
});

describe("실패", () => {
  test("503 이면 오류이고 다시 시도로 이어진다", async () => {
    await open(undefined, { [PROFILE]: () => status(503) });
    await wait(1_100);
    expect(heading(ERROR)).toBeOnTheScreen();
    const club = gate(whenSaved);
    replies[PROFILE] = club.reply;
    await press("button", "다시 시도");
    expect(heading(ERROR)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeBusy();
    await club.open();
    await wait(100);
    expect(look()).toBe("상세");
  });

  test("연결이 없으면 연결 없음이고 돌아오면 저절로 받는다", async () => {
    await open("/");
    await connect(false);
    await go(routes.club(TAG));
    expect(heading(OFFLINE)).toBeOnTheScreen();
    expect(requestsOf(api)).toEqual([]);
    await connect(true);
    await wait(100);
    expect(look()).toBe("상세");
  });

  test("없는 것만 알고 연결이 끊기면 덩어리가 아니라 연결 없음이다", async () => {
    forget();
    const renewal = gate(() => status(404));
    await open(undefined, { [ASK]: renewal.reply });
    expect(look()).toBe("덩어리");
    // 답이 오기 전에 떠나면 받던 것이 취소된다
    await go(routes.search());
    await connect(false);
    await back();
    expect(heading(OFFLINE)).toBeOnTheScreen();
    replies[ASK] = () => status(404);
    await connect(true);
    await wait(100);
    expect(look()).toBe("불러오기");
  });

  test("없는 클럽인데 갱신 상태를 받지 못하면 없다고 하지 않는다", async () => {
    forget();
    await open("/", { [ASK]: () => status(500) });
    await goFromList();
    await wait(1_100);
    expect(shown).toEqual(["덩어리", "실패"]);
    replies[ASK] = () => status(404);
    await press("button", "다시 시도");
    await wait(100);
    expect(heading(NOT_SAVED)).toBeOnTheScreen();
  });

  test("받은 뒤의 503 은 화면을 덮지 않는다", async () => {
    await open();
    for (const line of FIRST) replies[line] = () => status(503);
    await pull();
    await wait(1_100);
    expect(heading(CLUB.name)).toBeOnTheScreen();
    expect(rows()).not.toHaveLength(0);
    expect(screen.getByText("최근 업데이트: 10분 전")).toBeOnTheScreen();
  });

  test("갱신 상태만 실패하면 멤버가 보이고 '최근 업데이트 없음' 이라 하지 않는다", async () => {
    await open(undefined, { [ASK]: () => status(503) });
    await wait(1_100);
    expect(rows()).not.toHaveLength(0);
    expect(screen.getByRole("button", { name: "갱신" })).toBeEnabled();
    expect(screen.queryByText(NEVER)).toBeNull();
    // 정말 갱신한 적이 없으면 그렇게 말한다
    replies[ASK] = () => status(404);
    await pull();
    await wait(100);
    expect(screen.getByText(NEVER)).toBeOnTheScreen();
  });
});

describe("이동", () => {
  test("멤버를 한 박자에 두 번 눌러도 플레이어는 한 장이고, `takeListOpen` 이 참이다", async () => {
    await open();
    const row = screen.getByRole("link", { name: new RegExp(`^${MEMBER.name}, `) });
    await act(async () => {
      await fireEvent.press(row);
      await fireEvent.press(row);
    });
    expect(view.getPathname()).toBe(`/players/${MEMBER.tag}`);
    expect(takeListOpen("player", MEMBER.tag)).toBe(true);
    await back();
    expect(view.getPathname()).toBe(`/clubs/${TAG}`);
  });

  test("진행 중인 갱신을 두고 멤버로 가면 묻지 않고, 돌아오면 이어 묻는다", async () => {
    await open();
    await press("button", "갱신");
    await wait(700);
    await press("link", new RegExp(`^${MEMBER.name}, `));
    await wait(100);
    expect(await asked(() => wait(3_000))).toEqual([]);
    const before = count(ASK);
    await back();
    await wait(1_100);
    expect(count(ASK)).toBeGreaterThanOrEqual(before + 2);
    finish();
    await wait(600);
    expect(heading(NEW_NAME)).toBeOnTheScreen();
  });

  test("돌아와도 정렬과 편 것이 남는다", async () => {
    await open();
    await drawAll();
    await press("button", "역할 정렬");
    await press("button", "더 보기");
    await wait(300);
    const before = names();
    expect([before.length, before[0]]).toEqual([25, MEMBER.name]);
    await press("link", new RegExp(`^${MEMBER.name}, `));
    await wait(100);
    await back();
    expect(names()).toEqual(before);
    expect(screen.queryByRole("button", { name: "더 보기" })).toBeNull();
    expect(screen.getByRole("button", { name: "역할 정렬, 내림차순" })).toBeOnTheScreen();
  });

  test("랭킹 메뉴가 켜져 있고 누르면 랭킹이다", async () => {
    await open();
    expect(screen.getByRole("link", { name: "랭킹" })).toBeSelected();
    await press("link", "랭킹");
    await wait(100);
    expect(view.getPathname()).toBe("/rankings");
  });

  test("같은 화면에서 태그만 바뀌면 앞 클럽의 정렬이 남지 않는다", async () => {
    await open();
    await press("radio", "트로피 분포");
    await act(async () => router.setParams({ tag: OTHER }));
    await wait(100);
    expect(heading(clubOf(OTHER).name)).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: "멤버" })).toBeChecked();
  });
});

describe("그 밖", () => {
  test("한 시간 뒤 앱으로 돌아오면 '10분 전' 이 '1시간 전' 이다", async () => {
    await open();
    expect(screen.getByText("최근 업데이트: 10분 전")).toBeOnTheScreen();
    await act(async () => focusManager.setFocused(false));
    expect(await asked(() => act(async () => void (await jest.advanceTimersByTimeAsync(HOUR))))).toEqual([]);
    expect(await asked(() => act(async () => focusManager.setFocused(true)))).toEqual(FIRST);
    expect(screen.getByText("최근 업데이트: 1시간 전")).toBeOnTheScreen();
  });

  test("최근 검색에 있는 클럽은 이름과 배지만 바뀌고, 없으면 더하지 않는다", async () => {
    addRecent(ELSE);
    await open("/");
    await go(routes.club(TAG));
    expect(recents()).toEqual([[ELSE.key, ELSE.name, null]]);
    await back();
    addRecent({ type: "club", key: TAG, name: "옛 이름", imageUrl: null, sub: "옛 글" });
    addRecent(ELSE);
    await go(routes.club(TAG));
    expect(recents()).toEqual([[ELSE.key, ELSE.name, null], [TAG, CLUB.name, CLUB.badgeImageUrl]]);
    expect(getRecents()[1]!.sub).toBe("옛 글");
  });

  test("불러오기를 눌러 온 클럽은 최근 검색의 맨 앞에 남고, 목록에서 열어 저절로 불러온 클럽은 남지 않는다", async () => {
    forget();
    addRecent(ELSE);
    await open("/");
    await goFromList();
    finish();
    await wait(700);
    expect(look()).toBe("상세");
    expect(recents()).toEqual([[ELSE.key, ELSE.name, null]]);

    await back();
    forget();
    await go(routes.club(TAG));
    await press("button", LOAD);
    // 나갔다가 끝나기 전에 다시 열어도 남는다
    await back();
    await go(routes.club(TAG));
    finish();
    await wait(700);
    expect(recents()).toEqual([[TAG, NEW_NAME, CLUB.badgeImageUrl], [ELSE.key, ELSE.name, null]]);
    expect(getRecents()[0]).toMatchObject({ type: "club", sub: TAG });

    // 다녀와도 다시 더하지 않는다
    await go(routes.search());
    deleteRecent("club", TAG);
    await back();
    expect(recents()).toEqual([[ELSE.key, ELSE.name, null]]);
  });
});
