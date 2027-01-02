import { describe, expect, it } from "vitest";
import type { ClubMemberRole, ClubType } from "@/domains/club/dto";
import { clubMemberRoleLabel, clubTypeLabel } from "@/domains/club/labels";

describe("clubTypeLabel", () => {
  it("가입 가능 · 가입 신청 필요 · 비공개, 모르는 값은 null", () => {
    const types: ClubType[] = ["OPEN", "INVITE_ONLY", "CLOSED", "UNKNOWN"];
    expect(types.map(clubTypeLabel)).toEqual(["가입 가능", "가입 신청 필요", "비공개", null]);
    expect(clubTypeLabel("NEW_TYPE" as ClubType)).toBeNull();
  });
});

describe("clubMemberRoleLabel", () => {
  it("회장 · 부회장 · 시니어 · 멤버, 모르는 값은 null", () => {
    const roles: ClubMemberRole[] = ["PRESIDENT", "VICE_PRESIDENT", "SENIOR", "MEMBER", "UNKNOWN"];
    expect(roles.map(clubMemberRoleLabel)).toEqual(["회장", "부회장", "시니어", "멤버", null]);
    expect(clubMemberRoleLabel("NEW_ROLE" as ClubMemberRole)).toBeNull();
  });
});
