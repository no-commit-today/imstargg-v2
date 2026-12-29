import colt from "@fixtures/brawlers/16000001.json";
import document from "@fixtures/brawler-info.json";
import { act, fireEvent, screen } from "@testing-library/react-native";
import type { BrawlerWithItemsResponse } from "@/domains/brawler/dto";
import { toBrawlerInfo } from "@/domains/brawler/info";
import { toBrawlerWithItems } from "@/domains/brawler/model";
import { colors } from "~/ds/tokens";
import { renderScreen } from "../../../tests/setup/render";
import { InfoBody } from "./InfoBody";

const { items: ITEMS } = toBrawlerWithItems(colt as BrawlerWithItemsResponse);
const [SPEEDLOADER, SILVER_BULLET] = document.gadgets;

type Element = typeof screen.container;
const written = (el: Element | string): string => (typeof el === "string" ? el : el.children.map((child) => written(child as Element | string)).join(""));
const isText = ({ type }: Element) => type === "Text";
/** 그려진 차례의 글. 글 속의 굵은 토막은 그 글에 든다. */
const texts = () => screen.container.queryAll((el) => isText(el) && !isText(el.parent!)).map(written);
/** 글 속의 굵은 토막. */
const strongs = (text: string | RegExp) => screen.getByText(text).queryAll(isText);
const headings = () => screen.queryAllByRole("heading").map(written);
const pictures = () => screen.container.queryAll(({ type }) => String(type).includes("ExpoImage")).map(({ props }) => props);
const say = (text: string) => ({ segments: { ko: [{ text }] } });

type Options = { items?: typeof ITEMS; onItemsLayout?: (y: number) => void };
/** 콜트의 문서에서 이 자리만 바꿔 그린다. */
const show = (change: object = {}, { items = ITEMS, onItemsLayout }: Options = {}) =>
  renderScreen(<InfoBody info={toBrawlerInfo({ ...document, ...change })!} items={items} onItemsLayout={onItemsLayout} />);

test("강조 토막과 수치만 굵다", async () => {
  await show({
    description: { values: { damage: 640 }, segments: { ko: [{ text: "목표물을 " }, { text: "밀쳐", emphasis: true }, { text: " 내고 " }, { placeholder: "damage" }, { text: "의 피해를 줍니다." }] } },
  });
  const sentence = screen.getByText("목표물을 밀쳐 내고 640의 피해를 줍니다.");
  expect(sentence).toHaveStyle({ fontSize: 14, lineHeight: 20, fontWeight: 400, color: colors["ink-2"] });
  const strong = sentence.queryAll(isText);
  expect(strong.map(written)).toEqual(["밀쳐", "640"]);
  for (const one of strong) expect(one).toHaveStyle({ fontSize: 14, lineHeight: 20, fontWeight: 600, color: colors.ink });
});

test("체력과 이동 속도에만 쉼표를 넣는다", async () => {
  await show({ attack: { ...document.attack, figures: [{ name: { ko: "탄당 피해량" }, value: 1120 }] } });
  expect(texts().slice(1, 5)).toEqual(["체력", "6,200", "이동 속도", "보통"]);
  expect(screen.getByText("1120")).toBeOnTheScreen();
  expect(screen.getByText(/총알을 발사해 1200의 피해를/)).toBeOnTheScreen();
  await screen.unmount();
  await show({ movementSpeed: 2600 });
  expect(screen.getByText("2,600")).toBeOnTheScreen();
});

test("모르는 수치는 '–' 이고 '알 수 없음' 으로 읽히며, 문장 속에서는 '?' 다", async () => {
  await show({ health: null, attack: null, super: null });
  expect(texts().slice(1, 5)).toEqual(["체력", "–", "이동 속도", "보통"]);
  expect(screen.getByText("–")).toHaveStyle({ fontSize: 14, color: colors["ink-3"] });
  expect(screen.getByLabelText("알 수 없음")).toBe(screen.getByText("–"));
  expect(strongs(/거대한 총알을 발사해 \?의 피해를/).map(written)).toEqual(["?"]);
});

test("모르는 초는 '재사용 대기' 째로 빠진다", async () => {
  await show({ gadgets: [{ ...SPEEDLOADER, cooldown: null, buffy: null }, { ...SILVER_BULLET, cooldown: 18, buffy: null }] });
  expect(screen.getAllByText(/재사용 대기|지속/).map(written)).toEqual(["재사용 대기 18초"]);
  expect(screen.getByText("재사용 대기 18초")).toHaveStyle({ fontSize: 12, color: colors["ink-3"] });
  // 이름과 초가 옆 줄의 것과 섞여 읽히지 않는다
  expect(screen.getByText("재사용 대기 18초").parent).toHaveProp("collapsable", false);
  expect(screen.getByText("재사용 대기 18초").parent!.children).toContain(screen.getByText("실버 불렛"));
});

