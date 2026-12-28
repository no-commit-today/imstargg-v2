import { screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { useRenewal } from "@/domains/renewal/queries";
import { mockApi } from "../../tests/setup/api";
import { renderScreen } from "../../tests/setup/render";

function Probe() {
  const renewal = useRenewal("player", "#2PP");
  return <Text>{renewal ? "훅이 돈다" : ""}</Text>;
}

// 웹의 node_modules 에도 react 와 react-query 가 있다. 공유 코드가 그쪽을 잡으면 QueryClient 를 찾지 못하거나 훅이 깨진다.
test("공유 코드의 훅은 모바일 앱의 react 와 QueryClient 를 쓴다", async () => {
  mockApi({});
  await renderScreen(<Probe />);
  expect(screen.getByText("훅이 돈다")).toBeOnTheScreen();
});
