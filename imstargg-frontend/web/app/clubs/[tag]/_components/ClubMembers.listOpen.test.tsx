import { expect, it } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import type { ClubMember } from "@/domains/club/model";
import { isListOpen } from "@/features/renewal/listOpen";
import { renderWithPagesRouter } from "../../../../tests/setup/pagesRouter";
import { ClubMembers } from "./ClubMembers";

it("멤버 행을 누르면 목록 표시를 남긴다", () => {
  const member: ClubMember = { tag: "#P1", name: "멤버1", nameColor: null, role: "MEMBER", trophies: 50000, iconId: 0, iconImageUrl: null };
  renderWithPagesRouter(<ClubMembers members={[member, { ...member, tag: "#P2", name: "멤버2" }]} />);
  fireEvent.click(screen.getByRole("link", { name: "멤버2" }));
  expect(isListOpen("player", "#P2")).toBe(true);
});
