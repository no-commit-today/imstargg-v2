import { Linking } from "react-native";
import { env } from "./env";

/** 웹 페이지를 열 때 경로 앞에 붙이는 주소. */
export const WEB_ORIGIN = env.NEXT_PUBLIC_SITE_URL;

/** 기기의 브라우저로 연다. 열 것이 없는 기기에서는 아무 일도 하지 않는다. */
export function openLink(url: string): void {
  Linking.openURL(url).catch(() => undefined);
}
