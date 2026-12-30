import brawlers from "@fixtures/brawlers.json";
import enemies from "@fixtures/statistics/enemy/16000001.json";
import { fireEvent, screen, within } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import type { BrawlerResponse } from "@/domains/brawler/dto";
import { toBrawler } from "@/domains/brawler/model";
import type { BrawlerStatsRow } from "@/domains/statistics/brawlerRows";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import { useExpandedRows } from "~/ds/table/useExpandedRows";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { BrawlerRow } from "./BrawlerRow";

const COLT = toBrawler(brawlers.content.find(({ id }) => id === 16000001) as BrawlerResponse);
const ROW: BrawlerStatsRow = {
  brawler: COLT,
  tier: "S",
  tierScore: 80,
  winRate: 0.558,
  pickRate: 0.094,
  starPlayerRate: 0.182,
  battleCount: 120_640,
  banRate: 0.041,
};
const LABEL = "콜트, 대미지 딜러, 티어 S, 승률 55.8%, 픽률 9.4%";
const ENEMIES = "/v1/statistics/brawler/enemy/result?brawlerId=16000001&tierRange=RANKED_MASTERS_PLUS&patchDate=2026-11-11";

const onToggle = jest.fn<void, [id: string]>();
const onPress = jest.fn<void, [id: number]>();
type Props = ComponentProps<typeof BrawlerRow>;
const propsOf = (over: Partial<Props> = {}): Props => ({
  row: ROW,
  filter: { tierRange: "RANKED_MASTERS_PLUS", patchDate: "2026-11-11" },
  showBan: false,
  showPickRate: true,
  waiting: false,
  last: false,
  open: false,
  onToggle,
  onPress,
  ...over,
});
const show = (over?: Partial<Props>) => renderScreen(<BrawlerRow {...propsOf(over)} />);

type Host = typeof screen.container;
/** 이 안에 보이는 글. 그린 차례다. */
const written = (one: Host = screen.container) => one.queryAll(({ type }) => type === "Text").map(({ children }) => children.join(""));
/** 상대가 없는 펼친 내용의 글. 마지막은 상대의 자리다. */
async function detailOf(over: Partial<Props>) {
  mockApi({ [ENEMIES]: { content: [] } });
  const { unmount } = await show({ ...over, open: true });
  await screen.findByText("데이터가 부족해요");
  const detail = screen.getByTestId("row-detail");
  const found = { texts: written(detail), missing: within(detail).queryAllByLabelText("기록 없음").length, label: screen.getByRole("link").props.accessibilityLabel };
  await unmount();
  return found;
}
const ENEMIES_LAST = ["상대하기 어려운 브롤러", "데이터가 부족해요"];

test("픽률 열이 없으면 펼친 내용의 첫 항목이고 문장에는 그대로 있다", async () => {
  const { unmount } = await show({ showPickRate: false });
  expect(written()).toEqual(["콜트", "S", "55.8%"]);
  await unmount();
  const narrow = await detailOf({ showPickRate: false, showBan: true });
  expect(narrow.texts).toEqual(["픽률", "9.4%", "밴률", "4.1%", "전투", "120,640", ...ENEMIES_LAST]);
  expect(narrow.label).toBe(LABEL);
  const wide = await detailOf({ showPickRate: true, showBan: true });
  expect(wide.texts).toEqual(narrow.texts.slice(2));
  expect(wide.label).toBe(LABEL);
});

test("펼친 픽률과 밴률의 물음표는 저마다의 설명을 연다", async () => {
  mockApi({ [ENEMIES]: { content: [] } });
  await show({ showPickRate: false, showBan: true, open: true });
  for (const [name, text] of [["픽률 설명", METRIC_DESCRIPTION.pickRate], ["밴률 설명", METRIC_DESCRIPTION.banRate]] as const) {
    await fireEvent.press(screen.getByRole("button", { name }));
    expect(screen.getByText(text)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "닫기" }));
  }
});

test("밴률이 있는 표에서만 밴률 항목이 있고, 한 칸만 비면 기록 없음이다", async () => {
  expect(await detailOf({ showBan: false })).toMatchObject({ texts: ["전투", "120,640", ...ENEMIES_LAST], missing: 0 });
  expect(await detailOf({ showBan: true, row: { ...ROW, banRate: null } })).toMatchObject({ texts: ["밴률", "–", "전투", "120,640", ...ENEMIES_LAST], missing: 1 });
  // 0 은 값이다
  expect(await detailOf({ showBan: true, row: { ...ROW, banRate: 0 } })).toMatchObject({ texts: ["밴률", "0.0%", "전투", "120,640", ...ENEMIES_LAST], missing: 0 });
});

test("펼치기 전에는 상대를 묻지 않는다", async () => {
  function Screen() {
    const { isExpanded, toggle } = useExpandedRows();
    return <BrawlerRow {...propsOf()} open={isExpanded("16000001")} onToggle={toggle} />;
  }
  const api = mockApi({ [ENEMIES]: enemies });
  await renderScreen(<Screen />);
  expect(requestsOf(api)).toEqual([]);
  await fireEvent.press(screen.getByRole("button", { name: "콜트 더 보기" }));
  expect(await screen.findByRole("link", { name: "선더 프로그" })).toBeOnTheScreen();
  expect(requestsOf(api)).toEqual([`GET ${ENEMIES}`]);
});

test("줄은 그 브롤러로, 핀은 그 상대로 간다", async () => {
  mockApi({ [ENEMIES]: enemies });
  await show({ open: true });
  await fireEvent.press(await screen.findByRole("link", { name: "빈스" }));
  await fireEvent.press(screen.getByRole("link", { name: LABEL }));
  expect(onPress.mock.calls).toEqual([[16000110], [16000001]]);
  expect(onToggle).not.toHaveBeenCalled();
});
