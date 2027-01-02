import Constants from "expo-constants";

// 공유 코드의 `@/lib/env` 자리에 들어간다. 공유 코드가 읽는 이름이 빠지면 타입 검사가 잡는다.

/** 요청 하나의 상한 시간. 안드로이드의 HTTP 클라이언트에는 기본 상한이 없다. */
const REQUEST_TIMEOUT_MS = 15_000;

const apiBase = process.env.EXPO_PUBLIC_API_BASE_URL;
if (!apiBase) throw new Error("EXPO_PUBLIC_API_BASE_URL 이 없어요");

export const env = {
  NEXT_PUBLIC_API_BASE_URL: apiBase,
  NEXT_PUBLIC_SITE_URL: "https://imstargg.com",
  NEXT_PUBLIC_APP_VERSION: Constants.expoConfig?.version ?? "",
  REQUEST_TIMEOUT_MS,
};
