import { loadAsync } from "expo-font";

const SANS = "ImstarggSans";
const GAME = "KoBrawlGothic40";

/** 글꼴이 들어 있지 않은 곳(브라우저 미리보기 · Expo Go)에 휴대폰과 같은 이름으로 올릴 것. */
export const FONTS = [
  {
    fontFamily: SANS,
    fontDefinitions: [
      { path: require("./ImstarggSans-400.ttf"), weight: 400 },
      { path: require("./ImstarggSans-500.ttf"), weight: 500 },
      { path: require("./ImstarggSans-600.ttf"), weight: 600 },
      { path: require("./ImstarggSans-700.ttf"), weight: 700 },
      { path: require("./ImstarggSans-800.ttf"), weight: 800 },
    ],
  },
  { fontFamily: GAME, fontDefinitions: [{ path: require("./KoBrawlGothic40.otf") }] },
];

export function loadFonts(): void {
  void loadAsync(FONTS);
}
