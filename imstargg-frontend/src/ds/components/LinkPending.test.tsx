import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import Link from "next/link";
import { Skull } from "lucide-react";
import { LinkPending, LinkPendingIcon } from "./LinkPending";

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

describe("LinkPendingIcon — 아이콘 자리의 진행 아이콘", () => {
  it("평소에는 span.isg-iconswap 안에 원래 아이콘(isg-icon) 하나만 있다", () => {
    render(
      <Link href="/brawlers">
        <LinkPendingIcon icon={Skull} />
        브롤러
      </Link>,
    );
    const swap = screen.getByRole("link", { name: "브롤러" }).firstElementChild!;
    expect(swap.tagName.toLowerCase()).toBe("span");
    expect(swap).toHaveClass("isg-iconswap");
    expect(swap.children).toHaveLength(1);
    expect(swap.firstElementChild).toHaveClass("isg-icon", "lucide-skull");
    expect(swap.firstElementChild).toHaveAttribute("aria-hidden", "true");
    expect(swap.querySelector(".isg-icon--pending")).toBeNull();
  });

  it("대기 중에는 원래 아이콘을 남긴 채 같은 칸에 LoaderCircle(isg-icon isg-icon--pending)을 더한다", () => {
    linkStatus.pending = true;
    render(
      <Link href="/brawlers">
        <LinkPendingIcon icon={Skull} />
        브롤러
      </Link>,
    );
    const swap = screen.getByRole("link", { name: "브롤러" }).firstElementChild!;
    expect(swap).toHaveClass("isg-iconswap");
    const [original, loader] = Array.from(swap.children);
    expect(original).toHaveClass("isg-icon", "lucide-skull");
    expect(original).not.toHaveClass("isg-icon--pending");
    expect(loader).toHaveClass("isg-icon", "isg-icon--pending", "lucide-loader-circle");
    expect(loader).toHaveAttribute("aria-hidden", "true");
  });
});
