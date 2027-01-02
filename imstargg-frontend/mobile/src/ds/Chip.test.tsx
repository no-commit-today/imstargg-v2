import { render, screen } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { Chip } from "./Chip";
import { FontScaleProvider } from "./fontScale";
import { Surface } from "./Surface";
import { surfaceColors } from "./tokens";

const pictures = () => screen.container.queryAll((node) => String(node.type).includes("ExpoImage"));

test("놓인 면의 채움 위에 글자를 보인다", async () => {
  await render(<Chip>챌린지</Chip>);
  expect(screen.getByText("챌린지").parent).toHaveStyle({ backgroundColor: surfaceColors.canvas["control-bg"] });
  await screen.rerender(<Surface name="card"><Chip>챌린지</Chip></Surface>);
  expect(screen.getByText("챌린지").parent).toHaveStyle({ backgroundColor: surfaceColors.card["control-bg"] });
});

test("그림은 있을 때만 자리를 차지하고 따로 읽히지 않는다", async () => {
  await render(<Chip image={null}>경쟁전</Chip>);
  expect(pictures()).toHaveLength(0);
  await screen.rerender(<Chip image="/assets/icon_trophy.webp">현재 진행 중</Chip>);
  expect(pictures()).toHaveLength(1);
  expect(screen.queryByRole("img")).toBeNull();
});

test("기기의 글자를 키우면 글자가 들어가게 높아진다", async () => {
  Dimensions.set({ window: { ...Dimensions.get("window"), fontScale: 1.3 } });
  await render(<Chip>챌린지</Chip>, { wrapper: FontScaleProvider });
  expect(screen.getByText("챌린지").parent).toHaveStyle({ height: 26 });
});
