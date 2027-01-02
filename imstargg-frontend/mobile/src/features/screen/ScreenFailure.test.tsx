import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { getNetworkStateAsync, NetworkStateType, type NetworkState } from "expo-network";
import { Platform } from "react-native";
import { renderScreen } from "../../../tests/setup/render";
import { ScreenError, ScreenFailure } from "./ScreenFailure";

const OFFLINE = "인터넷에 연결되지 않았어요";
const DISCONNECTED: NetworkState = { type: NetworkStateType.NONE, isConnected: false };

const title = () => screen.getByRole("heading").props.children;
const again = () => screen.getByRole("button", { name: "다시 시도" });
const show = (props: Partial<Parameters<typeof ScreenFailure>[0]> = {}) => renderScreen(<ScreenFailure retrying={false} onRetry={jest.fn()} {...props} />);

beforeEach(() => jest.replaceProperty(Platform, "OS", "android"));

test("연결이 있으면 오류이고 다시 시도와 홈으로가 있다", async () => {
  const onRetry = jest.fn();
  await show({ onRetry });
  expect(title()).toBe("문제가 발생했어요");
  expect(screen.getByRole("link", { name: "홈으로" })).toBeOnTheScreen();
  await fireEvent.press(again());
  expect(onRetry).toHaveBeenCalledTimes(1);
});

test("연결이 없으면 연결 없음이고 다시 시도 하나다", async () => {
  onlineManager.setOnline(false);
  await show();
  expect(title()).toBe(OFFLINE);
  expect(screen.getAllByRole("button")).toEqual([again()]);
  expect(screen.queryByRole("link", { name: "홈으로" })).toBeNull();
});

test("연결 없음의 다시 시도는 연결을 묻고 그동안 진행 중이다", async () => {
  onlineManager.setOnline(false);
  let answer!: (state: NetworkState) => void;
  jest.mocked(getNetworkStateAsync).mockReturnValue(new Promise((resolve) => (answer = resolve)));
  const onRetry = jest.fn();
  await show({ onRetry });
  expect(again()).not.toBeBusy();
  await fireEvent.press(again());
  expect(getNetworkStateAsync).toHaveBeenCalledTimes(1);
  expect(again()).toBeBusy();
  expect(title()).toBe(OFFLINE);
  await act(async () => answer(DISCONNECTED));
  expect(again()).not.toBeBusy();
  expect(title()).toBe(OFFLINE);
  expect(onRetry).not.toHaveBeenCalled();
});

test("진행 중에도 문구가 남는다", async () => {
  await show({ retrying: true });
  expect(title()).toBe("문제가 발생했어요");
  expect(again()).toBeBusy();
});

test("켜진 메뉴가 없다", async () => {
  await show();
  expect(screen.getByRole("link", { name: "랭킹" })).toBeOnTheScreen();
  expect(screen.queryByRole("link", { selected: true })).toBeNull();
});

test("`ScreenError` 는 연결이 없어도 오류다", async () => {
  onlineManager.setOnline(false);
  await renderScreen(<ScreenError retrying={false} onRetry={jest.fn()} />);
  expect(title()).toBe("문제가 발생했어요");
});
