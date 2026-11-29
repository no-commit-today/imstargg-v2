import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../setup/msw";
import { loadBrawlerInfo } from "@app/brawlers/[id]/_lib/loadBrawlerInfo";
import gus from "../../../fixtures/brawler-info/16000061.json";

const INFO_PATH = "*/v1/brawlers/16000061/info";

describe("loadBrawlerInfo", () => {
  it("200 이면 화면 모델을 준다", async () => {
    server.use(http.get(INFO_PATH, () => HttpResponse.json(gus)));

    const info = await loadBrawlerInfo(16000061);

    expect(info?.health).toBe("6600");
    expect(info?.attack?.name).toBe("오싹한 풍선");
    expect(Object.keys(info?.gadgets ?? {})).toEqual(["23000513", "23000514"]);
  });

  it("404 면 null 이다", async () => {
    server.use(http.get(INFO_PATH, () => new HttpResponse(null, { status: 404 })));

    expect(await loadBrawlerInfo(16000061)).toBeNull();
  });

  it("500 이면 null 이다", async () => {
    server.use(http.get(INFO_PATH, () => new HttpResponse(null, { status: 500 })));

    expect(await loadBrawlerInfo(16000061)).toBeNull();
  });

  it("네트워크 오류면 null 이다", async () => {
    server.use(http.get(INFO_PATH, () => HttpResponse.error()));

    expect(await loadBrawlerInfo(16000061)).toBeNull();
  });

  it("모르는 판의 문서면 null 이다", async () => {
    server.use(http.get(INFO_PATH, () => HttpResponse.json({ ...gus, documentVersion: 2 })));

    expect(await loadBrawlerInfo(16000061)).toBeNull();
  });
});
