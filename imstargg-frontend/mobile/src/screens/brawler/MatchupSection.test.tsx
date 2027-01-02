import enemies from "@fixtures/statistics/enemy/16000001.json";
import pairs from "@fixtures/statistics/pair/16000001.json";
import trios from "@fixtures/statistics/trio/16000001.json";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { createRef, useState, type Ref } from "react";
import { AccessibilityInfo, Dimensions, StyleSheet, type HostInstance } from "react-native";
import type { Brawler } from "@/domains/brawler/model";
import type { StatsFilter } from "@/domains/statistics/queries";
import type { StatsTierRange } from "@/domains/statistics/ranges";
import { buildQuery } from "@/lib/http/client";
import { Button } from "~/ds/Button";
import { colors, sizes } from "~/ds/tokens";
import type { Retry } from "~/platform/useRetry";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { MatchupSection } from "./MatchupSection";

const COLT: Brawler = { id: 16000001, name: "콜트", rarity: "RARE", role: "DAMAGE_DEALER", portraitImageUrl: null, pinImageUrl: null };
const [BASIC, HIGH, TOP] = ["TROPHY_1000_PLUS", "TROPHY_1500_PLUS", "TROPHY_2000_PLUS"] as const;
const filterOf = (tierRange: StatsTierRange): StatsFilter => ({ tierRange, patchDate: "2026-11-11" });
const pathOf = (kind: "enemy" | "pair" | "trio") => (tierRange: StatsTierRange) =>
  `/v1/statistics/brawler/${kind}/result${buildQuery({ brawlerId: COLT.id, ...filterOf(tierRange) })}`;
const [enemyOf, pairOf, trioOf] = [pathOf("enemy"), pathOf("pair"), pathOf("trio")];
const get = (path: string) => `GET ${path}`;

/** 앞에서 이만큼을 건너뛴 줄. 구간마다 첫 줄이 다르다. */
const from = <T,>({ content }: { content: T[] }, start: number, count = 7) => ({ content: content.slice(start, start + count) });
const answers = (): Record<string, object> => ({
  [enemyOf(BASIC)]: enemies,
  [enemyOf(HIGH)]: from(enemies, 1),
  [enemyOf(TOP)]: from(enemies, 2),
  [pairOf(BASIC)]: pairs,
  [pairOf(HIGH)]: from(pairs, 1),
  [pairOf(TOP)]: from(pairs, 2),
  [trioOf(BASIC)]: trios,
  [trioOf(HIGH)]: from(trios, 0),
});
const NOTHING = { content: [] };

const status = (code: number) => () => new Response(null, { status: code });
/** 열어 줄 때까지 기다리게 하는 답. */
function held(body: object) {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return {
    reply: () => opened.then(() => Response.json(body)),
    /** 답만 오고, 화면은 아직 모른다. 화면에는 다음 박자에 알린다. */
    arrive: () =>
      act(async () => {
        open();
        for (let turn = 0; turn < 50; turn++) await Promise.resolve();
      }),
    open: async () => {
      await act(async () => open());
      await pass(100);
    },
  };
}
/** 시계를 100ms 씩 보낸다. */
async function pass(ms: number) {
  for (let left = ms; left > 0; left -= 100) await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(100, left))));
}

type HostProps = { start: StatsFilter | null | undefined; blocked: Retry<unknown> | null; titleRef?: Ref<HostInstance> };
/** 화면의 거르기를 대신한다. */
function Host({ start, blocked, titleRef }: HostProps) {
  const [filter, setFilter] = useState(start);
  return (
    <>
      {[BASIC, HIGH, TOP].map((tierRange) => <Button key={tierRange} variant="text" onPress={() => setFilter(filterOf(tierRange))}>{tierRange}</Button>)}
      <MatchupSection brawler={COLT} filter={filter} blocked={blocked} titleRef={titleRef} />
    </>
  );
}

let replies: Record<string, object>;
let api: ReturnType<typeof mockApi>;
/** replies 를 고치면 다음 답이 바뀐다. */
async function open(change: Record<string, object> = {}, props: Partial<HostProps> = {}) {
  replies = { ...answers(), ...change };
  api = mockApi(replies);
  await renderScreen(<Host start={filterOf(BASIC)} blocked={null} {...props} />);
  await pass(100);
}
/** 그 일로 새로 보낸 요청. */
async function asked(work: () => Promise<unknown>) {
  const before = requestsOf(api).length;
  await work();
  await pass(100);
  return requestsOf(api).slice(before);
}
const press = async (name: string) => {
  await fireEvent.press(screen.getByRole("button", { name }));
  await pass(100);
};
const pick = async (name: string) => {
  await fireEvent.press(screen.getByRole("radio", { name }));
  await pass(100);
};
const connect = async (on: boolean) => {
  await act(async () => onlineManager.setOnline(on));
  await pass(100);
};

