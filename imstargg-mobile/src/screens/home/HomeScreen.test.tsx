import rotation from "@fixtures/events/rotation.json";
import { onlineManager } from "@tanstack/react-query";
import { act, screen } from "@testing-library/react-native";
import { mockApi } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { HomeScreen } from "./HomeScreen";

const { mode, mapName } = rotation.content[0]!.event;
const first = `${mode!.name.ko} · ${mapName.ko}`;

afterEach(() => onlineManager.setOnline(true));

test("받은 로테이션을 그린다", async () => {
  const api = mockApi({ "/v1/events/rotation": rotation });
  await renderScreen(<HomeScreen />);
  expect(await screen.findByRole("heading", { name: "지금 진행 중" })).toBeOnTheScreen();
  expect(screen.getByText(first)).toBeOnTheScreen();
  expect(api).toHaveBeenCalledTimes(1);
});

test("5xx 는 한 번만 다시 시도하고 오류를 보인다", async () => {
  const api = mockApi({ "/v1/events/rotation": () => new Response(null, { status: 503 }) });
  await renderScreen(<HomeScreen />);
  expect(await screen.findByText("문제가 발생했어요", undefined, { timeout: 3000 })).toBeOnTheScreen();
  expect(api).toHaveBeenCalledTimes(2);
});

test("404 는 다시 시도하지 않는다", async () => {
  const api = mockApi({ "/v1/events/rotation": () => new Response(null, { status: 404 }) });
  await renderScreen(<HomeScreen />);
  expect(await screen.findByText("문제가 발생했어요")).toBeOnTheScreen();
  expect(api).toHaveBeenCalledTimes(1);
});

test("연결이 없으면 묻지 않고 연결 없음을 보이다가 연결되면 이어서 받는다", async () => {
  onlineManager.setOnline(false);
  const api = mockApi({ "/v1/events/rotation": rotation });
  await renderScreen(<HomeScreen />);
  expect(screen.getByText("인터넷에 연결되지 않았어요")).toBeOnTheScreen();
  expect(api).not.toHaveBeenCalled();
  await act(async () => onlineManager.setOnline(true));
  expect(await screen.findByText(first)).toBeOnTheScreen();
});
