import type { BrawlerItems } from "@/domains/brawler/model";
import type { ItemOwnership } from "@/domains/statistics/model";
import { buildBrawlerItemGroups, type BrawlerDisplayItem } from "@/domains/statistics/itemOwnership";
import { BRAWLER_TROPHY_RANGES, TROPHY_RANGE_LABELS, type BrawlerTrophyRange } from "@/domains/statistics/ranges";
import type { SelectOption } from "@/ds/components";
import { formatPercent } from "@/lib/format";

export type BuildGroupKey = "gadgets" | "starPowers" | "hyperCharge" | "gears" | "buffies";

/** 빌드 한 줄: 아이템 그림 · 이름 · 보유율. */
export interface BuildRow {
  key: string;
  name: string;
  imageUrl: string | null;
  /** 보유율 글자. 그 아이템의 보유율이 응답에 없으면 null(0% 로 채우지 않는다). */
  rate: string | null;
  /** 누르면 브롤러 정보 창이 열리는 줄(가젯 · 스타파워 · 하이퍼차지 · 버피). 기어는 정보 문서에 없다. */
  info: boolean;
}

export interface BuildGroup {
  key: BuildGroupKey;
  title: string;
  rows: BuildRow[];
}

/** 묶음 차례(ItemSlots: 가젯 → 스타파워 → 하이퍼차지 → 기어 → 버피, 시안 결정 기록 `design-mockups/project/docs/DECISIONS.md` 29장). */
const ORDER: readonly BuildGroupKey[] = ["gadgets", "starPowers", "hyperCharge", "gears", "buffies"];
/** 1024 미만에서 처음 보이는 기어 줄 수('기어 n개 더 보기', 보드 BrawlerMobile). */
export const GEAR_ROWS_MOBILE = 3;

function toRow(item: BrawlerDisplayItem): BuildRow {
  return {
    key: item.key,
    name: item.type === "buffy" ? `${item.name} 버피` : item.name,
    imageUrl: item.imageUrl,
    rate: item.ownership ? formatPercent(item.ownership.rate) : null,
    info: item.type !== "gear",
  };
}

/** 보유율 높은 차례(없는 것은 끝), 같으면 받은 차례. */
function byOwnership(a: BrawlerDisplayItem, b: BrawlerDisplayItem): number {
  return (b.ownership?.rate ?? -1) - (a.ownership?.rate ?? -1);
}

/**
 * 빌드 묶음(보드 BrawlerDesktop · BrawlerMobile '빌드'). 보유율 매칭은 `domains/statistics/itemOwnership`(아이템 id ·
 * 버피 유형)이고, 여기서는 묶음 차례를 정하고 묶음 안을 보유율 차례로 둔다. 버피는 가젯 · 스타파워 · 하이퍼차지 차례 그대로다.
 * 아이템이 없는 묶음은 두지 않는다.
 */
export function buildGroups(items: BrawlerItems, ownership: ItemOwnership): BuildGroup[] {
  const sections = new Map(
    buildBrawlerItemGroups(items, ownership)
      .flatMap((g) => g.sections)
      .map((s) => [s.key as BuildGroupKey, s]),
  );
  const groups: BuildGroup[] = [];
  for (const key of ORDER) {
    const section = sections.get(key);
    if (!section || section.items.length === 0) continue;
    const ordered = key === "buffies" ? section.items : [...section.items].sort(byOwnership);
    groups.push({ key, title: section.title, rows: ordered.map(toRow) });
  }
  return groups;
}

/** 빌드의 트로피 구간 셀렉트. 쪽 필터 '트로피 1,000+' 와 갈리도록 값 글자에 '브롤러' 를 붙인다(FilterBar README). */
export const TROPHY_OPTIONS: readonly SelectOption<BrawlerTrophyRange>[] = BRAWLER_TROPHY_RANGES.map((v) => ({
  value: v,
  label: `브롤러 ${TROPHY_RANGE_LABELS[v]}`,
}));
