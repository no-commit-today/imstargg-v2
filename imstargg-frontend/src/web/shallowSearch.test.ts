import { describe, expect, it, vi } from "vitest";
import { act, render, renderHook } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { createElement, useInsertionEffect } from "react";
import {
  applySearchShallow,
  mergeSearchParams,
  useShallowSearchParams,
} from "@/web/shallowSearch";

describe("mergeSearchParams", () => {
  it("값을 설정하면 ?key=value 문자열을 만든다", () => {
    expect(mergeSearchParams("", { tier: "TROPHY_2000_PLUS" })).toBe(
      "?tier=TROPHY_2000_PLUS",
    );
  });

  it("null 이면 해당 키를 제거한다", () => {
    expect(mergeSearchParams("?tier=TROPHY_2000_PLUS&date=LAST_WEEK", { tier: null })).toBe(
      "?date=LAST_WEEK",
    );
  });

  it("모든 키가 제거되면 빈 문자열을 반환한다 (물음표 없음)", () => {
    expect(mergeSearchParams("?tier=TROPHY_2000_PLUS", { tier: null })).toBe("");
  });

  it("관련 없는 기존 키는 보존한다", () => {
    expect(mergeSearchParams("?country=KR", { tier: "TROPHY_3000_PLUS" })).toBe(
      "?country=KR&tier=TROPHY_3000_PLUS",
    );
  });
});

describe("applySearchShallow", () => {
  it("해시를 지킨다", () => {
    window.history.replaceState(null, "", "/brawlers/16000000?tier=A#pairs");
    applySearchShallow({ patch: "2026-11-11" });
    expect(window.location.search).toBe("?tier=A&patch=2026-11-11");
    expect(window.location.hash).toBe("#pairs");
  });
});

describe("useShallowSearchParams", () => {
  const defaults = { tier: "ALL", patch: "latest" };

  it("서버 렌더 첫 값은 기본값이다", () => {
    window.history.replaceState(null, "", "/x?tier=A");
    function Probe() {
      const [values] = useShallowSearchParams(defaults);
      return createElement("span", null, `${values.tier}|${values.patch}`);
    }
    expect(renderToString(createElement(Probe))).toContain("ALL|latest");
  });

  it("마운트 뒤 주소 값을 준다", () => {
    window.history.replaceState(null, "", "/x?tier=A");
    const { result } = renderHook(() => useShallowSearchParams(defaults));
    expect(result.current[0]).toEqual({ tier: "A", patch: "latest" });
  });

  it("set 은 기본값과 같은 키를 주소에서 뺀다", () => {
    window.history.replaceState(null, "", "/x?tier=A&patch=2026-11-11#h");
    const { result } = renderHook(() => useShallowSearchParams(defaults));
    act(() => result.current[1]({ tier: "ALL", patch: null }));
    expect(window.location.search).toBe("");
    expect(window.location.hash).toBe("#h");
    expect(result.current[0]).toEqual(defaults);
    act(() => result.current[1]({ tier: "S" }));
    expect(window.location.search).toBe("?tier=S");
    expect(result.current[0].tier).toBe("S");
  });

  it("다른 인스턴스와 popstate 에 동기화한다", () => {
    window.history.replaceState(null, "", "/x");
    const a = renderHook(() => useShallowSearchParams(defaults));
    const b = renderHook(() => useShallowSearchParams(defaults));
    act(() => a.result.current[1]({ tier: "B" }));
    expect(b.result.current[0].tier).toBe("B");
    act(() => {
      window.history.replaceState(null, "", "/x?tier=C");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(a.result.current[0].tier).toBe("C");
    expect(b.result.current[0].tier).toBe("C");
  });

  // Next 의 이동(Link · router.push · router.replace)은 history.pushState · replaceState 로 주소를 바꾸고 popstate 를 내지 않는다.
  // 같은 쪽으로 가는 메뉴 링크(/brawlers?tier=… → /brawlers)를 누르면 화면이 그대로 남아 주소와 셀렉트 · 표가 어긋났다(E2E 재현).
  it("다른 코드(Next 이동)가 부른 history.pushState · replaceState 도 듣는다", async () => {
    window.history.replaceState(null, "", "/x?tier=A");
    const { result } = renderHook(() => useShallowSearchParams(defaults));
    expect(result.current[0].tier).toBe("A");
    await act(async () => {
      window.history.pushState({ __NA: true }, "", "/x");
    });
    expect(result.current[0].tier).toBe("ALL");
    await act(async () => {
      window.history.replaceState({ __NA: true }, "", "/x?tier=B");
    });
    expect(result.current[0].tier).toBe("B");
  });

  it("처음 구독할 때 그 자리에 있던 함수(Next 가 이미 감싼 것)를 감싸 this · 인자 그대로 부르고, 한 번만 감싼다", async () => {
    vi.resetModules();
    const saved = { push: window.history.pushState, replace: window.history.replaceState };
    const push = vi.fn(function (this: History, ...args: Parameters<History["pushState"]>) {
      return saved.push.apply(this, args);
    });
    window.history.pushState = push;
    try {
      const fresh = await import("@/web/shallowSearch");
      window.history.replaceState(null, "", "/x?tier=A");
      const a = renderHook(() => fresh.useShallowSearchParams(defaults));
      const wrapped = window.history.pushState;
      expect(wrapped).not.toBe(push);
      renderHook(() => fresh.useShallowSearchParams(defaults));
      expect(window.history.pushState).toBe(wrapped);

      await act(async () => {
        window.history.pushState({ n: 1 }, "", "/x?tier=C");
      });
      expect(push).toHaveBeenCalledTimes(1);
      expect(push).toHaveBeenCalledWith({ n: 1 }, "", "/x?tier=C");
      expect(push.mock.contexts[0]).toBe(window.history);
      expect(window.location.search).toBe("?tier=C");
      expect(a.result.current[0].tier).toBe("C");
    } finally {
      window.history.pushState = saved.push;
      window.history.replaceState = saved.replace;
    }
  });

  // Next 의 HistoryUpdater 는 useInsertionEffect 안에서 pushState · replaceState 를 부른다: 그 자리에서 React 갱신을 일으키면 안 된다.
  it("insertion effect 안의 pushState 에서는 갱신을 바로 일으키지 않고(마이크로태스크 뒤에 알린다) 오류를 내지 않는다", async () => {
    window.history.replaceState(null, "", "/x?tier=A");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { result } = renderHook(() => useShallowSearchParams(defaults));
    function Updater({ url }: { url: string }) {
      useInsertionEffect(() => {
        if (window.location.pathname + window.location.search !== url) window.history.pushState({ __NA: true }, "", url);
      }, [url]);
      return null;
    }
    const updater = render(createElement(Updater, { url: "/x?tier=A" }));
    await act(async () => {
      updater.rerender(createElement(Updater, { url: "/x?tier=D" }));
    });
    expect(result.current[0].tier).toBe("D");
    expect(error.mock.calls.map((c) => String(c[0]))).not.toContainEqual(expect.stringContaining("useInsertionEffect must not schedule updates"));
    error.mockRestore();
  });
});
