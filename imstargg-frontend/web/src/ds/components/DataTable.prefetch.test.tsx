import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { RouterContext } from "next/dist/shared/lib/router-context.shared-runtime";
import type { NextRouter } from "next/router";
import { DataTable, NameCell, TablePins, TableRow } from "./DataTable";

/*
 * 행 링크의 `prefetch` 가 next/link 까지 가는지 next/link 의 미리 받기를 실제로 돌려 본다(우리 코드를 모킹하지 않는다).
 * - Vitest 에서 `next/link` 는 pages 라우터 Link 로 풀린다(앱 빌드는 app-dir Link 로 바꿔 싣는다). 둘 다 `prefetch={false}` 면
 *   화면에 보이는 링크를 미리 받지 않는다. pages Link 는 RouterContext 의 router.prefetch 를 부른다.
 * - jsdom 에는 IntersectionObserver 가 없어 Link 는 잠시 뒤(requestIdleCallback) '보임'으로 친다.
 * - 화면에 보이는 링크의 미리 받기는 운영 빌드에서만 돈다(NODE_ENV). 그리는 동안만 production 으로 둔다.
 */
afterEach(() => {
  vi.unstubAllEnvs();
});

/** 운영 모드로 그리고 RouterContext 의 router.prefetch 가짜를 돌려준다. */
function renderWithPrefetchSpy(ui: ReactNode) {
  const prefetchSpy = vi.fn(() => Promise.resolve());
  const router = { prefetch: prefetchSpy, locale: undefined, isLocaleDomain: false } as unknown as NextRouter;
  vi.stubEnv("NODE_ENV", "production");
  render(<RouterContext.Provider value={router}>{ui}</RouterContext.Provider>);
  return prefetchSpy;
}

function renderRow(href: string, prefetch?: false) {
  return renderWithPrefetchSpy(
    <DataTable aria-label="시험 표">
      <tbody>
        <TableRow>
          <NameCell href={href} name="콜트" prefetch={prefetch} />
        </TableRow>
      </tbody>
    </DataTable>,
  );
}

/** 미리 받은 주소(첫 인자)들. */
const hrefs = (spy: ReturnType<typeof vi.fn>) => spy.mock.calls.map((c) => (c as unknown[])[0]);

describe("NameCell · RowLink — 미리 받기", () => {
  it("넘기지 않으면 next/link 기본대로 화면에 보이는 행 링크를 미리 받는다", async () => {
    const prefetch = renderRow("/brawlers/16000001");
    await waitFor(() => expect(prefetch).toHaveBeenCalledWith("/brawlers/16000001", "/brawlers/16000001", expect.anything()));
  });

  it("prefetch={false} 면 화면에 보이는 행 링크를 미리 받지 않는다", async () => {
    const prefetch = renderRow("/brawlers/16000002", false);
    // 기본 경우는 같은 시간 안에 부른다(위 시험). 그보다 넉넉히 기다린다.
    await new Promise((r) => setTimeout(r, 200));
    expect(prefetch).not.toHaveBeenCalled();
  });
});

describe("TablePins — 미리 받기", () => {
  const pins = (ids: number[]) => ids.map((id) => ({ href: `/brawlers/${id}`, name: `브롤러${id}`, imageUrl: null }));

  it("넘기지 않으면 핀 링크마다 next/link 기본대로 미리 받는다", async () => {
    const prefetch = renderWithPrefetchSpy(<TablePins pins={pins([16000101, 16000102])} />);
    await waitFor(() => expect(hrefs(prefetch).sort()).toEqual(["/brawlers/16000101", "/brawlers/16000102"]));
  });

  it("prefetch={false} 면 핀 링크(펼친 행 · 데스크탑 bare 모두)를 미리 받지 않는다", async () => {
    const prefetch = renderWithPrefetchSpy(
      <>
        <TablePins pins={pins([16000201, 16000202])} prefetch={false} />
        <TablePins pins={pins([16000203])} bare prefetch={false} />
      </>,
    );
    await new Promise((r) => setTimeout(r, 200));
    expect(prefetch).not.toHaveBeenCalled();
  });
});

describe("NameCell · RowLink — 누름", () => {
  it("onLinkClick 은 행 링크를 누를 때 부른다(통합 검색 결과의 최근 검색 더하기)", async () => {
    const onLinkClick = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    render(
      <DataTable aria-label="시험 표">
        <tbody>
          <TableRow>
            <NameCell href="/brawlers/16000003" name="콜트" onLinkClick={onLinkClick} />
            <td>55.8%</td>
          </TableRow>
        </tbody>
      </DataTable>,
    );
    screen.getByRole("link", { name: "콜트" }).click();
    expect(onLinkClick).toHaveBeenCalledTimes(1);
    screen.getByText("55.8%").click();
    expect(onLinkClick).toHaveBeenCalledTimes(1);
  });
});
