import { render, screen } from "@testing-library/react-native";
import { useFonts } from "expo-font";
import { Text } from "react-native";
import { createQueryClient } from "~/platform/queryClient";
import { RootProviders } from "./RootProviders";

jest.mock("expo-font", () => ({ useFonts: jest.fn() }));

test.each([
  ["올리는 동안은 그리지 않는다", [false, null], 0],
  ["올리면 그린다", [true, null], 1],
  ["올리지 못해도 그린다", [false, new Error("받지 못했다")], 1],
] as const)("글꼴을 %s", async (_, fonts, drawn) => {
  jest.mocked(useFonts).mockReturnValue([...fonts]);
  await render(
    <RootProviders client={createQueryClient()} location="/" initialMetrics={{ frame: { x: 0, y: 0, width: 402, height: 874 }, insets: { top: 0, right: 0, bottom: 0, left: 0 } }}>
      <Text>홈</Text>
    </RootProviders>,
  );
  expect(screen.queryAllByText("홈")).toHaveLength(drawn);
});
