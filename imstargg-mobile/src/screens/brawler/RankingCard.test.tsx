import colt from "@fixtures/brawlers/16000001.json";
import rankings from "@fixtures/rankings/brawlers.json";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import type { BrawlerResponse } from "@/domains/brawler/dto";
import { toBrawler } from "@/domains/brawler/model";
import { colors } from "~/ds/tokens";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { RankingCard } from "./RankingCard";

const mockNavigate = jest.fn<void, [href: string]>();
jest.mock("expo-router", () => {
  const router = { navigate: (href: string) => mockNavigate(href) };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

const COLT = toBrawler(colt.brawler as BrawlerResponse);
const rankingOf = (country: string) => `/v1/ranking/brawlers/${COLT.id}?country=${country}`;
const [GLOBAL, KR, JP] = ["global", "kr", "jp"].map(rankingOf) as [string, string, string];
const get = (path: string) => `GET ${path}`;
/** 한국은 앞의 둘이 없다. */
const KOREANS = { content: rankings.content.slice(2) };
const [LOST, NONE] = ["랭킹을 불러오지 못했어요", "랭킹 기록이 없어요"];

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

let replies: Record<string, object>;
let api: ReturnType<typeof mockApi>;
async function open(change: Record<string, object> = {}) {
  replies = { [GLOBAL]: rankings, [KR]: KOREANS, ...change };
  api = mockApi(replies);
  await renderScreen(<RankingCard brawler={COLT} />);
  await pass(100);
}
const press = async (role: "button" | "link", name: string | RegExp) => {
  await fireEvent.press(screen.getByRole(role, { name }));
  await pass(100);
};
const fold = () => press("button", "콜트 랭킹 TOP 5");
async function choose(option: string) {
  await fireEvent.press(screen.getByRole("combobox", { name: /^국가, / }));
  await fireEvent.press(screen.getByRole("radio", { name: option }));
  await pass(100);
}
const names = () => screen.queryAllByRole("link", { name: /^\d+위, / }).map(({ props }): string => props.accessibilityLabel.split(", ").find((part: string) => /여우|토끼|곰|사자/.test(part)));
const messages = () => [LOST, NONE].filter((text) => screen.queryByText(text));
const waiting = () => screen.queryByTestId("waiting-ranking") !== null;
const country = () => screen.queryByRole("combobox")?.props.accessibilityLabel;

const TOP = ["별빛여우11", "빠른여우14", "느린여우17", "하얀여우20", "별빛토끼23"];

beforeEach(() => {
  jest.useFakeTimers();
  mockNavigate.mockClear();
});
afterEach(() => void jest.useRealTimers());

test("랭킹은 펼칠 때 받고 국가가 남는다", async () => {
  await open();
  expect([requestsOf(api), country()]).toEqual([[], undefined]);
  await fold();
  expect([requestsOf(api), country(), names()]).toEqual([[get(GLOBAL)], "국가, 글로벌", TOP]);
  expect(screen.getByRole("link", { name: "2위, 1계단 내림, 빠른여우14, 노을 모임 4, 트로피 2,391" })).toBeOnTheScreen();
  await choose("한국");
  const koreans = names();
  expect([requestsOf(api).slice(1), koreans.slice(0, 3)]).toEqual([[get(KR)], TOP.slice(2)]);
  await fold();
  expect(names()).toEqual([]);
  await fold();
  expect([country(), names()]).toEqual(["국가, 한국", koreans]);
  expect(requestsOf(api)).toHaveLength(2);
});

test("전체 랭킹은 이 브롤러와 고른 국가를 싣는다", async () => {
  await open();
  await fold();
  await press("link", "전체 랭킹");
  await choose("한국");
  await press("link", "전체 랭킹");
  expect(mockNavigate.mock.calls).toEqual([["/rankings/brawlers?brawler=16000001"], ["/rankings/brawlers?brawler=16000001&country=kr"]]);
});

test("다른 국가를 받는 동안 앞 줄이 흐리게 남고, 앞이 0줄이면 없다고 하지 않는다", async () => {
  const [koreans, japanese] = [held({ content: [] }), held(rankings)];
  await open({ [KR]: koreans.reply, [JP]: japanese.reply });
  await fold();
  const colorOf = (name: string) => StyleSheet.flatten(screen.getByText(name, { includeHiddenElements: true }).props.style).color;
  await choose("한국");
  expect([names(), colorOf(TOP[0]!)]).toEqual([TOP, colors.ink]);
  await pass(100);
  expect(colorOf(TOP[0]!)).toBe(colors["ink-3"]);
  await koreans.open();
  expect([messages(), names()]).toEqual([[NONE], []]);
  await choose("일본");
  expect([messages(), waiting()]).toEqual([[], true]);
  await japanese.open();
  expect([waiting(), names(), colorOf(TOP[0]!)]).toEqual([false, TOP, colors.ink]);
});

test("받지 못하면 국가를 남기고 알리고, 다시 시도로 받는다", async () => {
  await open({ [GLOBAL]: status(400) });
  await fold();
  expect([messages(), country()]).toEqual([[LOST], "국가, 글로벌"]);
  replies[GLOBAL] = rankings;
  await press("button", "다시 시도");
  expect([messages(), names()]).toEqual([[], TOP]);
});

test("연결 없이 국가를 바꾸면 알리고 이어지면 스스로 받는다", async () => {
  await open();
  await fold();
  await act(async () => onlineManager.setOnline(false));
  await choose("한국");
  expect([screen.queryByText("인터넷에 연결되지 않았어요") !== null, waiting(), names()]).toEqual([true, false, []]);
  await act(async () => onlineManager.setOnline(true));
  await pass(100);
  expect(names()).toEqual(KOREANS.content.slice(0, 5).map(({ player }) => player.name));
});
