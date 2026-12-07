import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { createElement } from "react";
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
});
