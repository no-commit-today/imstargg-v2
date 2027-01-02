import colt from "@fixtures/brawlers/16000001.json";
import info from "@fixtures/brawler-info.json";
import ownership from "@fixtures/statistics/item-ownership/16000001.json";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { useState, type ComponentProps } from "react";
import { ScrollView, StyleSheet, type ScrollViewInstance } from "react-native";
import type { BrawlerWithItemsResponse } from "@/domains/brawler/dto";
import { toBrawlerWithItems, type BrawlerItems } from "@/domains/brawler/model";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import type { BrawlerTrophyRange } from "@/domains/statistics/ranges";
import { buildQuery } from "@/lib/http/client";
import { colors } from "~/ds/tokens";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { BuildCard } from "./BuildCard";

const { brawler: COLT, items: ITEMS } = toBrawlerWithItems(colt as BrawlerWithItemsResponse);
const INFO = `/v1/brawlers/${COLT.id}/info`;
const ownershipOf = (trophyRange: BrawlerTrophyRange) => `/v1/statistics/brawler/item/ownership${buildQuery({ brawlerId: COLT.id, trophyRange })}`;
const [R1000, R2000] = [ownershipOf("TROPHY_1000_PLUS"), ownershipOf("TROPHY_2000_PLUS")];

const status = (code: number) => () => new Response(null, { status: code });
/** 답을 문으로 막아 둔다. */
function held(body: object) {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return {
    reply: () => opened.then(() => Response.json(body)),
    open: async () => {
      await act(async () => open());
      await pass(100);
    },
  };
}
async function pass(ms: number) {
  for (let left = ms; left > 0; left -= 100) await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(100, left))));
}

type Props = ComponentProps<typeof BuildCard>;
/** 트로피 구간을 가지는 화면의 몫. */
function Screen(props: Partial<Props>) {
  const [trophy, setTrophy] = useState<BrawlerTrophyRange>("TROPHY_1000_PLUS");
  return <BuildCard brawler={COLT} items={ITEMS} blocked={null} hasInfo trophy={trophy} onTrophyChange={setTrophy} {...props} />;
}
let replies: Record<string, object>;
let api: ReturnType<typeof mockApi>;
async function open(change: Record<string, object> = {}, props: Partial<Props> = {}) {
  replies = { [INFO]: info, [R1000]: ownership, [R2000]: ownership, ...change };
  api = mockApi(replies);
  await renderScreen(<Screen {...props} />);
  await pass(100);
}
const pressButton = async (name: string) => {
  await fireEvent.press(screen.getByRole("button", { name }));
  await pass(100);
};
async function choose(option: string) {
  await fireEvent.press(screen.getByRole("combobox", { name: /^트로피 구간, / }));
  await fireEvent.press(screen.getByRole("radio", { name: option }));
  await pass(100);
}

const [FAILED, OFFLINE, INSUFFICIENT] = ["통계를 불러오지 못했어요", "인터넷에 연결되지 않았어요", "데이터가 부족해요"];
/** 줄의 문장. 누르는 줄과 아닌 줄을 함께 본다. */
const labels = () => screen.queryAllByLabelText(/, 보유율 /).map(({ props }): string => props.accessibilityLabel ?? props["aria-label"]);
const buttons = () => screen.queryAllByRole("button", { name: /, 보유율 / }).map(({ props }): string => props.accessibilityLabel);
const groups = () => screen.queryAllByRole("heading").map(({ children }) => children.join("")).slice(1);
const waiting = () => screen.queryByTestId("waiting-build");
/** 기다리는 동안 줄마다의 그림 자리의 색. */
const blocks = () =>
  waiting()!
    .queryAll(({ type, props }) => type === "View" && props["aria-hidden"] === true && StyleSheet.flatten(props.style).width === 28)
    .map(({ props }) => StyleSheet.flatten(props.style).backgroundColor);

beforeEach(() => void jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

const GEARS = ["속도, 보유율 80.4%", "시야, 보유율 73.9%", "회복, 보유율 65.2%", "보호막, 보유율 58.7%", "피해, 보유율 52.2%", "가젯 재사용 대기 시간, 보유율 45.7%", "재장전 속도, 보유율 37.0%"];
const OTHERS = [
  "쾌속 장전기, 보유율 97.8%",
  "실버 불렛, 보유율 89.1%",
  "스피드 부츠, 보유율 95.7%",
  "매그넘 스페셜, 보유율 87.0%",
  "쌍권총, 보유율 60.9%",
];

test("묶음마다 보유율이 높은 순으로 서고 기어는 셋까지다", async () => {
  await open();
  expect(screen.getByRole("heading", { name: "빌드" })).toBeOnTheScreen();
  expect(groups()).toEqual(["가젯", "스타파워", "하이퍼차지", "기어", "버피"]);
  expect(labels().slice(0, 8)).toEqual([...OTHERS, ...GEARS.slice(0, 3)]);
  await pressButton("기어 4개 더 보기");
  expect(labels().slice(5, 12)).toEqual(GEARS);
  await pressButton("기어 접기");
  expect(labels().slice(5, 8)).toEqual(GEARS.slice(0, 3));
});

test("보유율의 뜻은 첫 묶음에만 있다", async () => {
  await open();
  expect(screen.getAllByText("보유율")).toHaveLength(5);
  await pressButton("보유율 설명");
  expect(screen.getByText(METRIC_DESCRIPTION.ownershipRate)).toBeOnTheScreen();
});

test("받는 동안 연 보유율의 뜻은 값이 와도 닫히지 않는다", async () => {
  const late = held(ownership);
  await open({ [R1000]: late.reply });
  await pressButton("보유율 설명");
  await late.open();
  // 뜻이 떠 있는 동안 뒤의 것은 읽히지 않는다
  expect(screen.getByLabelText(OTHERS[0]!, { includeHiddenElements: true })).toBeOnTheScreen();
  expect(screen.getByText(METRIC_DESCRIPTION.ownershipRate)).toBeOnTheScreen();
});

test("보유율이 없으면 0% 가 아니다", async () => {
  await open();
  expect(labels().slice(-3)).toEqual(["가젯 버피, 보유율 30.0%", "스타파워 버피, 보유율 20.0%", "하이퍼차지 버피, 보유율 기록 없음"]);
  expect(screen.getByText("–")).toBeOnTheScreen();
  expect(screen.queryByText("0.0%")).toBeNull();
});

test("기어 밖의 줄은 정보 창을 가젯부터 연다", async () => {
  const scrollTo = jest.spyOn((ScrollView as unknown as { prototype: ScrollViewInstance }).prototype, "scrollTo");
  await open();
  expect(buttons()).toEqual([...OTHERS, "가젯 버피, 보유율 30.0%", "스타파워 버피, 보유율 20.0%", "하이퍼차지 버피, 보유율 기록 없음"]);
  await pressButton("스피드 부츠, 보유율 95.7%");
  expect(screen.getByRole("heading", { name: "콜트" })).toBeOnTheScreen();
  expect(screen.getByText("Lv.11")).toBeOnTheScreen();
  await fireEvent(screen.getByTestId("info-items"), "layout", { nativeEvent: { layout: { x: 0, y: 480, width: 348, height: 640 } } });
  await pass(100);
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 480, animated: false });
  await pressButton("닫기");
  expect(screen.queryByTestId("dialog")).toBeNull();
});

