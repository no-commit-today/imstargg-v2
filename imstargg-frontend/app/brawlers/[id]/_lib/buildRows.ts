import type { BrawlerItems } from "@/domains/brawler/model";
import type { ItemOwnership } from "@/domains/statistics/model";
import { toBuildSections, type BrawlerDisplayItem, type BuildSectionKey } from "@/domains/statistics/itemOwnership";
import { BRAWLER_TROPHY_RANGES, TROPHY_RANGE_LABELS, type BrawlerTrophyRange } from "@/domains/statistics/ranges";
import type { SelectOption } from "@/ds/components";
import { formatPercent } from "@/lib/format";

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
  key: BuildSectionKey;
  title: string;
  rows: BuildRow[];
}

/** 744 미만에서 처음 보이는 기어 줄 수('기어 n개 더 보기', 보드 BrawlerMobile). */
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

/** 빌드 묶음(보드 BrawlerDesktop · BrawlerMobile '빌드')의 글자. 묶음과 줄의 차례는 `domains/statistics/itemOwnership` 이 정한다. */
export function buildGroups(items: BrawlerItems, ownership: ItemOwnership): BuildGroup[] {
  return toBuildSections(items, ownership).map((section) => ({
    key: section.key,
    title: section.title,
    rows: section.items.map(toRow),
  }));
}

/** 빌드의 트로피 구간 셀렉트. 쪽 필터 '트로피 1,000+' 와 갈리도록 값 글자에 '브롤러' 를 붙인다(FilterBar README). */
export const TROPHY_OPTIONS: readonly SelectOption<BrawlerTrophyRange>[] = BRAWLER_TROPHY_RANGES.map((v) => ({
  value: v,
  label: `브롤러 ${TROPHY_RANGE_LABELS[v]}`,
}));
