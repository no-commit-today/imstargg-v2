import type { RefObject } from "react";
import { AccessibilityInfo, Platform, type HostInstance } from "react-native";

/**
 * 읽기 초점을 옮긴다. 안드로이드는 이 부름을 바로 줄에 세우는데, 바뀐 화면은 지금 도는 일이 끝나야 그 줄에 선다.
 * 바로 부르면 아직 없거나 가려진 뷰에 닿으므로 다음 차례로 미룬다. 그사이 사라진 것으로는 보내지 않는다.
 */
export function moveReader(target: RefObject<HostInstance | null> | undefined, stayed: () => boolean = () => true): void {
  if (!target || Platform.OS === "web") return;
  setTimeout(() => {
    if (target.current && stayed()) AccessibilityInfo.sendAccessibilityEvent(target.current, "focus");
  });
}
