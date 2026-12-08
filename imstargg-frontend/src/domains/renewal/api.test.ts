import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../tests/setup/msw";
import { renewalApi } from "@/domains/renewal/api";

const BODY = {
  tag: "#88J8Q9RPV",
  status: "COMPLETED",
  progressing: false,
  canRenew: true,
  requestedAt: "2026-12-08T00:00:00Z",
  executedAt: null,
  completedAt: null,
  renewedAt: null,
};

describe("renewalApi.get", () => {
  it("404 는 null 로 돌려준다 (갱신 기록 없음)", async () => {
    server.use(
      http.get("*/v1/players/%2388J8Q9RPV/renewal", () => new HttpResponse(null, { status: 404 })),
    );
    await expect(renewalApi.get("player", "#88J8Q9RPV")).resolves.toBeNull();
  });

  it("500 은 던진다", async () => {
    server.use(
      http.get("*/v1/clubs/%2388J8Q9RPV/renewal", () => new HttpResponse(null, { status: 500 })),
    );
    await expect(renewalApi.get("club", "#88J8Q9RPV")).rejects.toMatchObject({ status: 500 });
  });

  it("200 은 응답을 그대로 돌려준다", async () => {
    server.use(http.get("*/v1/players/%2388J8Q9RPV/renewal", () => HttpResponse.json(BODY)));
    await expect(renewalApi.get("player", "88j8q9rpv")).resolves.toEqual(BODY);
  });
});

describe("renewalApi.renew", () => {
  it("종류에 맞는 주소로 POST 한다", async () => {
    let hit = "";
    server.use(
      http.post("*/v1/clubs/%2388J8Q9RPV/renewal", ({ request }) => {
        hit = `${request.method} ${new URL(request.url).pathname}`;
        return HttpResponse.json(BODY);
      }),
    );
    await renewalApi.renew("club", "#88J8Q9RPV");
    expect(hit).toBe("POST /v1/clubs/%2388J8Q9RPV/renewal");
  });
});
