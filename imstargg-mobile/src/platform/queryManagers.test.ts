import { focusManager, onlineManager } from "@tanstack/react-query";
import { addNetworkStateListener, getNetworkStateAsync, NetworkStateType, type NetworkState } from "expo-network";
import { AppState, type AppStateStatus } from "react-native";
import { recheckOnline, setUpQueryManagers } from "./queryManagers";

const CONNECTED: NetworkState = { type: NetworkStateType.WIFI, isConnected: true };
const DISCONNECTED: NetworkState = { type: NetworkStateType.NONE, isConnected: false };

function setUp(initial: Promise<NetworkState>) {
  let changeStatus: (status: AppStateStatus) => void = () => undefined;
  let changeNetwork: (state: NetworkState) => void = () => undefined;
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    changeStatus = listener as typeof changeStatus;
    return { remove: jest.fn() };
  });
  jest.mocked(addNetworkStateListener).mockImplementation((listener) => {
    changeNetwork = listener as typeof changeNetwork;
    return { remove: jest.fn() } as never;
  });
  jest.mocked(getNetworkStateAsync).mockReturnValue(initial);
  setUpQueryManagers();
  return { changeStatus: (s: AppStateStatus) => changeStatus(s), changeNetwork: (s: NetworkState) => changeNetwork(s) };
}

test("뒤로 가면 포커스가 없고 앞으로 나오면 있다", () => {
  const { changeStatus } = setUp(Promise.resolve(CONNECTED));
  changeStatus("background");
  expect(focusManager.isFocused()).toBe(false);
  changeStatus("active");
  expect(focusManager.isFocused()).toBe(true);
});

test("켤 때 연결이 없으면 연결 없음으로 둔다", async () => {
  const initial = Promise.resolve(DISCONNECTED);
  setUp(initial);
  await initial;
  expect(onlineManager.isOnline()).toBe(false);
});

test("처음 상태보다 먼저 온 변화를 늦게 온 답이 덮지 않는다", async () => {
  const initial = Promise.resolve(DISCONNECTED);
  const { changeNetwork } = setUp(initial);
  changeNetwork(CONNECTED);
  await initial;
  expect(onlineManager.isOnline()).toBe(true);
});

test("처음 상태를 읽지 못하면 연결된 것으로 둔다", async () => {
  const initial = Promise.reject(new Error("unavailable"));
  setUp(initial);
  await initial.catch(() => undefined);
  expect(onlineManager.isOnline()).toBe(true);
});

// 안드로이드는 연결의 종류를 가르지 못하거나 읽다 실패하면 거절하지 않고 UNKNOWN · isConnected false 로 답한다.
test("기기가 연결의 종류를 모르면 연결된 것으로 둔다", async () => {
  const unknown: NetworkState = { type: NetworkStateType.UNKNOWN, isConnected: false };
  const initial = Promise.resolve(unknown);
  const { changeNetwork } = setUp(initial);
  await initial;
  expect(onlineManager.isOnline()).toBe(true);
  changeNetwork(DISCONNECTED);
  expect(onlineManager.isOnline()).toBe(false);
  changeNetwork(unknown);
  expect(onlineManager.isOnline()).toBe(true);
});

test("다시 물어 연결됐으면 이어진다", async () => {
  onlineManager.setOnline(false);
  jest.mocked(getNetworkStateAsync).mockResolvedValue(CONNECTED);
  expect(await recheckOnline()).toBe(true);
  expect(onlineManager.isOnline()).toBe(true);
  jest.mocked(getNetworkStateAsync).mockResolvedValue(DISCONNECTED);
  expect(await recheckOnline()).toBe(false);
  expect(onlineManager.isOnline()).toBe(false);
});

test.each([true, false])("묻지 못하면 지금 판단을 둔다: %s", async (online) => {
  onlineManager.setOnline(online);
  jest.mocked(getNetworkStateAsync).mockRejectedValue(new Error("unavailable"));
  expect(await recheckOnline()).toBe(online);
  expect(onlineManager.isOnline()).toBe(online);
});
