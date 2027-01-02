import { focusManager } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { env } from "./env";
import { WEB_ORIGIN } from "./openLink";

/** 웹의 `public/mobile/minimum-version.json`. 기기마다 더 쓸 수 있는 가장 낮은 버전을 적는다. */
export const MINIMUM_VERSION_URL = `${WEB_ORIGIN}/mobile/minimum-version.json`;

const RECHECK_MS = 60 * 60 * 1000;
const VERSION = /^\d+\.\d+\.\d+$/;

/** 파일에 적힌 이 기기의 최소 버전. 없거나 숫자 셋이 아니면 null 이다. */
export function minimumOf(body: unknown, os: string): string | null {
  const minimum = typeof body === "object" && body !== null ? (body as Record<string, unknown>)[os] : null;
  return typeof minimum === "string" && VERSION.test(minimum) ? minimum : null;
}

/** 숫자 셋을 앞에서부터 견준다. 어느 쪽이든 숫자 셋이 아니면 낮지 않다고 본다. 빈 글을 0 으로 읽으면 모두가 막힌다. */
export function isOlder(version: string, minimum: string): boolean {
  if (!VERSION.test(version) || !VERSION.test(minimum)) return false;
  const least = minimum.split(".").map(Number);
  const gap = version.split(".").map((part, i) => Number(part) - least[i]!).find((one) => one !== 0);
  return (gap ?? 0) < 0;
}

/** 지금의 최소 버전. 어떤 까닭으로든 읽지 못하면 null 이다. */
async function readMinimum(): Promise<string | null> {
  try {
    const response = await fetch(MINIMUM_VERSION_URL, {
      // 기기에 남은 앞의 답을 쓰지 않는다. expo 의 fetch 는 cache 옵션을 모른다
      headers: { "Cache-Control": "no-cache" },
      signal: AbortSignal.timeout(env.REQUEST_TIMEOUT_MS),
    });
    return response.ok ? minimumOf(await response.json(), Platform.OS) : null;
  } catch {
    return null;
  }
}

/**
 * 이 버전을 더는 쓸 수 없는가. 켤 때 읽고, 앱으로 돌아올 때 마지막으로 읽어 낸 지 한 시간이 지났으면 다시 읽는다.
 * 읽지 못하면 앞의 판단을 둔다. 처음의 판단은 쓸 수 있다는 것이다.
 */
export function useOutdated(): boolean {
  const [outdated, setOutdated] = useState(false);
  useEffect(() => {
    // 브라우저 미리보기는 운영 웹에 묻지 않는다
    if (Platform.OS === "web") return;
    let readAt = -Infinity;
    const check = async () => {
      const askedAt = Date.now();
      const minimum = await readMinimum();
      // 늦게 온 앞의 답은 뒤의 답을 덮지 않는다
      if (minimum === null || askedAt < readAt) return;
      readAt = askedAt;
      setOutdated(isOlder(env.NEXT_PUBLIC_APP_VERSION, minimum));
    };
    void check();
    return focusManager.subscribe((focused) => {
      if (focused && Date.now() - readAt >= RECHECK_MS) void check();
    });
  }, []);
  return outdated;
}
