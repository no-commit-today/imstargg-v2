import { describe, it, expect } from "vitest";
import { toClub, toClubMember } from "@/domains/club/model";
import type { ClubMemberResponse, ClubResponse } from "@/domains/club/dto";

const dtoMember = (overrides: Partial<ClubMemberResponse> = {}): ClubMemberResponse => ({
  tag: "#M1",
  name: "Alice",
  nameColor: "0xfff",
  role: "MEMBER",
  trophies: 10000,
  iconId: 28000000,
  ...overrides,
});

const dtoClub = (overrides: Partial<ClubResponse> = {}): ClubResponse => ({
  tag: "2U8CVLQQ9",
  name: "팀나인",
  description: "환영합니다",
  type: "INVITE_ONLY",
  badgeId: 8000001,
  requiredTrophies: 30000,
  trophies: 1284820,
  members: [dtoMember()],
  ...overrides,
});

describe("toClubMember", () => {
  it("멤버 이름의 색 코드를 지우고, 보이는 글자가 없으면 멤버 태그를 쓴다", () => {
    expect(toClubMember(dtoMember({ name: "<c5>이름</c>" })).name).toBe("이름");
    expect(toClubMember(dtoMember({ tag: "#AAAA1111", name: "\u3000\u3000" })).name).toBe("#AAAA1111");
  });

  it("passes through values when role is present", () => {
    const m = toClubMember(dtoMember({ role: "PRESIDENT" }));
    expect(m.role).toBe("PRESIDENT");
    expect(m.tag).toBe("#M1");
    expect(m.name).toBe("Alice");
  });

  it("collapses null role to UNKNOWN", () => {
    const m = toClubMember(dtoMember({ role: null }));
    expect(m.role).toBe("UNKNOWN");
  });

  it("모르는 역할(백엔드 enum 의 NOT_MEMBER 등)도 UNKNOWN 이다: 정렬 순위 · 글자 표가 비지 않게", () => {
    const m = toClubMember(dtoMember({ role: "NOT_MEMBER" as ClubMemberResponse["role"] }));
    expect(m.role).toBe("UNKNOWN");
  });

  it("preserves nullable nameColor", () => {
    const m = toClubMember(dtoMember({ nameColor: null }));
    expect(m.nameColor).toBeNull();
  });
});

describe("toClub", () => {
  it("normalizes tag to leading-#", () => {
    expect(toClub(dtoClub({ tag: "2U8CVLQQ9" })).tag).toBe("#2U8CVLQQ9");
    expect(toClub(dtoClub({ tag: "#2U8CVLQQ9" })).tag).toBe("#2U8CVLQQ9");
  });

  it("collapses null type to UNKNOWN", () => {
    expect(toClub(dtoClub({ type: null })).type).toBe("UNKNOWN");
  });

  it("클럽 이름의 색 코드를 지우고, 보이는 글자가 없으면 # 를 붙인 클럽 태그를 쓴다", () => {
    expect(toClub(dtoClub({ name: "<c5>이름</c>" })).name).toBe("이름");
    expect(toClub(dtoClub({ tag: "AAAA2222", name: "\u3164" })).name).toBe("#AAAA2222");
  });

  it("maps every member", () => {
    const club = toClub(
      dtoClub({
        members: [
          dtoMember({ tag: "#A", role: "PRESIDENT" }),
          dtoMember({ tag: "#B", role: null }),
        ],
      }),
    );
    expect(club.members.map((m) => m.role)).toEqual(["PRESIDENT", "UNKNOWN"]);
  });
});

describe("클럽의 아이콘·배지 주소", () => {
  it("멤버의 아이콘 주소와 클럽의 배지 주소를 옮긴다", () => {
    const club = toClub(
      dtoClub({
        badgeImageUrl: "https://cdn.test/club/badge/8000001.png",
        members: [
          dtoMember({ tag: "#A", iconImageUrl: "https://cdn.test/player/icon/28000000.png" }),
          dtoMember({ tag: "#B", iconImageUrl: null }),
        ],
      }),
    );
    expect(club.badgeImageUrl).toBe("https://cdn.test/club/badge/8000001.png");
    expect(club.members.map((m) => m.iconImageUrl)).toEqual([
      "https://cdn.test/player/icon/28000000.png",
      null,
    ]);
  });

  it("옛 백엔드처럼 필드가 없으면 null 로 받는다", () => {
    const club = toClub(dtoClub());
    expect(club.badgeImageUrl).toBeNull();
    expect(club.members[0].iconImageUrl).toBeNull();
    expect(toClubMember(dtoMember()).iconImageUrl).toBeNull();
  });
});
