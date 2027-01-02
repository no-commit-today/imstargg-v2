import type { ClubMemberResponse, ClubMemberRole, ClubResponse, ClubType } from "@/domains/club/dto";
import { displayName } from "@/domains/enums/displayName";
import { normalizeTag } from "@/lib/tag";

export interface ClubMember {
  tag: string;
  name: string;
  nameColor: string | null;
  role: ClubMemberRole;
  trophies: number;
  iconId: number;
  iconImageUrl: string | null;
}

export interface Club {
  tag: string;
  name: string;
  description: string;
  type: ClubType;
  badgeId: number;
  badgeImageUrl: string | null;
  requiredTrophies: number;
  trophies: number;
  members: ClubMember[];
}

const ROLES: readonly string[] = ["PRESIDENT", "VICE_PRESIDENT", "SENIOR", "MEMBER", "UNKNOWN"] satisfies ClubMemberRole[];

/** 백엔드 enum 에는 NOT_MEMBER 도 있다. 이 화면이 모르는 역할은 UNKNOWN 으로 모은다(정렬 순위 · 글자 표가 비지 않게). */
function toRole(role: string | null): ClubMemberRole {
  return role !== null && ROLES.includes(role) ? (role as ClubMemberRole) : "UNKNOWN";
}

export function toClubMember(dto: ClubMemberResponse): ClubMember {
  const tag = normalizeTag(dto.tag);
  return {
    tag,
    name: displayName(dto.name, tag),
    nameColor: dto.nameColor,
    role: toRole(dto.role),
    trophies: dto.trophies,
    iconId: dto.iconId,
    iconImageUrl: dto.iconImageUrl ?? null,
  };
}

export function toClub(dto: ClubResponse): Club {
  const tag = normalizeTag(dto.tag);
  return {
    tag,
    name: displayName(dto.name, tag),
    description: dto.description,
    type: dto.type ?? "UNKNOWN",
    badgeId: dto.badgeId,
    badgeImageUrl: dto.badgeImageUrl ?? null,
    requiredTrophies: dto.requiredTrophies,
    trophies: dto.trophies,
    members: dto.members.map(toClubMember),
  };
}
