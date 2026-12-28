import { onlineManager } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { useIsOnline } from "./useIsOnline";

afterEach(() => onlineManager.setOnline(true));

// 조회를 함께 쓰면 연결이 바뀔 때 조회가 다시 그려 주어, 훅이 구독하지 않아도 지나간다.
function Probe() {
  return <Text>{useIsOnline() ? "연결됨" : "연결 없음"}</Text>;
}

test("연결이 끊기거나 돌아오면 다시 그린다", async () => {
  await render(<Probe />);
  expect(screen.getByText("연결됨")).toBeOnTheScreen();
  await act(async () => onlineManager.setOnline(false));
  expect(screen.getByText("연결 없음")).toBeOnTheScreen();
  await act(async () => onlineManager.setOnline(true));
  expect(screen.getByText("연결됨")).toBeOnTheScreen();
});
