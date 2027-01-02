import owned from "@fixtures/player-brawlers.json";
import stats from "@fixtures/player-statistics-brawler.json";
import tags from "@fixtures/tags.json";
import { onlineManager, useQuery, useQueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { getNetworkStateAsync, NetworkStateType } from "expo-network";
import { Activity, useEffect, useState, type ReactNode } from "react";
import { DeviceEventEmitter, Dimensions, FlatList, processColor, StyleSheet, TextInput } from "react-native";
import * as format from "@/lib/format";
import { toUrlPath } from "@/lib/tag";
import { colors } from "~/ds/tokens";
import { useFreshOnOpen } from "~/platform/useFreshOnOpen";
import { playerProfile } from "~/queries/player";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { layOutList, renderScreen } from "../../../tests/setup/render";
import { playerReplies } from "../../../tests/setup/replies";
import { BrawlersTab } from "./BrawlersTab";
import { TabScreen } from "./TabScreen";

jest.mock("expo-router", () => {
  // 새로 만들면 모든 줄이 다시 그려진다
  const router = { navigate: () => undefined, canDismiss: () => false };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

const TAG = tags.playerOk;
const PROFILE = `/v1/players/${toUrlPath(TAG)}`;
const OWNED = `${PROFILE}/brawlers`;
const STATISTICS = `/v1/statistics/players/${toUrlPath(TAG)}`;
const PERCENTILE = `${STATISTICS}/percentile`;
const [BRAWL_PASS, RANKED] = ["/v1/seasons/brawl-pass", "/v1/seasons/ranked"];
const trophyStats = (season: number) => `${STATISTICS}/brawler/ranked?seasonNumber=${season}`;
const rankedStats = (season: number) => `${STATISTICS}/brawler/solo-ranked?seasonId=${season}`;
const get = (path: string) => `GET ${path}`;

const EMPTY_STATS = { ...stats, totalBattleCount: 0, items: [] };
/** 앞 시즌: 프랭크로만 열 판을 했다. */
const FRANK = owned.content.find(({ brawler }) => brawler.name.ko === "프랭크")!.brawler;
const FRANK_STATS = { ...stats, totalBattleCount: 10, items: [{ brawler: FRANK, totalBattleCount: 10, victoryCount: 9, defeatCount: 1, drawCount: 0, winRate: 0.9 }] };
/** 전투가 많은 순. 브록과 쉘리는 30 으로 같고 브록의 트로피가 많다. */
const PLAYED = ["모티스", "불", "브록", "쉘리", "콜트", "팸", "엘 프리모", "파이퍼"];
/** 이번 시즌 전투가 없는 여섯. 트로피가 많은 순이다. */
const UNPLAYED = ["프랭크", "게일", "바이런", "엠즈", "에드거", "대릴"];
const BY_TROPHIES = ["프랭크", "브록", "게일", "불", "팸", "바이런", "엘 프리모", "모티스", "엠즈", "쉘리", "에드거", "파이퍼", "대릴", "콜트"];

const status = (code: number) => () => new Response(null, { status: code });
const json = (body: object) => () => Response.json(body);
/** 열어 줄 때까지 기다리게 하는 답. */
function held(reply: () => Response) {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return {
    reply: () => opened.then(reply),
    open: async () => {
      await act(async () => open());
      await pass(100);
    },
  };
}

/** 플레이어 화면이 끼우는 그대로다. */
function Brawlers({ head }: { head?: ReactNode }) {
  const client = useQueryClient();
  const staleTime = useFreshOnOpen();
  return (
    <TabScreen head={head ?? null} onRefresh={() => client.invalidateQueries()}>
      <BrawlersTab tag={TAG} staleTime={staleTime} />
    </TabScreen>
  );
}
/** 화면의 머리를 대신한다. 프로필은 화면이 받고 탭은 읽기만 한다. */
function Head() {
  useQuery(playerProfile(TAG));
  return null;
}

let cover: (covered: boolean) => Promise<void>;
/** 위에 다른 화면이 덮을 수 있는 화면. */
function Covered() {
  const [covered, setCovered] = useState(false);
  useEffect(() => void (cover = (on) => act(async () => setCovered(on))), []);
  return <Activity mode={covered ? "hidden" : "visible"}><Brawlers /></Activity>;
}
let reopen: () => Promise<void>;
/** 닫았다가 새로 여는 화면. */
function Reopened() {
  const [key, setKey] = useState(0);
  useEffect(() => void (reopen = () => act(async () => setKey((now) => now + 1))), []);
  return <Brawlers key={key} />;
}

/** 시계를 100ms 씩 보낸다. 긴 목록은 그릴 때마다 다음 열 줄을 잡는다. */
async function pass(ms: number) {
  for (let left = ms; left > 0; left -= 100) await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(100, left))));
}
let replies: Parameters<typeof mockApi>[0];
let api: ReturnType<typeof mockApi>;
/** 열고 받은 줄이 모두 그려질 때까지 기다린다. replies 를 고치면 다음 답이 바뀐다. */
async function open(change: Parameters<typeof mockApi>[0] = {}, ui = <Brawlers />) {
  replies = { ...playerReplies(), [trophyStats(30)]: FRANK_STATS, ...change };
  api = mockApi(replies);
  const view = await renderScreen(ui);
  await pass(100);
  await layOutList();
  await pass(500);
  return view;
}

