import { describe, expect, it } from "vitest";
import { toBrawlerRanking, type BrawlerRanking } from "@/domains/ranking/model";
import rankings from "../../../../../shared/tests/fixtures/api/rankings/brawlers.json";
import { COUNTRY_OPTIONS, fullRankingHref, topRankings } from "./rankingRows";

const list: BrawlerRanking[] = rankings.content.map((r) => toBrawlerRanking(r as Parameters<typeof toBrawlerRanking>[0]));

describe("topRankings", () => {
  it("받은 목록의 앞 다섯: 순위 · 변동 · 플레이어(아이콘 · 클럽) · 트로피", () => {
    const rows = topRankings(list);
    expect(rows).toHaveLength(5);
    expect(rows[0]).toEqual({
      key: "#GYQP0JQQ",
      rank: 1,
      // 백엔드의 null 은 지난 랭킹에 없던 줄(결정 기록 `design-mockups/project/docs/DECISIONS.md` 41) — 랭킹 화면처럼 '신규'.
      change: "new",
      name: "별빛여우11",
      href: "/players/%23GYQP0JQQ",
      iconUrl: "https://cdn.imstargg.com/player/icon/28000005.webp",
      club: "하늘 모임 1",
      trophies: "2,400",
    });
    expect(rows[1].change).toBe(-1);
  });

  it("클럽이 없으면 '클럽 없음'", () => {
    const [row] = topRankings([{ ...list[0], player: { ...list[0].player, clubName: "" } }]);
    expect(row.club).toBe("클럽 없음");
  });
});

describe("fullRankingHref · COUNTRY_OPTIONS", () => {
  it("브롤러 랭킹 주소(글로벌이면 country 를 뺀다)", () => {
    expect(fullRankingHref(16000001, "global")).toBe("/rankings/brawlers?brawler=16000001");
    expect(fullRankingHref(16000001, "kr")).toBe("/rankings/brawlers?brawler=16000001&country=kr");
  });
  it("국가 셀렉트는 글로벌부터", () => {
    expect(COUNTRY_OPTIONS[0]).toEqual({ value: "global", label: "글로벌" });
    expect(COUNTRY_OPTIONS.map((o) => o.value)).toEqual(["global", "kr", "cn", "jp", "de", "us"]);
  });
});
