import { focusManager, onlineManager } from "@tanstack/react-query";
import { addNetworkStateListener, getNetworkStateAsync, NetworkStateType, type NetworkState } from "expo-network";
import { AppState } from "react-native";

/**
 * 연결이 없다고 분명히 아는 때만 없다고 본다. 안드로이드는 연결의 종류를 가르지 못하거나 읽다 실패하면
 * UNKNOWN · isConnected false 로 답한다. 그대로 믿으면 연결이 있어도 아무것도 묻지 않는다.
 */
function isConnected(state: NetworkState): boolean {
  return state.isConnected !== false || state.type === NetworkStateType.UNKNOWN;
}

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
      setOnline(isConnected(state));
    });
    // 구독은 바뀔 때만 알리므로 처음 상태는 물어본다. 그사이 바뀌었으면 늦게 온 답을 버린다. 모르면 연결된 것으로 둔다.
    getNetworkStateAsync().then(
      (state) => {
        if (!changed) setOnline(isConnected(state));
      },
      () => undefined,
    );
    return () => subscription.remove();
  });
}

/** 연결을 기기에 다시 묻는다. 바뀐 것을 기기가 알려 주지 않았을 때 [다시 시도]가 쓴다. */
export async function recheckOnline(): Promise<boolean> {
  try {
    onlineManager.setOnline(isConnected(await getNetworkStateAsync()));
  } catch {
    // 모르면 지금 판단을 둔다
  }
  return onlineManager.isOnline();
}
