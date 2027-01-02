import brawlers from "@fixtures/brawlers.json";
import info from "@fixtures/brawler-info.json";
import colt from "@fixtures/brawlers/16000001.json";
import bull from "@fixtures/brawlers/16000002.json";
import enemies from "@fixtures/statistics/enemy/16000001.json";
import pairs from "@fixtures/statistics/pair/16000001.json";
import rankedEvents from "@fixtures/events/ranked.json";
import rankings from "@fixtures/rankings/brawlers.json";
import eventResult from "@fixtures/statistics/event/16000001.json";
import ownership from "@fixtures/statistics/item-ownership/16000001.json";
import patches from "@fixtures/statistics/patches.json";
import result from "@fixtures/statistics/result-all.json";
import trios from "@fixtures/statistics/trio/16000001.json";
import { onlineManager, useQuery } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { brawlerQueries } from "@/domains/brawler/queries";
import { STATS_TIER_RANGES, type BrawlerTrophyRange, type StatsTierRange } from "@/domains/statistics/ranges";
import { takeListOpen } from "@/features/renewal/listOpen";
import { buildQuery } from "@/lib/http/client";
import { routes } from "@/lib/routes";
import BrawlerRoute from "~/app/brawlers/[id]";
import EventRoute from "~/app/events/[id]";
import { Text } from "~/ds/Text";
import { colors } from "~/ds/tokens";
import { ScreenScroll } from "~/features/screen/ScreenScroll";
import { addRecent, clearRecents, getRecents } from "~/platform/recents";
import { mockApi, requestsOf } from "./setup/api";
import { eventReplies, homeReplies } from "./setup/replies";
import { goBack, openAt, press, wait } from "./setup/router";

const { id: ID, portraitImageUrl: PORTRAIT } = colt.brawler;
const DETAIL = `GET /v1/brawlers/${ID}`;
const INFO = `${DETAIL}/info`;
const LIST = "GET /v1/brawlers";
const PATCHES = "GET /v1/statistics/patches";
const [LATEST, PREVIOUS] = patches.content.map(({ patchDate }) => patchDate) as [string, string];
const statsOf = (tierRange: StatsTierRange = "TROPHY_1000_PLUS", patchDate = LATEST) => `GET /v1/statistics/brawler/result${buildQuery({ tierRange, patchDate })}`;
/** 새로 등록될 패치. */
const NEXT = "2026-12-16";
const MATCHUPS = { enemy: enemies, pair: pairs, trio: trios };
const matchupOf = (kind: keyof typeof MATCHUPS, tierRange: StatsTierRange = "TROPHY_1000_PLUS", patchDate = LATEST, brawlerId = ID) =>
  `GET /v1/statistics/brawler/${kind}/result${buildQuery({ brawlerId, tierRange, patchDate })}`;
/** 이기는 법의 답. 어느 구간과 패치에서나 같다. */
const matchups = (id: number) =>
  Object.fromEntries(
    [LATEST, PREVIOUS, NEXT].flatMap((patchDate) =>
      STATS_TIER_RANGES.flatMap((tierRange) => (["enemy", "pair", "trio"] as const).map((kind) => [matchupOf(kind, tierRange, patchDate, id), MATCHUPS[kind]])),
    ),
  );
const [ROTATION, RANKED] = ["GET /v1/events/rotation", "GET /v1/events/ranked"];
const eventsOf = (tierRange: StatsTierRange = "TROPHY_1000_PLUS", patchDate = LATEST) => `GET /v1/statistics/brawler/event/result${buildQuery({ brawlerId: ID, tierRange, patchDate })}`;
const ownershipOf = (trophyRange: BrawlerTrophyRange = "TROPHY_1000_PLUS") => `GET /v1/statistics/brawler/item/ownership${buildQuery({ brawlerId: ID, trophyRange })}`;
const FIRST = [PATCHES, INFO, DETAIL, statsOf(), matchupOf("enemy"), matchupOf("pair"), eventsOf(), ROTATION, ownershipOf()];

const NO_BRAWLER = "브롤러를 찾을 수 없어요";
const ERROR = "문제가 발생했어요";
const OFFLINE = "인터넷에 연결되지 않았어요";
const NOT_LOADED = "통계를 불러오지 못했어요";
const PREPARING = "통계를 준비하고 있어요";
const INSUFFICIENT = "데이터가 부족해요";
const SECTIONS = ["이기는 법", "잘 맞는 이벤트", "빌드"];
const MINUTE = 60_000;

