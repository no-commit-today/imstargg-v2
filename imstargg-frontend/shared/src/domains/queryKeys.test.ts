import { describe, expect, it } from "vitest";
import { queryKeys } from "@/domains/queryKeys";

describe("queryKeys", () => {
  it("플레이어 키는 태그 단위로 묶인다", () => {
    expect(queryKeys.player.detail("2pp").slice(0, 2)).toEqual(queryKeys.player.byTag("#2PP"));
    expect(queryKeys.player.renewal("%232PP").slice(0, 2)).toEqual(["player", "#2PP"]);
  });

  // 묶이지 않으면 갱신이 끝나도 옛 백분위가 남는다
  it("백분위 키도 태그 단위로 묶인다", () => {
    expect(queryKeys.player.percentile("2pp")).toEqual([...queryKeys.player.byTag("#2PP"), "percentile"]);
  });

  it("클럽 키도 태그 단위로 묶인다", () => {
    expect(queryKeys.club.detail("2pp").slice(0, 2)).toEqual(["club", "#2PP"]);
    expect(queryKeys.club.renewal("#2PP").slice(0, 2)).toEqual(queryKeys.club.byTag("2pp"));
  });

  it("검색 미리보기와 결과는 limit 로 갈린다", () => {
    expect(queryKeys.player.search("a", 5)).not.toEqual(queryKeys.player.search("a", 20));
    expect(queryKeys.club.search("a", 5)).not.toEqual(queryKeys.club.search("a", 20));
  });

  it("브롤러 · 이벤트 키는 종류 아래에 묶인다", () => {
    expect(queryKeys.brawler.info(1)).toEqual(["brawler", "info", "1"]);
    expect(queryKeys.brawler.search("쉘")).toEqual(["brawler", "search", "쉘"]);
    expect(queryKeys.event.search("x").slice(0, 1)).toEqual(queryKeys.event.all);
    expect(queryKeys.season.ranked().slice(0, 1)).toEqual(queryKeys.season.all);
  });

  it("플레이어 시즌 통계 키는 종류와 시즌으로 갈린다", () => {
    expect(queryKeys.player.seasonStats("#A", "trophy", "1")).not.toEqual(
      queryKeys.player.seasonStats("#A", "ranked", "1"),
    );
  });

  it("통계 키는 파라미터를 담는다", () => {
    expect(queryKeys.statistics.pairResult({ a: 1 })).not.toEqual(queryKeys.statistics.pairResult({ a: 2 }));
    expect(queryKeys.statistics.patches()[0]).toBe("statistics");
  });
});