const [FAILED, OFFLINE, PREPARING, INSUFFICIENT] = ["통계를 불러오지 못했어요", "인터넷에 연결되지 않았어요", "통계를 준비하고 있어요", "데이터가 부족해요"];
const TITLES = { hard: "콜트에게 어려운 상대", easy: "콜트에게 쉬운 상대", pair: "함께하면 좋은 브롤러", trio: "함께하면 좋은 3인 조합" };
const headings = () => screen.getAllByRole("heading").map((heading) => heading.children.join(""));
const count = (text: string) => screen.queryAllByText(text).length;
/** 줄을 읽는 문장. 조합의 것에는 '조합 승률' 이 있다. */
const linesOf = (kind: "enemy" | "pair") =>
  screen.queryAllByRole("link", { name: kind === "enemy" ? /^[^,]+, 승률 / : /, 조합 승률 / }).map(({ props }): string => props.accessibilityLabel);
const firstOf = (kind: "enemy" | "pair") => linesOf(kind)[0]?.split(", ")[0];
/** 3인 줄의 초상. */
const members = () => screen.queryAllByRole("link", { name: /^[^,]+$/ }).map(({ props }): string => props.accessibilityLabel);
const waiting = () => screen.queryAllByTestId("waiting-matchups").length;
/** 새 값을 기다리는 동안 머리 아래에 서는 띠. */
const bands = () => screen.container.queryAll(({ props }) => StyleSheet.flatten(props.style)?.height === 2).length;
const isDim = (name: string) => screen.getAllByText(name, { includeHiddenElements: true }).map(({ props }) => StyleSheet.flatten(props.style).color === colors["ink-3"]);

