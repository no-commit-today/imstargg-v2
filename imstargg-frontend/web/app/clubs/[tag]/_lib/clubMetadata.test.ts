import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../../../../../shared/tests/setup/msw";
import { clubMetadata } from "./clubMetadata";

const TAG = "#CQRRY22LV";
const ENC = "%23CQRRY22LV";
const CLUB = {
  tag: TAG,
  name: "푸른 하늘 모임",
  description: "",
  type: "OPEN",
  badgeId: 8000000,
  requiredTrophies: 0,
  trophies: 1038023,
  members: [{ tag: "#2LYV0CGPJ", name: "고래", nameColor: null, role: "MEMBER", trophies: 1, iconId: 1 }],
};

function useApi(found: boolean) {
  const notFound = () => new HttpResponse(null, { status: 404 });
  server.use(
    http.get(`*/v1/clubs/${ENC}`, () => (found ? HttpResponse.json(CLUB) : notFound())),
    http.get(`*/v1/clubs/${ENC}/renewal`, notFound),
  );
}

describe("clubMetadata", () => {
  it("이름 · 태그 제목, 트로피 · 멤버 설명, 그림은 같은 자리의 opengraph-image 파일(설정에 넣지 않는다)", async () => {
    useApi(true);
    const m = await clubMetadata(ENC);
    expect(m.title).toBe("푸른 하늘 모임 (#CQRRY22LV) | ImStarGG");
    expect(m.description).toBe("푸른 하늘 모임 (#CQRRY22LV) — 트로피 1,038,023, 멤버 1/30. 브롤스타즈 클럽 통계.");
    expect(m.alternates?.canonical).toMatch(/\/clubs\/%23CQRRY22LV$/);
    expect(m.robots).toBeUndefined();
    expect(m.openGraph?.images).toBeUndefined();
  });

  it("없는 클럽(갱신 전)은 색인하지 않고 없음 화면 제목이다", async () => {
    useApi(false);
    const m = await clubMetadata(ENC);
    expect(m.title).toBe("클럽 기록이 아직 없어요 | ImStarGG");
    expect(m.robots).toEqual({ index: false, follow: false });
    expect(m.alternates?.canonical).toMatch(/\/clubs\/%23CQRRY22LV$/);
  });

  it("주소의 잘못된 태그는 부르지 않고 '게임에 없는 클럽 태그예요' 제목 · 색인 안 함", async () => {
    const m = await clubMetadata("%23PO0L");
    expect(m.title).toBe("게임에 없는 클럽 태그예요 | ImStarGG");
    expect(m.robots).toEqual({ index: false, follow: false });
  });
});
