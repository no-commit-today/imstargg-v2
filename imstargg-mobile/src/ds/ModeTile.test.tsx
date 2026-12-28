import { render, screen } from "@testing-library/react-native";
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