const [STATS_FAILED, OWNED_FAILED, OFFLINE, EMPTY] = ["통계를 불러오지 못했어요", "보유 브롤러를 불러오지 못했어요", "인터넷에 연결되지 않았어요", "이 시즌 통계 데이터가 없어요"];
const AGAIN = "다시 시도";
const button = (name: string | RegExp) => screen.queryByRole("button", { name });
const press = async (role: "button" | "radio", name: string | RegExp) => {
  await fireEvent.press(screen.getByRole(role, { name }));
  await pass(100);
};
const select = (label: string) => screen.queryByRole("combobox", { name: new RegExp(`^${label}, `) });
const chosen = (label: string): string => select(label)!.props.accessibilityLabel.replace(`${label}, `, "");
/** 셀렉트를 열어 고른다. */
async function choose(label: string, option: string) {
  await fireEvent.press(select(label)!);
  await fireEvent.press(within(screen.getByTestId("float")).getByRole("radio", { name: option }));
  await pass(100);
}
const field = () => screen.getByRole("searchbox", { name: "브롤러 이름 검색" });
async function type(text: string) {
  await fireEvent.changeText(field(), text);
  await pass(100);
}
const textOf = (one: ReturnType<typeof field>) => one.queryAll(({ type }) => type === "Text").map(({ children }) => children.join("")).join("");
const labels = () => screen.queryAllByRole("link", { name: /, 파워 \d+, / }).map(({ props }): string => props.accessibilityLabel);
const names = () => labels().map((label) => label.split(", ")[0]);
/** 역할의 줄. 펼치기 전에는 이것 하나다. */
const roleLine = () => button(/^역할, /);
const chooseRole = async (name: string) => {
  await fireEvent.press(roleLine()!);
  await press("radio", new RegExp(`^${name}, `));
};
/** 표의 머리줄. 붙은 사본은 빼고 센다. */
const heads = () => ["브롤러", "전투", "승률"].map((title) => button(new RegExp(`^${title} 정렬`))?.props.accessibilityLabel);
/** 받는 동안의 덩어리(역할 줄과 여덟 줄). */
const waiting = () => [screen.queryAllByTestId("loading-role").length, screen.queryByTestId("loading-brawlers")?.children.length ?? 0];
const LOADING = [1, 8];
const LOADED = [0, 0];
/** 시즌 셀렉트의 자리에 선 덩어리. */
const seasonBlocks = () => screen.container.queryAll(({ props }) => StyleSheet.flatten(props.style)?.width === 86).length;
/** 새 값을 기다리는 동안 머리 아래에 서는 띠. */
const hasBand = () => screen.getByTestId("scroll").queryAll(({ props }) => StyleSheet.flatten(props.style)?.height === 2).length > 0;
const colorOf = (text: string | RegExp) => StyleSheet.flatten(within(roleLine()!).getByText(text).props.style).color;
/** 흐린 줄의 이름. */
const dimmed = () =>
  names().filter((name) => StyleSheet.flatten(screen.getByText(name!, { includeHiddenElements: true }).props.style).color === colors["ink-3"]);
