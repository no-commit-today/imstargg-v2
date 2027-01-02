import colt from "@fixtures/brawlers/16000001.json";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { Platform } from "react-native";
import { takeListOpen } from "@/features/renewal/listOpen";
import { buildQuery } from "@/lib/http/client";
import { routes } from "@/lib/routes";
import { toUrlPath } from "@/lib/tag";
import BrawlerRoute from "~/app/brawlers/[id]";
import ClubRoute from "~/app/clubs/[tag]";
import PlayerRoute from "~/app/players/[tag]/index";
import RankingsRoute from "~/app/rankings";
import BrawlerRankingRoute from "~/app/rankings/brawlers";
import ClubRankingRoute from "~/app/rankings/clubs";
import { Text } from "~/ds/Text";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { clearRecents, getRecents } from "~/platform/recents";
import { mockApi, requestsOf } from "./setup/api";
import { rankingsReplies } from "./setup/replies";
import { goBack, openAt, press, wait } from "./setup/router";

const COLT = colt.brawler.id;
const PLAYERS = "/v1/ranking/players?country=global";
const [CLUBS, KOREAN_CLUBS] = ["global", "kr"].map((country) => `/v1/ranking/clubs?country=${country}`) as [string, string];
const get = (path: string) => `GET ${path}`;
const status = (code: number) => () => new Response(null, { status: code });

type Rows = { content: { tag?: string; player?: { tag: string } }[] };
/** 이 랭킹의 첫 줄의 태그. */
const firstTag = (path: string) => {
  const [first] = (rankingsReplies()[path] as Rows).content;
  return first!.player?.tag ?? first!.tag!;
};
const [PLAYER, CLUB] = [firstTag(PLAYERS), firstTag(CLUBS)];

/** 저장된 적 없는 대상. 갱신을 요청하면 받아 준다. */
function unsaved(path: string, tag: string): Record<string, object> {
  return {
    [path]: status(404),
    [`${path}/renewal`]: status(404),
    [`POST ${path}/renewal`]: { tag, status: "PENDING", progressing: true, canRenew: false, requestedAt: new Date().toISOString(), executedAt: null, renewedAt: null },
  };
}
const [PLAYER_PATH, CLUB_PATH] = [`/v1/players/${toUrlPath(PLAYER)}`, `/v1/clubs/${toUrlPath(CLUB)}`];
const server = (): Record<string, object> => ({
  ...rankingsReplies(),
  ...unsaved(PLAYER_PATH, PLAYER),
  [`${PLAYER_PATH}/battles?offset=0&limit=25`]: status(404),
  [`${PLAYER_PATH}/brawlers`]: status(404),
  [`/v1/statistics/players/${toUrlPath(PLAYER)}/percentile`]: status(404),
  ...unsaved(CLUB_PATH, CLUB),
  // 콜트의 상세. 패치가 없으면 통계를 묻지 않는다
  [`/v1/brawlers/${COLT}`]: colt,
  [`/v1/brawlers/${COLT}/info`]: status(404),
  "/v1/statistics/patches": { content: [] },
  "/v1/events/rotation": { content: [] },
  [`/v1/statistics/brawler/item/ownership${buildQuery({ brawlerId: COLT, trophyRange: "TROPHY_1000_PLUS" })}`]: status(404),
});

/** 다른 화면을 대신한다. 뿌리 레이아웃과 경로 파일은 진짜다. */
const Page = () => <ScreenScroll menu={null} head={<Text type="title-2" role="heading">다른 화면</Text>} />;
const ROUTES = {
  index: Page,
  search: Page,
  "brawlers/[id]": BrawlerRoute,
  "rankings/index": RankingsRoute,
  "rankings/clubs": ClubRankingRoute,
  "rankings/brawlers": BrawlerRankingRoute,
  "players/[tag]/index": PlayerRoute,
  "clubs/[tag]": ClubRoute,
};

let api: ReturnType<typeof mockApi>;
let view: Awaited<ReturnType<typeof openAt>>;
async function open(initialUrl: string) {
  api = mockApi(server());
  view = await openAt(ROUTES, initialUrl);
  await wait(300);
}
const go = async (href: string) => {
  await act(async () => router.navigate(href));
  await wait(300);
};
const back = async () => {
  expect(await goBack()).toBe(true);
  await wait(300);
};
const goTo = async (tab: string) => {
  await press("tab", tab);
  await wait(200);
};
async function choose(label: string, option: string) {
  await act(async () => void (await fireEvent.press(screen.getByRole("combobox", { name: new RegExp(`^${label}, `) }))));
  await act(async () => void (await fireEvent.press(within(screen.getByTestId("float")).getByRole("radio", { name: option }))));
  await wait(200);
}
/** 그 일로 새로 보낸 요청. */
async function asked(work: () => Promise<unknown>) {
  const before = requestsOf(api).length;
  await work();
  return requestsOf(api).slice(before);
}

const currentTab = () => screen.queryByRole("tab", { selected: true })?.props.accessibilityLabel;
const chosen = () => screen.queryAllByRole("combobox").map(({ props }): string => props.accessibilityLabel);
/** 보이는 줄이 누구의 것인가('한국 콜트'). */
const shown = () => [...new Set(screen.queryAllByRole("link", { name: /^\d+위, / }).map(({ props }) => /(글로벌|한국|일본) \D+(?=\d)/.exec(props.accessibilityLabel)?.[0]))];

