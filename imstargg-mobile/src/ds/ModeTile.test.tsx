import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { ModeTile } from "./ModeTile";
import { modeColors } from "./tokens";

const HEIST = "https://cdn.test/heist.webp";
const pictures = () => screen.container.queryAll((node) => String(node.type).includes("ExpoImage"));
const tile = () => pictures()[0]!.parent;

test("모르는 모드는 `other` 의 색", async () => {
  await render(<ModeTile mode={null} iconUrl={HEIST} />);
  expect(tile()).toHaveStyle({ backgroundColor: modeColors.other.bg });
  await screen.rerender(<ModeTile mode="heist" iconUrl={HEIST} />);
  expect(tile()).toHaveStyle({ backgroundColor: modeColors.heist.bg });
});

test("이름만 읽히고 그림은 읽히지 않는다", async () => {
  await render(<ModeTile mode="heist" iconUrl={HEIST} name="하이스트" />);
  expect(screen.getByText("하이스트")).toBeOnTheScreen();
  expect(screen.queryByRole("img")).toBeNull();
});

test("자리가 모자라면 이름만 한 줄로 줄고 칸은 24 를 지킨다", async () => {
  await render(<ModeTile mode="heist" iconUrl={HEIST} name="하이스트" />);
  const name = screen.getByText("하이스트");
  expect(name).toHaveProp("numberOfLines", 1);
  expect(name).toHaveStyle({ flexShrink: 1 });
  expect(name.parent).toHaveStyle({ flexShrink: 1 });
  // 적지 않으면 0 이다
  const { width, flexShrink = 0 } = StyleSheet.flatten(tile()!.props.style);
  expect({ width, flexShrink }).toEqual({ width: 24, flexShrink: 0 });
});
