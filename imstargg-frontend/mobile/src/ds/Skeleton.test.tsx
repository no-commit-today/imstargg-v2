import { act, render, screen } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";
import { BrawlerAvatar } from "./BrawlerAvatar";
import { FontScaleProvider } from "./fontScale";
import { Skeleton } from "./Skeleton";
import { Surface } from "./Surface";
import { colors, surfaceColors } from "./tokens";

const looks = () => screen.container.queryAll((node) => node.props["aria-hidden"] === true).map((node) => StyleSheet.flatten(node.props.style));
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test("덩어리는 300ms 전에 자리만 있고 높이에 배율을 곱한다", async () => {
  Dimensions.set({ window: { ...Dimensions.get("window"), fontScale: 1.3 } });
  await render(<><Skeleton width={112} /><Skeleton width={72} height={12} /></>, { wrapper: FontScaleProvider });
  const sizes = [{ width: 112, height: 16 * 1.3 }, { width: 72, height: 12 * 1.3 }];
  await wait(299);
  expect(looks()).toMatchObject(sizes);
  expect(looks().map(({ backgroundColor }) => backgroundColor)).toEqual([undefined, undefined]);
  await wait(1);
  expect(looks()).toMatchObject(sizes.map((size) => ({ ...size, backgroundColor: colors.line })));
});

test("`now` 면 덩어리가 300ms 전에도 보인다", async () => {
  await render(<Skeleton now />);
  expect(looks()).toMatchObject([{ backgroundColor: colors.line }]);
});

test("얼굴이 올 자리는 얼굴과 크기가 같고, 얼굴처럼 배율을 곱하지 않는다", async () => {
  Dimensions.set({ window: { ...Dimensions.get("window"), fontScale: 1.3 } });
  await render(
    <>
      <BrawlerAvatar name="콜트" rarity="rare" imageUrl={null} decorative />
      <Skeleton shape="portrait" />
      <BrawlerAvatar name="모래시계" type="player" imageUrl={null} decorative />
      <Skeleton shape="avatar" />
    </>,
    { wrapper: FontScaleProvider },
  );
  const [portrait, portraitWait, player, playerWait] = looks().map(({ width, height, borderRadius }) => ({ width, height, borderRadius }));
  expect(portraitWait).toEqual(portrait);
  expect(playerWait).toEqual(player);
});

test("`fill` 은 칸을 다 채우고, 모서리가 없고, 배율을 곱하지 않는다", async () => {
  Dimensions.set({ window: { ...Dimensions.get("window"), fontScale: 1.3 } });
  await render(<Skeleton shape="fill" />, { wrapper: FontScaleProvider });
  expect(looks()).toMatchObject([{ width: "100%", height: "100%", borderRadius: 0 }]);
});

test("모서리는 글자 줄이 4, 나머지가 6 이고 바꿀 수 있다", async () => {
  await render(
    <>
      <Skeleton />
      <Skeleton shape="avatar" width={112} height={44} corner={12} />
      <Skeleton shape="avatar" width={64} height={64} corner="pill" />
    </>,
  );
  expect(looks()).toMatchObject([
    { width: "100%", height: 16, borderRadius: 4 },
    { width: 112, height: 44, borderRadius: 12 },
    { width: 64, height: 64, borderRadius: 999 },
  ]);
});

test("어두운 머리에서는 그 면의 선 색이다", async () => {
  await render(<Surface name="profile"><Skeleton /></Surface>);
  await wait(300);
  expect(looks()).toMatchObject([{ backgroundColor: surfaceColors.profile.line }]);
});