const status = (code: number) => new Response(null, { status: code });
/** 답을 문으로 막아 둔다. */
function gate(reply: () => Response) {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { reply: () => opened.then(reply), open: () => act(async () => open()) };
}

/** 이 브롤러의 줄만 바꾼 1인 통계. */
const statsWith = (change: object) => ({ ...result, items: result.items.map((item) => (item.brawler.id === ID ? { ...item, ...change } : item)) });
const server = (): Record<string, object> => ({
  [DETAIL]: colt,
  [INFO]: info,
  [LIST]: brawlers,
  [PATCHES]: patches,
  [statsOf()]: result,
  [statsOf("TROPHY_1500_PLUS")]: statsWith({ winRate: 0.515 }),
  [statsOf("RANKED_MYTHIC_PLUS")]: statsWith({ winRate: 0.601, banRate: 0.041 }),
  [statsOf("TROPHY_1000_PLUS", PREVIOUS)]: statsWith({ winRate: 0.444 }),
  [statsOf("RANKED_MYTHIC_PLUS", PREVIOUS)]: statsWith({ winRate: 0.555, banRate: 0.038 }),
  ...matchups(ID),
  [ROTATION]: homeReplies()["/v1/events/rotation"]!,
  [RANKED]: rankedEvents,
  ...Object.fromEntries([LATEST, PREVIOUS, NEXT].flatMap((patchDate) => STATS_TIER_RANGES.map((tierRange) => [eventsOf(tierRange, patchDate), eventResult]))),
  [ownershipOf()]: ownership,
});

/** 다른 화면을 대신한다. 뿌리 레이아웃과 상세의 경로 파일은 진짜다. */
const Page = () => <ScreenScroll menu={null} head={<Text type="title-2" role="heading">다른 화면</Text>} />;
/** 홈처럼 브롤러 목록을 받아 둔 화면. */
const Listed = () => {
  useQuery(brawlerQueries.list());
  return <Page />;
};
const ROUTES = { index: Page, search: Page, "brawlers/index": Page, "brawlers/[id]": BrawlerRoute, "events/[id]": Page, "players/[tag]": Page, "rankings/brawlers": Page };

let replies: ReturnType<typeof server>;
let api: ReturnType<typeof mockApi>;
let view: Awaited<ReturnType<typeof openAt>>;
async function open(initialUrl: string = routes.brawler(ID), change: Record<string, object> = {}, pages: Partial<typeof ROUTES> = {}) {
  replies = { ...server(), ...change };
  api = mockApi(replies);
  view = await openAt({ ...ROUTES, ...pages }, initialUrl);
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
  await wait(100);
  return requestsOf(api).slice(before);
}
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
const infoButton = () => screen.queryByRole("button", { name: "콜트 정보" });
const picked = () => within(screen.getByTestId("screen-head")).queryAllByRole("combobox").map(({ props }) => props.accessibilityLabel);
const card = () => screen.getByTestId("key-card");
/** 지표 카드의 것. 받지 못한 카드마다 하나씩 있다. */
const again = () => within(card()).getByRole("button", { name: "다시 시도" });
const pressAgain = () => act(async () => void (await fireEvent.press(again())));
const shows = (text: string) => expect(card()).toHaveTextContent(new RegExp(text.replace(/[+.]/g, "\\$&")));
/** 이 안의 덩어리마다의 색. 아직 보이지 않으면 undefined 다. */
const blocks = (inside = card()) =>
  inside
    .queryAll(({ type, props, children }) => type === "View" && !children.length && props["aria-hidden"] === true)
    .map(({ props }) => StyleSheet.flatten(props.style).backgroundColor);
const portraits = () => scroll().queryAll(({ type, props }) => type.includes("ExpoImage") && props.recyclingKey === PORTRAIT);

beforeEach(clearRecents);

