import type { ClubMemberRole } from "@/domains/club/dto";
import type { ClubMember } from "@/domains/club/model";

const ROLE_RANK: Record<ClubMemberRole, number> = {
  PRESIDENT: 0,
  VICE_PRESIDENT: 1,
  SENIOR: 2,
  MEMBER: 3,
  UNKNOWN: 4,
};

export function sortMembers(members: ClubMember[]): ClubMember[] {
  return [...members].sort((a, b) => {
    const roleDiff = ROLE_RANK[a.role] - ROLE_RANK[b.role];
    if (roleDiff !== 0) return roleDiff;
    return b.trophies - a.trophies;
  });
}

export interface TrophyBucket {
  label: string;
  min: number;
  max: number | null; // exclusive upper bound; null = open
  count: number;
}

/** 구간 경계는 develop 그대로(2만 간격), 이름은 클럽 보드의 글자 꼴('5만+' · '4.5–5만' · '2만 미만'). */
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

export function trophyDistribution(members: ClubMember[]): TrophyBucket[] {
  return BUCKETS.map((b) => ({
    ...b,
    count: members.filter(
      (m) => m.trophies >= b.min && (b.max === null || m.trophies < b.max),
    ).length,
  }));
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
