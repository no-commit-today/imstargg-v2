import { clubMemberRoleLabel, clubTypeLabel } from "@/domains/club/labels";
import { CLUB_MAX_MEMBERS, clubStats, requiredTrophiesIndex, trophyDistribution } from "@/domains/club/members";
import type { Club, ClubMember } from "@/domains/club/model";
import { formatNumber } from "@/lib/format";
import { routes } from "@/lib/routes";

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
    typeLabel: clubTypeLabel(club.type),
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

/** 보드: 첫 15명 뒤는 [더 보기] 뒤에 있다(noteClubDesktop 6). */
export const MEMBERS_FIRST_PAGE = 15;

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
    role: clubMemberRoleLabel(m.role),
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

/** 트로피 분포(보드 '트로피 분포', 조립). 구간과 점선 줄의 자리는 도메인의 `trophyDistribution` · `requiredTrophiesIndex` 가 정한다. */
export function toDistribution(members: readonly ClubMember[], requiredTrophies: number): DistView {
  const buckets = trophyDistribution(members);
  const max = Math.max(0, ...buckets.map((b) => b.count));
  const rows = buckets.map((b) => ({
    label: b.label,
    count: `${b.count}명`,
    width: `${(max === 0 ? 0 : (b.count / max) * 100).toFixed(1)}%`,
  }));
  const index = requiredTrophiesIndex(buckets, requiredTrophies);
  const line = index === null ? null : { index, text: `필요 트로피 ${formatNumber(requiredTrophies)}` };
  return { rows, line };
}
