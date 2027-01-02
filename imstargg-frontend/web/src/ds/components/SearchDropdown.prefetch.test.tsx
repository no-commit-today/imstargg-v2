import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import Link from "next/link";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import { SearchDropdown, type SearchDropdownGroup } from "./SearchDropdown";

/*
 * 검색 줄은 플레이어 · 클럽 상세(요청 때 그리는 쪽, 미리 받기마다 로더가 API 를 여럿 부른다)로 가는 것이 많아 미리 받지 않는다
 * (조정자 결정 2026-12-08, 목록 링크와 같다). DataTable.prefetch.test.tsx 와 같은 방법(운영 모드 · pages Link 의 router.prefetch).
 */
afterEach(() => {
  vi.unstubAllEnvs();
});

const GROUPS: SearchDropdownGroup[] = [
  { key: "players", label: "플레이어", items: [{ key: "p1", href: "/players/%232YQ8LCU9", name: "콜트러버" }] },
  { key: "clubs", label: "클럽", items: [{ key: "c1", href: "/clubs/%232PQ9L8YV", name: "콜트 연구회" }] },
];

describe("SearchDropdown — 미리 받기", () => {
  it("줄 링크를 미리 받지 않는다(대조 링크는 받는다)", async () => {
    const prefetch = vi.fn(() => Promise.resolve());
    const router = { prefetch, locale: undefined, isLocaleDomain: false } as unknown as NextRouter;
    vi.stubEnv("NODE_ENV", "production");
    render(
      <RouterContext.Provider value={router}>
        <Link href="/control-dropdown">대조</Link>
        <SearchDropdown
          variant="page"
          label="콜트 검색 결과"
          id="drop"
          groups={GROUPS}
          activeKey={null}
          open
          onOpenChange={() => {}}
          inputRef={{ current: null }}
        />
      </RouterContext.Provider>,
    );
    expect(screen.getByRole("link", { name: /콜트러버/ })).toHaveAttribute("href", "/players/%232YQ8LCU9");
    const hrefs = () => prefetch.mock.calls.map((c) => (c as unknown[])[0]);
    await waitFor(() => expect(hrefs()).toContain("/control-dropdown"));
    await new Promise((r) => setTimeout(r, 200));
    expect(hrefs()).toEqual(["/control-dropdown"]);
  });
});