describe("주소", () => {
  test.each(["abc", "16000001a", "-1", "1.5"])("숫자가 아닌 주소는 묻지 않고 없는 화면이다: %s", async (id) => {
    await open(`/brawlers/${id}`);
    expect(heading(NO_BRAWLER)).toBeOnTheScreen();
    expect(screen.queryByRole("link", { selected: true })).toBeNull();
    expect(scroll().props.refreshControl).toBeUndefined();
    expect(requestsOf(api)).toEqual([]);
    await press("link", "브롤러 목록");
    expect(view.getPathname()).toBe("/brawlers");
  });

  test("없는 브롤러는 다시 받는 동안에도 없는 화면이다", async () => {
    await open(undefined, { [DETAIL]: () => status(404), [INFO]: () => status(404) });
    expect(heading(NO_BRAWLER)).toBeOnTheScreen();
    const answer = gate(() => status(404));
    replies[DETAIL] = answer.reply;
    await pull();
    await wait(1_000);
    expect(requestsOf(api).filter((line) => line === DETAIL)).toHaveLength(2);
    expect(heading(NO_BRAWLER)).toBeOnTheScreen();
    await answer.open();
    await wait(100);
    expect(heading(NO_BRAWLER)).toBeOnTheScreen();
    // 그사이 등록됐으면 보인다
    replies[DETAIL] = colt;
    await pull();
    await wait(100);
    expect(heading("콜트")).toBeOnTheScreen();
  });

  test("목록에서 이름을 알아도 없는 브롤러는 없는 화면이다", async () => {
    await open("/", { [DETAIL]: () => status(404), [INFO]: () => status(404) }, { index: Listed });
    await go(routes.brawler(ID));
    expect([heading(NO_BRAWLER), heading("콜트")]).toEqual([expect.anything(), null]);
  });

  test("없는 화면에서 연 목록에서 뒤로 가면 없는 화면이 아니라 홈이다", async () => {
    await open("/", { [DETAIL]: () => status(404), [INFO]: () => status(404) });
    await go(routes.brawlers());
    await go(routes.brawler(ID));
    await press("link", "브롤러 목록");
    await wait(100);
    expect(view.getPathname()).toBe(routes.brawlers());
    await back();
    expect(view.getPathname()).toBe("/");
  });

  test("뒤로 버튼이 있고, 켜진 메뉴를 누르면 목록이다", async () => {
    await open();
    expect(screen.getByRole("button", { name: "뒤로" })).toBeOnTheScreen();
    await press("link", "브롤러");
    await wait(100);
    expect(view.getPathname()).toBe(routes.brawlers());
  });

  test("같은 화면의 주소만 바뀌면 고른 구간이 남지 않는다", async () => {
    await open(undefined, { [`GET /v1/brawlers/${bull.brawler.id}`]: bull, [`GET /v1/brawlers/${bull.brawler.id}/info`]: info, ...matchups(bull.brawler.id) });
    await pick("티어 구간", "신화+");
    await act(async () => router.setParams({ id: String(bull.brawler.id) }));
    await wait(100);
    expect(heading("불")).toBeOnTheScreen();
    expect(picked()).toEqual(["티어 구간, 트로피 1,000+", "패치, 11월 11일 패치"]);
  });
});

