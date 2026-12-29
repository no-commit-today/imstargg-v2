import { AccessibilityInfo, Platform } from "react-native";
import { announce } from "./announce";

test("줄을 세워 말한다", () => {
  announce("갱신했어요");
  expect(AccessibilityInfo.announceForAccessibilityWithOptions).toHaveBeenCalledWith("갱신했어요", { queue: true });
});

// react-native-web 에는 이 함수가 없어 부르면 던진다
test("미리보기에서는 부르지 않는다", () => {
  jest.replaceProperty(Platform, "OS", "web");
  announce("갱신했어요");
  expect(AccessibilityInfo.announceForAccessibilityWithOptions).not.toHaveBeenCalled();
});
