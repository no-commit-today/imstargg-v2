import { useSyncExternalStore } from "react";
import { Keyboard } from "react-native";

function subscribe(onChange: () => void) {
  const subscriptions = [Keyboard.addListener("keyboardDidShow", onChange), Keyboard.addListener("keyboardDidHide", onChange)];
  return () => subscriptions.forEach((one) => one.remove());
}
// 웹의 Keyboard 에는 metrics 가 없다
const getHeight = () => (Keyboard.isVisible() ? (Keyboard.metrics()?.height ?? 0) : 0);

/** 떠 있는 키보드의 높이. 안드로이드는 제스처 막대의 자리를 뺀 값이다. 없으면 0 이다. */
export const useKeyboardHeight = (): number => useSyncExternalStore(subscribe, getHeight);
