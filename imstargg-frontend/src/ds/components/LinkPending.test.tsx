import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import Link from "next/link";
import { LinkPending } from "./LinkPending";

/*
 * Vitest 의 next/link 는 pages 라우터 Link 라 useLinkStatus 가 늘 pending: false 다(앱 빌드는 app-dir Link).
 * 프레임워크 경계인 useLinkStatus 만 바꿔 대기 · 평소를 본다. Link 는 실제 것을 쓴다.
 */
const linkStatus = vi.hoisted(() => ({ pending: false }));
vi.mock("next/link", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/link")>()),
  useLinkStatus: () => linkStatus,
}));

beforeEach(() => {
  linkStatus.pending = false;
});

describe("LinkPending — 링크 대기 표지", () => {
  it("대기 중이면 링크 안에 빈 span.isg-pending[aria-hidden] 을 그린다(링크 이름은 그대로)", () => {
    linkStatus.pending = true;
    render(
      <Link href="/brawlers" aria-label="브롤러">
        <LinkPending />
      </Link>,
    );
    const link = screen.getByRole("link", { name: "브롤러" });
    const marker = link.querySelector(".isg-pending");
    expect(marker?.tagName.toLowerCase()).toBe("span");
    expect(marker).toHaveAttribute("aria-hidden", "true");
    expect(marker?.childNodes).toHaveLength(0);
  });

  it("대기가 아니면 아무것도 그리지 않는다", () => {
    render(
      <Link href="/brawlers" aria-label="브롤러">
        <LinkPending />
      </Link>,
    );
    const link = screen.getByRole("link", { name: "브롤러" });
    expect(link.childNodes).toHaveLength(0);
  });
});
