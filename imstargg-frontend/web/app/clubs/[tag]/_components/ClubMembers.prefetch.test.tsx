import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Link from "next/link";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import type { ClubMember } from "@/domains/club/model";
import { renderWithProviders } from "../../../../tests/setup/renderWithProviders";
import { ClubMembers } from "./ClubMembers";

/*
 * 멤버 행은 플레이어 상세로 가고, 플레이어 상세는 요청 때 API 다섯을 부르는 쪽이라 미리 받지 않는다(조정자 결정 2026-12-08).
 * PlayerLinks.prefetch.test.tsx 와 같은 방법: Vitest 의 next/link 는 pages 라우터 Link 이고 RouterContext 의 router.prefetch 를
 * 부른다. 운영 빌드에서만 돌아 NODE_ENV 를 바꾼다. 대조 링크 하나가 미리 받기가 도는 것을 보인다.
 */
afterEach(() => {
  vi.unstubAllEnvs();
});

const members: ClubMember[] = Array.from({ length: 17 }, (_, i) => ({
  tag: `#P${i + 1}`,
  name: `멤버${i + 1}`,
  nameColor: null,
  role: "MEMBER",
  trophies: 50000 - i,
  iconId: 0,
  iconImageUrl: null,
}));

describe("클럽 멤버 표의 미리 받기", () => {
  it("멤버 행 링크(더 보기로 편 행 포함)를 미리 받지 않는다", async () => {
    const user = userEvent.setup();
    const prefetch = vi.fn(() => Promise.resolve());
    const router = { prefetch, locale: undefined, isLocaleDomain: false } as unknown as NextRouter;
    vi.stubEnv("NODE_ENV", "production");
    renderWithProviders(
      <RouterContext.Provider value={router}>
        <Link href="/control-members">대조</Link>
        <ClubMembers members={members} />
      </RouterContext.Provider>,
    );
    await user.click(screen.getByRole("button", { name: "더 보기" }));
    expect(screen.getByRole("link", { name: "멤버17" })).toHaveAttribute("href", "/players/%23P17");

    const hrefs = () => prefetch.mock.calls.map((c) => (c as unknown[])[0]);
    await waitFor(() => expect(hrefs()).toContain("/control-members"));
    await new Promise((r) => setTimeout(r, 200));
    expect(hrefs()).toEqual(["/control-members"]);
  });
});
