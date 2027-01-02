import { render, screen } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { colors, textStyles } from "~/ds/tokens";
import { RootCrash } from "./RootCrash";

test("앱의 뿌리 없이도 상태 줄 아래 16 부터 그리고 기기의 글자 크기를 따른다", async () => {
  const window = { ...Dimensions.get("window"), fontScale: 1.3 };
  Dimensions.set({ window });
  const metrics = { frame: { x: 0, y: 0, width: window.width, height: window.height }, insets: { top: 40, right: 0, bottom: 24, left: 0 } };
  await render(<RootCrash error={new Error("멈춤")} retry={jest.fn()} />, {
    wrapper: ({ children }) => <SafeAreaProvider initialMetrics={metrics}>{children}</SafeAreaProvider>,
  });
  const title = screen.getByRole("heading", { name: "문제가 발생했어요" });
  expect(title).toHaveStyle({ fontSize: textStyles["title-2"].fontSize * 1.3 });
  expect(title.parent!.parent).toHaveStyle({ flex: 1, paddingTop: 56, backgroundColor: colors.canvas });
});
