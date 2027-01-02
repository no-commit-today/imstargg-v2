import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../../../shared/tests/setup/msw";
import { loadClubPage } from "./loadClubPage";

const TAG = "#CQRRY22LV";
const ENC = "%23CQRRY22LV";

const CLUB = {
  tag: TAG,
  name: "푸른 하늘 모임",
  description: "같이 즐겁게 해요",
  type: "OPEN",
  badgeId: 8000000,
  badgeImageUrl: "https://cdn.test/club/badge/8000000.webp",
  requiredTrophies: 30000,
  trophies: 90000,
  members: [
    { tag: "#2LYV0CGPJ", name: "방랑하는고래", nameColor: null, role: "PRESIDENT", trophies: 57493, iconId: 28000000, iconImageUrl: null },
    { tag: "#GYQP0JQQ", name: "별빛여우", nameColor: null, role: "MEMBER", trophies: 32507, iconId: 28000005, iconImageUrl: null },
  ],
};
const RENEWAL = {
  tag: TAG,
  status: "COMPLETED",
  progressing: false,
  canRenew: true,
  requestedAt: "2026-12-08T00:00:00Z",
  executedAt: null,
  renewedAt: "2026-12-08T00:00:09Z",
};

type Opts = { club?: number; renewal?: number };

/** 상태 코드를 주면 그 응답, 아니면 정상 값. 받은 요청을 돌려준다. */
function useApi(opts: Opts = {}) {
  const calls: Request[] = [];
  const reply = (status: number | undefined, body: Record<string, unknown>) => (status ? new HttpResponse(null, { status }) : HttpResponse.json(body));
  server.use(
    http.get(`*/v1/clubs/${ENC}`, ({ request }) => {
      calls.push(request);
      return reply(opts.club, CLUB);
    }),
    http.get(`*/v1/clubs/${ENC}/renewal`, ({ request }) => {
      calls.push(request);
      return reply(opts.renewal, RENEWAL);
    }),
  );
  return calls;
}

describe("loadClubPage", () => {
  it("클럽 · 갱신 상태를 함께 받는다(주소의 태그는 정규화한다)", async () => {
    const calls = useApi();
    const page = await loadClubPage("%23cqrry22lv");
    expect(page.type).toBe("found");
    if (page.type !== "found") return;
    expect(page.tag).toBe(TAG);
    expect(page.club.name).toBe("푸른 하늘 모임");
    expect(page.club.members.map((m) => m.tag)).toEqual(["#2LYV0CGPJ", "#GYQP0JQQ"]);
    expect(page.renewal?.status).toBe("COMPLETED");
    expect(calls.map((r) => new URL(r.url).pathname).sort()).toEqual([`/v1/clubs/${ENC}`, `/v1/clubs/${ENC}/renewal`]);
    // 갱신으로 바뀌는 값이라 캐시하지 않는다(완료 뒤 router.refresh 가 옛 값을 받지 않게, 설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절).
    expect(calls.map((r) => r.cache)).toEqual(["no-store", "no-store"]);
  });

  it("클럽 404 는 없음이다: 갱신 상태(404 면 null)를 넘긴다", async () => {
    useApi({ club: 404, renewal: 404 });
    expect(await loadClubPage(TAG)).toEqual({ type: "missing", tag: TAG, renewal: null });
  });

  it("클럽 404 라도 갱신 상태가 있으면 그대로 넘긴다(진행 중 · 게임에 없음)", async () => {
    useApi({ club: 404 });
    const page = await loadClubPage(TAG);
    expect(page.type).toBe("missing");
    expect(page.renewal?.status).toBe("COMPLETED");
  });

  it.each<[string, Opts]>([
    ["클럽", { club: 400 }],
    ["갱신 상태", { renewal: 400 }],
    ["없는 클럽의 갱신 상태", { club: 404, renewal: 400 }],
  ])("%s 실패(404 밖)는 삼키지 않는다", async (_name, opts) => {
    useApi(opts);
    await expect(loadClubPage(TAG)).rejects.toThrow();
  });

  // 주소로 들어온 태그가 게임 태그 꼴이 아니면 부르지 않고 없음(missing, 갱신 상태 null)으로 넘긴다(플레이어와 같다).
  it.each([
    ["영숫자 밖 문자", "abc!", "#ABC!"],
    ["게임 문자 밖 영숫자(O)", "%23PO0L", "#PO0L"],
  ])("%s(%s)는 API 를 부르지 않고 없음이다", async (_name, raw, tag) => {
    const calls: string[] = [];
    server.use(
      http.all("*", ({ request }) => {
        calls.push(request.url);
        return new HttpResponse(null, { status: 500 });
      }),
    );
    await expect(loadClubPage(raw)).resolves.toEqual({ type: "missing", tag, renewal: null });
    expect(calls).toEqual([]);
  });
});