beforeEach(() => jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

describe("고르기", () => {
  test("처음은 어려운 상대와 2인이다", async () => {
    await open();
    expect(requestsOf(api)).toEqual([enemyOf(BASIC), pairOf(BASIC)].map(get));
    expect(headings()).toEqual(["이기는 법", TITLES.hard, TITLES.pair]);
    expect(["어려운 상대", "2인 조합"].map((name) => screen.queryByRole("radio", { name, checked: true }) !== null)).toEqual([true, true]);
    // 승률이 낮은 상대, 조합 승률이 높은 팀원부터 다섯
    expect([linesOf("enemy").length, linesOf("pair").length]).toEqual([5, 5]);
    expect([linesOf("enemy")[0], linesOf("pair")[0]]).toEqual(["선더 프로그, 승률 27.7%, 전투 39,660", "선더 프로그, 조합 승률 64.2%, 전투 19,297"]);
    // 초상은 따로 읽히지 않는다
    expect(screen.queryAllByRole("img")).toEqual([]);
    expect(["상대", "승률", "팀원", "조합 승률", "전투"].map(count)).toEqual([1, 1, 1, 1, 2]);
  });

  test("물음표는 누구의 승률인지 말한다", async () => {
    await open();
    for (const [name, text] of [
      ["승률 설명", "이 브롤러를 상대한 콜트의 승률이에요."],
      ["조합 승률 설명", "이 브롤러와 한 팀일 때의 승률이에요."],
    ] as const) {
      await press(name);
      expect(within(screen.getByTestId("float")).getByText(text)).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
    }
    await pick("3인 조합");
    await press("조합 승률 설명");
    expect(within(screen.getByTestId("float")).getByText("세 브롤러가 한 팀일 때의 승률이에요.")).toBeOnTheScreen();
  });

  test("쉬운 상대로 바꿔도 다시 묻지 않는다", async () => {
    await open();
    expect(await asked(() => pick("쉬운 상대"))).toEqual([]);
    expect(headings()).toEqual(["이기는 법", TITLES.easy, TITLES.pair]);
    const winRates = linesOf("enemy").map((line) => Number(/승률 ([\d.]+)%/.exec(line)![1]));
    expect(winRates).toEqual(winRates.toSorted((a, b) => b - a));
    expect(winRates[0]).toBeGreaterThan(50);
    await pick("어려운 상대");
    expect(firstOf("enemy")).toBe("선더 프로그");
  });

  test("3인은 고를 때 받는다", async () => {
    const late = held(trios);
    await open({ [trioOf(BASIC)]: late.reply });
    expect(await asked(() => pick("3인 조합"))).toEqual([get(trioOf(BASIC))]);
    expect(headings()).toEqual(["이기는 법", TITLES.hard, TITLES.trio]);
    expect([waiting(), linesOf("pair")]).toEqual([1, []]);
    await late.open();
    // 갈 곳이 둘이라 줄이 아니라 초상이 링크다. 승률과 전투 수는 따로 읽힌다
    expect(members()).toEqual(["빈스", "선더 프로그", "멜로디", "선더 프로그", "그리프", "선더 프로그", "스타 노바", "선더 프로그", "멜로디", "노리"]);
    expect([count("77.7%"), count("367"), screen.queryAllByRole("img").length]).toEqual([1, 1, 0]);
    // 카드에는 이름을 적지 않는다
    expect(screen.queryByText("노리", { includeHiddenElements: true })).toBeNull();
    expect(await asked(() => pick("2인 조합"))).toEqual([]);
    expect(firstOf("pair")).toBe("선더 프로그");
  });

  test("구간을 바꿔도 고른 것이 남고, 보지 않는 3인은 묻지 않는다", async () => {
    await open();
    await pick("쉬운 상대");
    await pick("3인 조합");
    await pick("2인 조합");
    expect(await asked(() => press(HIGH))).toEqual([enemyOf(HIGH), pairOf(HIGH)].map(get));
    expect(headings()).toEqual(["이기는 법", TITLES.easy, TITLES.pair]);
    expect(await asked(() => pick("3인 조합"))).toEqual([get(trioOf(HIGH))]);
  });
});

describe("상태", () => {
  test("다른 구간을 받는 동안 앞 표가 남고, 앞이 0줄이면 부족하다고 하지 않는다", async () => {
    const [enemy, pair, next] = [held(from(enemies, 1)), held(NOTHING), held(from(pairs, 2))];
    await open({ [enemyOf(HIGH)]: enemy.reply, [pairOf(HIGH)]: pair.reply, [pairOf(TOP)]: next.reply });
    await press(HIGH);
    // 금방 끝나는 답에는 흐려지지 않는다
    expect([bands(), ...isDim("빈스")]).toEqual([0, false, false]);
    await pass(100);
    expect([bands(), ...isDim("빈스")]).toEqual([2, true, true]);
    expect([firstOf("enemy"), firstOf("pair"), waiting()]).toEqual(["선더 프로그", "선더 프로그", 0]);
    await enemy.open();
    expect([bands(), firstOf("enemy"), firstOf("pair")]).toEqual([1, "빈스", "선더 프로그"]);
    await pair.open();
    expect([count(INSUFFICIENT), bands(), linesOf("pair")]).toEqual([1, 0, []]);

    await press(TOP);
    await pass(100);
    expect([count(INSUFFICIENT), waiting(), bands()]).toEqual([0, 1, 0]);
    await next.open();
    expect([count(INSUFFICIENT), waiting(), firstOf("pair")]).toEqual([0, 0, "멜로디"]);
  });

  test("답이 온 박자에 또 고르면 받아 둔 한 구간의 표가 흐린 채 남는다", async () => {
    const [high, top] = [held(from(enemies, 1)), held(from(enemies, 2))];
    await open({ [enemyOf(HIGH)]: high.reply, [enemyOf(TOP)]: top.reply });
    await press(HIGH);
    await high.arrive();
    await fireEvent.press(screen.getByRole("button", { name: TOP }));
    await pass(300);
    // 카드에는 구간이 적히지 않아, 스쳐 간 구간의 줄이어도 다른 것과 어긋나지 않는다
    expect(linesOf("enemy").map((line) => line.split(", ")[0])).toEqual(["빈스", "행크", "루", "올리", "애쉬"]);
    expect([bands(), isDim("행크").includes(true)]).toEqual([1, true]);
    await top.open();
    expect([firstOf("enemy"), bands()]).toEqual(["행크", 0]);
  });

  test("받지 못한 구간을 거쳐 다른 구간으로 가면 마지막으로 받은 표가 남는다", async () => {
    const top = held(from(enemies, 2));
    await open({ [enemyOf(HIGH)]: status(400), [enemyOf(TOP)]: top.reply });
    await press(HIGH);
    expect([count(FAILED), linesOf("enemy")]).toEqual([1, []]);
    await press(TOP);
    expect([count(FAILED), firstOf("enemy")]).toEqual([0, "선더 프로그"]);
    await top.open();
    expect(firstOf("enemy")).toBe("행크");
  });

  test("받지 못한 카드만 실패이고 다시 시도는 그것만 다시 받는다", async () => {
    await open({ [enemyOf(BASIC)]: status(400) });
    expect(headings()).toEqual(["이기는 법", TITLES.hard, TITLES.pair]);
    expect([count(FAILED), firstOf("pair")]).toEqual([1, "선더 프로그"]);
    const again = held(enemies);
    replies[enemyOf(BASIC)] = again.reply;
    expect(await asked(() => press("다시 시도"))).toEqual([get(enemyOf(BASIC))]);
    // 끝날 때까지 문구가 남는다
    expect([count(FAILED), waiting()]).toEqual([1, 0]);
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeBusy();
    await again.open();
    expect([count(FAILED), firstOf("enemy")]).toEqual([0, "선더 프로그"]);
  });

  test("3인도 구간을 바꾸면 앞 표가 흐려지고, 3인만 실패하면 그 카드만 알리고 그것만 다시 받는다", async () => {
    const high = held(from(trios, 1));
    await open({ [trioOf(HIGH)]: high.reply, [trioOf(TOP)]: status(400) });
    await pick("3인 조합");
    const before = members();
    await press(HIGH);
    await pass(200);
    expect([bands(), members()]).toEqual([1, before]);
    await high.open();
    expect(bands()).toBe(0);
    expect(members()).not.toEqual(before);
    await press(TOP);
    expect([count(FAILED), waiting(), members(), firstOf("enemy")]).toEqual([1, 0, [], "행크"]);
    expect(await asked(() => press("다시 시도"))).toEqual([get(trioOf(TOP))]);
  });

  test("연결 없이 바꾸면 앞 표를 두지 않고 알리고, 이어지면 스스로 받는다", async () => {
    await open();
    await connect(false);
    expect([count(OFFLINE), firstOf("enemy")]).toEqual([0, "선더 프로그"]);
    await press(HIGH);
    expect([count(OFFLINE), linesOf("enemy"), linesOf("pair")]).toEqual([2, [], []]);
    await connect(true);
    expect([count(OFFLINE), firstOf("enemy"), firstOf("pair")]).toEqual([0, "빈스", "빈스"]);
  });

  test("패치를 모르는 동안에는 묻지 않고 표의 자리를 채운다", async () => {
    await open({}, { start: undefined });
    expect(requestsOf(api)).toEqual([]);
    expect(headings()).toEqual(["이기는 법", TITLES.hard, TITLES.pair]);
    expect([waiting(), count("상대"), count(PREPARING)]).toEqual([2, 1, 0]);
    // 그사이 고른 것은 패치를 안 뒤에도 남는다
    await pick("3인 조합");
    expect(await asked(() => press(BASIC))).toEqual([enemyOf(BASIC), pairOf(BASIC), trioOf(BASIC)].map(get));
    expect([waiting(), headings()[2]]).toEqual([0, TITLES.trio]);
  });

  test("패치가 없으면 준비 중이고 연결이 끊겨도 그대로다", async () => {
    await open({}, { start: null });
    const state = () => [headings(), count(PREPARING), count(OFFLINE), screen.queryAllByRole("radio").length];
    expect(state()).toEqual([["이기는 법"], 1, 0, 0]);
    await connect(false);
    expect(state()).toEqual([["이기는 법"], 1, 0, 0]);
    expect(requestsOf(api)).toEqual([]);
  });

  test("패치 목록을 받지 못하면 카드 하나로 알리고 다시 시도로 이어진다", async () => {
    const retry = jest.fn();
    await open({}, { start: undefined, blocked: { offline: false, failed: true, retrying: false, retry, data: undefined } });
    expect([headings(), count(FAILED), waiting()]).toEqual([["이기는 법"], 1, 0]);
    await press("다시 시도");
    expect(retry).toHaveBeenCalledTimes(1);
    expect(requestsOf(api)).toEqual([]);
  });

  test("제목에 읽기 초점을 줄 수 있다", async () => {
    const title = createRef<HostInstance>();
    await open({}, { titleRef: title });
    expect(title.current).not.toBeNull();
  });
});

describe("전체 보기", () => {
  const more = () => screen.queryAllByRole("button", { name: /전체 보기$/ }).map(({ props }): string => props.accessibilityLabel);

  test("다섯 줄이면 전체 보기가 없다", async () => {
    await open({ [enemyOf(BASIC)]: from(enemies, 0, 5), [pairOf(BASIC)]: from(pairs, 0, 6) });
    expect([linesOf("enemy").length, linesOf("pair").length]).toEqual([5, 5]);
    expect(more()).toEqual(["함께하면 좋은 브롤러 전체 보기"]);
  });

  test("전체 보기는 거른 줄 모두다", async () => {
    // 전투가 2,000 보다 적은 둘은 카드에도 창에도 없다
    const content = from(enemies, 0, 9).content.map((item, i) => (i < 2 ? { ...item, battleCount: 1_999 } : item));
    await open({ [enemyOf(BASIC)]: { content } });
    await press("콜트에게 어려운 상대 전체 보기");
    const dialog = within(screen.getByTestId("dialog"));
    expect(dialog.getByRole("heading", { name: TITLES.hard })).toBeOnTheScreen();
    const names = dialog.getAllByRole("link").map(({ props }) => props.accessibilityLabel.split(", ")[0]);
    expect(names).toEqual(content.slice(2).map(({ enemyBrawler }) => enemyBrawler.name.ko));
    // 표 머리는 줄과 함께 밀리지 않는다
    expect(dialog.getByRole("button", { name: "승률 설명" })).toBeOnTheScreen();
    await press("닫기");
    expect(screen.queryByTestId("dialog")).toBeNull();
  });

  test("앞 구간의 줄을 연 창도 흐리고, 새 값이 오면 풀린다", async () => {
    const late = held(from(enemies, 1));
    await open({ [enemyOf(HIGH)]: late.reply });
    await press(HIGH);
    await pass(200);
    await press("콜트에게 어려운 상대 전체 보기");
    // 띠는 창이 열린 때부터 센다
    await pass(100);
    const dialog = within(screen.getByTestId("dialog"));
    const isWaiting = () => [
      StyleSheet.flatten(dialog.getByText("행크", { includeHiddenElements: true }).props.style).color === colors["ink-3"],
      screen.getByTestId("dialog").queryAll(({ props }) => StyleSheet.flatten(props.style)?.height === 2).length,
    ];
    expect(isWaiting()).toEqual([true, 1]);
    await late.open();
    expect(isWaiting()).toEqual([false, 0]);
  });

  test("창을 닫으면 읽기 초점이 연 버튼으로 돌아간다", async () => {
    await open();
    await press("콜트에게 어려운 상대 전체 보기");
    const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mockClear();
    await press("닫기");
    await pass(100);
    expect(focus.mock.calls.map(([target]) => (target as unknown as { props: { "aria-label"?: string; accessibilityLabel?: string } }).props)).toEqual([
      expect.objectContaining({ accessibilityLabel: "콜트에게 어려운 상대 전체 보기" }),
    ]);
  });

  // 열 줄만 그리고 이어 그리면 창이 열리자마자 위아래로 자란다
  test("창은 처음부터 화면을 채울 만큼 그린다", async () => {
    await open();
    await press("콜트에게 어려운 상대 전체 보기");
    expect(within(screen.getByTestId("dialog")).getAllByRole("link").length * sizes["row-h-mobile"]).toBeGreaterThanOrEqual(Dimensions.get("window").height);
  });

  test("조합의 창은 누구와 함께인지 말하고, 3인은 초상 아래에 이름을 적는다", async () => {
    await open();
    await press("함께하면 좋은 브롤러 전체 보기");
    expect(screen.getByRole("heading", { name: "콜트와 함께하면 좋은 브롤러" })).toBeOnTheScreen();
    await press("닫기");
    await pick("3인 조합");
    await press("함께하면 좋은 3인 조합 전체 보기");
    const dialog = within(screen.getByTestId("dialog"));
    expect(dialog.getByRole("heading", { name: "콜트와 함께하면 좋은 3인 조합" })).toBeOnTheScreen();
    const links = dialog.getAllByRole("link", { name: "노리" });
    expect(links.length).toBeGreaterThan(0);
    expect(dialog.getAllByText("노리", { includeHiddenElements: true })).toHaveLength(links.length);
  });

  // 제목이 길면 버튼이 설 때 두 줄이 된다
  test("받는 동안 버튼의 자리를 비워 둔다", async () => {
    const late = held(enemies);
    await open({ [enemyOf(BASIC)]: late.reply });
    const places = () => screen.getAllByText("전체 보기", { includeHiddenElements: true }).length;
    expect([places(), more()]).toEqual([2, ["함께하면 좋은 브롤러 전체 보기"]]);
    await late.open();
    expect([places(), more().length]).toEqual([2, 2]);
  });
});
