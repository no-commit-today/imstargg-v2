import { BRAWLER_RARITY_KEYS } from "@/domains/brawler/rarityKey";
import { EVENT_MODE_KEYS } from "@/domains/event/modeKey";
import { STATS_TIERS } from "@/domains/statistics/tier";
import { modeColors, rarityColors, tierColors } from "./tokens";

const keysOf = (group: object) => new Set(Object.keys(group));

test("희귀도 · 티어 · 모드의 키가 웹의 BRAWLER_RARITY_KEYS · STATS_TIERS · EVENT_MODE_KEYS 와 같다", () => {
  expect(keysOf(rarityColors)).toEqual(new Set(BRAWLER_RARITY_KEYS));
  expect(keysOf(tierColors)).toEqual(new Set(STATS_TIERS));
  // other 는 색을 정하지 않은 모드의 자리다
  expect(keysOf(modeColors)).toEqual(new Set([...EVENT_MODE_KEYS, "other"]));
});
