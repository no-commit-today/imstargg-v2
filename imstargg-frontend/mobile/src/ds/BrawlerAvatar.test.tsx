import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { BrawlerAvatar } from "./BrawlerAvatar";
import { GAME_ART } from "./gameArt";

// motion 은 읽힐 때 한 번만 듣기 시작한다. 시험 사이에 mock 의 기록이 비워져도 되게 여기서 받아 둔다
const [, listener] = jest.mocked(AccessibilityInfo.addEventListener).mock.calls.find(([event]) => event === "reduceMotionChanged")!;
const reduceMotion = (on: boolean) => act(async () => (listener as (on: boolean) => void)(on));

const COLT = "https://cdn.test/colt.webp";
const pictures = () => screen.container.queryAll((node) => String(node.type).includes("ExpoImage"));
const fail = () => fireEvent(pictures()[0]!, "error", { nativeEvent: { error: "404" } });
const load = () => fireEvent(pictures()[0]!, "load", { nativeEvent: {} });

test("그림이 없거나 실패하면 첫 글자", async () => {
  await render(<BrawlerAvatar name="콜트" imageUrl={null} rarity="rare" />);
  expect(screen.getByText("콜")).toBeOnTheScreen();
  await screen.rerender(<BrawlerAvatar name="콜트" imageUrl={COLT} rarity="rare" />);
  expect(screen.queryByText("콜")).toBeNull();
  await fail();
  expect(screen.getByText("콜")).toBeOnTheScreen();
});

test("다시 받으면 첫 글자가 사라진다", async () => {
  await render(<BrawlerAvatar name="콜트" imageUrl={COLT} rarity="rare" />);
  await fail();
  await load();
  expect(screen.queryByText("콜")).toBeNull();
});

test("주소가 바뀌면 실패를 잊는다", async () => {
  await render(<BrawlerAvatar name="콜트" imageUrl={COLT} rarity="rare" />);
  await fail();
  await screen.rerender(<BrawlerAvatar name="콜트" imageUrl="https://cdn.test/colt-2.webp" rarity="rare" />);
  expect(screen.queryByText("콜")).toBeNull();
});

test("`decorative` 면 읽지 않고, 아니면 이름으로 읽는다", async () => {
  await render(<BrawlerAvatar name="콜트" imageUrl={null} rarity="rare" />);
  expect(screen.getByRole("img", { name: "콜트" })).toBeOnTheScreen();
  await screen.rerender(<BrawlerAvatar name="콜트" imageUrl={null} rarity="rare" decorative />);
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.queryByText("콜")).toBeNull();
  expect(screen.getByText("콜", { includeHiddenElements: true })).toBeOnTheScreen();
});

test("클럽은 배지가 없으면 첫 글자가 아니라 정한 클럽 그림", async () => {
  await render(<BrawlerAvatar type="club" name="별빛" imageUrl={null} />);
  expect(pictures()).toHaveLength(1);
  expect(screen.queryByText("별")).toBeNull();
});

test("클럽은 주소가 있어도 받지 못하면 대신 그림이 나온다", async () => {
  const badge = "https://cdn.test/badge.png";
  const sources = () => pictures().map((picture) => picture.props.source[0]);
  await render(<BrawlerAvatar type="club" name="별빛" imageUrl={badge} />);
  expect(sources()).toEqual([expect.objectContaining({ uri: badge })]);
  await fail();
  expect(sources()).toContainEqual(GAME_ART["/assets/icon_club_league_masters.webp"]);
  expect(screen.queryByText("별")).toBeNull();
});

test("초상의 폭은 높이마다 39 · 52 · 104 이고 나머지는 정사각이다", async () => {
  await render(<BrawlerAvatar name="콜트" imageUrl={COLT} rarity="rare" size={24} />);
  expect(screen.getByRole("img")).toHaveStyle({ width: 39, height: 24 });
  await screen.rerender(<BrawlerAvatar name="콜트" imageUrl={COLT} rarity="rare" />);
  expect(screen.getByRole("img")).toHaveStyle({ width: 52, height: 32 });
  await screen.rerender(<BrawlerAvatar name="콜트" imageUrl={COLT} rarity="rare" size={64} />);
  expect(screen.getByRole("img")).toHaveStyle({ width: 104, height: 64 });
  await screen.rerender(<BrawlerAvatar type="player" name="콜트" imageUrl={COLT} />);
  expect(screen.getByRole("img")).toHaveStyle({ width: 32, height: 32 });
});

test("폭을 채운 초상도 모서리와 첫 글자는 32 칸의 것이다", async () => {
  await render(<BrawlerAvatar name="콜트" imageUrl={null} rarity="rare" size="column" />);
  const { width, aspectRatio, borderRadius } = StyleSheet.flatten(screen.getByRole("img").props.style);
  expect([width, aspectRatio, borderRadius]).toEqual(["100%", 1000 / 617, 6]);
  expect(screen.getByText("콜")).toHaveStyle({ fontSize: 14 });
  // 홈의 카드는 모서리를 카드가 자르고 첫 글자가 크다
  await screen.rerender(<BrawlerAvatar name="콜트" imageUrl={null} rarity="rare" size="fill" />);
  expect(StyleSheet.flatten(screen.getByRole("img").props.style).borderRadius).toBeUndefined();
  expect(screen.getByText("콜")).toHaveStyle({ fontSize: 24 });
});

test("핀은 그림이 없을 때만 원을 두른다", async () => {
  const ring = () => screen.getByRole("img").queryAll(({ props }) => StyleSheet.flatten(props.style)?.borderWidth === 1);
  await render(<BrawlerAvatar type="pin" name="콜트" imageUrl={null} />);
  expect(ring()).toHaveLength(1);
  await screen.rerender(<BrawlerAvatar type="pin" name="콜트" imageUrl={COLT} />);
  expect(ring()).toHaveLength(0);
});

test("울트라는 물결을 깐다", async () => {
  await render(<BrawlerAvatar name="카제" imageUrl={null} rarity="legendary" />);
  expect(pictures()).toHaveLength(0);
  await screen.rerender(<BrawlerAvatar name="카제" imageUrl={null} rarity="ultra" />);
  expect(pictures()).toHaveLength(1);
  expect(pictures()[0]!.props.autoplay).toBe(true);
});

test("움직임 줄이기면 물결이 멈추고, 켜 둔 채 바꿔도 따른다", async () => {
  await reduceMotion(true);
  await render(<BrawlerAvatar name="카제" imageUrl={null} rarity="ultra" />);
  const stopped = pictures()[0]!;
  expect(stopped.props.autoplay).toBe(false);
  await reduceMotion(false);
  expect(pictures()[0]!.props.autoplay).toBe(true);
  // 휴대폰은 그림을 읽을 때만 autoplay 를 보므로 그림을 새로 만들어야 따른다
  expect(pictures()[0]).not.toBe(stopped);
});
