/* global jest */
// Gesture Handler 는 읽힐 때 Worklets 의 UI 실행 환경을 묻는데 Jest 가 읽는 구현은 던진다. 라이브러리가 주는 가짜로 바꾼다.
jest.mock("react-native-worklets", () => require("react-native-worklets/src/mock"));
