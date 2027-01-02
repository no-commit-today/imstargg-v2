import { screen } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { Text } from "~/ds/Text";
import { renderScreen } from "../../../tests/setup/render";

test("감싼 화면에 배율이 닿는다", async () => {
  Dimensions.set({ window: { ...Dimensions.get("window"), fontScale: 1.15 } });
  await renderScreen(<Text type="body-compact">콜트</Text>);
  expect(screen.getByText("콜트")).toHaveStyle({ fontSize: 14 * 1.15 });
});
