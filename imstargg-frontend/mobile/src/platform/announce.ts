import { AccessibilityInfo, Platform } from "react-native";

/** 화면 읽기 도구로 한 번 말한다. 화면의 글이 스스로 읽히지 않는 결과(복사 · 갱신 완료)에만 쓴다. */
export function announce(message: string): void {
  // react-native-web 에는 이 함수가 없다
  if (Platform.OS === "web") return;
  AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
}
