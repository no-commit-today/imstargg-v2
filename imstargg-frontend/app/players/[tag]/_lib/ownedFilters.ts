import type { BrawlerRole } from "@/domains/brawler/dto";
import { roleIconUrl, roleLabel } from "@/domains/brawler/labels";
import type { RoleFilterCell, SelectOption } from "@/ds/components";
import { roleTotals, type OwnedRow, type OwnedSortKey } from "@/features/owned-brawlers/ownedRows";
import { formatPercent } from "@/lib/format";

export type RoleValue = BrawlerRole | "";

/** 역할 칸 여덟(전체 + 역할 일곱, 디자인 시스템 차례). */
export function roleCells(rows: readonly OwnedRow[]): RoleFilterCell<RoleValue>[] {
  return roleTotals(rows).map(({ role, battles, winRate }) => ({
    ...(role === null
      ? { value: "", name: "전체", lineName: "전체 역할", iconUrl: null }
      : { value: role, name: roleLabel(role), iconUrl: roleIconUrl(role) }),
    battles,
    winRate: winRate === null ? null : formatPercent(winRate),
  }));
}

/** 정렬 셀렉트(보드 일곱 가지, 결정 기록 33장 사람 결정 B). 표 머리 정렬 버튼도 같은 키를 쓴다. */
export const OWNED_SORT_OPTIONS: readonly SelectOption<OwnedSortKey>[] = [
  { value: "battles", label: "전투" },
  { value: "winRate", label: "승률" },
  { value: "trophies", label: "트로피" },
  { value: "power", label: "파워레벨" },
  { value: "rarity", label: "희귀도" },
  { value: "name", label: "이름" },
  { value: "latest", label: "최신순" },
];
