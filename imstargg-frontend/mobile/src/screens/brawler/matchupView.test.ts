import type { Brawler } from "@/domains/brawler/model";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import { matchupColumns, matchupLabel } from "./matchupView";

const VINCE: Brawler = { id: 16000110, name: "빈스", rarity: "MYTHIC", role: "DAMAGE_DEALER", portraitImageUrl: null, pinImageUrl: null };
const row = { key: "16000110", members: [VINCE], winRate: 0.3286, battleCount: 1_040_913 };

test("줄은 상대, 승률, 전투 수의 한 문장이다", () => {
  expect(matchupLabel(row, "승률")).toBe("빈스, 승률 32.9%, 전투 1,040,913");
  expect(matchupLabel(row, "조합 승률")).toBe("빈스, 조합 승률 32.9%, 전투 1,040,913");
});

test("정렬 단추가 없고 물음표는 승률에만 있다", () => {
  const columns = matchupColumns("팀원", "조합 승률", METRIC_DESCRIPTION.pairWinRate);
  expect(columns.map(({ title }) => title)).toEqual(["팀원", "조합 승률", "전투"]);
  expect(columns.filter(({ sortable }) => sortable)).toEqual([]);
  expect(columns.map(({ description }) => description)).toEqual([undefined, METRIC_DESCRIPTION.pairWinRate, undefined]);
});
