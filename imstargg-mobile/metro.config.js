const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

// 없거나 http(s):// 가 빠져도 번들은 만들어지고 휴대폰에서만 드러난다(켜지자마자 멈추거나 모든 요청이 실패한다). 만들 때 멈춘다.
if (!/^https?:\/\/[^/]/.test(process.env.EXPO_PUBLIC_API_BASE_URL ?? "")) {
  throw new Error("EXPO_PUBLIC_API_BASE_URL 은 http(s):// 로 시작하는 주소여야 해요");
}

// 공유 코드(웹의 src)를 읽는다. 별칭(`~/` · `@/lib` · `@/domains`)과 react · react-query 를 모바일 앱 것으로 푸는 일은
// Expo 가 tsconfig.json 의 paths 를 읽어 한다.
const config = getDefaultConfig(__dirname);
config.watchFolders = [...config.watchFolders, path.resolve(__dirname, "../imstargg-frontend/src")];

module.exports = config;
