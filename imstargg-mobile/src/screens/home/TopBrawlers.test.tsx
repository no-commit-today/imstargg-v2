import brawlers from "@fixtures/brawlers.json";
import { fireEvent, screen } from "@testing-library/react-native";
import type { BrawlerResponse } from "@/domains/brawler/dto";
import { toBrawler } from "@/domains/brawler/model";
import type { TopBrawler } from "@/domains/statistics/brawlerRows";
import { renderScreen } from "../../../tests/setup/render";
import { TOP_COUNT, TopBrawlers } from "./TopBrawlers";

const mockNavigate = jest.fn();
jest.mock("expo-router", () => {
  const router = { navigate: (href: string) => mockNavigate(href) };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

const [shelly, colt, bull] = (brawlers.content as BrawlerResponse[]).map(toBrawler);
const TOPS: TopBrawler[] = [
  { brawler: colt!, tier: "S", winRate: 0.558 },
  { brawler: bull!, tier: "S", winRate: 0.554 },
  { brawler: shelly!, tier: "A", winRate: 0.5 },
];

const cards = () => screen.getAllByRole("link");
/** 카드가 없는 빈 칸도 센다. */
const cells = () => cards()[0]!.parent!.children;

test("이름 · 티어 · 승률이 한 문장이고 누르면 그 브롤러로 간다", async () => {
  await renderScreen(<TopBrawlers tops={TOPS} />);
  // 안의 배지와 초상은 따로 읽히지 않는다
  expect(screen.queryAllByRole("img")).toEqual([]);
  expect(cards().map(({ props }) => props.accessibilityLabel)).toEqual(["콜트, 티어 S, 승률 55.8%", "불, 티어 S, 승률 55.4%", "쉘리, 티어 A, 승률 50.0%"]);
  expect(cells()).toHaveLength(TOP_COUNT);
  await fireEvent.press(cards()[1]!);
  expect(mockNavigate.mock.calls).toEqual([["/brawlers/16000002"]]);
});

test("둘뿐이면 한 칸을 비워 둔다", async () => {
  await renderScreen(<TopBrawlers tops={TOPS.slice(0, 2)} />);
  expect(cards()).toHaveLength(2);
  expect(cells()).toHaveLength(TOP_COUNT);
});
