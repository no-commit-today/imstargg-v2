export interface Env {
  NEXT_PUBLIC_API_BASE_URL: string;
  NEXT_PUBLIC_SITE_URL: string;
  NEXT_PUBLIC_APP_VERSION: string;
  /** 요청 하나의 상한 시간(ms). 모바일 앱만 정한다. 웹은 비워 둔다. */
  REQUEST_TIMEOUT_MS?: number;
}

const DEFAULT_SITE_URL = "https://imstargg.com";

function isUrl(value: string): boolean {
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

export function parseEnv(raw: Record<string, string | undefined>): Env {
  const apiBase = raw.NEXT_PUBLIC_API_BASE_URL;
  if (!apiBase || !isUrl(apiBase)) {
    throw new Error("NEXT_PUBLIC_API_BASE_URL 은 URL 이어야 해요");
  }
  const siteUrl = raw.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL;
  if (!isUrl(siteUrl)) {
    throw new Error("NEXT_PUBLIC_SITE_URL 은 URL 이어야 해요");
  }
  return {
    NEXT_PUBLIC_API_BASE_URL: apiBase,
    NEXT_PUBLIC_SITE_URL: siteUrl,
    NEXT_PUBLIC_APP_VERSION: raw.NEXT_PUBLIC_APP_VERSION ?? "",
  };
}

// Next 가 빌드 때 인라인하려면 process.env.NEXT_PUBLIC_* 를 글자 그대로 참조해야 한다.
export const env = parseEnv({
  NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  NEXT_PUBLIC_APP_VERSION: process.env.NEXT_PUBLIC_APP_VERSION,
});
