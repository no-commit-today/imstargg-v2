import { focusManager, onlineManager } from "@tanstack/react-query";
import { addNetworkStateListener, getNetworkStateAsync, NetworkStateType, type NetworkState } from "expo-network";
import { AppState } from "react-native";

jest.mock("expo-network", () => ({
  ...jest.requireActual("expo-network"),
  addNetworkStateListener: jest.fn(),
  getNetworkStateAsync: jest.fn(),
}));

afterEach(() => {
  onlineManager.setOnline(true);
  focusManager.setFocused(undefined);
});

// 빠지면 휴대폰에서만 드러난다. 브라우저 미리보기에서는 TanStack 의 기본 구독이 대신한다.
test("앱의 첫 레이아웃이 앱 상태와 연결 상태를 조회에 잇는다", () => {
  const onStatus = jest.spyOn(AppState, "addEventListener");
  jest.mocked(addNetworkStateListener).mockReturnValue({ remove: jest.fn() } as never);
  jest.mocked(getNetworkStateAsync).mockResolvedValue({ type: NetworkStateType.WIFI, isConnected: true });

  // eslint-disable-next-line @typescript-eslint/no-require-imports -- 감시를 건 뒤에 읽어야 한다
  require("~/app/_layout");

  onStatus.mock.calls.filter(([type]) => type === "change").forEach(([, listener]) => listener("background"));
  expect(focusManager.isFocused()).toBe(false);
  const offline: NetworkState = { type: NetworkStateType.NONE, isConnected: false };
  jest.mocked(addNetworkStateListener).mock.calls.forEach(([listener]) => listener(offline as never));
  expect(onlineManager.isOnline()).toBe(false);
});
