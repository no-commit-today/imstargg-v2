type Reply = object | (() => Response | Promise<Response>);

/**
 * 네트워크 경계(fetch)만 막는다. 경로마다 JSON 이나 응답을 만드는 함수를 준다. 정하지 않은 경로는 네트워크 오류다.
 * 부른 주소는 돌려받은 mock 의 calls 로 센다.
 */
export function mockApi(replies: Record<string, Reply>) {
  return jest.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const path = String(input).replace("https://core-api.test", "");
    const reply = replies[path];
    if (!reply) throw new TypeError(`정하지 않은 주소: ${String(input)}`);
    return typeof reply === "function" ? reply() : Response.json(reply);
  });
}
