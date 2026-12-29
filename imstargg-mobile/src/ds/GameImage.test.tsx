import { render, screen } from "@testing-library/react-native";
import { processColor } from "react-native";
import { GameImage } from "./GameImage";
import { colors } from "./tokens";

const COLT = "https://cdn.test/colt.webp";
const pictures = () => screen.container.queryAll((node) => String(node.type).includes("ExpoImage"));
const picture = () => pictures()[0]!.props;

test("`src` 가 null 이면 그리지 않는다", async () => {
  await render(<GameImage src={null} />);
  expect(pictures()).toHaveLength(0);
});

test("`/assets/` 는 앱에 넣은 그림이고, 넣지 않은 경로는 그리지 않는다", async () => {
  await render(<GameImage src="/assets/icon_trophy.webp" />);
  expect(pictures()).toHaveLength(1);
  await screen.rerender(<GameImage src="/assets/none.webp" />);
  expect(pictures()).toHaveLength(0);
});

test("자르지 않고 담는다", async () => {
  await render(<GameImage src={COLT} />);
  expect(picture().contentFit).toBe("contain");
});

test("붙이는 쪽을 주면 칸의 왼쪽 아래에 붙고, 없으면 가운데다", async () => {
  await render(<GameImage src={COLT} position="left bottom" />);
  expect(picture().contentPosition).toEqual({ left: 0, bottom: 0 });
  await screen.rerender(<GameImage src={COLT} />);
  expect(picture().contentPosition).toEqual({ left: "50%", top: "50%" });
});

test("`tint` 를 주면 그 색을 입히고, 없으면 그림 그대로다", async () => {
  await render(<GameImage src="/assets/icon_class_tank.svg" tint={colors["on-ink"]} />);
  expect(picture().tintColor).toBe(processColor(colors["on-ink"]));
  await screen.rerender(<GameImage src="/assets/icon_class_tank.svg" />);
  expect(picture().tintColor).toBeUndefined();
});

test("기기에 남긴다", async () => {
  await render(<GameImage src={COLT} />);
  expect(picture().cachePolicy).toBe("memory-disk");
});

test("주소가 바뀌면 `recyclingKey` 가 바뀐다", async () => {
  await render(<GameImage src={COLT} />);
  const before = picture().recyclingKey;
  await screen.rerender(<GameImage src="https://cdn.test/shelly.webp" />);
  expect(before).toBeTruthy();
  expect(picture().recyclingKey).not.toBe(before);
});

test("같은 주의 `cacheKey` 는 같고 다음 주는 다르다", async () => {
  const clock = jest.spyOn(Date, "now");
  const cacheKeyOn = async (day: string) => {
    clock.mockReturnValue(Date.parse(day));
    await render(<GameImage src={COLT} />);
    return picture().source[0].cacheKey;
  };
  const monday = await cacheKeyOn("2026-12-28");
  expect(monday).toContain(COLT);
  expect(await cacheKeyOn("2026-12-30")).toBe(monday);
  expect(await cacheKeyOn("2027-01-04")).not.toBe(monday);
});

test("alt 가 있으면 그 이름으로 읽고, 없으면 읽지 않는다", async () => {
  await render(<GameImage src={COLT} alt="콜트" />);
  expect(screen.getByRole("img", { name: "콜트" })).toBeOnTheScreen();
  await screen.rerender(<GameImage src={COLT} />);
  expect(screen.queryByRole("img")).toBeNull();
});
