import { describe, expect, it } from "vitest";
import type { PlayerRanked } from "@/domains/player/model";
import { toRankedRecord } from "@/domains/player/rankedRecord";

const RANKED: PlayerRanked = {
  seasonId: 13,
  current: { rank: "MASTERS_2", elo: 9250 },
  highestSeason: { rank: "MASTERS_3", elo: 9512 },
  highestAllTime: { rank: "PRO", elo: 11979 },
};

describe("toRankedRecord", () => {
  it("시즌 · 지금 랭크(그림) · 점수(숫자 글자만) · 시즌 최고와 역대 최고", () => {
    expect(toRankedRecord(RANKED)).toEqual({
      label: "경쟁전 시즌 13",
      rank: { name: "마스터 II", iconUrl: "/assets/ranked/masters_2.png" },
      elo: "9,250",
      best: [
        { rank: "마스터 III", elo: "9,512" },
        { rank: "프로", elo: "11,979" },
      ],
    });
  });

  it("시즌 번호가 0 이하이면 번호 없이 '경쟁전'", () => {
    expect(toRankedRecord({ ...RANKED, seasonId: 0 })?.label).toBe("경쟁전");
    expect(toRankedRecord({ ...RANKED, seasonId: -1 })?.label).toBe("경쟁전");
    expect(toRankedRecord({ ...RANKED, seasonId: 1 })?.label).toBe("경쟁전 시즌 1");
  });

  it("경쟁전 기록이 없거나 지금 랭크가 없으면 null(칸을 두지 않는다)", () => {
    expect(toRankedRecord(null)).toBeNull();
    expect(toRankedRecord({ ...RANKED, current: { rank: null, elo: 0 } })).toBeNull();
  });

  it("최고 랭크가 비면 그 자리를 뺀다", () => {
    const record = toRankedRecord({ ...RANKED, highestSeason: { rank: null, elo: 0 }, highestAllTime: { rank: "GOLD_3", elo: 185 } });
    expect(record?.best).toEqual([{ rank: "골드 III", elo: "185" }]);
  });
});
