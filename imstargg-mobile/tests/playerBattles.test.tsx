import battles from "@fixtures/player-battles.json";
import players from "@fixtures/players.json";
import tags from "@fixtures/tags.json";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { Profiler } from "react";
import { Platform } from "react-native";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { routes } from "@/lib/routes";
import { toUrlPath } from "@/lib/tag";
import PlayerRoute from "~/app/players/[tag]/index";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { mockApi, requestsOf } from "./setup/api";
import { playerReplies } from "./setup/replies";
import { goBack, openAt, press, wait } from "./setup/router";

const TAG = tags.playerOk;
/** 첫 전투에서 만난 플레이어. */
const OTHER = tags.pool01;
const nameOf = (tag: string) => players.content.find((player) => player.tag === tag)!.name;
const pathOf = (tag: string) => `/v1/players/${toUrlPath(tag)}`;
const battlesOf = (tag: string, offset = 0) => `${pathOf(tag)}/battles?offset=${offset}&limit=25`;
const EMPTY = "전투 기록이 없어요. 전적 갱신을 눌러 주세요";

const notFound = () => new Response(null, { status: 404 });
/** 답을 문으로 막아 두고 연다. */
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

/** 플레이어 화면이 그려질 때마다의 글. 가려진 화면의 것은 빼고 센다. */
let drawn: string[];
let opened = false;
const look = () => screen.getAllByTestId("scroll").flatMap((one) => one.queryAll(({ type }) => type === "Text").map(({ children }) => children.join("")));
const Recorded = () => <Profiler id="player" onRender={() => void (opened && drawn.push(...look()))}><PlayerRoute /></Profiler>;
const ROUTES = { index: () => <ScreenScroll menu={null} />, "players/[tag]/index": Recorded };

let replies: Record<string, object>;
let api: ReturnType<typeof mockApi>;
let view: Awaited<ReturnType<typeof openAt>>;
async function open(change: Record<string, object> = {}) {
  replies = { ...playerReplies(OTHER), ...playerReplies(TAG), [battlesOf(TAG, 25)]: { content: battles.content.slice(25), hasNext: false }, ...change };
  api = mockApi(replies);
  [drawn, opened] = [[], false];
  view = await openAt(ROUTES, routes.player(TAG));
  opened = true;
  await wait(100);
}
const count = (line: string) => requestsOf(api).filter((one) => one === line).length;
const heading = (name: string) => screen.queryByRole("heading", { name });
/** 줄의 버튼. */
const row = (i: number) => within(screen.getAllByTestId("battle")[i]!).getAllByRole("button")[0]!;
const otherLink = () => screen.getByRole("link", { name: new RegExp(`^${nameOf(OTHER)}, `) });

beforeEach(() => void jest.replaceProperty(Platform, "OS", "android"));
afterEach(() => onlineManager.setOnline(true));

test("받아 둔 전투를 나중에 연결 없이 열어도 몇 분 전은 연 시각으로 센다", async () => {
  const battleTime = new Date(Date.now() - 7 * 60_000).toISOString();
  await open({ [battlesOf(TAG)]: { content: [{ ...battles.content[0]!, battleTime }], hasNext: false } });
  expect(row(0)).toHaveAccessibleName(/, 7분 전, /);
  await act(async () => router.navigate("/"));
  await act(async () => void (await jest.advanceTimersByTimeAsync(40 * 60_000)));
  await act(async () => onlineManager.setOnline(false));
  await act(async () => router.navigate(routes.player(TAG)));
  await wait(100);
  expect(row(0)).toHaveAccessibleName(/, 47분 전, /);
});

