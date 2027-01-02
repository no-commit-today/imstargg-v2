import colt from "@fixtures/brawlers/16000001.json";
import info from "@fixtures/brawler-info.json";
import { fireEvent, screen } from "@testing-library/react-native";
import { Dimensions, processColor, StyleSheet } from "react-native";
import type { BrawlerWithItemsResponse } from "@/domains/brawler/dto";
import { toBrawlerWithItems, type Brawler } from "@/domains/brawler/model";
import { colors, rarityColors } from "~/ds/tokens";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { BrawlerHero } from "./BrawlerHero";

const { brawler: COLT, items: ITEMS } = toBrawlerWithItems(colt as BrawlerWithItemsResponse);
const LONG: Brawler = { ...COLT, name: "다이너마이크" };
const ULTRA: Brawler = { ...COLT, name: "시리우스", rarity: "ULTRA_LEGENDARY", role: "CONTROLLER" };

const resize = (width: number, fontScale = 1) => Dimensions.set({ window: { ...Dimensions.get("window"), width, fontScale } });
const drawn = (type: string) => screen.container.queryAll((node) => String(node.type).includes(type));
const styleOf = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style);
const infoButton = () => screen.queryByRole("button", { name: "콜트 정보" });
/** 희귀도의 색 면. */
const tone = () => drawn("RNSVGPath")[0]!.props;
const heightOf = (text: string) => Number(styleOf(text).lineHeight);

test("이름은 제목이고 역할과 희귀도가 이어진다", async () => {
  await renderScreen(<BrawlerHero brawler={COLT} items={null} />);
  expect(screen.getAllByRole("heading").map(({ props }) => props.children)).toEqual(["콜트"]);
  expect(screen.getByText("대미지 딜러 · 희귀")).toBeOnTheScreen();
  // 초상은 이름이 옆에 있어 읽지 않는다
  expect(screen.queryByRole("img")).toBeNull();
  expect(tone().fill.payload).toBe(processColor(rarityColors.rare.bg));
});

test("모르는 희귀도는 색도 글도 없다", async () => {
  await renderScreen(<BrawlerHero brawler={{ ...COLT, rarity: "NEW" as Brawler["rarity"] }} items={null} />);
  expect(screen.getByText("대미지 딜러")).toBeOnTheScreen();
  expect(tone().fill.payload).toBe(processColor(colors.line));
});

test("울트라 전설만 초상 뒤에 물결이 있다", async () => {
  const pictures = () => drawn("ExpoImage").length;
  await renderScreen(<BrawlerHero brawler={COLT} items={null} />);
  expect(pictures()).toBe(1);
  await screen.unmount();
  await renderScreen(<BrawlerHero brawler={ULTRA} items={null} />);
  expect(pictures()).toBe(2);
});

test("누르면 정보 창이 열리고, 아이템을 모르거나 문서가 없으면 버튼이 없다", async () => {
  const api = mockApi({ [`/v1/brawlers/${COLT.id}/info`]: info });
  await renderScreen(<BrawlerHero brawler={COLT} items={null} />);
  expect(infoButton()).toBeNull();
  await screen.unmount();
  await renderScreen(<BrawlerHero brawler={COLT} items={ITEMS} />);
  expect(requestsOf(api)).toEqual([]);
  await fireEvent.press(infoButton()!);
  expect(await screen.findByText("Lv.11")).toBeOnTheScreen();
});

test("긴 이름은 처음부터 줄어 있고, 정보 버튼이 늦게 와도 크기가 그대로다", async () => {
  // 글자 여섯의 폭은 크기의 5.76 배다. 폭 360 에서 초상 · 여백 · 버튼을 뺀 자리는 80.4 다
  for (const [width, size] of [[412, 20], [360, 80.4 / 5.76], [320, 13]] as const) {
    resize(width);
    for (const items of [null, ITEMS]) {
      await renderScreen(<BrawlerHero brawler={LONG} items={items} />);
      expect(styleOf(LONG.name).fontSize).toBeCloseTo(size, 1);
      await screen.unmount();
    }
  }
});

test("넓은 화면에서도 내용의 폭 안에서 셈한다", async () => {
  resize(800, 1.3);
  await renderScreen(<BrawlerHero brawler={{ ...LONG, name: "다이너마이크".repeat(3) }} items={null} />);
  // 600 에서 뺀 자리는 320.4 다
  expect(styleOf("다이너마이크".repeat(3)).fontSize).toBeCloseTo(320.4 / (5.76 * 3), 1);
});

test("좁으면 역할과 희귀도가 다 보일 만큼만 커진다", async () => {
  resize(412, 1.3);
  await renderScreen(<BrawlerHero brawler={ULTRA} items={null} />);
  expect(styleOf("컨트롤러 · 울트라 전설").fontSize).toBeCloseTo(12 * 1.3);
  await screen.unmount();
  resize(360, 1.3);
  await renderScreen(<BrawlerHero brawler={ULTRA} items={null} />);
  const { fontSize } = styleOf("컨트롤러 · 울트라 전설");
  expect(fontSize).toBeGreaterThan(12);
  expect(fontSize).toBeLessThan(12 * 1.1);
});

test("이름을 모르면 덩어리이고, 알게 되어도 글이 옮겨지지 않는다", async () => {
  for (const [width, scale] of [[412, 1], [360, 1.3]] as const) {
    resize(width, scale);
    await renderScreen(<BrawlerHero brawler={undefined} items={null} />);
    expect(screen.getByTestId("brawler-hero")).toBeBusy();
    expect(screen.queryByRole("heading")).toBeNull();
    expect(tone().fill.payload).toBe(processColor(colors.line));
    const waiting = Number(StyleSheet.flatten(screen.getByTestId("hero-meta").props.style).height);
    await screen.unmount();
    await renderScreen(<BrawlerHero brawler={COLT} items={null} />);
    expect(screen.getByTestId("brawler-hero")).not.toBeBusy();
    expect(waiting).toBeCloseTo(heightOf("대미지 딜러 · 희귀"));
    await screen.unmount();
  }
});
