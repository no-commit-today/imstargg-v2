import { focusManager, onlineManager } from "@tanstack/react-query";
import { addNetworkStateListener, getNetworkStateAsync } from "expo-network";
import { AppState } from "react-native";

/**
 * React Native 에는 브라우저의 포커스 · 연결 신호가 없어 기기의 것을 TanStack Query 에 잇는다.
 * 앱이 뜰 때 한 번 부른다. 구독과 해지는 두 관리자가 맡는다.
 */
export function setUpQueryManagers(): void {
  focusManager.setEventListener((setFocused) => {
    const subscription = AppState.addEventListener("change", (status) => setFocused(status === "active"));
    return () => subscription.remove();
  });
  onlineManager.setEventListener((setOnline) => {
    let changed = false;
    const subscription = addNetworkStateListener((state) => {
      changed = true;
      setOnline(state.isConnected !== false);
    });
    // 구독은 바뀔 때만 알리므로 처음 상태는 물어본다. 그사이 바뀌었으면 늦게 온 답을 버린다. 모르면 연결된 것으로 둔다.
    getNetworkStateAsync().then(
      (state) => {
        if (!changed) setOnline(state.isConnected !== false);
      },
      () => undefined,
    );
    return () => subscription.remove();
  });
}