test("다른 플레이어를 한 박자에 두 번 눌러도 한 장이고, 뒤로 가면 펼친 줄이 그대로다", async () => {
  await open();
  await fireEvent.press(row(0));
  await fireEvent.press(row(1));
  const link = otherLink();
  await act(async () => {
    await fireEvent.press(link);
    await fireEvent.press(link);
  });
  await wait(100);
  expect(view.getPathname()).toBe(`/players/${OTHER}`);
  expect(heading(nameOf(OTHER))).toBeOnTheScreen();
  // 앞 플레이어에서 펼친 줄이 넘어오지 않는다
  expect(row(0)).toBeCollapsed();

  expect(await goBack()).toBe(true);
  await wait(100);
  expect(view.getPathname()).toBe(`/players/${TAG}`);
  expect([0, 1, 2].map((i) => row(i).props.accessibilityState.expanded)).toEqual([true, true, false]);
  expect(count(`GET ${battlesOf(TAG)}`)).toBe(1);
});

test("저장된 적 없는 플레이어를 누르면 갱신을 한 번 요청하고, 그동안 '전투 기록이 없어요' 가 비치지 않는다", async () => {
  const [path, asked] = [pathOf(OTHER), `${pathOf(OTHER)}/renewal`];
  const saved = playerReplies(OTHER);
  const never = Object.fromEntries(Object.keys(saved).filter((one) => one.startsWith(path) || one.includes(`/players/${toUrlPath(OTHER)}/`)).map((one) => [one, notFound]));
  // 전투의 404 가 먼저 오고, 프로필과 갱신 상태가 차례로 온다
  const [profile, renewal] = [gate(notFound), gate(notFound)];
  const running = { ...(saved[asked] as RenewalResponse), status: "EXECUTING", progressing: true, canRenew: false, renewedAt: null };
  await open({ ...never, [path]: profile.reply, [asked]: renewal.reply, [`POST ${asked}`]: running });
  await fireEvent.press(row(0));
  await fireEvent.press(otherLink());
  await wait(100);
  expect(count(`GET ${battlesOf(OTHER)}`)).toBe(1);
  expect(screen.getByTestId("loading-battles")).toBeOnTheScreen();
  await profile.open();
  expect(screen.getByTestId("loading-battles")).toBeOnTheScreen();
  await renewal.open();
  expect(screen.getByRole("button", { name: "불러오는 중…" })).toBeBusy();
  expect(count(`POST ${asked}`)).toBe(1);

  // 워커가 갱신을 끝낸다. 전투는 프로필보다 늦게 온다
  const fresh = gate(() => Response.json(saved[battlesOf(OTHER)]));
  Object.assign(replies, saved, { [battlesOf(OTHER)]: fresh.reply });
  await wait(600);
  expect(heading(nameOf(OTHER))).toBeOnTheScreen();
  expect(screen.getByTestId("loading-battles")).toBeOnTheScreen();
  await fresh.open();
  expect(screen.getAllByTestId("battle").length).toBeGreaterThan(0);
  expect(drawn).not.toContain(EMPTY);
  expect(drawn).toContain("최근 전투");
  expect(count(`POST ${asked}`)).toBe(1);
});

test("배틀과 브롤러 탭을 오가도 전투를 다시 받지 않고, 화면을 새로 열면 받는다", async () => {
  await open();
  await press("button", "더 보기");
  await wait(100);
  expect(screen.getByText("더 이상 기록이 없어요")).toBeOnTheScreen();
  await fireEvent.press(row(0));
  const asked = () => requestsOf(api).filter((line) => line.includes("/battles?"));
  const before = asked();
  await press("tab", /^브롤러/);
  await wait(100);
  expect(screen.queryAllByTestId("battle")).toEqual([]);
  expect(screen.queryByText("더 이상 기록이 없어요")).toBeNull();
  await press("tab", "배틀");
  await wait(100);
  expect(asked()).toEqual(before);
  // 웹처럼 더 본 줄은 남고 펼친 줄은 접힌다
  expect(screen.getByText("더 이상 기록이 없어요")).toBeOnTheScreen();
  expect(row(0)).toBeCollapsed();

  await act(async () => router.navigate(routes.player(OTHER)));
  await wait(100);
  await act(async () => router.navigate(routes.player(TAG)));
  await wait(100);
  expect(count(`GET ${battlesOf(TAG)}`)).toBe(2);
});