test("이름을 모르는 공격은 '일반 공격' · '특수 공격' 이다", async () => {
  const unnamed = { description: say("쏩니다."), figures: [] };
  await show({ attack: unnamed, super: unnamed }, { items: { ...ITEMS, gadgets: [], starPowers: [], hyperCharge: null } });
  expect(texts().slice(5)).toEqual(["일반 · 특수 공격", "일반 공격", "쏩니다.", "특수 공격", "쏩니다."]);
  // 그림자가 있는 그림이라 한 색으로 칠하지 않는다
  expect(pictures().map(({ recyclingKey, tintColor }) => [recyclingKey, tintColor])).toEqual([
    ["/assets/icon_info_attack_ink.png", undefined],
    ["/assets/icon_info_super_ink.png", undefined],
  ]);
});

test("가젯 · 스타파워 · 하이퍼차지 차례이고 문서에 없는 아이템과 기어는 없다", async () => {
  const names = [...ITEMS.gadgets, ...ITEMS.starPowers, ITEMS.hyperCharge!, ...ITEMS.gears].map(({ name }) => name);
  const shown = () => texts().filter((text) => names.includes(text));
  await show({ attack: null, super: null, hyperCharge: { ...document.hyperCharge, duration: 5 } });
  expect(shown()).toEqual(["쾌속 장전기", "실버 불렛", "스피드 부츠", "매그넘 스페셜", "쌍권총"]);
  expect(screen.getByText("지속 5초").parent!.children).toContain(screen.getByText("쌍권총"));
  expect(pictures().map(({ recyclingKey }) => recyclingKey)).toEqual([...ITEMS.gadgets, ...ITEMS.starPowers, ITEMS.hyperCharge!].map(({ imageUrl }) => imageUrl));
  await screen.unmount();
  await show({ attack: null, super: null, gadgets: [SILVER_BULLET], hyperCharge: null });
  expect(shown()).toEqual(["실버 불렛", "스피드 부츠", "매그넘 스페셜"]);
});

test("버피의 두 초는 ' · ' 로 잇고, 글이 없는 버피는 두지 않는다", async () => {
  const buffy = { cooldown: 15, duration: 5, description: say("더 빨라집니다."), difference: say("두 번 쏩니다.") };
  const only = { items: { ...ITEMS, starPowers: [], hyperCharge: null } };
  const gadget = { ...SPEEDLOADER, description: say("빨라집니다."), buffy };
  await show({ attack: null, super: null, gadgets: [gadget] }, only);
  expect(texts().slice(5)).toEqual(["가젯 · 버피", "쾌속 장전기", "빨라집니다.", "버피", "재사용 대기 15초 · 지속 5초", "더 빨라집니다.", "두 번 쏩니다."]);
  // 버피에는 그림이 없다
  expect(pictures()).toHaveLength(1);
  await screen.unmount();
  await show({ attack: null, super: null, gadgets: [{ ...gadget, buffy: { cooldown: 15, duration: 5 } }] }, only);
  expect(texts().slice(5)).toEqual(["가젯 · 버피", "쾌속 장전기", "빨라집니다."]);
});

test("공격도 맞는 아이템도 없으면 그 부분의 머리도 없다", async () => {
  await show();
  expect(headings()).toEqual(["일반 · 특수 공격", "가젯 · 버피"]);
  expect(screen.getByRole("heading", { name: "가젯 · 버피" })).toHaveStyle({ fontSize: 12, fontWeight: 600, color: colors["ink-2"] });
  await screen.unmount();
  await show({ attack: null, super: null, gadgets: [], starPowers: [], hyperCharge: null });
  expect(headings()).toEqual([]);
});

test("이름이 같은 수치 둘을 모두 그린다", async () => {
  await show({ attack: { description: say("쏩니다."), figures: [{ name: null, value: 1120 }, { name: null, value: 2240 }] }, super: null });
  expect(texts().slice(5, 12)).toEqual(["일반 · 특수 공격", "일반 공격", "쏩니다.", "?", "1120", "?", "2240"]);
});

describe("가젯 · 버피에서 열기", () => {
  const first = () => screen.getByText(/^스타 파크의 인기 스타/);
  // 진짜 그림은 바쁜 기계에서 단언보다 먼저 온다. 받아 두었다가 손으로 그린다
  let frames: FrameRequestCallback[];
  beforeEach(() => {
    frames = [];
    jest.spyOn(globalThis, "requestAnimationFrame").mockImplementation((draw) => frames.push(draw));
  });
  const nextFrame = () => act(async () => frames.splice(0).forEach((draw) => draw(0)));
  const layOut = (y: number) => fireEvent(screen.getByTestId("info-items"), "layout", { nativeEvent: { layout: { x: 0, y, width: 348, height: 640 } } });

  test("가젯 · 버피의 자리를 알기 전에는 본문이 투명하고, 알면 한 번 알리고 보인다", async () => {
    const onItemsLayout = jest.fn();
    await show({}, { onItemsLayout });
    expect(first()).not.toBeVisible();
    await layOut(480);
    expect(first()).not.toBeVisible();
    await nextFrame();
    expect(onItemsLayout.mock.calls).toEqual([[480]]);
    expect(first()).toBeVisible();
    await layOut(520);
    await nextFrame();
    expect(onItemsLayout).toHaveBeenCalledTimes(1);
  });

  test("그 부분이 없으면 처음부터 보인다", async () => {
    await show({ gadgets: [], starPowers: [], hyperCharge: null }, { onItemsLayout: jest.fn() });
    expect(screen.queryByTestId("info-items")).toBeNull();
    expect(first()).toBeVisible();
  });
});
