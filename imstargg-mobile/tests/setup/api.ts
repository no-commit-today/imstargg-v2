type Reply = object | (() => Response | Promise<Response>);
type Fetch = jest.SpiedFunction<typeof fetch>;

const request = ([input, init]: Parameters<typeof fetch>) => {
  const path = String(input).replace("https://core-api.test", "");
  return { path, line: `${init?.method ?? "GET"} ${path}` };
};

/**
 * 네트워크 경계(fetch)만 막는다. 경로마다 JSON 이나 응답을 만드는 함수를 준다. 정하지 않은 경로는 네트워크 오류다.
 * `"POST /v1/…"` 처럼 방법까지 적은 것이 먼저다. 경로는 물음표 뒤까지이고 태그는 `%23` 으로 적는다.
 */
export function mockApi(replies: Record<string, Reply>): Fetch {
  return jest.spyOn(globalThis, "fetch").mockImplementation(async (...call) => {
    const { path, line } = request(call);
    const reply = replies[line] ?? replies[path];
    if (!reply) throw new TypeError(`정하지 않은 주소: ${line}`);
    return typeof reply === "function" ? reply() : Response.json(reply);
  });
}

/** 우리 API 를 부른 차례의 요청. `"GET /v1/events/rotation"` 처럼 적는다. 뿌리가 웹에 묻는 최소 버전은 뺀다. */
export const requestsOf = (api: Fetch): string[] => api.mock.calls.map(request).filter(({ path }) => path.startsWith("/")).map(({ line }) => line);
