import { env } from "@/lib/env";
import { NetworkError, ServerError, toApiError } from "./errors";
import { rethrowIfNextError } from "./rethrow";

export type FetchOpts = {
  method?: "GET" | "POST";
  body?: unknown;
  signal?: AbortSignal;
  cache?: RequestCache;
  next?: { revalidate?: number; tags?: string[] };
  /** 5xx · 네트워크 오류에 다시 시도할 횟수. 기본: GET 이고 서버이면 2, 아니면 0 */
  retry?: number;
};

export const RETRY_DELAYS_MS: readonly number[] = [200, 600];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function attempt<T>(path: string, init: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${env.NEXT_PUBLIC_API_BASE_URL}${path}`, init);
  } catch (e) {
    rethrowIfNextError(e);
    throw new NetworkError(path, e);
  }
  if (!res.ok) throw await toApiError(res, path);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function apiFetch<T>(path: string, opts: FetchOpts = {}): Promise<T> {
  const method = opts.method ?? "GET";
  const init: RequestInit & { next?: FetchOpts["next"] } = {
    method,
    headers: {
      Accept: "application/json",
      ...(opts.body ? { "Content-Type": "application/json" } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    signal: opts.signal,
    cache: opts.cache,
    next: opts.next,
  };
  const retry = Math.min(
    opts.retry ?? (method === "GET" && typeof window === "undefined" ? RETRY_DELAYS_MS.length : 0),
    RETRY_DELAYS_MS.length,
  );
  for (let i = 0; ; i++) {
    try {
      // Next 는 한 렌더 안의 같은 GET 을 묶어 첫 실패를 다시 돌려준다. 다시 시도할 때만 keepalive 로 묶기에서 뺀다(서버에서는 다른 효과가 없다).
      // signal 로는 안 된다: ISR 이 다시 그릴 때 Next 가 떼어 낸다. 시도마다 새 객체인 것은 Next 가 받은 init 에서 next 를 지우기 때문이다.
      return await attempt<T>(path, { ...init, keepalive: i > 0 });
    } catch (e) {
      const retriable = e instanceof ServerError || e instanceof NetworkError;
      if (!retriable || i >= retry || opts.signal?.aborted) throw e;
      await sleep(RETRY_DELAYS_MS[i]);
    }
  }
}

export function buildQuery(
  params: Record<string, string | number | boolean | null | undefined>,
): string {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined) continue;
    usp.set(k, String(v));
  }
  const s = usp.toString();
  return s ? `?${s}` : "";
}