test("정보 문서가 없으면 줄이 눌리지 않고, 읽는 문장은 그대로다", async () => {
  await open({}, { hasInfo: false });
  expect(buttons()).toEqual([]);
  expect(labels().slice(0, 5)).toEqual(OTHERS);
});

test("다른 구간을 받는 동안에는 앞 값 없이 바로 덩어리이고, 묶음과 줄의 수가 그대로다", async () => {
  const next = held({ ...ownership, gadgets: ownership.gadgets.map((item) => ({ ...item, ownershipRate: 0.5 })) });
  await open({ [R2000]: next.reply });
  await pressButton("기어 4개 더 보기");
  await choose("브롤러 2,000+");
  expect(screen.getByRole("combobox", { name: "트로피 구간, 브롤러 2,000+" })).toBeOnTheScreen();
  expect([labels(), groups()]).toEqual([[], ["가젯", "스타파워", "하이퍼차지", "기어", "버피"]]);
  // 2 + 2 + 1 + 편 기어 7 + 3
  expect(blocks()).toEqual(Array(15).fill(colors.line));
  await next.open();
  expect(screen.getAllByText("50.0%")).toHaveLength(2);
  // 펼친 기어도 그대로다
  expect(screen.getByRole("button", { name: "기어 접기" })).toBeOnTheScreen();
});

test("처음 받는 동안에는 아이템을 몰라도 자리를 비워 두고 덩어리는 늦게 나타난다", async () => {
  await open({ [R1000]: held(ownership).reply }, { items: undefined });
  // 버피가 있는 브롤러는 셋에 하나다. 있는 것으로 보면 나머지의 아래가 올라온다
  expect(groups()).toEqual(["가젯", "스타파워", "하이퍼차지", "기어"]);
  expect(blocks()).toEqual(Array(8).fill(undefined));
});

test("등록된 아이템이 없으면 빈 카드가 아니다", async () => {
  const none: BrawlerItems = { gadgets: [], gears: [], starPowers: [], hyperCharge: null, buffies: null };
  await open({}, { items: none });
  expect(screen.getByText(INSUFFICIENT)).toBeOnTheScreen();
  expect([labels(), groups(), waiting()]).toEqual([[], [], null]);
});

test("받지 못하면 셀렉트를 남기고 알린다. 다시 시도는 보유율만 다시 받는다", async () => {
  await open({ [R1000]: status(400) });
  expect(screen.getByText(FAILED)).toBeOnTheScreen();
  expect([groups(), screen.queryAllByRole("combobox").length]).toEqual([[], 1]);
  replies[R1000] = ownership;
  await pressButton("다시 시도");
  expect(labels()[0]).toBe(OTHERS[0]);
  expect(requestsOf(api)).toEqual([R1000, R1000].map((path) => `GET ${path}`));
});

test("아이템도 보유율도 받지 못하면 버튼 하나가 둘을 다시 받는다", async () => {
  const retry = jest.fn();
  await open({ [R1000]: status(400) }, { items: undefined, blocked: { offline: false, failed: true, retrying: false, retry, data: undefined } });
  expect([screen.getAllByText(FAILED).length, screen.getAllByRole("button", { name: "다시 시도" }).length]).toEqual([1, 1]);
  replies[R1000] = ownership;
  await pressButton("다시 시도");
  expect([retry.mock.calls.length, requestsOf(api)]).toEqual([1, [R1000, R1000].map((path) => `GET ${path}`)]);
  // 하나가 와도 남은 것을 받지 못했다
  expect(screen.getByText(FAILED)).toBeOnTheScreen();
});

test("연결 없이 구간을 바꾸면 알리고 이어지면 스스로 받는다", async () => {
  await open();
  await act(async () => onlineManager.setOnline(false));
  await choose("브롤러 2,000+");
  expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
  await act(async () => onlineManager.setOnline(true));
  await pass(100);
  expect(labels()[0]).toBe(OTHERS[0]);
});
