import { act, render, screen } from "@testing-library/react-native";
import { Activity } from "react";
import { DeviceEventEmitter, Text } from "react-native";
import { useKeyboardHeight } from "./useKeyboardHeight";

const show = (height: number) => DeviceEventEmitter.emit("keyboardDidShow", { endCoordinates: { height } });
const hide = () => DeviceEventEmitter.emit("keyboardDidHide", { endCoordinates: { height: 0 } });
const Height = () => <Text testID="height">{useKeyboardHeight()}</Text>;
const height = () => screen.getByTestId("height").children;

afterEach(() => void hide());

test("떠 있는 동안 그 높이이고, 이미 떠 있을 때 그려도 안다", async () => {
  await render(<Height />);
  expect(height()).toEqual(["0"]);
  await act(async () => void show(300));
  expect(height()).toEqual(["300"]);
  await screen.unmount();
  await render(<Height />);
  expect(height()).toEqual(["300"]);
});

test("가려진 동안 내려간 키보드의 높이가 돌아왔을 때 남지 않는다", async () => {
  const at = (mode: "visible" | "hidden") => <Activity mode={mode}><Height /></Activity>;
  const view = await render(at("visible"));
  await act(async () => void show(300));
  await view.rerender(at("hidden"));
  await act(async () => void hide());
  await view.rerender(at("visible"));
  expect(height()).toEqual(["0"]);
});
