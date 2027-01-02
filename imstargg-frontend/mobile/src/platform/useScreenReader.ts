import { useSyncExternalStore } from "react";
import { AccessibilityInfo, Platform } from "react-native";

let reading = false;
const subscribers = new Set<() => void>();
const setReading = (on: boolean) => {
  reading = on;
  subscribers.forEach((notify) => notify());
};
// 브라우저 미리보기의 구현은 물으면 늘 켜져 있다고 답한다
if (Platform.OS !== "web") {
  AccessibilityInfo.isScreenReaderEnabled().then(setReading, () => undefined);
  AccessibilityInfo.addEventListener("screenReaderChanged", setReading);
}

const subscribe = (notify: () => void) => {
  subscribers.add(notify);
  return () => void subscribers.delete(notify);
};
/** 화면 읽기 도구(TalkBack · VoiceOver)가 켜져 있는가. */
export const useScreenReader = (): boolean => useSyncExternalStore(subscribe, () => reading);
