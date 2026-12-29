import { renewalApi } from "@/domains/renewal/api";
import { mockApi, requestsOf } from "./api";

test("주소가 같아도 방법까지 적은 답이 먼저다", async () => {
  const path = "/v1/players/%232PP/renewal";
  const requested = { tag: "#2PP", status: "REQUESTED", progressing: true, canRenew: false, requestedAt: "2026-12-29T09:00:00Z", executedAt: null, renewedAt: null };
  const api = mockApi({ [path]: () => new Response(null, { status: 404 }), [`POST ${path}`]: requested });
  expect(await renewalApi.get("player", "#2PP")).toBeNull();
  expect(await renewalApi.renew("player", "#2PP")).toEqual(requested);
  expect(requestsOf(api)).toEqual([`GET ${path}`, `POST ${path}`]);
});
