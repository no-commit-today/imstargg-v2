import { render, screen } from "@testing-library/react-native";
import type { ViewStyle } from "react-native";
import { FilterBar } from "./FilterBar";
import { Text } from "./Text";

test("옆으로 밀리고 `keyboardShouldPersistTaps` 가 `handled` 다", async () => {
  await render(<FilterBar><Text type="data">글로벌</Text></FilterBar>);
  const [bar] = screen.container.queryAll(({ type }) => type === "RCTScrollView");
  expect(bar!.props).toMatchObject({ horizontal: true, showsHorizontalScrollIndicator: false, keyboardShouldPersistTaps: "handled" });
  expect(screen.getByText("글로벌")).toBeOnTheScreen();
});

// 최소 크기는 파일을 읽을 때 정해지므로 기기를 바꾼 뒤 다시 읽는다
test.each([["android", 48, -2], ["ios", 44, 0]] as const)("넘친 것을 잘라 hitSlop 이 듣지 않으므로 %s 에서 줄이 %i 이고, 차지하는 높이는 44 다", (os, height, marginVertical) => {
  jest.resetModules();
  /* eslint-disable @typescript-eslint/no-require-imports */
  jest.replaceProperty((require("react-native") as typeof import("react-native")).Platform, "OS", os);
  const { FilterBar: Bar } = require("./FilterBar") as typeof import("./FilterBar");
  /* eslint-enable @typescript-eslint/no-require-imports */
  const { props } = Bar({ children: null }) as { props: { style: ViewStyle } };
  expect(props.style).toMatchObject({ height, marginVertical });
});
