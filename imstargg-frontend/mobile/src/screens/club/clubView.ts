import { clubMemberRoleLabel } from "@/domains/club/labels";
import { CLUB_MAX_MEMBERS, clubStats, requiredTrophiesIndex, trophyDistribution } from "@/domains/club/members";
import type { Club, ClubMember } from "@/domains/club/model";
import { formatNumber } from "@/lib/format";
import type { TableColumn } from "~/ds/table/columns";

export const MEMBER_COLUMNS = [
  { key: "name", title: "멤버", width: "fill" },
  { key: "role", title: "역할", width: 64, align: "start", sortable: true },
  { key: "trophies", title: "트로피", width: 88, sortable: true },
] as const satisfies readonly TableColumn[];

/** 처음에 보이는 멤버의 수. 나머지는 더 보기 뒤에 있다. */
export const MEMBERS_FIRST_PAGE = 15;

/** 머리의 기록 넷. 멤버가 없으면 평균은 null 이다. */
export function clubRecords({ trophies, members, requiredTrophies }: Club) {
  const { average, vacancies } = clubStats(members);
  return {
    trophies: formatNumber(trophies),
    members: `${members.length}/${CLUB_MAX_MEMBERS}`,
    vacancies: `빈자리 ${vacancies}`,
    average: average === null ? null : formatNumber(Math.round(average)),
    required: formatNumber(requiredTrophies),
  };
}

/** 줄 전체가 읽히는 한 문장. 모르는 역할은 뺀다. */
export function memberLabel({ name, role, trophies }: ClubMember): string {
  return [name, clubMemberRoleLabel(role), `트로피 ${formatNumber(trophies)}`].filter(Boolean).join(", ");
}

export interface DistributionRow {
  label: string;
  count: number;
  /** 가장 많은 구간에 대한 비율. 0 ~ 1. */
  share: number;
}

/** 트로피 구간의 줄과, 필요 트로피의 점선이 설 자리. 점선은 rows[requiredAt] 바로 앞이다. */
export function distributionOf({ members, requiredTrophies }: Pick<Club, "members" | "requiredTrophies">): { rows: DistributionRow[]; requiredAt: number | null } {
  const buckets = trophyDistribution(members);
  const most = Math.max(...buckets.map(({ count }) => count));
  return {
    rows: buckets.map(({ label, count }) => ({ label, count, share: most === 0 ? 0 : count / most })),
    requiredAt: requiredTrophiesIndex(buckets, requiredTrophies),
  };
}

/** 이어진 빈칸과 줄바꿈을 한 칸으로 줄인 소개. 비었으면 null 이다. */
export function descriptionOf({ description }: Club): string | null {
  return description.replace(/\s+/g, " ").trim() || null;
}
