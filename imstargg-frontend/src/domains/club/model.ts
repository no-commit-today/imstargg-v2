import type { ClubMemberResponse, ClubMemberRole, ClubResponse, ClubType } from "@/domains/club/dto";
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

export function toClubMember(dto: ClubMemberResponse): ClubMember {
  return {
    tag: normalizeTag(dto.tag),
    name: dto.name,
    nameColor: dto.nameColor,
    role: dto.role ?? "UNKNOWN",
    trophies: dto.trophies,
    iconId: dto.iconId,
    iconImageUrl: dto.iconImageUrl ?? null,
  };
}

export function toClub(dto: ClubResponse): Club {
  return {
    tag: normalizeTag(dto.tag),
    name: dto.name,
    description: dto.description,
    type: dto.type ?? "UNKNOWN",
    badgeId: dto.badgeId,
    badgeImageUrl: dto.badgeImageUrl ?? null,
    requiredTrophies: dto.requiredTrophies,
    trophies: dto.trophies,
    members: dto.members.map(toClubMember),
  };
}