const connect = async (on: boolean) => {
  await act(async () => onlineManager.setOnline(on));
  await pass(100);
};
const count = (path: string) => requestsOf(api).filter((line) => line === get(path)).length;

beforeEach(() => jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

describe("조회", () => {
  test("첫 요청은 다섯이고 통계만 시즌 목록을 기다린다", async () => {
    const seasons = held(json(playerReplies()[BRAWL_PASS]!));
    await open({ [BRAWL_PASS]: seasons.reply });
    expect(requestsOf(api).toSorted()).toEqual([OWNED, PERCENTILE, BRAWL_PASS, RANKED].map(get).toSorted());
    expect([select("시즌"), seasonBlocks()]).toEqual([null, 1]);
    await seasons.open();
    expect(requestsOf(api).slice(4)).toEqual([get(trophyStats(31))]);
    expect(chosen("시즌")).toBe("시즌 31");
    await pass(2_000);
    expect(requestsOf(api)).toHaveLength(5);
  });

  test("경쟁전은 `solo-ranked?seasonId=13` 을 부른다", async () => {
    await open();
    await press("radio", "경쟁전");
    expect(requestsOf(api).slice(5)).toEqual([get(rankedStats(13))]);
    expect(chosen("시즌")).toBe("시즌 13");
  });

  test("유형을 바꾸면 고른 시즌을 잊고 최신이다", async () => {
    // 두 유형에 같은 번호의 시즌이 있다
    const seasons = { content: [30, 31].map((id) => ({ id, startAt: "", endAt: "" })) };
    await open({ [RANKED]: seasons, [rankedStats(31)]: stats });
    await choose("시즌", "시즌 30");
    expect(names()[0]).toBe("프랭크");
    await press("radio", "경쟁전");
    expect(chosen("시즌")).toBe("시즌 31");
    await press("radio", "트로피전");
    expect(chosen("시즌")).toBe("시즌 31");
    expect(names()[0]).toBe("모티스");
  });

  test("시즌은 최신이 앞이다", async () => {
    await open();
    await fireEvent.press(select("시즌")!);
    expect(within(screen.getByTestId("float")).getAllByRole("radio").map(textOf)).toEqual(["시즌 31", "시즌 30", "시즌 29", "시즌 28"]);
  });

  test("열기 전에 받아 둔 값은 보인 채 다시 받는다", async () => {
    await open({}, <Reopened />);
    const again = held(json(FRANK_STATS));
    replies[trophyStats(31)] = again.reply;
    const before = requestsOf(api).length;
    await pass(100);
    await reopen();
    await layOutList();
    expect([names()[0], waiting()]).toEqual(["모티스", LOADED]);
    // 시즌 목록은 한 시간 동안 새것이다
    expect(requestsOf(api).slice(before).toSorted()).toEqual([OWNED, PERCENTILE, trophyStats(31)].map(get).toSorted());
    await again.open();
    expect(names()[0]).toBe("프랭크");
  });
});

describe("정렬", () => {
  test("전투가 많은 순이고 같으면 트로피가 많은 것이 앞이다", async () => {
    await open();
    expect(names()).toEqual([...PLAYED, ...UNPLAYED]);
    expect(labels()[0]).toBe("모티스, 어쌔신, 파워 10, 트로피 846, 전투 56, 승률 42.9%");
    expect(labels().at(-1)).toBe("대릴, 탱커, 파워 10, 트로피 550, 전투 0, 승률 기록 없음");
    expect(dimmed()).toEqual(UNPLAYED);
    // 끝줄만 아래 모서리가 둥글다
    const cornerOf = (name: string) => {
      let row = screen.getByRole("link", { name: new RegExp(`^${name}, `) });
      while (!StyleSheet.flatten(row.props.style)?.backgroundColor) row = row.parent!;
      return StyleSheet.flatten(row.props.style).borderBottomLeftRadius;
    };
    expect([cornerOf("모티스"), cornerOf("에드거"), cornerOf("대릴")]).toEqual([undefined, undefined, 16]);
  });

  test("오름차순이어도 전투가 없는 여섯 줄은 끝이다", async () => {
    await open();
    await press("button", "정렬 방향, 내림차순");
    expect(button("정렬 방향, 오름차순")).toBeOnTheScreen();
    expect(names()).toEqual([...PLAYED.toReversed(), ...UNPLAYED.toReversed()]);
    expect(heads()).toEqual(["브롤러 정렬", "전투 정렬, 오름차순", "승률 정렬"]);
  });

  test("트로피로 정렬하면 머리의 셋이 모두 쉰다", async () => {
    await open();
    await choose("정렬", "트로피");
    expect(names()).toEqual([...BY_TROPHIES.filter((name) => PLAYED.includes(name)), ...UNPLAYED]);
    expect(heads()).toEqual(["브롤러 정렬", "전투 정렬", "승률 정렬"]);
  });

  test("머리로 정렬하면 셀렉트도 바뀐다", async () => {
    await open();
    await press("button", "승률 정렬");
    expect(chosen("정렬")).toBe("승률");
    expect(names().slice(0, 2)).toEqual(["파이퍼", "콜트"]);
    await press("button", "승률 정렬, 내림차순");
    expect(button("정렬 방향, 오름차순")).toBeOnTheScreen();
    expect(names().slice(0, 2)).toEqual(["브록", "불"]);
  });

  test("셀렉트로 바꾸면 내림차순부터다", async () => {
    await open();
    await press("button", "정렬 방향, 내림차순");
    await choose("정렬", "승률");
    expect(button("정렬 방향, 내림차순")).toBeOnTheScreen();
    expect(names()[0]).toBe("파이퍼");
  });

  test("정렬 기준은 일곱이고, 방향의 그림은 내림차순일 때만 채운다", async () => {
    await open();
    const path = () => {
      const { stroke, fill } = screen.getByRole("button", { name: /^정렬 방향/ }).queryAll(({ type }) => type === "RNSVGPath")[0]!.props;
      return [stroke.payload, fill?.payload];
    };
    expect(path()).toEqual([processColor(colors.ink), processColor(colors.ink)]);
    await press("button", "정렬 방향, 내림차순");
    expect(path()).toEqual([processColor(colors["ink-2"]), undefined]);
    await fireEvent.press(select("정렬")!);
    expect(within(screen.getByTestId("float")).getAllByRole("radio").map(textOf)).toEqual(["전투", "승률", "트로피", "파워레벨", "희귀도", "이름", "최신순"]);
  });
});

describe("거르기", () => {
  test("이름으로 걸러도 역할 줄의 값은 그대로다", async () => {
    await open();
    const line = roleLine()!.props.accessibilityLabel;
    expect(line).toMatch(/^역할, 전체 역할, 승률 \d+\.\d%, 223전투$/);
    await type(" 콜 ");
    expect(names()).toEqual(["콜트"]);
    expect(roleLine()!.props.accessibilityLabel).toBe(line);
    expect(heads()[1]).toBe("전투 정렬, 내림차순");
  });

  test("맞는 이름이 없으면 표 대신 문구이고, 지우면 칸에 초점이 간다", async () => {
    await open();
    await type("콜없음");
    expect(screen.getByText("‘콜없음’과 일치하는 브롤러가 없어요")).toBeOnTheScreen();
    expect([names(), heads()[1]]).toEqual([[], undefined]);
    expect(roleLine()).toBeOnTheScreen();
    await type("콜라 ");
    expect(screen.getByText("‘콜라’와 일치하는 브롤러가 없어요")).toBeOnTheScreen();
    const focus = jest.spyOn(TextInput.prototype, "focus");
    await press("button", "검색어 지우기");
    await pass(300);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(field().props.value).toBe("");
    expect(names()).toHaveLength(14);
  });

  test("그 역할이 없으면 초기화로 돌아온다", async () => {
    await open();
    await chooseRole("투척수");
    expect(screen.getByText("해당 조건에 통계 데이터가 없어요")).toBeOnTheScreen();
    expect(roleLine()).toHaveAccessibleName("역할, 투척수, 승률 기록 없음, 0전투");
    // 이름을 쳤으면 이름부터 말한다
    await type("콜트");
    expect(screen.getByText("‘콜트’와 일치하는 브롤러가 없어요")).toBeOnTheScreen();
    await type("");
    await press("button", "초기화");
    await pass(300);
    expect(names()).toHaveLength(14);
    expect(roleLine()).toHaveAccessibleName(/^역할, 전체 역할, /);
  });

  test("빈 시즌에서는 역할로 거르지 않고 돌아오면 되살린다", async () => {
    await open({ [rankedStats(13)]: EMPTY_STATS });
    await chooseRole("탱커");
    const tanks = ["불", "엘 프리모", "프랭크", "대릴"];
    expect(names()).toEqual(tanks);
    await press("radio", "경쟁전");
    expect([roleLine(), names().length]).toEqual([null, 14]);
    await press("radio", "트로피전");
    expect(names()).toEqual(tanks);
    expect(roleLine()).toHaveAccessibleName(/^역할, 탱커, /);
  });

  test("정렬을 바꿔도 펼친 줄은 펼친 채다", async () => {
    await open();
    await press("button", "불 더 보기");
    expect(screen.getByText("12.85%")).toBeOnTheScreen();
    await choose("정렬", "이름");
    expect(button("불 더 보기")).toBeExpanded();
    expect(screen.getAllByTestId("row-detail")).toHaveLength(1);
  });

  // 한 글자마다 모든 줄을 그리면 자판이 끊긴다
  test("이름을 치거나 한 줄을 펼쳐도 남은 줄을 다시 그리지 않는다", async () => {
    await open();
    const numbers = jest.spyOn(format, "formatNumber");
    /** 그사이 그려진 줄. 줄마다 트로피를 적는다. */
    const drawn = () => {
      const written = numbers.mock.calls.map(([value]) => value);
      numbers.mockClear();
      return owned.content.filter(({ trophies }) => written.includes(trophies)).map(({ brawler }) => brawler.name.ko);
    };
    await press("button", "불 더 보기");
    expect(drawn()).toEqual(["불"]);
    // 끝줄이던 대릴은 혼자 남아도 끝줄이다
    await type("대릴");
    expect(names()).toEqual(["대릴"]);
    expect(drawn()).toEqual([]);
  });
});

describe("상태", () => {
  test("통계가 오기 전에는 줄을 세우지 않는다", async () => {
    const season = held(json(stats));
    await open({ [trophyStats(31)]: season.reply });
    expect([names(), waiting(), roleLine()]).toEqual([[], LOADING, null]);
    // 표 머리는 진짜다
    expect(heads()).toEqual(["브롤러 정렬", "전투 정렬, 내림차순", "승률 정렬"]);
    await season.open();
    expect([names()[0], waiting()]).toEqual(["모티스", LOADED]);
  });

  test("보유 브롤러가 늦으면 통계가 와도 기다린다", async () => {
    const brawlers = held(json(owned));
    await open({ [OWNED]: brawlers.reply, [RANKED]: { content: [] } });
    expect([names(), waiting(), roleLine(), chosen("시즌")]).toEqual([[], LOADING, null, "시즌 31"]);
    expect(heads()[1]).toBe("전투 정렬, 내림차순");
    // 시즌이 없는 것은 이미 안다
    await press("radio", "경쟁전");
    expect([waiting(), select("시즌"), seasonBlocks()]).toEqual([LOADING, null, 0]);
    await press("radio", "트로피전");
    await brawlers.open();
    expect([names()[0], waiting()]).toEqual(["모티스", LOADED]);
  });

  test("보유 브롤러가 오기 전에도 통계를 못 받은 것은 알린다", async () => {
    await open({ [OWNED]: held(json(owned)).reply, [trophyStats(31)]: status(400) });
    expect(screen.getByText(STATS_FAILED)).toBeOnTheScreen();
    expect(waiting()).toEqual([0, 8]);
  });

  test.each([
    ["빈 값", EMPTY_STATS],
    ["404", status(404)],
  ])("빈 시즌은 문구가 있고 모든 줄이 0 이다: %s", async (_what, reply) => {
    await open({ [trophyStats(31)]: reply });
    expect(screen.getByText(EMPTY)).toBeOnTheScreen();
    expect([button(AGAIN), roleLine()]).toEqual([null, null]);
    expect(names()).toEqual(BY_TROPHIES);
    expect(dimmed()).toEqual(BY_TROPHIES);
    expect(labels().every((label) => label.endsWith(", 전투 0, 승률 기록 없음"))).toBe(true);
    expect(chosen("시즌")).toBe("시즌 31");
  });

  test("시즌 목록이 비면 셀렉트가 없고 끝없이 기다리지 않는다", async () => {
    await open({ [BRAWL_PASS]: { content: [] } });
    expect(screen.getByText(EMPTY)).toBeOnTheScreen();
    expect([select("시즌"), seasonBlocks(), waiting(), names().length]).toEqual([null, 0, LOADED, 14]);
    expect(labels().every((label) => label.endsWith(", 전투 기록 없음, 승률 기록 없음"))).toBe(true);
    // 다른 유형의 통계가 남지 않는다
    await press("radio", "경쟁전");
    expect(names()[0]).toBe("모티스");
    await press("radio", "트로피전");
    expect(screen.getByText(EMPTY)).toBeOnTheScreen();
    expect(names()[0]).toBe("프랭크");
  });

  test("빈 시즌 목록은 연결이 끊겨도 비었다고 말한다", async () => {
    await open({ [BRAWL_PASS]: { content: [] } });
    await connect(false);
    expect(screen.getByText(EMPTY)).toBeOnTheScreen();
    expect([screen.queryByText(OFFLINE), button(AGAIN)]).toEqual([null, null]);
  });

  test("빈 시즌에서 다른 시즌을 받는 동안 '없어요' 가 남지 않는다", async () => {
    const before = held(json(FRANK_STATS));
    await open({ [trophyStats(31)]: EMPTY_STATS, [trophyStats(30)]: before.reply });
    await choose("시즌", "시즌 30");
    await pass(100);
    expect([screen.queryByText(EMPTY), names(), waiting(), hasBand()]).toEqual([null, [], LOADING, false]);
    await before.open();
    expect([names()[0], waiting()]).toEqual(["프랭크", LOADED]);
    expect(roleLine()).toHaveAccessibleName("역할, 전체 역할, 승률 90.0%, 10전투");
  });

  test("다른 시즌을 받는 동안 앞 줄이 남는다", async () => {
    const before = held(json(FRANK_STATS));
    await open({ [trophyStats(30)]: before.reply });
    const line = roleLine()!.props.accessibilityLabel;
    await choose("시즌", "시즌 30");
    // 금방 끝나는 답에는 흐려지지 않는다
    expect([names(), dimmed(), hasBand(), colorOf(/%$/)]).toEqual([[...PLAYED, ...UNPLAYED], UNPLAYED, false, colors.ink]);
    await pass(100);
    expect([dimmed(), hasBand(), colorOf(/%$/)]).toEqual([[...PLAYED, ...UNPLAYED], true, colors["ink-3"]]);
    expect([roleLine()!.props.accessibilityLabel, waiting(), chosen("시즌")]).toEqual([line, LOADED, "시즌 30"]);
    await before.open();
    expect([names()[0], dimmed().includes("프랭크"), hasBand()]).toEqual(["프랭크", false, false]);
  });

  test("다시 시도가 끝날 때까지 문구가 남고, 못 받은 것만 다시 받는다", async () => {
    await open({ [trophyStats(31)]: status(400) });
    expect(screen.getByText(STATS_FAILED)).toBeOnTheScreen();
    expect([roleLine(), names()]).toEqual([null, BY_TROPHIES]);
    expect(labels()[0]).toBe("프랭크, 탱커, 파워 11, 트로피 1,351, 전투 기록 없음, 승률 기록 없음");
    const again = held(json(stats));
    replies[trophyStats(31)] = again.reply;
    const before = requestsOf(api).length;
    await press("button", AGAIN);
    await pass(500);
    expect(screen.getByText(STATS_FAILED)).toBeOnTheScreen();
    expect(button(AGAIN)).toBeBusy();
    expect(waiting()).toEqual(LOADED);
    await again.open();
    expect([screen.queryByText(STATS_FAILED), names()[0]]).toEqual([null, "모티스"]);
    expect(requestsOf(api).slice(before)).toEqual([get(trophyStats(31))]);
  });

  test("시즌 목록을 못 받으면 다시 시도가 통계까지 잇는다", async () => {
    await open({ [BRAWL_PASS]: status(400) });
    expect(screen.getByText(STATS_FAILED)).toBeOnTheScreen();
    // 셀렉트의 자리에 덩어리가 남지 않는다
    expect([select("시즌"), seasonBlocks(), names().length]).toEqual([null, 0, 14]);
    replies[BRAWL_PASS] = playerReplies()[BRAWL_PASS]!;
    const before = requestsOf(api).length;
    await press("button", AGAIN);
    expect(requestsOf(api).slice(before)).toEqual([BRAWL_PASS, trophyStats(31)].map(get));
    expect([names()[0], chosen("시즌")]).toEqual(["모티스", "시즌 31"]);
  });

  test("보유 브롤러를 못 받으면 카드 하나이고 표가 없다", async () => {
    await open({ [OWNED]: status(400), [trophyStats(31)]: status(400) });
    expect(screen.getByText(OWNED_FAILED)).toBeOnTheScreen();
    expect([screen.queryByText(STATS_FAILED), heads()[0], waiting(), names()]).toEqual([null, undefined, LOADED, []]);
    expect(screen.getAllByRole("button", { name: /다시 시도|초기화/ })).toHaveLength(1);
    replies[OWNED] = owned;
    const before = requestsOf(api).length;
    await press("button", AGAIN);
    expect(requestsOf(api).slice(before)).toEqual([get(OWNED)]);
    await pass(300);
    expect(screen.getByText(STATS_FAILED)).toBeOnTheScreen();
    expect(names()).toEqual(BY_TROPHIES);
  });

  test("연결 없이 열면 연결 없음 하나이고, 연결되면 이어서 받는다", async () => {
    onlineManager.setOnline(false);
    await open();
    expect(screen.getAllByText(OFFLINE)).toHaveLength(1);
    expect([requestsOf(api), waiting(), seasonBlocks()]).toEqual([[], LOADED, 0]);
    await connect(true);
    await pass(500);
    expect([screen.queryByText(OFFLINE), names()[0]]).toEqual([null, "모티스"]);
  });

  test("연결 없이 시즌을 바꾸면 그렇다고 알리고, 이어지면 스스로 받는다", async () => {
    await open();
    await connect(false);
    // 끊긴 것만으로는 바뀌지 않는다
    expect(screen.queryByText(OFFLINE)).toBeNull();
    await choose("시즌", "시즌 30");
    await pass(100);
    expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
    expect([names(), waiting(), hasBand()]).toEqual([BY_TROPHIES, LOADED, false]);
    jest.mocked(getNetworkStateAsync).mockResolvedValue({ type: NetworkStateType.NONE, isConnected: false });
    await press("button", AGAIN);
    expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
    expect(count(trophyStats(30))).toBe(0);
    await connect(true);
    expect([screen.queryByText(OFFLINE), names()[0]]).toEqual([null, "프랭크"]);
    expect(count(trophyStats(30))).toBe(1);
  });

  test("받아 둔 시즌은 연결이 없어도 보인다", async () => {
    await open({ [rankedStats(13)]: FRANK_STATS });
    await press("radio", "경쟁전");
    expect(names()[0]).toBe("프랭크");
    await connect(false);
    await press("radio", "트로피전");
    expect([screen.queryByText(OFFLINE), names()[0]]).toEqual([null, "모티스"]);
  });

  test("백분위가 실패해도 문구가 없다", async () => {
    await open({ [PERCENTILE]: status(500) });
    expect([button(AGAIN), names()[0]]).toEqual([null, "모티스"]);
    await press("button", "불 더 보기");
    expect(screen.getByText("최고 트로피")).toBeOnTheScreen();
    expect(screen.queryByText("트로피 상위")).toBeNull();
  });

  // 저장된 적 없는 플레이어의 보유 브롤러는 빈 목록이다. 곧 없음 화면이 덮는다
  test("프로필이 오기 전의 빈 보유 브롤러는 받은 것으로 치지 않는다", async () => {
    const profile = held(json(playerReplies()[PROFILE]!));
    await open({ [PROFILE]: profile.reply, [OWNED]: status(404), [trophyStats(31)]: status(404) }, <Brawlers head={<Head />} />);
    expect([screen.queryByText(EMPTY), waiting()]).toEqual([null, LOADING]);
    await profile.open();
    expect(waiting()).toEqual(LOADED);
    expect(screen.getByText("해당 조건에 통계 데이터가 없어요")).toBeOnTheScreen();
  });
});

describe("자리", () => {
  const LINE_Y = 72;
  let toOffset: jest.SpiedFunction<FlatList["scrollToOffset"]>;
  const minHeight = () => StyleSheet.flatten(screen.getByTestId("scroll").props.contentContainerStyle).minHeight;
  const KEPT = 48 + LINE_Y + 875;
  async function openPlaced(ui = <Brawlers />) {
    toOffset = jest.spyOn(FlatList.prototype, "scrollToOffset");
    await open({}, ui);
    await fireEvent(screen.getByTestId("name-line"), "layout", { nativeEvent: { layout: { x: 16, y: LINE_Y, width: 380, height: 44 } } });
  }

  test("칸에 초점이 있거나 글이 있는 동안 그 줄을 위에 붙잡고, 지우고 나가면 놓는다", async () => {
    await openPlaced();
    // 누를 때 늘고 나갈 때 줄면 내용이 짧은 화면이 당겨져, 그 순간 연 정렬 목록이 셀렉트와 어긋난다
    expect(minHeight()).toBe(KEPT);
    expect(toOffset).not.toHaveBeenCalled();
    await fireEvent(field(), "focus");
    await pass(100);
    expect(minHeight()).toBe(KEPT);
    expect(toOffset.mock.calls).toEqual([[{ offset: 48 + LINE_Y - 12, animated: false }]]);
    await type("없는 이름");
    await fireEvent(field(), "blur");
    await pass(100);
    expect(minHeight()).toBe(KEPT);
    await type("");
    expect(minHeight()).toBe(KEPT);
    expect(toOffset).toHaveBeenCalledTimes(1);
    // 놓은 뒤에는 다른 칸의 키보드가 떠도 밀지 않는다
    await act(async () => DeviceEventEmitter.emit("keyboardDidShow", { endCoordinates: { height: 300 } }));
    expect(toOffset).toHaveBeenCalledTimes(1);
  });

  test("다른 화면에 다녀와도 다시 밀지 않고, 적은 글과 거른 줄이 그대로다", async () => {
    await openPlaced(<Covered />);
    await fireEvent(field(), "focus");
    await type("콜");
    await cover(true);
    await pass(100);
    await cover(false);
    await pass(100);
    expect(toOffset).toHaveBeenCalledTimes(1);
    expect([field().props.value, names()]).toEqual(["콜", ["콜트"]]);
  });

  test("좁으면 파워를 펼친 내용으로 옮긴다", async () => {
    await open();
    expect(screen.getByText("P10 · 846", { includeHiddenElements: true })).toBeOnTheScreen();
    // 표는 창보다 양옆 16 씩 좁다. 360 이 다 표의 폭이면 1.15배까지 든다
    await act(async () => Dimensions.set({ window: { width: 360, height: 915, scale: 3, fontScale: 1.15 } }));
    expect(screen.queryByText("P10 · 846", { includeHiddenElements: true })).toBeNull();
    await act(async () => Dimensions.set({ window: { width: 800, height: 915, scale: 2, fontScale: 1.3 } }));
    expect(screen.getByText("P10 · 846", { includeHiddenElements: true })).toBeOnTheScreen();
  });
});