describe("받기", () => {
  test("처음 열면 통계만 패치를 기다리고, 당기면 모두 다시 받는다", async () => {
    await open();
    expect(requestsOf(api)).toEqual(FIRST);
    expect(heading("콜트")).toBeOnTheScreen();
    expect(screen.getByText("대미지 딜러 · 희귀")).toBeOnTheScreen();
    shows("2,851,681전투 · 최근 업데이트: ");
    shows("46점");
    shows("46.2%");
    expect(SECTIONS.map((name) => heading(name) !== null)).toEqual([true, true, true]);
    expect(screen.getByRole("link", { name: "브롤러", selected: true })).toBeOnTheScreen();
    expect((await asked(pull)).toSorted()).toEqual(FIRST.toSorted());
  });

  test("목록을 받아 두었으면 이름과 초상이 처음부터 보인다", async () => {
    const detail = gate(() => Response.json(colt));
    await open("/", { [DETAIL]: detail.reply }, { index: Listed });
    await go(routes.brawler(ID));
    expect(heading("콜트")).toBeOnTheScreen();
    expect(portraits()).toHaveLength(1);
    expect(heading("빌드")).toBeOnTheScreen();
    shows("46.2%");
    // 정보 창에 줄 아이템은 아직 모른다
    expect(infoButton()).toBeNull();
    await detail.open();
    await wait(100);
    expect(infoButton()).toBeOnTheScreen();
    expect(requestsOf(api).filter((line) => line === LIST)).toHaveLength(1);
  });

  test("이름을 모르는 동안에는 머리가 덩어리이고 절이 비어 있다", async () => {
    const detail = gate(() => Response.json(colt));
    await open(undefined, { [DETAIL]: detail.reply });
    expect(screen.getByTestId("brawler-hero")).toBeBusy();
    expect(screen.queryAllByRole("heading")).toEqual([]);
    expect(screen.getAllByRole("tab").map((tab) => tab.children.length && within(tab).getByText(/./).props.children)).toEqual(["개요", "이기는 법", "이벤트", "빌드"]);
    await detail.open();
    await wait(100);
    expect(heading("콜트")).toBeOnTheScreen();
  });

  test("정보 문서가 없으면 정보 버튼이 없고 돌아와도 나타나지 않는다", async () => {
    await open(undefined, { [INFO]: () => status(404) });
    expect(heading("콜트")).toBeOnTheScreen();
    expect(infoButton()).toBeNull();
    await pass(30 * MINUTE);
    await go(routes.search());
    await pass(31 * MINUTE);
    const answer = gate(() => status(404));
    replies[INFO] = answer.reply;
    expect(await asked(back)).toContain(INFO);
    expect(infoButton()).toBeNull();
    await answer.open();
    await wait(100);
    expect(infoButton()).toBeNull();
  });

  test.each(["콜트 정보", "쾌속 장전기, 보유율 97.8%"])("열어 둔 정보 창은 그사이 문서가 없는 것을 알아도 남는다: %s", async (button) => {
    const answer = gate(() => status(404));
    await open(undefined, { [INFO]: answer.reply });
    await press("button", button);
    await answer.open();
    await wait(100);
    expect(within(screen.getByTestId("dialog")).getByText("정보를 불러오지 못했어요")).toBeOnTheScreen();
    await press("button", "닫기");
    await wait(100);
    expect(screen.queryByTestId("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: button })).toBeNull();
  });

  test("정보 문서를 받지 못한 것은 없는 것이 아니다", async () => {
    await open(undefined, { [INFO]: () => status(500) });
    await wait(1_100);
    expect(infoButton()).toBeOnTheScreen();
  });

  test("최근 검색에 있으면 고치고 없으면 더하지 않는다", async () => {
    await open();
    expect(getRecents()).toEqual([]);
    await screen.unmount();
    addRecent({ type: "brawler", key: String(ID), name: "옛 이름", imageUrl: null, sub: "옛 역할" });
    addRecent({ type: "brawler", key: String(bull.brawler.id), name: "불", imageUrl: null, sub: "탱커" });
    await open();
    expect(getRecents().map(({ name, imageUrl, sub }) => [name, imageUrl, sub])).toEqual([["불", null, "탱커"], ["콜트", PORTRAIT, "대미지 딜러"]]);
  });
});

describe("거르기", () => {
  test("구간과 패치를 바꾸면 통계만 다시 받고, 다른 화면에 다녀와도 남는다", async () => {
    await open();
    expect(picked()).toEqual(["티어 구간, 트로피 1,000+", "패치, 11월 11일 패치"]);
    expect(await asked(() => pick("티어 구간", "신화+"))).toEqual([statsOf("RANKED_MYTHIC_PLUS"), matchupOf("enemy", "RANKED_MYTHIC_PLUS"), matchupOf("pair", "RANKED_MYTHIC_PLUS"), eventsOf("RANKED_MYTHIC_PLUS"), RANKED]);
    shows("60.1%");
    shows("4.1%");
    await go(routes.search());
    await back();
    expect(picked()).toEqual(["티어 구간, 신화+", "패치, 11월 11일 패치"]);
    shows("60.1%");
    expect(await asked(() => pick("패치", "11월 3일 패치"))).toEqual([statsOf("RANKED_MYTHIC_PLUS", PREVIOUS), matchupOf("enemy", "RANKED_MYTHIC_PLUS", PREVIOUS), matchupOf("pair", "RANKED_MYTHIC_PLUS", PREVIOUS), eventsOf("RANKED_MYTHIC_PLUS", PREVIOUS)]);
    shows("55.5%");
    // 시각도 고른 패치의 것이다
    shows("최근 업데이트: 2026.11.10");
  });

  test("새 패치가 등록되면 고르지 않은 사람은 새 패치로 옮겨 가고, 고른 사람은 남는다", async () => {
    const newPatches = { content: [{ patchDate: NEXT, lastBattleAt: "2026-12-17T00:00:00Z" }, ...patches.content] };
    const NEW = statsOf("TROPHY_1000_PLUS", NEXT);
    for (const [choose, name, winRate] of [
      [async () => undefined, "패치, 12월 16일 패치", "33.3%"],
      [() => pick("패치", "11월 3일 패치"), "패치, 11월 3일 패치", "44.4%"],
    ] as const) {
      await open(undefined, { [NEW]: statsWith({ winRate: 0.333 }) });
      await choose();
      replies[PATCHES] = newPatches;
      await go(routes.search());
      await pass(MINUTE);
      await back();
      expect(picked()[1]).toBe(name);
      shows(winRate);
      await screen.unmount();
    }
  });

  test("경쟁전 구간은 받는 동안에도 칸이 넷이다", async () => {
    // 패치를 알기 전에 골라도 그렇다
    const list = gate(() => Response.json(patches));
    await open(undefined, { [PATCHES]: list.reply });
    expect(blocks()).toHaveLength(4);
    const ranked = gate(() => Response.json(statsWith({ banRate: 0.041 })));
    replies[statsOf("RANKED_MYTHIC_PLUS")] = ranked.reply;
    await pick("티어 구간", "신화+");
    // 전투 수 한 줄과 칸 넷
    expect(blocks()).toHaveLength(5);
    await list.open();
    await wait(100);
    expect(blocks()).toHaveLength(5);
    await ranked.open();
    await wait(100);
    shows("밴률4.1%");
  });

  test("보이던 값을 다시 받을 때만 바로 덩어리다", async () => {
    const never = () => new Promise<Response>(() => undefined);
    const first = gate(() => Response.json(result));
    await open(undefined, {
      [statsOf()]: first.reply,
      [statsOf("TROPHY_1500_PLUS")]: never,
      [statsOf("TROPHY_2000_PLUS")]: statsWith({ tier: null }),
      [statsOf("TROPHY_2500_PLUS")]: never,
    });
    expect(blocks()).toEqual(Array(4).fill(undefined));
    await first.open();
    await wait(100);
    shows("46.2%");
    await pick("티어 구간", "트로피 1,500+");
    expect(blocks()).toEqual(Array(4).fill(colors.line));
    await pick("티어 구간", "트로피 2,000+");
    await wait(100);
    shows(INSUFFICIENT);
    await pick("티어 구간", "트로피 2,500+");
    expect(blocks()).toEqual(Array(4).fill(undefined));
  });
});

describe("상태", () => {
  test.each([
    ["티어가 없으면", statsWith({ tier: null })],
    ["줄이 없으면", { ...result, items: [] }],
  ])("%s 부족하다고 한다", async (_when, stats) => {
    await open(undefined, { [statsOf()]: stats });
    expect(card()).toHaveTextContent(INSUFFICIENT);
    expect(heading("콜트")).toBeOnTheScreen();
    expect(picked()).toHaveLength(2);
  });

  test("패치가 없으면 준비 중이고 연결이 끊겨도 그대로다", async () => {
    await open(undefined, { [PATCHES]: { content: [] } });
    expect(card()).toHaveTextContent(PREPARING);
    expect(picked()).toEqual([]);
    await connect(false);
    expect(card()).toHaveTextContent(PREPARING);
    expect(requestsOf(api)).toEqual([PATCHES, INFO, DETAIL, ownershipOf()]);
  });

  test("패치를 받지 못하면 통계의 자리만 실패다", async () => {
    await open(undefined, { [PATCHES]: () => status(500) });
    await wait(1_100);
    expect(heading("콜트")).toBeOnTheScreen();
    expect(SECTIONS.map((name) => heading(name) !== null)).toEqual([true, true, true]);
    shows(NOT_LOADED);
    // 패치 셀렉트의 자리도 덩어리로 남지 않는다
    expect(picked()).toEqual(["티어 구간, 트로피 1,000+"]);
    expect(blocks(scroll())).toEqual([]);
    // 고른 구간은 되살아난 뒤에도 남는다
    await pick("티어 구간", "신화+");
    const list = gate(() => Response.json(patches));
    replies[PATCHES] = list.reply;
    await pressAgain();
    shows(NOT_LOADED);
    expect(again()).toBeBusy();
    await list.open();
    await wait(100);
    shows("60.1%");
    expect(picked()).toEqual(["티어 구간, 신화+", "패치, 11월 11일 패치"]);
  });

  test("통계를 받지 못하면 그것을 쓰는 카드만 실패이고 다시 시도는 통계만 다시 받는다", async () => {
    await open(undefined, { [statsOf()]: () => status(500) });
    await wait(1_100);
    shows(NOT_LOADED);
    expect(picked()).toHaveLength(2);
    replies[statsOf()] = result;
    expect(await asked(pressAgain)).toEqual([statsOf()]);
    shows("46.2%");
    // 같은 통계를 쓰는 이벤트도 함께 되살아난다
    expect(screen.queryByText(NOT_LOADED)).toBeNull();
  });

  test("연결 없이 구간을 바꾸면 카드에 알리고 이어지면 스스로 받는다", async () => {
    await open();
    await connect(false);
    shows("46.2%");
    await pick("티어 구간", "트로피 1,500+");
    expect(card()).toHaveTextContent(new RegExp(OFFLINE));
    await connect(true);
    await wait(100);
    shows("51.5%");
  });

  test("브롤러를 받지 못하면 화면 전체가 오류이고 다시 시도로 이어진다", async () => {
    await open(undefined, { [DETAIL]: () => status(500) });
    await wait(1_100);
    expect(heading(ERROR)).toBeOnTheScreen();
    replies[DETAIL] = colt;
    await press("button", "다시 시도");
    await wait(100);
    expect(heading("콜트")).toBeOnTheScreen();
  });

  test("이름을 모른 채 연결 없이 열면 연결 없음이고 이어지면 받는다", async () => {
    await open("/");
    await connect(false);
    await go(routes.brawler(ID));
    expect(heading(OFFLINE)).toBeOnTheScreen();
    await connect(true);
    await wait(100);
    expect(heading("콜트")).toBeOnTheScreen();
    shows("46.2%");
  });

  // 화면을 갈면 고른 것과 내려 둔 자리가 처음으로 돌아간다
  test.each([
    ["끊기면", { online: false, text: OFFLINE, recover: () => connect(true) }],
    ["500 이면", { online: true, text: NOT_LOADED, recover: () => press("button", "다시 시도") }],
  ])("이름을 알면 아이템을 받지 못해도 읽던 것과 고른 것이 남고 빌드만 알린다: %s", async (_when, { online, text, recover }) => {
    const detail = gate(() => status(500));
    await open("/", { [DETAIL]: detail.reply }, { index: Listed });
    await go(routes.brawler(ID));
    await pick("티어 구간", "신화+");
    await press("radio", "쉬운 상대");
    const frame = scroll();
    /** 읽던 것과 고른 것. */
    const expectKept = () => {
      expect([heading("콜트"), heading("콜트에게 쉬운 상대")]).not.toContain(null);
      shows("60.1%");
      expect(picked()).toEqual(["티어 구간, 신화+", "패치, 11월 11일 패치"]);
      expect(scroll() === frame).toBe(true);
    };
    const build = () => within(screen.getByTestId("section-build"));

    await connect(online);
    await detail.open();
    await wait(1_100);
    expectKept();
    expect(build().getByText(text)).toBeOnTheScreen();
    expect(screen.getAllByText(text)).toHaveLength(1);
    // 정보 창에 줄 아이템은 아직 모른다
    expect(infoButton()).toBeNull();

    replies[DETAIL] = colt;
    const requests = await asked(async () => {
      await recover();
      await wait(1_100);
    });
    expect(requests).toEqual([DETAIL]);
    expectKept();
    expect(build().getByRole("button", { name: "쾌속 장전기, 보유율 97.8%" })).toBeOnTheScreen();
    expect([screen.queryByText(text), infoButton() !== null]).toEqual([null, true]);
  });
});

describe("이기는 법", () => {
  const VINCE = 16000110;
  const FROG = 16000111;
  const missing = (id: number) => ({ [`GET /v1/brawlers/${id}`]: () => status(404), [`GET /v1/brawlers/${id}/info`]: () => status(404) });
  const follow = async (link: ReturnType<typeof card>) => {
    await act(async () => void (await fireEvent.press(link)));
    await wait(100);
  };

  test("패치를 받는 동안 준비 중이라고 하지 않고, 그사이 고른 것이 남는다", async () => {
    const list = gate(() => Response.json(patches));
    await open(undefined, { [PATCHES]: list.reply });
    expect(screen.queryByText(PREPARING)).toBeNull();
    await press("radio", "쉬운 상대");
    expect(heading("콜트에게 쉬운 상대")).toBeOnTheScreen();
    expect(screen.getAllByTestId("waiting-matchups")).toHaveLength(2);
    await list.open();
    await wait(100);
    expect(screen.queryByTestId("waiting-matchups")).toBeNull();
    expect(heading("콜트에게 쉬운 상대")).toBeOnTheScreen();
  });

  test("창의 줄을 누르면 창이 닫히고 그 브롤러로 간다", async () => {
    await open(undefined, missing(VINCE));
    await press("button", "콜트에게 어려운 상대 전체 보기");
    await follow(within(screen.getByTestId("dialog")).getByRole("link", { name: "빈스, 승률 32.9%, 전투 40,913" }));
    expect(view.getPathname()).toBe(routes.brawler(VINCE));
    expect(screen.queryByTestId("dialog")).toBeNull();
    // 돌아와도 창은 닫힌 채다
    await back();
    expect(view.getPathname()).toBe(routes.brawler(ID));
    expect(screen.queryByTestId("dialog")).toBeNull();
  });

  test("카드의 줄을 누르면 그 브롤러로 가고, 돌아오면 고른 것이 그대로다", async () => {
    await open(undefined, missing(FROG));
    await press("radio", "쉬운 상대");
    await follow(screen.getByRole("link", { name: /^선더 프로그, 조합 승률 / }));
    expect(view.getPathname()).toBe(routes.brawler(FROG));
    await back();
    expect(heading("콜트에게 쉬운 상대")).toBeOnTheScreen();
  });

  test("3인은 초상마다 간다", async () => {
    await open(undefined, { ...missing(VINCE), ...missing(FROG) });
    await press("radio", "3인 조합");
    await wait(100);
    for (const [name, id] of [["빈스", VINCE], ["선더 프로그", FROG]] as const) {
      await follow(screen.getAllByRole("link", { name })[0]!);
      expect(view.getPathname()).toBe(routes.brawler(id));
      await back();
    }
    // 창에서도 그렇다
    await press("button", "함께하면 좋은 3인 조합 전체 보기");
    await follow(within(screen.getByTestId("dialog")).getAllByRole("link", { name: "빈스" })[0]!);
    expect(view.getPathname()).toBe(routes.brawler(VINCE));
    expect(screen.queryByTestId("dialog")).toBeNull();
  });
});

describe("이벤트 · 빌드 · 랭킹", () => {
  const PLAYER = rankings.content[0]!.player.tag;
  const rankingOf = (country: string) => `GET /v1/ranking/brawlers/${ID}?country=${country}`;
  const fold = async () => {
    await press("button", "콜트 랭킹 TOP 5");
    await wait(100);
  };
  beforeEach(() => void takeListOpen("player", PLAYER));

  test("트로피 구간은 보유율만 다시 받고, 티어 구간은 보유율을 다시 받지 않는다", async () => {
    await open(undefined, { [ownershipOf("TROPHY_2000_PLUS")]: { ...ownership, gadgets: [] } });
    expect(screen.getByRole("button", { name: "쾌속 장전기, 보유율 97.8%" })).toBeOnTheScreen();
    expect(await asked(() => pick("트로피 구간", "브롤러 2,000+"))).toEqual([ownershipOf("TROPHY_2000_PLUS")]);
    expect(screen.getByRole("button", { name: "쾌속 장전기, 보유율 기록 없음" })).toBeOnTheScreen();
    expect(await asked(() => pick("티어 구간", "트로피 1,500+"))).not.toContainEqual(expect.stringContaining("ownership"));
    // 다른 화면에 다녀와도 남는다
    await go(routes.search());
    await back();
    expect(screen.getByRole("combobox", { name: "트로피 구간, 브롤러 2,000+" })).toBeOnTheScreen();
  });

  test("당겨서 새 값이 오면 이벤트의 줄도 새 값이다", async () => {
    await open();
    const first = () => screen.getAllByRole("link", { name: /, 전체 대비 / })[0]!.props.accessibilityLabel;
    expect(first()).toContain("승률 49.7%");
    replies[eventsOf()] = { content: eventResult.content.map((item) => ({ ...item, winRate: item.winRate + 0.05 })) };
    await asked(pull);
    expect(first()).toContain("승률 54.7%");
  });

  test("이벤트의 줄은 고른 구간과 패치를 실은 주소로 가고 그 조건으로 열린다", async () => {
    await open(undefined, { ...eventReplies(15000019), [statsOf("RANKED_MYTHIC_PLUS", PREVIOUS)]: statsWith({ winRate: 0.49 }) }, { "events/[id]": EventRoute });
    await pick("티어 구간", "신화+");
    await pick("패치", "11월 3일 패치");
    await wait(100);
    await press("link", /^안전지대, 하이스트, 승률 /);
    expect([view.getPathname(), view.getSearchParams()]).toEqual(["/events/15000019", { id: "15000019", tier: "RANKED_MYTHIC_PLUS", patch: PREVIOUS }]);
    await wait(100);
    expect(heading("안전지대")).toBeOnTheScreen();
    expect(picked()).toEqual(["티어 구간, 신화+", "패치, 11월 3일 패치"]);
  });

  test("랭킹의 줄을 누르면 목록에서 연 표시를 남긴다", async () => {
    await open(undefined, { [rankingOf("global")]: rankings });
    expect(await asked(fold)).toEqual([rankingOf("global")]);
    await press("link", /^1위, 신규 진입, 별빛여우11, /);
    expect(view.getPathname()).toBe(`/players/${PLAYER}`);
    expect(takeListOpen("player", PLAYER)).toBe(true);
  });

  test("전체 랭킹은 이 브롤러의 랭킹으로 간다", async () => {
    await open(undefined, { [rankingOf("global")]: rankings });
    await fold();
    await press("link", "전체 랭킹");
    expect([view.getPathname(), view.getSearchParams()]).toEqual(["/rankings/brawlers", { brawler: String(ID) }]);
  });

  test("정보 문서가 없으면 빌드의 줄이 눌리지 않는다", async () => {
    await open(undefined, { [INFO]: () => status(404) });
    expect(screen.queryByRole("button", { name: /^쾌속 장전기, / })).toBeNull();
    expect(screen.getByLabelText("쾌속 장전기, 보유율 97.8%")).toBeOnTheScreen();
  });

  test("목차를 누르면 읽기 초점이 두 카드의 제목으로 간다", async () => {
    await open();
    const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
    for (const name of ["이벤트", "빌드"]) await press("tab", name);
    await wait(100);
    expect(focus.mock.calls.map(([target]) => (target as unknown as { props: { children: string } }).props.children)).toEqual(["잘 맞는 이벤트", "빌드"]);
  });

  test("패치를 받는 동안 준비 중이라고 하지 않는다", async () => {
    const list = gate(() => Response.json(patches));
    await open(undefined, { [PATCHES]: list.reply });
    const events = within(screen.getByTestId("section-maps"));
    expect([events.queryByText(PREPARING), events.queryByTestId("waiting-events") !== null]).toEqual([null, true]);
    await list.open();
    await wait(100);
    expect(events.queryByTestId("waiting-events")).toBeNull();
  });

  test("패치를 받지 못하면 이벤트만 실패이고 빌드와 랭킹은 그대로다", async () => {
    await open(undefined, { [PATCHES]: () => status(500), [rankingOf("global")]: rankings });
    await wait(1_100);
    expect(within(screen.getByTestId("section-maps")).getByText(NOT_LOADED)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "쾌속 장전기, 보유율 97.8%" })).toBeOnTheScreen();
    await fold();
    expect(screen.getByRole("link", { name: /^1위, / })).toBeOnTheScreen();
  });
});
