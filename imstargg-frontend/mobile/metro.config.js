const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

// 없거나 http(s):// 가 빠지거나 끝에 `/` 가 붙어도 번들은 만들어지고 휴대폰에서만 드러난다(켜지자마자 멈추거나 모든 요청이 실패한다). 만들 때 멈춘다.
if (!/^https?:\/\/[^/]+$/.test(process.env.EXPO_PUBLIC_API_BASE_URL ?? "")) {
  throw new Error("EXPO_PUBLIC_API_BASE_URL 은 http(s):// 로 시작하고 도메인에서 끝나는 주소여야 해요");
}

// 공유 코드(웹의 src)를 읽는다. 별칭(`~/` · `@/lib` · `@/domains`)과 react · react-query 를 모바일 앱 것으로 푸는 일은
// Expo 가 tsconfig.json 의 paths 를 읽어 한다.
const config = getDefaultConfig(__dirname);
config.watchFolders = [...config.watchFolders, path.resolve(__dirname, "../imstargg-frontend/src")];
// 앱의 설정과 버전은 웹 미리보기의 번들에 박히는데 변환 캐시는 그 변화를 모른다
config.cacheVersion += JSON.stringify([require("./app.json"), require("./package.json").version]);

// Expo Go 에는 앱의 글꼴이 들어 있지 않다. pnpm iphone 으로 열 때만 글꼴을 올리는 뿌리로 바꾼다
if (process.env.EXPO_GO === "1") {
  const root = path.join(__dirname, "expo-go/RootProviders.tsx");
  config.resolver.resolveRequest = (context, name, platform) =>
    name === "~/features/root/RootProviders" && context.originModulePath !== root ? { type: "sourceFile", filePath: root } : context.resolveRequest(context, name, platform);
}

module.exports = config;
