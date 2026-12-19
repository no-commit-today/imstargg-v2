import type { TableSort } from "@/ds/components";
import type { ClubMemberRole, ClubType } from "@/domains/club/dto";
import { CLUB_MAX_MEMBERS, clubStats, sortMembers, trophyDistribution } from "@/domains/club/members";
import type { Club, ClubMember } from "@/domains/club/model";
import { formatNumber } from "@/lib/format";
import { routes } from "@/lib/routes";

/** 유형 칩 글자. 모르는 유형은 칩을 두지 않는다. */
const TYPE_LABEL: Record<ClubType, string | null> = {
  OPEN: "가입 가능",
  INVITE_ONLY: "가입 신청 필요",
  CLOSED: "비공개",
  UNKNOWN: null,
};

/** 역할 글자(칩 없이 글자, 결정 기록 `design-mockups/project/docs/DECISIONS.md` 42장). 모르는 역할은 빈 값('–')이다. */
const ROLE_LABEL: Record<ClubMemberRole, string | null> = {
  PRESIDENT: "회장",
  VICE_PRESIDENT: "부회장",
  SENIOR: "시니어",
  MEMBER: "멤버",
  UNKNOWN: null,
};

/** 머리(보드 ClubDesktop · ClubMobile 1). 보드의 값이 모두 백엔드 응답에 있어 빠진 값이 없다. */
export interface ClubHeadView {
  name: string;
  tag: string;
  typeLabel: string | null;
  /** 비었으면 소개 줄(데스크탑) · 접는 카드(모바일)를 두지 않는다. */
  description: string | null;
  /** 없거나 깨지면 BrawlerAvatar type="club" 이 고정 클럽 그림으로 바꾼다. */
  badgeUrl: string | null;
}

export function toClubHead(club: Club): ClubHeadView {
  const description = club.description.trim();
  return {
    name: club.name,
    tag: club.tag,
    typeLabel: TYPE_LABEL[club.type],
    description: description === "" ? null : description,
    badgeUrl: club.badgeImageUrl,
  };
}

/** 기록 띠의 칸(README ProfileHero 클럽). 평균은 멤버가 없으면 null 이고 칸을 두지 않는다. */
export interface ClubRecordsView {
  trophies: string;
  members: string;
  vacancies: string;
  average: string | null;
  required: string;
}

export function toClubRecords(club: Club): ClubRecordsView {
  const { average, vacancies } = clubStats(club.members);
  return {
    trophies: formatNumber(club.trophies),
    members: `${club.members.length}/${CLUB_MAX_MEMBERS}`,
    vacancies: `빈자리 ${vacancies}`,
    average: average === null ? null : formatNumber(Math.round(average)),
    required: formatNumber(club.requiredTrophies),
  };
}

export type MemberSortKey = "role" | "trophies";

/** 보드의 박힌 정렬: 트로피 높은 순(데스크탑 머리 '트로피 ▾'). 주소에 남기지 않는다. */
export const DEFAULT_MEMBER_SORT: TableSort<MemberSortKey> = { key: "trophies", order: "descending" };

/** 보드: 첫 15명 뒤는 [더 보기] 뒤에 있다(noteClubDesktop 6). */
export const MEMBERS_FIRST_PAGE = 15;

/**
 * 멤버 정렬(새 배열). 내림차순: 트로피 높은 순(같으면 받은 차례) · 역할 높은 순(`sortMembers`, 같으면 트로피 높은 순).
 * 오름차순은 내림차순의 차례를 그대로 뒤집는다. 순위 열은 이 차례다(정렬의 차례일 뿐이다).
 */
export function sortMemberRows(members: readonly ClubMember[], sort: TableSort<MemberSortKey>): ClubMember[] {
  const descending =
    sort.key === "role" ? sortMembers([...members]) : [...members].sort((a, b) => b.trophies - a.trophies);
  return sort.order === "descending" ? descending : descending.reverse();
}

export interface MemberRowView {
  key: string;
  name: string;
  tag: string;
  href: string;
  iconUrl: string | null;
  role: string | null;
  trophies: string;
}

export function toMemberRow(m: ClubMember): MemberRowView {
  return {
    key: m.tag,
    name: m.name,
    tag: m.tag,
    href: routes.player(m.tag),
    iconUrl: m.iconImageUrl,
    role: ROLE_LABEL[m.role],
    trophies: formatNumber(m.trophies),
  };
}

export interface DistRowView {
  label: string;
  count: string;
  /** 막대 폭: 가장 많은 구간에 대한 비율(보드 '막대 폭 = 인원 ÷ 9'). */
  width: string;
}

export interface DistView {
  rows: DistRowView[];
  /** 필요 트로피 점선 줄: rows[index] 바로 앞(index 가 rows 길이면 맨 아래). 필요 트로피가 0 이면 없다. */
  line: { index: number; text: string } | null;
}

/**
 * 트로피 분포(보드 '트로피 분포', 조립). 구간은 도메인 `trophyDistribution` 그대로(위가 높은 구간)이고, 인원이 있는 가장 높은 ·
 * 가장 낮은 구간 바깥의 0명 구간은 뺀다(조정자 판정 2026-12-08). 사이의 0명 구간은 축이 끊기지 않게 남긴다. 멤버가 없으면 자를
 * 기준이 없어 모든 구간을 둔다.
 * 점선 줄은 남은 구간 가운데 필요 트로피 이상인 구간들 바로 아래에 둔다: 경계에 맞으면 보드와 같은 자리, 경계 사이면 그 값을 품은
 * 구간이 줄 아래다. 남은 구간보다 높으면 맨 위, 낮으면 맨 아래다.
 */
export function toDistribution(members: readonly ClubMember[], requiredTrophies: number): DistView {
  const all = trophyDistribution([...members]);
  const first = all.findIndex((b) => b.count > 0);
  // findLastIndex(ES2023)는 지원 브라우저를 정해 두지 않아 쓰지 않는다.
  let last = -1;
  for (let i = all.length - 1; i >= 0; i -= 1) {
    if (all[i].count > 0) {
      last = i;
      break;
    }
  }
  const buckets = first === -1 ? all : all.slice(first, last + 1);
  const max = Math.max(0, ...buckets.map((b) => b.count));
  const rows = buckets.map((b) => ({
    label: b.label,
    count: `${b.count}명`,
    width: `${(max === 0 ? 0 : (b.count / max) * 100).toFixed(1)}%`,
  }));
  const line =
    requiredTrophies > 0
      ? { index: buckets.filter((b) => b.min >= requiredTrophies).length, text: `필요 트로피 ${formatNumber(requiredTrophies)}` }
      : null;
  return { rows, line };
}
