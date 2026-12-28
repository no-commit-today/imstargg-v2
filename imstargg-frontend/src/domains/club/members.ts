import type { ClubMemberRole } from "@/domains/club/dto";
import type { ClubMember } from "@/domains/club/model";
import type { TableSort } from "@/lib/sort";

const ROLE_RANK: Record<ClubMemberRole, number> = {
  PRESIDENT: 0,
  VICE_PRESIDENT: 1,
  SENIOR: 2,
  MEMBER: 3,
  UNKNOWN: 4,
};

export type MemberSortKey = "role" | "trophies";

/** 보드의 박힌 정렬: 트로피 높은 순(데스크탑 머리 '트로피 ▾'). 주소에 남기지 않는다. */
export const DEFAULT_MEMBER_SORT: TableSort<MemberSortKey> = { key: "trophies", order: "descending" };

function compareTrophies(a: ClubMember, b: ClubMember): number {
  return b.trophies - a.trophies;
}

function compareRole(a: ClubMember, b: ClubMember): number {
  const roleDiff = ROLE_RANK[a.role] - ROLE_RANK[b.role];
  if (roleDiff !== 0) return roleDiff;
  return compareTrophies(a, b);
}

/**
 * 멤버 정렬(새 배열). 내림차순: 트로피 높은 순(같으면 받은 차례) · 역할 높은 순(같으면 트로피 높은 순).
 * 오름차순은 내림차순의 차례를 그대로 뒤집는다. 순위 열은 이 차례다(정렬의 차례일 뿐이다).
 */
export function sortMembers(members: readonly ClubMember[], sort: TableSort<MemberSortKey>): ClubMember[] {
  const descending = [...members].sort(sort.key === "role" ? compareRole : compareTrophies);
  return sort.order === "descending" ? descending : descending.reverse();
}

export interface TrophyBucket {
  label: string;
  min: number;
  max: number | null; // exclusive upper bound; null = open
  count: number;
}

/** 구간 경계는 2만 간격, 이름은 클럽 보드의 글자 꼴('5만+' · '4.5–5만' · '2만 미만'). */
const BUCKETS: ReadonlyArray<Omit<TrophyBucket, "count">> = [
  { label: "20만+",    min: 200000, max: null   },
  { label: "18–20만",  min: 180000, max: 200000 },
  { label: "16–18만",  min: 160000, max: 180000 },
  { label: "14–16만",  min: 140000, max: 160000 },
  { label: "12–14만",  min: 120000, max: 140000 },
  { label: "10–12만",  min: 100000, max: 120000 },
  { label: "8–10만",   min: 80000,  max: 100000 },
  { label: "6–8만",    min: 60000,  max: 80000  },
  { label: "4–6만",    min: 40000,  max: 60000  },
  { label: "2–4만",    min: 20000,  max: 40000  },
  { label: "2만 미만", min: 0,      max: 20000  },
];

/**
 * 트로피 구간마다의 멤버 수. 위가 높은 구간이고, 인원이 있는 가장 높은 · 가장 낮은 구간 바깥의 0명 구간은 뺀다(조정자 판정
 * 2026-12-08). 사이의 0명 구간은 축이 끊기지 않게 남긴다. 멤버가 없으면 자를 기준이 없어 모든 구간을 둔다.
 */
export function trophyDistribution(members: readonly ClubMember[]): TrophyBucket[] {
  const all = BUCKETS.map((b) => ({
    ...b,
    count: members.filter(
      (m) => m.trophies >= b.min && (b.max === null || m.trophies < b.max),
    ).length,
  }));
  const first = all.findIndex((b) => b.count > 0);
  // findLastIndex(ES2023)는 지원 브라우저를 정해 두지 않아 쓰지 않는다.
  let last = -1;
  for (let i = all.length - 1; i >= 0; i -= 1) {
    if (all[i].count > 0) {
      last = i;
      break;
    }
  }
  return first === -1 ? all : all.slice(first, last + 1);
}

/**
 * 필요 트로피 점선 줄의 자리: buckets[index] 바로 앞(index 가 구간 수면 맨 아래). 필요 트로피가 0 이면 줄이 없어 null 이다.
 * 필요 트로피 이상인 구간들 바로 아래에 둔다: 경계에 맞으면 보드와 같은 자리, 경계 사이면 그 값을 품은 구간이 줄 아래다.
 * 받은 구간보다 높으면 맨 위, 낮으면 맨 아래다.
 */
export function requiredTrophiesIndex(buckets: readonly TrophyBucket[], requiredTrophies: number): number | null {
  return requiredTrophies > 0 ? buckets.filter((b) => b.min >= requiredTrophies).length : null;
}

export const CLUB_MAX_MEMBERS = 30;

export interface ClubStats {
  average: number | null;
  vacancies: number;
}

export function clubStats(members: ClubMember[]): ClubStats {
  const vacancies = Math.max(0, CLUB_MAX_MEMBERS - members.length);
  if (members.length === 0) return { average: null, vacancies };
  const sum = members.reduce((acc, m) => acc + m.trophies, 0);
  return { average: sum / members.length, vacancies };
}
