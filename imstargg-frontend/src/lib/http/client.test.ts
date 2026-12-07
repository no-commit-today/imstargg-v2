// @vitest-environment node
import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../tests/setup/msw";
import { apiFetch, buildQuery } from "./client";
import { NotFoundError, ServerError } from "./errors";

const API = "https://core-api.test";

describe("apiFetch 다시 시도", () => {
  it("서버 GET 은 5xx 에 두 번까지 다시 시도한다", async () => {
    let calls = 0;
    server.use(
      http.get(`${API}/v1/x`, () =>
        ++calls < 3 ? new HttpResponse(null, { status: 503 }) : HttpResponse.json({ ok: 1 }),
      ),
    );
    await expect(apiFetch("/v1/x")).resolves.toEqual({ ok: 1 });
    expect(calls).toBe(3);
  });

  it("세 번 모두 5xx 면 ServerError", async () => {
    let calls = 0;
    server.use(http.get(`${API}/v1/x`, () => (++calls, new HttpResponse(null, { status: 503 }))));
    await expect(apiFetch("/v1/x")).rejects.toBeInstanceOf(ServerError);
    expect(calls).toBe(3);
  });

  it("404 는 다시 시도하지 않고 NotFoundError", async () => {
    let calls = 0;
    server.use(http.get(`${API}/v1/x`, () => (++calls, new HttpResponse(null, { status: 404 }))));
    await expect(apiFetch("/v1/x")).rejects.toBeInstanceOf(NotFoundError);
    expect(calls).toBe(1);
  });

  it("POST 는 다시 시도하지 않는다", async () => {
    let calls = 0;
    server.use(http.post(`${API}/v1/x`, () => (++calls, new HttpResponse(null, { status: 503 }))));
    await expect(apiFetch("/v1/x", { method: "POST", body: { a: 1 } })).rejects.toBeInstanceOf(
      ServerError,
    );
    expect(calls).toBe(1);
  });

  it("retry: 0 이면 한 번만", async () => {
    let calls = 0;
    server.use(http.get(`${API}/v1/x`, () => (++calls, new HttpResponse(null, { status: 503 }))));
    await expect(apiFetch("/v1/x", { retry: 0 })).rejects.toBeInstanceOf(ServerError);
    expect(calls).toBe(1);
  });
});

describe("buildQuery", () => {
  it("빈 값은 건너뛰고 비면 빈 문자열", () => {
    expect(buildQuery({})).toBe("");
    expect(buildQuery({ a: 1, b: null, c: undefined, d: "x", e: false })).toBe("?a=1&d=x&e=false");
  });
});