beforeEach(() => {
  jest.replaceProperty(Platform, "OS", "android");
  clearRecents();
});
afterEach(() => {
  takeListOpen("player", PLAYER);
  takeListOpen("club", CLUB);
});

test.each([
  [routes.rankings(), "플레이어", "글로벌 플레이어"],
  [routes.clubRankings(), "클럽", "글로벌 클럽"],
  [routes.brawlerRankings(), "브롤러별", "글로벌 쉘리"],
])("%s 는 제 탭으로 열리고 랭킹 메뉴가 켜진다", async (path, tab, rows) => {
  await open(path);
  expect([currentTab(), shown()]).toEqual([tab, [rows]]);
  expect(screen.getByRole("link", { name: "랭킹", selected: true })).toBeOnTheScreen();
});

test("상세의 전체 랭킹은 그 브롤러와 국가로 열리고, 뒤로 가면 상세다", async () => {
  await open(routes.brawler(COLT));
  await press("button", "콜트 랭킹 TOP 5");
  await wait(200);
  await choose("국가", "한국");
  // 상세에서 받은 랭킹을 다시 묻지 않는다
  expect(await asked(async () => {
    await press("link", "전체 랭킹");
    await wait(300);
  })).toEqual([get("/v1/brawlers")]);
  expect([view.getPathname(), currentTab(), chosen(), shown()]).toEqual([routes.brawlerRankings(), "브롤러별", ["국가, 한국", "브롤러, 콜트"], ["한국 콜트"]]);
  await back();
  expect(view.getPathname()).toBe(routes.brawler(COLT));
});

test.each(["?brawler=99&country=xx", "?brawler=16000001a", "?brawler=&country=", ""])("모르는 브롤러와 국가는 첫 브롤러와 글로벌이다: %s", async (query) => {
  await open(`${routes.brawlerRankings()}${query}`);
  expect([chosen(), shown()]).toEqual([["국가, 글로벌", "브롤러, 쉘리"], ["글로벌 쉘리"]]);
});

test.each([
  ["둘 다", "?brawler=16000000", ["국가, 글로벌", "브롤러, 쉘리"], "글로벌 쉘리"],
  ["브롤러만", "?brawler=16000000&country=kr", ["국가, 한국", "브롤러, 쉘리"], "한국 쉘리"],
  ["국가만", `?brawler=${COLT}`, ["국가, 글로벌", "브롤러, 콜트"], "글로벌 콜트"],
])("열린 화면의 주소가 바뀌면 새 브롤러와 국가로 선다: %s", async (_which, query, filters, rows) => {
  await open(routes.home());
  await go(`${routes.brawlerRankings()}?brawler=${COLT}&country=kr`);
  expect(chosen()).toEqual(["국가, 한국", "브롤러, 콜트"]);
  await choose("국가", "일본");
  await go(`${routes.brawlerRankings()}${query}`);
  expect([chosen(), shown()]).toEqual([filters, [rows]]);
  // 새로 쌓이지 않았다
  await back();
  expect(view.getPathname()).toBe(routes.home());
});

test("줄을 누르면 저장된 적 없는 플레이어와 클럽을 저절로 불러온다", async () => {
  await open(routes.rankings());
  for (const [tab, name, tag, path, url] of [
    ["플레이어", /글로벌 플레이어1,/, PLAYER, PLAYER_PATH, routes.player(PLAYER)],
    ["클럽", /글로벌 클럽1,/, CLUB, CLUB_PATH, routes.club(CLUB)],
  ] as const) {
    await goTo(tab);
    const requests = await asked(async () => {
      await press("link", name);
      await wait(500);
    });
    expect([view.getPathname(), requests.filter((line) => line.startsWith("POST"))]).toEqual([decodeURIComponent(url), [`POST ${path}/renewal`]]);
    expect(screen.getByText(tag)).toBeOnTheScreen();
    await back();
    expect([view.getPathname(), currentTab()]).toEqual([routes.rankings(), tab]);
  }
  // 랭킹에서 연 것은 최근 검색에 더하지 않는다
  expect(getRecents()).toEqual([]);
});

test("다녀와도 탭과 국가가 남고 60초 안이면 묻지 않는다", async () => {
  await open(routes.rankings());
  await goTo("클럽");
  await choose("국가", "한국");
  await go(routes.search());
  expect(await asked(back)).toEqual([]);
  expect([view.getPathname(), currentTab(), chosen(), shown()]).toEqual([routes.rankings(), "클럽", ["국가, 한국"], ["한국 클럽"]]);
  await go(routes.search());
  await act(async () => void (await jest.advanceTimersByTimeAsync(60_000)));
  expect(await asked(back)).toEqual([get(KOREAN_CLUBS)]);
  expect(shown()).toEqual(["한국 클럽"]);
});

test("뒤로 가면 탭이 아니라 앞 화면이다", async () => {
  await open(routes.home());
  await press("link", "랭킹");
  await wait(300);
  await goTo("클럽");
  await goTo("브롤러별");
  await back();
  expect(view.getPathname()).toBe(routes.home());
  expect(await goBack()).toBe(false);
});
