import type { ClubMemberRole, ClubType } from "@/domains/club/dto";

const TYPE_LABEL: Record<ClubType, string | null> = {
  OPEN: "가입 가능",
  INVITE_ONLY: "가입 신청 필요",
  CLOSED: "비공개",
  UNKNOWN: null,
};

const ROLE_LABEL: Record<ClubMemberRole, string | null> = {
  PRESIDENT: "회장",
  VICE_PRESIDENT: "부회장",
  SENIOR: "시니어",
  MEMBER: "멤버",
  UNKNOWN: null,
};

/** 유형 칩 글자. 모르는 유형은 null 이고 칩을 두지 않는다. */
export function clubTypeLabel(type: ClubType): string | null {
  return TYPE_LABEL[type] ?? null;
}

/** 역할 글자(칩 없이 글자, 결정 기록 `design-mockups/project/docs/DECISIONS.md` 42장). 모르는 역할은 null 이고 빈 값('–')으로 보인다. */
export function clubMemberRoleLabel(role: ClubMemberRole): string | null {
  return ROLE_LABEL[role] ?? null;
}
