import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import GlobalError from "./global-error";

describe("global-error (루트 레이아웃까지 실패)", () => {
  it("헤더 · 하단 없이 오류 쪽 상태와 [다시 시도] · [홈으로] 를 자체 html · body 로 그린다", () => {
    const html = renderToString(<GlobalError error={new Error("boom")} reset={() => {}} />);
    expect(html).toMatch(/^<html lang="ko"/);
    expect(html).toContain('data-kind="error"');
    expect(html).toContain('<h1 class="isg-state__title">문제가 발생했어요</h1>');
    expect(html).toContain("다시 시도");
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>홈으로<\/a>|<a[^>]*class="isg-btn isg-btn--secondary"[^>]*>홈으로/);
    expect(html).not.toContain("isg-header");
    expect(html).not.toContain("isg-tabbar");
  });
});
