// @vitest-environment node
import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { apiFetch } from "@/lib/http/client";
import { server } from "../../../shared/tests/setup/msw";

/*
 * 서버 컴포넌트를 그리는 중의 다시 시도(이슈 #291). Next 는 같은 렌더 안의 같은 GET 을 하나로 묶어, 그대로 다시 부르면 요청 없이 첫 실패를 돌려준다.
 * 묶기를 흉내 내지 않고 설치된 Next 의 코드(dedupe-fetch · patch-fetch)를 그대로 끼운다: Next 를 올려 규칙이 바뀌면 여기서 드러난다.
 */

const require = createRequire(import.meta.url);

/** 렌더 하나의 React `cache()`. 렌더 밖의 `cache()` 는 기억하지 않으므로, 불러올 때만 바꿔 끼운다. */
function loadNextFetch() {
  const react = require("react") as { cache: unknown };
  const original = react.cache;
  react.cache = <T>(fn: (key: string) => T) => {
    const memo = new Map<string, T>();
    return (key: string) => {
      if (!memo.has(key)) memo.set(key, fn(key));
      return memo.get(key);
    };
  };
  try {
    const { createDedupeFetch } = require("next/dist/server/lib/dedupe-fetch") as typeof import("next/dist/server/lib/dedupe-fetch");
    const { createPatchedFetcher } = require("next/dist/server/lib/patch-fetch") as typeof import("next/dist/server/lib/patch-fetch");
    return { createDedupeFetch, createPatchedFetcher };
  } finally {
    react.cache = original;
  }
}
const { createDedupeFetch, createPatchedFetcher } = loadNextFetch();

const cacheSet = vi.fn(async () => {});
/** 데이터 캐시: 낡은 값이 있다(ISR 다시 그리기가 새 값을 기다리는 조건). */
const incrementalCache = {
  generateCacheKey: async (url: string) => url,
  lock: async () => () => {},
  get: async () => ({ isStale: true, value: { kind: "FETCH", data: { headers: {}, body: "", status: 200, url: "" } } }),
  set: cacheSet,
};
const RENDERS = {
  "요청 때 그리기": {
    work: () => ({ route: "/players/[tag]", isStaticGeneration: false }),
    unit: () => ({ type: "request" }),
    opts: { cache: "no-store" },
  },
  "ISR 다시 그리기": {
    work: () => ({ route: "/brawlers/[id]", isStaticGeneration: true, isRevalidate: true, incrementalCache }),
    unit: () => ({ type: "prerender-legacy", revalidate: 60, tags: null }),
    opts: { next: { revalidate: 60 } },
  },
} as const;

const PATH = "/v1/x";
const FAILURES = {
  "503": () => new HttpResponse(null, { status: 503 }),
  "연결 끊김": () => HttpResponse.error(),
};

/** 앞의 `failures` 개만 실패하는 API. 나간 요청 수를 센다. */
function serve(failures: readonly (() => Response)[] = []) {
  const upstream = { calls: 0 };
  server.use(http.get(`*${PATH}`, () => failures[upstream.calls++]?.() ?? HttpResponse.json({ ok: 1 })));
  return upstream;
}

/** 이 렌더 안에서 부르는 것처럼 Next 의 fetch 를 끼운다. */
function startRender({ work, unit }: (typeof RENDERS)[keyof typeof RENDERS]) {
  const [workStore, unitStore] = [work(), unit()];
  const storages = { workAsyncStorage: { getStore: () => workStore }, workUnitAsyncStorage: { getStore: () => unitStore } };
  vi.stubGlobal(
    "fetch",
    createPatchedFetcher(createDedupeFetch(globalThis.fetch), storages as unknown as Parameters<typeof createPatchedFetcher>[1]),
  );
}

beforeEach(() => cacheSet.mockClear());
afterEach(() => vi.unstubAllGlobals());

describe.each(Object.entries(RENDERS))("%s", (_, render) => {
  beforeEach(() => startRender(render));

  it.each(Object.entries(FAILURES))("%s 한 번 뒤에 두 번째 요청이 실제로 나간다", async (_name, failure) => {
    const upstream = serve([failure]);
    await expect(apiFetch(PATH, render.opts)).resolves.toEqual({ ok: 1 });
    expect(upstream.calls).toBe(2);
  });

  it("두 번째 다시 시도도 앞의 실패를 돌려받지 않는다", async () => {
    const upstream = serve([FAILURES["503"], FAILURES["503"]]);
    await expect(apiFetch(PATH, render.opts)).resolves.toEqual({ ok: 1 });
    expect(upstream.calls).toBe(3);
  });

  it("첫 시도는 그대로 묶는다: generateMetadata 와 쪽이 같은 값을 불러도 요청은 한 번", async () => {
    const upstream = serve();
    await Promise.all([apiFetch(PATH, render.opts), apiFetch(PATH, render.opts)]);
    await apiFetch(PATH, render.opts);
    expect(upstream.calls).toBe(1);
  });
});

it("ISR 에서 다시 받은 값도 정해 둔 시간만큼 캐시한다", async () => {
  startRender(RENDERS["ISR 다시 그리기"]);
  serve([FAILURES["503"]]);
  await apiFetch(PATH, RENDERS["ISR 다시 그리기"].opts);
  await vi.waitFor(() => expect(cacheSet).toHaveBeenCalledTimes(1));
  expect(cacheSet).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ revalidate: 60 }), expect.anything());
});
