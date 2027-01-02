import { Linking } from "react-native";
import { env } from "./env";

/** 웹 페이지를 열 때 경로 앞에 붙이는 주소. */
export const WEB_ORIGIN = env.NEXT_PUBLIC_SITE_URL;

/** 하단과 소개가 여는 Supercell 의 정책. */
export const FAN_CONTENT_POLICY = "https://www.supercell.com/fan-content-policy";

/** 스토어에서 이 앱의 자리. 스토어 앱이 없으면 브라우저가 연다. iOS 의 주소는 App Store 가 번호를 준 뒤에 더한다. */
export const STORE_URL = "https://play.google.com/store/apps/details?id=com.imstargg.app";

/** 기기의 브라우저로 연다. 열 것이 없는 기기에서는 아무 일도 하지 않는다. */
export function openLink(url: string): void {
  Linking.openURL(url).catch(() => undefined);
}
