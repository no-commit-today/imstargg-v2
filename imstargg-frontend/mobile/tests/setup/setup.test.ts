import { focusManager, onlineManager } from "@tanstack/react-query";
import { getNetworkStateAsync, NetworkStateType } from "expo-network";
import { Dimensions } from "react-native";

// 저마다 처음 상태를 본 뒤 망가뜨린다. 어느 것이 먼저 돌아도 뒤의 것이 되돌리기를 본다
test.each([1, 2])("앞 시험이 바꾼 연결 · 앱 상태 · 창 크기가 새지 않는다: %d", async () => {
  expect(onlineManager.isOnline()).toBe(true);
  expect(focusManager.isFocused()).toBe(true);
  expect(await getNetworkStateAsync()).toMatchObject({ isConnected: true });
  expect(Dimensions.get("window")).toMatchObject({ width: 412, height: 915, fontScale: 1 });

  onlineManager.setOnline(false);
  focusManager.setFocused(false);
  jest.mocked(getNetworkStateAsync).mockResolvedValue({ type: NetworkStateType.NONE, isConnected: false });
  Dimensions.set({ window: { width: 320, height: 640, scale: 1, fontScale: 2 } });
});
